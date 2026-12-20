import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";

function VideoTile({ person, stream, self, muted, sharing }) {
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
  return <article className={`meeting-tile${speaking ? " speaking" : ""}${sharing ? " screen-tile" : ""}`}><video ref={video} autoPlay playsInline muted={self || muted} className={person.cameraOff ? "hidden-video" : ""}/>{(!stream || person.cameraOff) && <div className={`meeting-avatar${speaking ? " speaking" : ""}`}><Avatar user={person} className="avatar meeting-face"/></div>}{playbackBlocked && <button className="enable-audio" onClick={() => { const player = video.current; if (player) { player.muted = false; player.play().then(() => setPlaybackBlocked(false)).catch(() => {}); } }}>Enable audio</button>}<div className="tile-name">{person.name}{person.host ? " · Host" : ""}{self ? " (you)" : ""}</div>{person.muted && <span className="tile-status">Mic off</span>}</article>;
}

export default function Meeting() {
  const { meetingId } = useParams(); const { user } = useContext(AuthContext); const navigate = useNavigate();
  const [meeting, setMeeting] = useState(null), [people, setPeople] = useState([]), [remoteStreams, setRemoteStreams] = useState({});
  const [mic, setMic] = useState(true), [camera, setCamera] = useState(true), [panel, setPanel] = useState(""), [tab, setTab] = useState("chat");
  const [messages, setMessages] = useState([]), [draft, setDraft] = useState(""), [error, setError] = useState(""), [connected, setConnected] = useState(false), [screen, setScreen] = useState(false);
  const socket = useRef(null), localStream = useRef(null), peers = useRef(new Map()), screenStream = useRef(null), chatEnd = useRef(null);
  const iceServers = useRef([{ urls: "stun:stun.l.google.com:19302" }]);

  const sendSignal = useCallback((to, signal) => socket.current?.emit("webrtc:signal", { to, signal }), []);
  const createPeer = useCallback((remoteId) => {
    if (peers.current.has(remoteId)) return peers.current.get(remoteId);
    const pc = new RTCPeerConnection({ iceServers: iceServers.current });
    const localTracks = localStream.current?.getTracks() || [];
    for (const track of localTracks) pc.addTrack(track, localStream.current);
    for (const kind of ["audio", "video"]) if (!localTracks.some(track => track.kind === kind)) pc.addTransceiver(kind, { direction: "recvonly" });
    pc.onicecandidate = event => { if (event.candidate) sendSignal(remoteId, { candidate: event.candidate }); };
    pc.ontrack = event => setRemoteStreams(current => ({ ...current, [remoteId]: event.streams[0] }));
    pc.onconnectionstatechange = () => { if (["failed", "disconnected"].includes(pc.connectionState)) pc.restartIce(); };
    peers.current.set(remoteId, pc); return pc;
  }, [sendSignal]);
  const offer = useCallback(async remoteId => { const pc = createPeer(remoteId); const desc = await pc.createOffer(); await pc.setLocalDescription(desc); sendSignal(remoteId, { description: pc.localDescription }); }, [createPeer, sendSignal]);

  useEffect(() => {
    let alive = true;
    api.get(`/groups/meetings/${meetingId}`).then(({ data }) => { if (alive) setMeeting(data); }).catch(e => { if (alive) setError(e.response?.data?.message || "Unable to load meeting."); });
    return () => { alive = false; };
  }, [meetingId]);

  useEffect(() => {
    if (!meeting) return;
    let active = true;
    const start = async () => {
      try { const { data } = await api.get("/meetings/ice"); if (data.iceServers?.length) iceServers.current = data.iceServers; } catch { /* public STUN remains available */ }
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
      const socketUrl = import.meta.env.VITE_SOCKET_URL || (api.defaults.baseURL.startsWith("http") ? api.defaults.baseURL.replace(/\\/api\\/?$/, "") : window.location.origin);\n      const client = io(socketUrl, { auth: { token: localStorage.getItem("token") }, reconnection: true, reconnectionAttempts: 8 }); socket.current = client;
      client.on("connect", () => { client.emit("meeting:join", { meetingId }, response => { if (response.error) { setError(response.error); return; } setPeople([response.self, ...response.participants]); setConnected(true); client.emit("participant:media", { audio: !!localStream.current?.getAudioTracks().length, video: !!localStream.current?.getVideoTracks().length }); }); });
      client.on("connect_error", e => setError(e.message || "Meeting connection failed."));
      client.on("participant-joined", p => { setPeople(old => old.some(x => x.userId === p.userId) ? old : [...old, p]); if (p.userId !== user._id) offer(p.userId); });
      client.on("participants", list => setPeople(old => { const self = old.find(x => x.userId === user._id); return self ? [self, ...list.filter(p => p.userId !== user._id)] : list; }));
      client.on("participant:media", state => setPeople(old => old.map(person => person.userId === state.userId ? { ...person, muted: state.muted, cameraOff: state.cameraOff } : person)));
      client.on("participant-left", ({ userId }) => { peers.current.get(userId)?.close(); peers.current.delete(userId); setPeople(old => old.filter(p => p.userId !== userId)); setRemoteStreams(old => { const next = { ...old }; delete next[userId]; return next; }); });
      client.on("webrtc:signal", async ({ from, signal }) => { try { const pc = createPeer(from); if (signal.description) { await pc.setRemoteDescription(signal.description); if (signal.descriptio