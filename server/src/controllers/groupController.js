import StudyGroup from "../models/StudyGroup.js";
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cleanText = (value, maxLength) => typeof value === "string" ? value.trim().slice(0, maxLength) : "";

export const listGroups = async (req, res) => {
  const query = {};
  const search = cleanText(req.query.q, 120);
  const subject = cleanText(req.query.subject, 80);
  const course = cleanText(req.query.course, 80);
  if (search) {
    const expression = new RegExp(escapeRegex(search), "i");
    query.$or = ["name", "subject", "course", "university", "description", "meetingDetails"].map(field => ({ [field]: expression }));
  }
  if (subject) query.subject = new RegExp(`^${escapeRegex(subject)}$`, "i");
  if (course) query.course = new RegExp(`^${escapeRegex(course)}$`, "i");
  const groups = await StudyGroup.find(query).populate("owner", "name role").populate("members", "name role").sort("-createdAt");
  res.json(groups);
};
export const createGroup = async (req, res) => {
  const name = cleanText(req.body.name, 80);
  const subject = cleanText(req.body.subject, 80);
  if (!name || !subject) return res.status(400).json({ message: "Group name and subject are required." });
  const g = await StudyGroup.create({ name, subject, course: cleanText(req.body.course, 80), description: cleanText(req.body.description, 1000), meetingDetails: cleanText(req.body.meetingDetails, 200), university: cleanText(req.body.university, 100), owner: req.user.id, members: [req.user.id] });
  res.status(201).json(await g.populate("owner members", "name role"));
};

export const updateGroup = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (g.owner.toString() !== req.user.id) return res.status(403).json({ message: "Only the group creator can edit this group." });
  const name = cleanText(req.body.name, 80);
  const subject = cleanText(req.body.subject, 80);
  if (!name || !subject) return res.status(400).json({ message: "Group name and subject are required." });
  g.name = name;
  g.subject = subject;
  g.course = cleanText(req.body.course, 80);
  g.description = cleanText(req.body.description, 1000);
  g.meetingDetails = cleanText(req.body.meetingDetails, 200);
  g.university = cleanText(req.body.university, 100);
  await g.save();
  res.json(await g.populate("owner members", "name role"));
};

export const deleteGroup = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (g.owner.toString() !== req.user.id) return res.status(403).json({ message: "Only the group creator can delete this group." });
  if (g.meeting?.active) return res.status(409).json({ message: "End the active meeting before deleting this group." });
  await g.deleteOne();
  res.json({ ok: true });
};

export const startMeeting = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (g.owner.toString() !== req.user.id) return res.status(403).json({ message: "Only the group owner can start a meeting." });
  if (!g.meeting?.active) g.meeting = { id: crypto.randomUUID(), active: true, host: req.user.id, startedAt: new Date() };
  await g.save();
  res.status(201).json({ meetingId: g.meeting.id, group: g.name });
};

export const getMeeting = async (req, res) => {
  const g = await StudyGroup.findOne({ "meeting.id": req.params.meetingId, "meeting.active": true }).populate("members", "name avatarUrl role").populate("owner", "name role");
  if (!g) return res.status(404).json({ message: "This meeting has ended or does not exist." });
  if (!g.members.some(m => m._id.toString() === req.user.id)) return res.status(403).json({ message: "Join this study group before entering its meeting." });
  res.json({ meetingId: g.meeting.id, groupId: g._id, groupName: g.name, hostId: g.meeting.host.toString(), members: g.members });
};

export const endMeeting = async (req, res) => {
  const g = await StudyGroup.findOne({ "meeting.id": req.params.meetingId, "meeting.active": true });
  if (!g) return res.status(404).json({ message: "Meeting not found." });
  if (g.meeting.host.toString() !== req.user.id) return res.status(403).json({ message: "Only the meeting host can end it." });
  g.meeting.active = false;
  const session = g.sessions.find(item => item.meetingId === g.meeting.id && item.status === "live");
  if (session) session.status = "completed";
  await g.save();
  req.app.get("io").to(g.meeting.id).emit("meeting-ended");
  res.json({ ok: true });
};

export const scheduleSession = async (req, res) => {
  const { title, startsAt } = req.body;
  if (!title?.trim() || !startsAt || Number.isNaN(new Date(startsAt).getTime()) || new Date(startsAt) <= new Date()) return res.status(400).json({ message: "Add a session title and a future date and time." });
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (!g.members.some(m => m.toString() === req.user.id)) return res.status(403).json({ message: "Join the group to schedule a session." });
  g.sessions.push({ title: title.trim(), startsAt: new Date(startsAt), createdBy: req.user.id });
  await g.save();
  res.status(201).json(g.sessions.at(-1));
};

export const removeScheduledSession = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (g.owner.toString() !== req.user.id) return res.status(403).json({ message: "Only the group organizer can remove a planned session." });
  const session = g.sessions.id(req.params.sessionId);
  if (!session) return res.status(404).json({ message: "Session not found." });
  if (session.status && session.status !== "scheduled") return res.status(409).json({ message: "Only a planned session can be removed." });
  session.deleteOne();
  await g.save();
  res.json({ ok: true });
};

import crypto from "node:crypto";
export const joinGroup = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (!g.members.some(m => m.toString() === req.user.id)) g.members.push(req.user.id);
  await g.save();
  res.json(g);
};
export const leaveGroup = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (g.owner.toString() === req.user.id) return res.status(400).json({ message: "The group owner cannot leave the group." });
  g.members = g.members.filter(m => m.toString() !== req.user.id);
  await g.save();
  res.json(g);
};
