import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";

function VideoTile({ person, stream, self, muted, sharing, connectionState }) {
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
  return <article className={`meeting-tile${speaking ? " speaking" : ""}${sharing ? " screen-tile" : ""}`}><video ref={video} autoPlay playsInline muted={self || muted} className={person.cameraOff ? "hidden-video" : ""}/>{(!stream || person.cameraOff) && <div className={`meeting-avatar${speaking ? " speaking" : ""}`}><Avatar user={person} className="avatar meeting-face"/></div>}{playbackBlocked && <button className="enable-audio" onClick={() => { const player = video.current; if (player) { player.muted = false; player.play().then(() => setPlaybackBlocked(false)).catch(() => {}); } }}>Enable audio</button>}<div className="tile-name">{person.name}{person.host ? " · Host" : ""}{self ? " (you)" : ""}</div>{person.muted && <span className="tile-status">Mic off</span>}{!self && connectionState && !mediaConnected && <span className="tile-status">Media {connectionState}</span>}</article>;
}

export default function Meeting() {
  const { meetingId } = useParams(); const { user } = useContext(AuthContext); const navigate = useNavigate();
  const [meeting, setMeeting] = useState(null), [people, setPeople] = useState([]), [remoteStreams, setRemoteStreams] = useState({}), [peerStates, setPeerStates] = useState({});
  const [mic, setMic] = useState(true), [camera, setCamera] = useState(true), [panel, setPanel] = useState(""), [tab, setTab] = useState("chat");
  const [messages, setMessages] = useState([]), [draft, setDraft] = useState(""), [error, setError] = useState(""), [connected, setConnected] = useState(false), [screen, setScreen] = useState(false);
  const socket = useRef(null), localStream = useRef(null), peers = useRef(new Map()), pendingIce = useRef(new Map()), signalQueues = useRef(new Map()), screenStream = useRef(null), chatEnd = useRef(null);
  const iceServers = useRef([{ urls: "stun:stun.l.google.com:19302" }]);

  const sendSignal = useCallback((to, signal) => socket.current?.emit("webrtc:signal", { meetingId, to, signal }), [meetingId]);
  const createPeer = useCallback((remoteId) => {
    if (peers.current.has(remoteId)) return peers.current.get(remoteId);
    // Let ICE choose among direct and TURN routes. A temporary TURN outage
    // should not prevent a usable direct route from connecting.
    const pc = new RTCPeerConnection({ iceServers: iceServers.current, iceTransportPolicy: "all" });
    const localTracks = localStream.current?.getTracks() || [];
    for (const track of localTracks) pc.addTrack(track, localStream.current);
    for (const kind of ["audio", "video"]) if (!localTracks.some(track => track.kind === kind)) pc.addTransceiver(kind, { direction: "recvonly" });
    pc._localDescriptionSignalled = false;
    pc._pendingLocalCandidates = [];
    pc.onicecandidate = event => {
      if (!event.candidate) return;
      if (!pc._localDescriptionSignalled) { pc._pendingLocalCandidates.push(event.candidate); return; }
      sendSignal(remoteId, { candidate: event.candidate });
    };
    pc.ontrack = event => setRemoteStreams(current => {
      const incoming = event.streams?.[0];
      if (incoming) return { ...current, [remoteId]: incoming };
      const stream = current[remoteId] || new MediaStream();
      if (!stream.getTracks().some(track => track.id === event.track.id)) stream.addTrack(event.track);
      return { ...current, [remoteId]: stream };
    });
    const updatePeerState = () => {
      setPeerStates(current => ({ ...current, [remoteId]: `${pc.connectionState} · ICE ${pc.iceConnectionState}` }));
      socket.current?.emit("meeting:rtc-state", { remoteId, iceState: pc.iceConnectionState, connectionState: pc.connectionState });
    };
    pc.onconnectionstatechange = updatePeerState;
    pc.oniceconnectionstatechange = () => {
      updatePeerState();
      if (pc.iceConnectionState !== "failed" || user._id.localeCompare(remoteId) >= 0 || pc._restartInProgress) return;
      pc._restartInProgress = true;
      void (async () => {
        try {
          if (pc.signalingState !== "stable") return;
          pc.restartIce();
          const description = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(description);
          sendSignal(remoteId, { description: pc.localDescription });
        } catch (error) {
          console.error("ICE restart failed", { name: error?.name, message: error?.message });
        } finally { pc._restartInProgress = false; }
      })();
    };
    pc.onicecandidateerror = event => {
      console.warn("Meeting ICE server error", { url: event.url, code: event.errorCode, text: event.errorText });
      let host = "unknown";
      try { host = new URL(event.url).hostname || host; } catch {}
      socket.current?.emit("meeting:ice-error", { host, code: event.errorCode });
    };
    updatePeerState();
    peers.current.set(remoteId, pc); return pc;
  }, [sendSignal, user._id]);
  const sendLocalDescription = useCallback(async (pc, remoteId, type) => {
    const description = type === "answer" ? await pc.createAnswer() : await pc.createOffer();
    await pc.setLocalDescription(description);
    sendSignal(remoteId, { description: pc.localDescription });
    pc._localDescriptionSignalled = true;
    for (const candidate of pc._pendingLocalCandidates.splice(0)) sendSignal(remoteId, { candidate });
  }, [sendSignal]);
  const offer = useCallback(async remoteId => {
    // A stable user ID ordering gives exactly one side responsibility for offers.
    if (user._id.localeCompare(remoteId) >= 0) return;
    const pc = createPeer(remoteId);
    if (pc.signalingState !== "stable" || pc._offerSent) return;
    pc._offerSent = true;
    try { await sendLocalDescription(pc, remoteId, "offer"); }
    catch (error) { pc._offerSent = false; throw error; }
  }, [createPeer, sendLocalDescription, user._id]);

  useEffect(() => {
    let alive = true;
    api.get(`/groups/meetings/${meetingId}`).then(({ data }) => { if (alive) setMeeting(data); }).catch(e => { if (alive) setError(e.response?.data?.message || "Unable to load meeting."); });
    return () => { alive = false; };
  }, [meetingId]);

  useEffect(() => {
    if (!meeting) return;
    let active = true;
    const start = async () => {
      try { const { data } = await api.get("/meetings/ice"); if (data.iceServers?.length) iceServers.current = data.iceServers; if (!data.turnAvailable) setError("TURN relay is unavailable; some networks may not pass camera or microphone media."); } catch { /* public STUN remains available */ }
      const devices = navigator.mediaDevices;
      const [audioResult, videoResult] = devices ? await Promise.allSettled([
        devices.getUserMedia({ audio: true, video: false }),
        devices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 } } }),
      ]) : [];
      const audioTracks = audioResult?.status === "fulfilled" ? audioResult.value.getAudioTracks() : [];
      const videoTracks = videoResult?.status === "fulfilled" ? videoResult.value.getVideoTracks() : [];
      localStream.current = new MediaStream([...audioTracks, ...videoTracks]);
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
      client.on("connect", () => { client.emit("meeting:join", { meetingId }, response => { if (response.error) { setError(response.error); return; } setPeople([response.self, ...response.participants]); setConnected(true); client.emit("participant:media", { audio: !!localStream.current?.getAudioTracks().length, video: !!localStream.current?.getVideoTracks().length }); for (const participant of response.participants) offer(participant.userId).catch(error => console.error("Meeting offer failed:", error)); }); });
      client.on("connect_error", e => setError(e.message || "Meeting connection failed."));
      client.on("participant-joined", p => { setPeople(old => old.some(x => x.userId === p.userId) ? old : [...old, p]); if (p.userId !== user._id) offer(p.userId); });
      client.on("participants", list => setPeople(old => { const self = old.find(x => x.userId === user._id); return self ? [self, ...list.filter(p => p.userId !== user._id)] : list; }));
      client.on("participant:media", state => setPeople(old => old.map(person => person.userId === state.userId ? { ...person, muted: state.muted, cameraOff: state.cameraOff } : person)));
      client.on("participant-left", ({ userId }) => { peers.current.get(userId)?.close(); peers.current.delete(userId); setPeerStates(old => { const next = { ...old }; delete next[userId]; return next; }); setPeople(old => old.filter(p => p.userId !== userId)); setRemoteStreams(old => { const next = { ...old }; delete next[userId]; return next; }); });
      client.on("webrtc:signal", ({ from, to, signal }) => {
        if (to !== user._id || from === user._id) return;
        const previous = signalQueues.current.get(from) || Promise.resolve();
        const processing = previous.catch(() => {}).then(async () => { try {
          const pc = createPeer(from);
          if (signal.description) {
            const descriptionKey = `${signal.description.type}:${signal.description.sdp}`;
            if (pc._lastRemoteDescription === descriptionKey) return;
            if (signal.description.type === "answer" && pc.signalingState !== "have-local-offer") {
              console.warn("Ignored a late duplicate meeting answer.");
              return;
            }
            if (signal.description.type === "offer" && pc.signalingState === "have-local-offer") {
              // Only the higher ordered participant is polite during an offer collision.
              if (user._id.localeCompare(from) < 0) return;
              await pc.setLocalDescription({ type: "rollback" });
            }
            if (signal.description.type === "offer" && pc.signalingState !== "stable") return;
            await pc.setRemoteDescription(signal.description);
            pc._lastRemoteDescription = descriptionKey;
            const candidates = pendingIce.current.get(from) || [];
            pendingIce.current.delete(from);
            for (const candidate of candidates) {
              try { await pc.addIceCandidate(candidate); }
              catch (error) { console.warn("A queued ICE candidate was ignored.", error?.name, error?.message); }
            }
            if (signal.description.type === "offer") await sendLocalDescription(pc, from, "answer");
          } else if (signal.candidate) {
            if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate);
            else pendingIce.current.set(from, [...(pendingIce.current.get(from) || []), signal.candidate]);
          }
        } catch (error) {
          console.error("Meeting signal processing failed", { name: error?.name, message: error?.message, signalType: signal?.description?.type || (signal?.candidate ? "candidate" : "unknown") });
          if (signal?.description) setError(`Media negotiation failed (${error?.name || "WebRTC error"}). Leave and rejoin the meeting.`);
          else console.warn("A stale ICE candidate was ignored.", error);
        } });
        signalQueues.current.set(from, processing);
        processing.finally(() => { if (signalQueues.current.get(from) === processing) signalQueues.current.delete(from); });
      });
      client.on("meeting:chat", message => setMessages(old => [...old, message]));
      client.on("meeting:removed", () => { setError("The host removed you from this meeting."); setTimeout(() => navigate("/groups"), 1600); });
      client.on("meeting-ended", () => { setError("The host ended this meeting."); setTimeout(() => navigate("/groups"), 1800); });
    };
    start();
    return () => { active = false; socket.current?.emit("meeting:leave"); socket.current?.disconnect(); peers.current.forEach(pc => pc.close()); peers.current.clear(); localStream.current?.getTracks().forEach(t => t.stop()); screenStream.current?.getTracks().forEach(t => t.stop()); };
  }, [meeting, meetingId, createPeer, offer, sendSignal, navigate, user._id]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  const toggleTrack = (kind) => { const next = kind === "audio" ? !mic : !camera; (localStream.current?.getTracks() || []).filter(t => t.kind === kind).forEach(t => { t.enabled = next; }); kind === "audio" ? setMic(next) : setCamera(next); socket.current?.emit("participant:media", { audio: kind === "audio" ? next : mic, video: kind === "video" ? next : camera }); };
  const shareScreen = async () => { try { if (screen) { screenStream.current?.getTracks().forEach(t => t.stop()); return; } const stream = await navigator.mediaDevices.getDisplayMedia({ video: true }); screenStream.current = stream; const track = stream.getVideoTracks()[0]; peers.current.forEach(pc => { const sender = pc.getSenders().find(s => s.track?.kind === "video"); if (sender) sender.replaceTrack(track); }); setScreen(true); track.onended = () => { peers.current.forEach(pc => { const sender = pc.getSenders().find(s => s.track?.kind === "video"); if (sender) sender.replaceTrack(localStream.current?.getVideoTracks()[0] || null); }); setScreen(false); }; } catch (e) { if (e.name !== "NotAllowedError") setError("Screen sharing could not start."); } };
  const leave = async () => { socket.current?.emit("meeting:leave"); if (meeting?.hostId === user._id) { await api.post(`/groups/meetings/${meetingId}/end`).catch(() => {}); } navigate("/groups"); };
  const sendChat = e => { e.preventDefault(); if (draft.trim()) { socket.current?.emit("meeting:chat", { message: draft.trim() }); setDraft(""); } };
  const copyLink = () => navigator.clipboard?.writeText(window.location.href).then(() => setError("Meeting link copied to clipboard.")).catch(() => setError("Copy this link from your browser address bar."));

  if (!meeting && !error) return <div className="meeting-loading">Connecting to your meeting…</div>;
  const self = { userId: user._id, name: user.name, avatarUrl: user.avatarUrl, cameraOff: !camera, muted: !mic, host: meeting?.hostId === user._id };
  return <main className="meeting-page"><header className="meeting-header"><a className="meeting-brand" href="/groups">UniHub</a><div><strong>{meeting?.groupName || "Study room"}</strong><small>{connected ? "Live meeting" : "Connecting…"}</small></div><button className="meeting-info-btn" onClick={copyLink}>Meeting details · Copy link</button></header>
    {error && <div className="meeting-alert" role="alert"><span>{error}</span><button onClick={() => setError("")}>×</button></div>}
    <section className={`meeting-stage${panel ? " with-panel" : ""}`}><div className={`meeting-grid count-${Math.max(1, Math.min(people.length, 8))}`}>
      <VideoTile person={self} stream={screen ? screenStream.current : localStream.current} self muted sharing={screen}/>
      {people.filter(p => p.userId !== user._id).map(person => <VideoTile key={person.userId} person={person} stream={remoteStreams[person.userId]} muted={false} connectionState={peerStates[person.userId]}/>)}
      {people.length === 1 && <div className="meeting-wait"><span className="live-dot"/>You’re in the room. Share the meeting link to invite your group.</div>}
    </div>
    {panel && <aside className="meeting-sidepanel"><div className="panel-heading"><div className="meeting-tabs"><button className={tab === "chat" ? "active" : ""} onClick={() => setTab("chat")}>Chat</button><button className={tab === "people" ? "active" : ""} onClick={() => setTab("people")}>People ({people.length})</button></div><button className="meeting-panel-close" onClick={() => setPanel("")}>×</button></div>
      {tab === "chat" ? <><div className="meeting-chat">{messages.length ? messages.map(m => <article className="chat-message" key={m.id}><strong>{m.senderName}</strong><time>{new Date(m.sentAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time><p>{m.message}</p></article>) : <div className="meeting-empty">Messages sent here are visible to everyone in the room.</div>}<div ref={chatEnd}/></div><form className="meeting-chat-form" onSubmit={sendChat}><input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Send a message" maxLength={2000}/><button disabled={!draft.trim()}>Send</button></form></> : <div className="meeting-people">{people.map(p => <div className="meeting-person" key={p.userId}><Avatar user={p} className="avatar"/><span>{p.name}{p.userId === user._id ? " (you)" : ""}{p.host ? " · Host" : ""}</span>{meeting?.hostId === user._id && p.userId !== user._id && <button title={`Remove ${p.name}`} onClick={() => socket.current?.emit("meeting:remove", { userId: p.userId })}>Remove</button>}</div>)}</div>}
    </aside>}
    </section>
    <footer className="meeting-toolbar"><div className="meeting-clock">{new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</div><div className="meeting-actions"><button className={!mic ? "off" : ""} onClick={() => toggleTrack("audio")}><b>{mic ? "⌕" : "×"}</b>{mic ? "Mute" : "Unmute"}</button><button className={!camera ? "off" : ""} onClick={() => toggleTrack("video")}><b>{camera ? "▣" : "×"}</b>{camera ? "Camera off" : "Camera on"}</button><button className={screen ? "active" : ""} onClick={shareScreen}><b>▤</b>{screen ? "Stop share" : "Share screen"}</button><button className={panel && tab === "chat" ? "active" : ""} onClick={() => { setTab("chat"); setPanel(panel === "chat" ? "" : "chat"); }}><b>▱</b>Chat</button><button className={panel && tab === "people" ? "active" : ""} onClick={() => { setTab("people"); setPanel(panel === "people" ? "" : "people"); }}><b>♙</b>People</button><button onClick={copyLink}><b>ⓘ</b>Details</button><button className="meeting-leave" onClick={leave}><b>↗</b>{self.host ? "End meeting" : "Leave"}</button></div><div className="meeting-clock">{people.length} in room</div></footer>
  </main>;
}
