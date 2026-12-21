import express from "express";
import cors from "cors";
import morgan from "morgan";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import assignmentRoutes from "./routes/assignmentRoutes.js";
import postRoutes from "./routes/postRoutes.js";
import resourceRoutes from "./routes/resourceRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import http from "node:http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "./models/User.js";
import StudyGroup from "./models/StudyGroup.js";
import crypto from "node:crypto";
import { isAdminEmail, protect } from "./middleware/auth.js";
import { asyncHandler } from "./middleware/asyncHandler.js";

dotenv.config();
connectDB();

const app = express();
const server = http.createServer(app);
const defaultClientUrl = process.env.RENDER ? "https://unihub-dupe.pages.dev" : "http://localhost:5173";
const clientOrigins = (process.env.CLIENT_URL || defaultClientUrl).split(",").map(origin => origin.trim()).filter(Boolean);
const io = new Server(server, { cors: { origin: clientOrigins, credentials: true } });
app.set("io", io);
app.use(cors({ origin: clientOrigins, credentials: true }));
app.use(express.json());
app.use(morgan("dev"));

app.use("/api/auth", authRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/resources", resourceRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/admin", adminRoutes);

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/api/meetings/ice", protect, asyncHandler(async (req, res) => {
  const iceServers = [{ urls: "stun:stun.l.google.com:19302" }];
  let turnAvailable = false;
  if (process.env.TURN_KEY_ID && process.env.TURN_KEY_API_TOKEN) {
    try {
      const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${process.env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) throw new Error(`Cloudflare TURN credential request failed (${response.status}).`);
      const credentials = await response.json();
      if (Array.isArray(credentials.iceServers) && credentials.iceServers.length) {
        iceServers.push(...credentials.iceServers);
        turnAvailable = true;
        console.info("Cloudflare TURN credentials issued for meeting.");
      }
    } catch (error) {
      const reason = error.name === "TimeoutError" || error.name === "AbortError" ? "request timed out after 7 seconds" : error.message;
      console.error("Cloudflare TURN credentials unavailable:", reason);
    }
  } else console.warn("TURN key is not configured; meetings are using STUN only.");
  if (process.env.TURN_URL && process.env.TURN_SHARED_SECRET) {
    const username = `${Math.floor(Date.now() / 1000) + 43200}:${req.user.id}`;
    const credential = crypto.createHmac("sha1", process.env.TURN_SHARED_SECRET).update(username).digest("base64");
    iceServers.push({ urls: process.env.TURN_URL.split(",").map(url => url.trim()), username, credential });
  }
  res.json({ iceServers, turnAvailable });
}));

app.use((error, _req, res, _next) => {
  console.error("Request failed:", error);
  const status = error.name === "ValidationError" || error.name === "CastError" || error.code === 11000 ? 400 : 500;
  const message = status === 400 ? (error.code === 11000 ? "That value is already in use." : error.message) : "The server could not complete the request.";
  res.status(status).json({ message });
});

const PORT = Number(process.env.PORT) || 5000;
io.use(async (socket, next) => {
  try {
    const payload = jwt.verify(socket.handshake.auth?.token || "", process.env.JWT_SECRET);
    const user = await User.findById(payload.id).select("name avatarUrl email role");
    if (!user) return next(new Error("Account not found."));
    if (isAdminEmail(user.email) && user.role !== "admin") { user.role = "admin"; await user.save(); }
    socket.user = { id: user._id.toString(), name: user.name, avatarUrl: user.avatarUrl || "", role: user.role || "student", isAdmin: user.role === "admin" || isAdminEmail(user.email) };
    socket.join(`user:${socket.user.id}`);
    next();
  } catch { next(new Error("Please sign in again.")); }
});

const participants = new Map();
const sfuPublications = new Map();
const directCalls = new Map();
const usersInDirectCalls = new Map();
const directCallTimers = new Map();
function finishDirectCall(callId, reason = "ended", sourceSocketId = null) {
  const call = directCalls.get(callId);
  if (!call) return;
  directCalls.delete(callId);
  usersInDirectCalls.delete(call.callerId);
  usersInDirectCalls.delete(call.calleeId);
  clearTimeout(directCallTimers.get(callId));
  directCallTimers.delete(callId);
  const event = reason === "declined" ? "direct-call:declined" : reason === "missed" ? "direct-call:missed" : "direct-call:ended";
  const payload = { callId, reason };
  if (sourceSocketId === call.callerSocketId) {
    if (call.calleeSocketId) io.to(call.calleeSocketId).emit(event, payload);
    else io.to(`user:${call.calleeId}`).emit("direct-call:ended", payload);
  } else if (sourceSocketId === call.calleeSocketId) {
    io.to(call.callerSocketId).emit(event, payload);
  } else {
    io.to(call.callerSocketId).emit(event, payload);
    io.to(`user:${call.calleeId}`).emit("direct-call:ended", payload);
  }
}
async function sfuRequest(path, body, method = "POST") {
  if (!process.env.SFU_APP_ID || !process.env.SFU_APP_SECRET) throw new Error("Cloudflare Realtime SFU is not configured.");
  const response = await fetch(`https://rtc.live.cloudflare.com/v1/apps/${process.env.SFU_APP_ID}${path}`, { method, headers: { Authorization: `Bearer ${process.env.SFU_APP_SECRET}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Cloudflare SFU request failed (${response.status}): ${data.error || data.message || "request rejected"}`);
  return data;
}
async function createSfuSession() { const data = await sfuRequest("/sessions/new"); if (!data.sessionId) throw new Error("Cloudflare did not return an SFU session."); return data.sessionId; }
io.on("connection", socket => {
  socket.on("direct-call:invite", async ({ to } = {}, reply = () => {}) => {
    const calleeId = String(to || "");
    if (!/^[a-f\d]{24}$/i.test(calleeId) || calleeId === socket.user.id) return reply({ error: "Choose another UniHub student to call." });
    if (usersInDirectCalls.has(socket.user.id)) return reply({ error: "You are already in a call." });
    if (usersInDirectCalls.has(calleeId)) return reply({ error: "That student is already in a call." });
    try {
      const callee = await User.findById(calleeId).select("name avatarUrl");
      if (!callee) return reply({ error: "That student account could not be found." });
      const callId = crypto.randomUUID();
      const call = { id: callId, callerId: socket.user.id, calleeId, callerSocketId: socket.id, calleeSocketId: null, state: "ringing" };
      directCalls.set(callId, call);
      usersInDirectCalls.set(call.callerId, callId);
      usersInDirectCalls.set(call.calleeId, callId);
      directCallTimers.set(callId, setTimeout(() => finishDirectCall(callId, "missed"), 35_000));
      reply({ callId });
      io.to(`user:${calleeId}`).emit("direct-call:incoming", { callId, caller: socket.user });
    } catch { reply({ error: "Could not start the call." }); }
  });
  socket.on("direct-call:accept", ({ callId } = {}, reply = () => {}) => {
    const call = directCalls.get(callId);
    if (!call || call.calleeId !== socket.user.id || call.state !== "ringing") return reply({ error: "This call is no longer available." });
    call.calleeSocketId = socket.id;
    call.state = "active";
    clearTimeout(directCallTimers.get(callId));
    directCallTimers.delete(callId);
    reply({ ok: true });
    io.to(call.callerSocketId).emit("direct-call:accepted", { callId, peer: socket.user });
  });
  socket.on("direct-call:decline", ({ callId } = {}) => {
    const call = directCalls.get(callId);
    if (call?.calleeId === socket.user.id && call.state === "ringing") finishDirectCall(callId, "declined", socket.id);
  });
  socket.on("direct-call:signal", ({ callId, signal } = {}) => {
    const call = directCalls.get(callId);
    if (!call || call.state !== "active" || !signal || typeof signal.type !== "string") return;
    const isCaller = call.callerId === socket.user.id && call.callerSocketId === socket.id;
    const isCallee = call.calleeId === socket.user.id && call.calleeSocketId === socket.id;
    if (!isCaller && !isCallee) return;
    const targetSocketId = isCaller ? call.calleeSocketId : call.callerSocketId;
    io.to(targetSocketId).emit("direct-call:signal", { callId, from: socket.user.id, signal });
  });
  socket.on("direct-call:hangup", ({ callId } = {}) => {
    const call = directCalls.get(callId);
    if (call && (call.callerSocketId === socket.id || call.calleeSocketId === socket.id)) finishDirectCall(callId, "ended", socket.id);
  });
  socket.on("meeting:join", async ({ meetingId }, reply = () => {}) => {
    try {
      const group = await StudyGroup.findOne({ "meeting.id": meetingId, "meeting.active": true }).populate("members", "name avatarUrl");
      if (!group) return reply({ error: "This meeting has ended or does not exist." });
      if (!group.members.some(member => member._id.toString() === socket.user.id)) return reply({ error: "Join this study group before entering its meeting." });
      const room = meetingId;
      const current = participants.get(room) || new Map();
      if (current.size >= 8 && !current.has(socket.user.id)) return reply({ error: "This study room has reached its 8 participant limit." });
      const existing = [...current.values()].filter(person => person.userId !== socket.user.id);
      await socket.join(room);
      current.set(socket.user.id, { userId: socket.user.id, socketId: socket.id, name: socket.user.name, avatarUrl: socket.user.avatarUrl, isAdmin: socket.user.isAdmin, host: group.meeting.host.toString() === socket.user.id });
      participants.set(room, current);
      socket.data.meetingId = room;
      socket.data.groupId = group._id.toString();
      console.info(`[meeting] Participant joined; room has ${current.size}.`);
      reply({ participants: existing, self: socket.user, hostId: group.meeting.host.toString() });
      socket.to(room).emit("participant-joined", { ...socket.user, host: group.meeting.host.toString() === socket.user.id });
      io.to(room).emit("participants", [...current.values()]);
      socket.emit("sfu:publications", [...(sfuPublications.get(room)?.values() || [])].filter(item => item.userId !== socket.user.id));
    } catch { reply({ error: "Could not join this meeting." }); }
  });
  socket.on("webrtc:signal", async ({ meetingId, to, signal }) => {
    let room = meetingId || socket.data.meetingId;
    if (!room) {
      const activeRooms = [...participants.entries()].filter(([, current]) => current.has(socket.user.id));
      if (activeRooms.length === 1) room = activeRooms[0][0];
    }
    const current = participants.get(room);
    const otherUsers = current ? [...current.keys()].filter(userId => userId !== socket.user.id) : [];
    const recipient = to || (otherUsers.length === 1 ? otherUsers[0] : null);
    const sender = current?.get(socket.user.id);
    const target = recipient ? current?.get(recipient) : null;
    if (!room || !signal || !recipient || sender?.socketId !== socket.id || !target) {
      console.warn(`[meeting] Dropped WebRTC signal: room=${Boolean(room)}, activeSender=${sender?.socketId === socket.id}, activeRecipient=${Boolean(target)}, signal=${Boolean(signal)}.`);
      return;
    }
    if (socket.data.meetingId !== room) {
      const group = await StudyGroup.findOne({ "meeting.id": room, "meeting.active": true }).select("members");
      if (!group?.members.some(member => member.toString() === socket.user.id)) { console.warn("[meeting] Dropped WebRTC signal; sender is not a member of the active meeting."); return; }
      await socket.join(room);
      socket.data.meetingId = room;
      console.info("[meeting] Restored participant socket to its active room.");
    }
    io.to(target.socketId).emit("webrtc:signal", { from: socket.user.id, to: recipient, signal });
    console.info(`[meeting] Forwarded WebRTC ${signal.description?.type || (signal.candidate ? "ICE candidate" : "signal")}.`);
  });
  socket.on("sfu:publish", async ({ sessionDescription, tracks }, reply = () => {}) => {
    const room = socket.data.meetingId;
    if (!room || participants.get(room)?.get(socket.user.id)?.socketId !== socket.id) return reply({ error: "Join the active meeting before publishing media." });
    try {
      let publications = sfuPublications.get(room); if (!publications) sfuPublications.set(room, publications = new Map());
      const previous = publications.get(socket.user.id); if (previous) return reply({ publication: previous, duplicate: true });
      if (!sessionDescription || sessionDescription.type !== "offer" || !Array.isArray(tracks) || !tracks.length || tracks.length > 3) return reply({ error: "Invalid media publication." });
      const sessionId = await createSfuSession();
      const answer = await sfuRequest(`/sessions/${sessionId}/tracks/new`, { sessionDescription, tracks: tracks.map(({ mid, trackName }) => ({ location: "local", mid, trackName })) });
      if (!answer.sessionDescription || answer.errorCode) throw new Error(answer.errorDescription || "Cloudflare rejected the media publication.");
      const publication = { userId: socket.user.id, name: socket.user.name, sessionId, tracks: tracks.map(({ trackName, kind }) => ({ trackName, kind })) };
      publications.set(socket.user.id, publication);
      reply({ publication, sessionDescription: answer.sessionDescription });
      socket.to(room).emit("sfu:publication", publication);
      console.info(`[meeting] SFU publication ready (${publication.tracks.map(track => track.trackName).join(", ")}).`);
    } catch (error) { console.error("[meeting] SFU publish failed:", error.message); reply({ error: error.message }); }
  });
  socket.on("sfu:subscribe", async ({ publisherSessionId, tracks }, reply = () => {}) => {
    const room = socket.data.meetingId;
    const allowed = [...(sfuPublications.get(room)?.values() || [])].some(item => item.sessionId === publisherSessionId);
    if (!room || participants.get(room)?.get(socket.user.id)?.socketId !== socket.id || !allowed || !Array.isArray(tracks) || !tracks.length) return reply({ error: "That participant's media is no longer available." });
    try {
      const sessionId = await createSfuSession();
      const offer = await sfuRequest(`/sessions/${sessionId}/tracks/new`, { tracks: tracks.map(trackName => ({ location: "remote", sessionId: publisherSessionId, trackName })) });
      if (!offer.sessionDescription || offer.errorCode) throw new Error(offer.errorDescription || "Cloudflare rejected the media subscription.");
      reply({ sessionId, sessionDescription: offer.sessionDescription });
    } catch (error) { console.error("[meeting] SFU subscribe failed:", error.message); reply({ error: error.message }); }
  });
  socket.on("sfu:renegotiate", async ({ sessionId, sessionDescription }, reply = () => {}) => {
    const room = socket.data.meetingId;
    if (!room || participants.get(room)?.get(socket.user.id)?.socketId !== socket.id || !sessionId || sessionDescription?.type !== "answer") return reply({ error: "Invalid SFU answer." });
    try { reply(await sfuRequest(`/sessions/${sessionId}/renegotiate`, { sessionDescription }, "PUT")); }
    catch (error) { console.error("[meeting] SFU renegotiation failed:", error.message); reply({ error: error.message }); }
  });
  socket.on("meeting:rtc-state", ({ remoteId, iceState, connectionState }) => {
    const room = socket.data.meetingId;
    const current = participants.get(room);
    if (current?.get(socket.user.id)?.socketId !== socket.id || !current.has(remoteId)) return;
    const allowed = new Set(["new", "checking", "connected", "completed", "disconnected", "failed", "closed"]);
    if (!allowed.has(iceState) || !allowed.has(connectionState)) return;
    console.info(`[meeting] Peer media state: ICE ${iceState}, connection ${connectionState}.`);
  });
  socket.on("meeting:remote-track", ({ kind }) => {
    const room = socket.data.meetingId;
    const current = participants.get(room);
    if (current?.get(socket.user.id)?.socketId !== socket.id || !["audio", "video"].includes(kind)) return;
    console.info(`[meeting] Browser received remote ${kind} track.`);
  });
  socket.on("meeting:ice-error", ({ host, code }) => {
    const room = socket.data.meetingId;
    const current = participants.get(room);
    if (current?.get(socket.user.id)?.socketId !== socket.id || !Number.isInteger(code)) return;
    const safeHost = String(host || "unknown").replace(/[^a-zA-Z0-9.:-]/g, "").slice(0, 128);
    console.warn(`[meeting] Browser could not reach ICE server ${safeHost} (error ${code}).`);
  });
  socket.on("meeting:chat", ({ message }) => { const text = String(message || "").trim().slice(0, 2000); if (text && socket.data.meetingId) io.to(socket.data.meetingId).emit("meeting:chat", { id: crypto.randomUUID(), senderId: socket.user.id, senderName: socket.user.name, senderIsAdmin: socket.user.isAdmin, message: text, sentAt: new Date().toISOString() }); });
  socket.on("participant:media", state => { if (socket.data.meetingId) socket.to(socket.data.meetingId).emit("participant:media", { userId: socket.user.id, muted: !state?.audio, cameraOff: !state?.video }); });
  socket.on("meeting:remove", async ({ userId }) => { const room = socket.data.meetingId; const group = await StudyGroup.findById(socket.data.groupId); if (!room || !group || group.meeting.host.toString() !== socket.user.id) return; const target = [...(participants.get(room)?.values() || [])].find(person => person.userId === userId); if (target) io.to(target.socketId).emit("meeting:removed"); });
  socket.on("meeting:leave", () => leaveSocket(socket));
  socket.on("disconnect", () => {
    leaveSocket(socket);
    const callId = usersInDirectCalls.get(socket.user.id);
    const call = directCalls.get(callId);
    if (call && (call.callerSocketId === socket.id || call.calleeSocketId === socket.id)) finishDirectCall(callId, "ended", socket.id);
  });
});
function leaveSocket(socket) {
  const room = socket.data.meetingId;
  const current = participants.get(room);
  if (!room || !current) return;
  if (current.get(socket.user.id)?.socketId !== socket.id) return;
  current.delete(socket.user.id);
  const publications = sfuPublications.get(room);
  if (publications) { publications.delete(socket.user.id); if (!publications.size) sfuPublications.delete(room); }
  socket.to(room).emit("sfu:participant-left", { userId: socket.user.id });
  socket.to(room).emit("participant-left", { userId: socket.user.id });
  io.to(room).emit("participants", [...current.values()]);
  if (!current.size) participants.delete(room);
  socket.data.meetingId = null;
}

let processingSessions = false;
const activateScheduledSessions = async () => {
  if (processingSessions) return;
  processingSessions = true;
  try {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - 30 * 60 * 1000);
    const groups = await StudyGroup.find({ "meeting.active": { $ne: true }, sessions: { $elemMatch: { status: { $in: ["scheduled", null] }, startsAt: { $lte: now } } } });
    for (const group of groups) {
      const due = group.sessions.filter(session => (!session.status || session.status === "scheduled") && session.startsAt <= now).sort((a, b) => a.startsAt - b.startsAt);
      const session = due.find(item => item.startsAt >= staleBefore);
      if (!session) {
        due.forEach(item => { item.status = "missed"; });
        await group.save();
        continue;
      }
      due.filter(item => item !== session).forEach(item => { item.status = "missed"; });
      session.status = "live";
      session.meetingId = crypto.randomUUID();
      group.meeting = { id: session.meetingId, active: true, host: group.owner, startedAt: now };
      await group.save();
      for (const memberId of group.members) io.to(`user:${memberId}`).emit("scheduled-session-live", { groupId: group._id.toString(), groupName: group.name, title: session.title, meetingId: session.meetingId });
    }
  } catch (error) { console.error("Scheduled session activation failed:", error.message); }
  finally { processingSessions = false; }
};
setInterval(activateScheduledSessions, 10_000);
activateScheduledSessions();
server.listen(PORT, "0.0.0.0", () => console.log(`Server running on port ${PORT}`));

