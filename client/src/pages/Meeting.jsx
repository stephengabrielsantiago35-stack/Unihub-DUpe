import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";

function VideoTile({ person, stream, self, muted, sharing, connectionState, outputDeviceId }) {
  const video = useRef(null);
  const [speaking, setSpeaking] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  useEffect(() => {
    if (!video.current) return;
    video.current.srcObject = stream || null;
    if (stream) video.current.play().then(() => setPlaybackBlocked(false)).catch(() => { if (!self) setPlaybackBlocked(true); });
    else setPlaybackBlocked(false);
  }, [stream, self]);
  useEffect(() => {
    const player = video.current;
    if (self || !outputDeviceId || !player || typeof player.setSinkId !== "function") return;
    void player.setSinkId(outputDeviceId).catch(() => {});
  }, [outputDeviceId, self]);
  useEffect(() => {
    const audioTrack = stream?.getAudioTracks().find(track => track.enabled && track.readyState === "live");
    if (!audioTrack || person.muted) { setSpeaking(false); return; }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass(); const analyser = context.createAnalyser(); analyser.fftSize = 512;
    const source = context.createMediaStreamSource(new MediaStream([audioTrack])); source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize); const timer = setInterval(() => { analyser.getByteTimeDomainData(samples); let total = 0; for (const value of samples) total += (value - 128) ** 2; setSpeaking(Math.sqrt(total / samples.length) > 5); }, 160);
    return () => { clearInterval(timer); source.disconnect(); context.close(); setSpeaking(false); };
  }, [stream, person.muted]);
  const mediaConnected = connectionState === "connected · ICE connected";
  return <article className={`meeting-tile${self ? " self-tile" : ""}${speaking ? " speaking" : ""}${sharing ? " screen-tile" : ""}`}><video ref={video} autoPlay playsInline muted={self || muted} className={person.cameraOff ? "hidden-video" : ""}/>{(!stream || person.cameraOff) && <div className={`meeting-avatar${speaking ? " speaking" : ""}`}><Avatar user={person} className="avatar meeting-face"/></div>}{playbackBlocked && <button className="enable-audio" onClick={() => { const player = video.current; if (player) { player.muted = false; player.play().then(() => setPlaybackBlocked(false)).catch(() => {}); } }}>Enable audio</button>}<div className="tile-name">{person.name}{person.host ? " · Host" : ""}{self ? " (you)" : ""}</div>{person.muted && <span className="tile-status">Mic off</span>}{!self && connectionState && !mediaConnected && <span className="tile-status">Media {connectionState}</span>}</article>;
}

function waitForIceGathering(pc, timeoutMs = 8000) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { if (pc.iceGatheringState === "complete") finish(); };
    const timer = setTimeout(finish, timeoutMs);
    function finish() { clearTimeout(timer); pc.removeEventListener("icegatheringstatechange", done); resolve(); }
    pc.addEventListener("icegatheringstatechange", done);
  });
}

export default function Meeting() {
  const { meetingId } = useParams(); const { user } = useContext(AuthContext); const navigate = useNavigate();
  const [meeting, setMeeting] = useState(null), [people, setPeople] = useState([]), [remoteStreams, setRemoteStreams] = useState({}), [peerStates, setPeerStates] = useState({});
  const [mic, setMic] = useState(true), [camera, setCamera] = useState(true), [panel, setPanel] = useState(""), [tab, setTab] = useState("chat");
  const [deviceList, setDeviceList] = useState({ audioinput: [], audiooutput: [] });
  const [micDeviceId, setMicDeviceId] = useState(""), [speakerDeviceId, setSpeakerDeviceId] = useState(""), [facingMode, setFacingMode] = useState("user");
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [messages, setMessages] = useState([]), [draft, setDraft] = useState(""), [error, setError] = useState(""), [connected, setConnected] = useState(false), [screen, setScreen] = useState(false);
  const socket = useRef(null), localStream = useRef(null), peers = useRef(new Map()), sfuPeers = useRef(new Map()), published = useRef(false), screenStream = useRef(null), chatEnd = useRef(null);
  const iceServers = useRef([{ urls: "stun:stun.l.google.com:19302" }]);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioinput = devices.filter(device => device.kind === "audioinput");
      const audiooutput = devices.filter(device => device.kind === "audiooutput");
      setDeviceList({ audioinput, audiooutput });
      setMicDeviceId(current => current || localStream.current?.getAudioTracks()[0]?.getSettings().deviceId || audioinput[0]?.deviceId || "");
      setSpeakerDeviceId(current => current || audiooutput[0]?.deviceId || "");
    } catch { /* Device selection stays optional where enumeration is unavailable. */ }
  }, []);

  const subscribePublication = useCallback(async publication => {
    if (!publication || publication.userId === user._id || sfuPeers.current.has(publication.userId)) return;
    const client = socket.current;
    if (!client?.connected) return;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
    sfuPeers.current.set(publication.userId, pc);
    pc.ontrack = event => setRemoteStreams(current => {
      const stream = current[publication.userId] || new MediaStream();
      if (!stream.getTracks().some(track => track.id === event.track.id)) stream.addTrack(event.track);
      return { ...current, [publication.userId]: stream };
    });
    const state = () => setPeerStates(current => ({ ...current, [publication.userId]: `${pc.connectionState} · ICE ${pc.iceConnectionState}` }));
    pc.onconnectionstatechange = state; pc.oniceconnectionstatechange = state;
    try {
      const requestedTracks = publication.tracks.map(track => track.trackName);
      const subscription = await new Promise((resolve, reject) => client.emit("sfu:subscribe", { publisherSessionId: publication.sessionId, tracks: requestedTracks }, result => result?.error ? reject(new Error(result.error)) : resolve(result)));
      await pc.setRemoteDescription(subscription.sessionDescription);
      const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); await waitForIceGathering(pc);
      await new Promise((resolve, reject) => client.emit("sfu:renegotiate", { sessionId: subscription.sessionId, sessionDescription: pc.localDescription }, result => result?.error ? reject(new Error(result.error)) : resolve(result)));
      console.info("Subscribed to Cloudflare SFU media.", publication.userId);
    } catch (error) {
      console.error("Cloudflare SFU subscription failed:", error.message);
      setPeerStates(current => ({ ...current, [publication.userId]: "SFU connection failed" }));
      pc.close(); sfuPeers.current.delete(publication.userId);
    }
  }, [user._id]);

  const publishMedia = useCallback(async () => {
    const client = socket.current;
    if (!client?.connected || published.current) return;
    published.current = true;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
    peers.current.set("__publisher__", pc);
    const tracks = (localStream.current?.getTracks() || []).filter(track => ["audio", "video"].includes(track.kind));
    if (!tracks.length) { setError("Allow your microphone or camera so you can publish media."); return; }
    const trackInfo = [];
    for (const track of tracks) {
      const transceiver = pc.addTransceiver(track, { direction: "sendonly" });
      transceiver.sender.__kind = track.kind;
      trackInfo.push({ transceiver, trackName: `${user._id}-${track.kind}`, kind: track.kind });
    }
    try {
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer); await waitForIceGathering(pc);
      const publicationTracks = trackInfo.map(({ transceiver, trackName, kind }) => ({ mid: transceiver.mid, trackName, kind }));
      const result = await new Promise((resolve, reject) => client.emit("sfu:publish", { sessionDescription: pc.localDescription, tracks: publicationTracks }, response => response?.error ? reject(new Error(response.error)) : resolve(response)));
      await pc.setRemoteDescription(result.sessionDescription);
      console.info("Published local media through Cloudflare SFU.");
    } catch (error) {
      console.error("Cloudflare SFU publish failed:", error.message);
      setError(`Could not publish meeting media: ${error.message}`);
      pc.close(); peers.current.delete("__publisher__"); published.current = false;
    }
  }, [user._id]);

  useEffect(() => {
    let alive = true;
    api.get(`/groups/meetings/${meetingId}`).then(({ data }) => { if (alive) setMeeting(data); }).catch(e => { if (alive) setError(e.response?.data?.message || "Unable to load meeting."); });
    return () => { alive = false; };
  }, [meetingId]);

  useEffect(() => {
    if (!meeting) return;
    let active = true;
    const start = async () => {
      const devices = navigator.mediaDevices;
      const [audioResult, videoResult] = devices ? await Promise.allSettled([
        devices.getUserMedia({ audio: true, video: false }),
        devices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 } } }),
      ]) : [];
      const audioTracks = audioResult?.status === "fulfilled" ? audioResult.value.getAudioTracks() : [];
      const videoTracks = videoResult?.status === "fulfilled" ? videoResult.value.getVideoTracks() : [];
      localStream.current = new MediaStream([...audioTracks, ...videoTracks]);
      void refreshDevices();
      setMic(audioTracks.length > 0); setCamera(videoTracks.length > 0);
      if (!audioTracks.length || !videoTracks.length) {
        const unavailable = [!audioTracks.length && "Microphone unavailable or permission denied", !videoTracks.length && "Camera unavailable or permission denied"].filter(Boolean);
        setError(`${unavailable.join(". ")}. You can still join the meeting.`);
      }
      if (audioResult?.status === "fulfilled") audioResult.value.getVideoTracks().forEach(track => track.stop());
      if (videoResult?.status === "fulfilled") videoResult.value.getAudioTracks().forEach(track => track.stop());
      if (!active) { localStream.current?.getTracks().forEach(t => t.stop()); return; }
      const socketUrl = import.meta.env.VITE_SOCKET_URL || (api.defaults.baseURL.startsWith("http") ? api.defaults.baseURL.replace(/\/api\/?$/, "") : window.location.origin);
      const client = io(socketUrl, { auth: { token: localStorage.getItem("token") }, reconnection: true, reconnectionAttempts: 8 }); socket.current = client;
      client.on("connect", () => { client.emit("meeting:join", { meetingId }, response => { if (response.error) { setError(response.error); return; } setPeople([response.self, ...response.participants]); setConnected(true); client.emit("participant:media", { audio: !!localStream.current?.getAudioTracks().length, video: !!localStream.current?.getVideoTracks().length }); void publishMedia(); }); });
      client.on("disconnect", () => { published.current = false; peers.current.get("__publisher__")?.close(); peers.current.delete("__publisher__"); sfuPeers.current.forEach(pc => pc.close()); sfuPeers.current.clear(); setRemoteStreams({}); setPeerStates({}); setConnected(false); });
      client.on("connect_error", e => setError(e.message || "Meeting connection failed."));
      client.on("participant-joined", p => setPeople(old => old.some(x => x.userId === p.userId) ? old : [...old, p]));
      client.on("participants", list => setPeople(old => { const self = old.find(x => x.userId === user._id); return self ? [self, ...list.filter(p => p.userId !== user._id)] : list; }));
      client.on("participant:media", state => setPeople(old => old.map(person => person.userId === state.userId ? { ...person, muted: state.muted, cameraOff: state.cameraOff } : person)));
      client.on("participant-left", ({ userId }) => { sfuPeers.current.get(userId)?.close(); sfuPeers.current.delete(userId); setPeerStates(old => { const next = { ...old }; delete next[userId]; return next; }); setPeople(old => old.filter(p => p.userId !== userId)); setRemoteStreams(old => { const next = { ...old }; delete next[userId]; return next; }); });
      client.on("sfu:publications", publications => publications.forEach(publication => void subscribePublication(publication)));
      client.on("sfu:publication", publication => void subscribePublication(publication));
      client.on("sfu:participant-left", ({ userId }) => { sfuPeers.current.get(userId)?.close(); sfuPeers.current.delete(userId); setRemoteStreams(old => { const next = { ...old }; delete next[userId]; return next; }); });
      client.on("meeting:chat", message => setMessages(old => [...old, message]));
      client.on("meeting:removed", () => { setError("The host removed you from this meeting."); setTimeout(() => navigate("/groups"), 1600); });
      client.on("meeting-ended", () => { setError("The host ended this meeting."); setTimeout(() => navigate("/groups"), 1800); });
    };
    start();
    return () => { active = false; socket.current?.emit("meeting:leave"); socket.current?.disconnect(); peers.current.forEach(pc => pc.close()); peers.current.clear(); sfuPeers.current.forEach(pc => pc.close()); sfuPeers.current.clear(); published.current = false; localStream.current?.getTracks().forEach(t => t.stop()); screenStream.current?.getTracks().forEach(t => t.stop()); };
  }, [meeting, meetingId, publishMedia, subscribePublication, navigate, user._id, refreshDevices]);

  useEffect(() => {
    const devices = navigator.mediaDevices;
    void refreshDevices();
    devices?.addEventListener?.("devicechange", refreshDevices);
    return () => devices?.removeEventListener?.("devicechange", refreshDevices);
  }, [refreshDevices]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  const replaceTrack = async (kind, nextTrack) => {
    const previous = localStream.current?.getTracks().find(track => track.kind === kind);
    if (previous) localStream.current.removeTrack(previous);
    if (nextTrack) localStream.current?.addTrack(nextTrack);
    const sender = peers.current.get("__publisher__")?.getSenders().find(item => item.__kind === kind || item.track?.kind === kind);
    if (sender) { sender.__kind = kind; await sender.replaceTrack(nextTrack || null); }
    previous?.stop();
  };
  const chooseMicrophone = async deviceId => {
    setDeviceBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true, video: false });
      const track = stream.getAudioTracks()[0];
      if (!track) throw new Error("No microphone track was returned.");
      track.enabled = mic;
      await replaceTrack("audio", track);
      setMicDeviceId(track.getSettings().deviceId || deviceId);
      socket.current?.emit("participant:media", { audio: mic, video: camera });
      setError("");
      await refreshDevices();
    } catch (e) {
      setError(e.name === "NotAllowedError" ? "Microphone permission is blocked. Allow it in browser settings." : "That microphone could not be selected.");
    } finally { setDeviceBusy(false); }
  };
  const flipCamera = async () => {
    if (screen) { setError("Stop screen sharing before switching cameras."); return; }
    setDeviceBusy(true);
    const nextFacing = facingMode === "user" ? "environment" : "user";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error("No camera track was returned.");
      track.enabled = camera;
      await replaceTrack("video", track);
      setFacingMode(nextFacing);
      setError("");
    } catch (e) {
      setError(e.name === "NotAllowedError" ? "Camera permission is blocked. Allow it in browser settings." : "Could not switch cameras on this device.");
    } finally { setDeviceBusy(false); }
  };
  const toggleTrack = (kind) => { const next = kind === "audio" ? !mic : !camera; (localStream.current?.getTracks() || []).filter(t => t.kind === kind).forEach(t => { t.enabled = next; }); kind === "audio" ? setMic(next) : setCamera(next); socket.current?.emit("participant:media", { audio: kind === "audio" ? next : mic, video: kind === "video" ? next : camera }); };
  const shareScreen = async () => { try { if (screen) { screenStream.current?.getTracks().forEach(t => t.stop()); return; } const stream = await navigator.mediaDevices.getDisplayMedia({ video: true }); screenStream.current = stream; const track = stream.getVideoTracks()[0]; peers.current.forEach(pc => { const sender = pc.getSenders().find(s => s.track?.kind === "video"); if (sender) sender.replaceTrack(track); }); setScreen(true); track.onended = () => { peers.current.forEach(pc => { const sender = pc.getSenders().find(s => s.track?.kind === "video"); if (sender) sender.replaceTrack(localStream.current?.getVideoTracks()[0] || null); }); setScreen(false); }; } catch (e) { if (e.name !== "NotAllowedError") setError("Screen sharing could not start."); } };
  const leave = async () => { socket.current?.emit("meeting:leave"); if (meeting?.hostId === user._id) { await api.post(`/groups/meetings/${meetingId}/end`).catch(() => {}); } navigate("/groups"); };
  const sendChat = e => { e.preventDefault(); if (draft.trim()) { socket.current?.emit("meeting:chat", { message: draft.trim() }); setDraft(""); } };
  const copyLink = () => navigator.clipboard?.writeText(window.location.href).then(() => setError("Meeting link copied to clipboard.")).catch(() => setError("Copy this link from your browser address bar."));

  if (!meeting && !error) return <div className="meeting-loading">Connecting to your meeting…</div>;
  const self = { userId: user._id, name: user.name, avatarUrl: user.avatarUrl, isAdmin: user.isAdmin, cameraOff: !camera, muted: !mic, host: meeting?.hostId === user._id };
  const canChooseSpeaker = typeof HTMLMediaElement !== "undefined" && typeof HTMLMediaElement.prototype.setSinkId === "function";
  return <main className="meeting-page"><header className="meeting-header"><a className="meeting-brand" href="/groups">UniHub</a><div><strong>{meeting?.groupName || "Study room"}</strong><small>{connected ? "Live meeting" : "Connecting…"}</small></div><button className="meeting-info-btn" onClick={copyLink}>Meeting details · Copy link</button></header>
    {error && <div className="meeting-alert" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><Icon name="close"/></button></div>}
    <section className={`meeting-stage${panel ? " with-panel" : ""}`}><div className={`meeting-grid count-${Math.max(1, Math.min(people.length, 8))}`}>
      <VideoTile person={self} stream={screen ? screenStream.current : localStream.current} self muted sharing={screen} outputDeviceId={speakerDeviceId}/>
      {people.filter(p => p.userId !== user._id).map(person => <VideoTile key={person.userId} person={person} stream={remoteStreams[person.userId]} muted={false} connectionState={peerStates[person.userId]} outputDeviceId={speakerDeviceId}/>)}
      {people.length === 1 && <div className="meeting-wait"><span className="live-dot"/>You’re in the room. Share the meeting link to invite your group.</div>}
    </div>
    {panel && <aside className="meeting-sidepanel"><div className="panel-heading"><div className="meeting-tabs"><button className={tab === "chat" ? "active" : ""} onClick={() => setTab("chat")}>Chat</button><button className={tab === "people" ? "active" : ""} onClick={() => setTab("people")}>People ({people.length})</button><button className={tab === "settings" ? "active" : ""} onClick={() => setTab("settings")}>Devices</button></div><button className="meeting-panel-close" aria-label="Close meeting panel" onClick={() => setPanel("")}><Icon name="close"/></button></div>
      {tab === "chat" ? <><div className="meeting-chat">{messages.length ? messages.map(m => <article className="chat-message" key={m.id}><strong>{m.senderName} <AdminBadge user={{ isAdmin: m.senderIsAdmin }}/></strong><time>{new Date(m.sentAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time><p>{m.message}</p></article>) : <div className="meeting-empty">Messages sent here are visible to everyone in the room.</div>}<div ref={chatEnd}/></div><form className="meeting-chat-form" onSubmit={sendChat}><input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Send a message" maxLength={2000}/><button disabled={!draft.trim()}>Send</button></form></> : tab === "people" ? <div className="meeting-people">{people.map(p => <div className="meeting-person" key={p.userId}><Avatar user={p} className="avatar"/><span>{p.name} <AdminBadge user={p}/>{p.userId === user._id ? " (you)" : ""}{p.host ? " · Host" : ""}</span>{meeting?.hostId === user._id && p.userId !== user._id && <button title={`Remove ${p.name}`} onClick={() => socket.current?.emit("meeting:remove", { userId: p.userId })}>Remove</button>}</div>)}</div> : <div className="meeting-device-settings"><label>Microphone<select value={micDeviceId} onChange={event => void chooseMicrophone(event.target.value)} disabled={deviceBusy || !deviceList.audioinput.length}><option value="">Default microphone</option>{deviceList.audioinput.map((device, index) => <option value={device.deviceId} key={device.deviceId || index}>{device.label || `Microphone ${index + 1}`}</option>)}</select></label><label>Speaker<select value={speakerDeviceId} onChange={event => setSpeakerDeviceId(event.target.value)} disabled={!canChooseSpeaker || !deviceList.audiooutput.length}><option value="">Default speaker</option>{deviceList.audiooutput.map((device, index) => <option value={device.deviceId} key={device.deviceId || index}>{device.label || `Speaker ${index + 1}`}</option>)}</select></label>{!canChooseSpeaker && <small>This browser uses your phone’s default speaker and does not support speaker selection.</small>}<small>Camera switching is available when the device has front and rear cameras.</small></div>}
    </aside>}
    </section>
    <footer className="meeting-toolbar"><div className="meeting-clock">{new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</div><div className="meeting-actions"><button className={!mic ? "off" : ""} onClick={() => toggleTrack("audio")}><Icon name="mic"/>{mic ? "Mute" : "Unmute"}</button><button className={!camera ? "off" : ""} onClick={() => toggleTrack("video")}><Icon name="camera"/>{camera ? "Camera off" : "Camera on"}</button><button className="meeting-camera-flip" title={`Switch to ${facingMode === "user" ? "rear" : "front"} camera`} aria-label={`Switch to ${facingMode === "user" ? "rear" : "front"} camera`} disabled={deviceBusy || !camera || screen} onClick={() => void flipCamera()}><Icon name="flip"/>Flip</button><button className={screen ? "active meeting-mobile-hide" : "meeting-mobile-hide"} onClick={shareScreen}><Icon name="share"/>{screen ? "Stop share" : "Share screen"}</button><button className={panel && tab === "chat" ? "active" : ""} onClick={() => { setTab("chat"); setPanel(panel === "chat" ? "" : "chat"); }}><Icon name="board"/>Chat</button><button className={panel && tab === "people" ? "active" : ""} onClick={() => { setTab("people"); setPanel(panel === "people" ? "" : "people"); }}><Icon name="groups"/>People</button><button className={panel && tab === "settings" ? "active" : ""} onClick={() => { setTab("settings"); setPanel(panel === "settings" ? "" : "settings"); }}><Icon name="settings"/>Devices</button><button className="meeting-mobile-hide" onClick={copyLink}><Icon name="info"/>Details</button><button className="meeting-leave" onClick={leave}><Icon name="logout"/>{self.host ? "End meeting" : "Leave"}</button></div><div className="meeting-clock">{people.length} in room</div></footer>
  </main>;
}
