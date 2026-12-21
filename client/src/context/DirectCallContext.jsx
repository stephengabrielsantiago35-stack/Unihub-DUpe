import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { AuthContext } from "./AuthContext.jsx";
import api from "../api/axios.js";
import Avatar from "../components/Avatar.jsx";
import Icon from "../components/Icon.jsx";

const DirectCallContext = createContext(null);
export const useDirectCall = () => useContext(DirectCallContext);

function waitForIceGathering(peer, timeoutMs = 9000) {
  if (peer.iceGatheringState === "complete") return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => { clearTimeout(timer); peer.removeEventListener("icegatheringstatechange", check); resolve(); };
    const check = () => { if (peer.iceGatheringState === "complete") finish(); };
    const timer = setTimeout(finish, timeoutMs);
    peer.addEventListener("icegatheringstatechange", check);
  });
}

function DirectCallOverlay({ self, incomingCall, call, notice, connected, acceptCall, declineCall, endCall, sendSignal, signals }) {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [connection, setConnection] = useState("Connecting media...");
  const [error, setError] = useState("");
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const peerRef = useRef(null);
  const seenSignals = useRef(new Set());
  const [peerReady, setPeerReady] = useState(false);
  const targetCall = call?.accepted ? call : null;

  useEffect(() => {
    if (!targetCall) return undefined;
    let active = true;
    let local;
    let peer;
    const setup = async () => {
      try {
        const { data } = await api.get("/meetings/ice");
        if (!active) return;
        try {
          local = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
        } catch {
          local = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          if (active) setError("Camera unavailable. Continuing with microphone audio.");
        }
        if (!active) { local.getTracks().forEach(track => track.stop()); return; }
        peer = new RTCPeerConnection({ iceServers: data.iceServers || [{ urls: "stun:stun.l.google.com:19302" }] });
        peerRef.current = peer;
        setPeerReady(true);
        setLocalStream(local);
        local.getTracks().forEach(track => peer.addTrack(track, local));
        peer.ontrack = event => {
          const stream = event.streams?.[0] || new MediaStream([event.track]);
          setRemoteStream(stream);
        };
        const update = () => setConnection(peer.connectionState === "connected" ? "Connected" : peer.connectionState === "failed" ? "Connection failed" : "Connecting media...");
        peer.onconnectionstatechange = update;
        if (targetCall.isCaller) {
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await waitForIceGathering(peer);
          if (active) sendSignal(targetCall.callId, peer.localDescription);
        }
      } catch (mediaError) {
        if (active) setError(mediaError.name === "NotAllowedError" ? "Allow camera and microphone access to start the call." : mediaError.message || "Couldn't start the call media.");
      }
    };
    setup();
    return () => {
      active = false;
      peer?.close();
      if (peerRef.current === peer) peerRef.current = null;
      setPeerReady(false);
      local?.getTracks().forEach(track => track.stop());
      setLocalStream(null);
      setRemoteStream(null);
      setError("");
      setConnection("Connecting media...");
    };
  }, [targetCall?.callId, targetCall?.accepted, targetCall?.isCaller, sendSignal]);

  useEffect(() => {
    if (localVideo.current) localVideo.current.srcObject = localStream;
  }, [localStream]);
  useEffect(() => {
    if (remoteVideo.current) remoteVideo.current.srcObject = remoteStream;
  }, [remoteStream]);

  const handleSignal = useCallback(async signal => {
    const peer = peerRef.current;
    if (!peer || signal?.type === "candidate") return;
    try {
      await peer.setRemoteDescription(signal);
      if (signal.type === "offer") {
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await waitForIceGathering(peer);
        sendSignal(targetCall.callId, peer.localDescription);
      }
    } catch (signalError) {
      setError(signalError.name === "InvalidStateError" ? "Call negotiation is out of sync. Hang up and try again." : "Couldn't connect call media. Try the call again.");
    }
  }, [targetCall?.callId, sendSignal]);

  useEffect(() => {
    if (!targetCall || !peerRef.current) return;
    const nextSignal = signals.find(item => item.callId === targetCall.callId && !seenSignals.current.has(item.id));
    if (!nextSignal) return;
    seenSignals.current.add(nextSignal.id);
    void handleSignal(nextSignal.signal);
  }, [signals, targetCall?.callId, handleSignal, localStream, peerReady]);

  const toggleMic = () => {
    const next = !muted;
    localStream?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    localStream?.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
  };

  if (incomingCall && !call) return <div className="direct-call-scrim"><section className="incoming-call-card" role="dialog" aria-modal="true" aria-label="Incoming video call"><Avatar user={incomingCall.caller} className="avatar incoming-call-avatar"/><div className="eyebrow">Incoming video call</div><h2>{incomingCall.caller.name}</h2><p>is calling you on UniHub</p><div className="incoming-call-actions"><button className="call-decline" onClick={declineCall}><Icon name="close"/> Decline</button><button className="call-accept" onClick={acceptCall}><Icon name="camera"/> Accept</button></div></section></div>;
  if (!call) return notice ? <div className="direct-call-toast" role="status">{notice}</div> : null;
  if (!call.accepted) return <div className="direct-call-scrim"><section className="incoming-call-card call-ringing" role="dialog" aria-modal="true" aria-label="Calling student"><Avatar user={call.peer} className="avatar incoming-call-avatar"/><div className="eyebrow">Calling</div><h2>{call.peer.name}</h2><p>{connected ? "Waiting for them to answer..." : "Reconnecting..."}</p><button className="call-decline" onClick={endCall}><Icon name="close"/> Cancel call</button></section></div>;
  return <div className="direct-call-room" role="dialog" aria-modal="true" aria-label={`Video call with ${call.peer.name}`}>
    <header className="direct-call-header"><div className="direct-call-title"><strong>{call.peer.name}</strong><span>{error || connection}</span></div><button className="direct-call-close" aria-label="End call" onClick={endCall}><Icon name="close"/></button></header>
    <div className="direct-call-stage"><video className="direct-call-remote-video" ref={remoteVideo} autoPlay playsInline/>{!remoteStream&&<div className="direct-call-placeholder"><Avatar user={call.peer} className="avatar direct-call-avatar"/><span>{connection}</span></div>}<div className="direct-call-self"><video ref={localVideo} autoPlay playsInline muted className={cameraOff ? "camera-disabled" : ""}/>{(!localStream?.getVideoTracks().length || cameraOff) && <Avatar user={self} className="avatar"/>}</div></div>
    <footer className="direct-call-controls"><button className={muted ? "call-control is-off" : "call-control"} onClick={toggleMic} aria-label={muted ? "Turn microphone on" : "Turn microphone off"}><Icon name="mic"/><span>{muted ? "Unmute" : "Mute"}</span></button><button className={cameraOff ? "call-control is-off" : "call-control"} onClick={toggleCamera} aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}><Icon name="camera"/><span>{cameraOff ? "Camera on" : "Camera off"}</span></button><button className="call-control call-end" onClick={endCall}><Icon name="close"/><span>End call</span></button></footer>
  </div>;
}

export function DirectCallProvider({ children }) {
  const { user } = useContext(AuthContext);
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [incomingCall, setIncomingCall] = useState(null);
  const [call, setCall] = useState(null);
  const [notice, setNotice] = useState("");
  const [signals, setSignals] = useState([]);
  const noticeTimer = useRef(null);
  const ringing = Boolean((incomingCall && !call) || (call && !call.accepted));
  useEffect(() => {
    if (!ringing) return undefined;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return undefined;
    const audio = new AudioContextClass();
    const activeOscillators = new Set();
    let interval;
    const play = () => {
      if (audio.state !== "running") return;
      const start = audio.currentTime;
      [[0, 740], [0.2, 587], [0.48, 740]].forEach(([offset, frequency]) => {
        const oscillator = audio.createOscillator();
        const volume = audio.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        volume.gain.setValueAtTime(0.0001, start + offset);
        volume.gain.exponentialRampToValueAtTime(0.075, start + offset + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.16);
        oscillator.connect(volume);
        volume.connect(audio.destination);
        oscillator.onended = () => { activeOscillators.delete(oscillator); oscillator.disconnect(); volume.disconnect(); };
        activeOscillators.add(oscillator);
        oscillator.start(start + offset);
        oscillator.stop(start + offset + 0.18);
      });
    };
    const unlockAndPlay = () => { void audio.resume().then(play).catch(() => {}); };
    unlockAndPlay();
    interval = window.setInterval(play, 2400);
    window.addEventListener("pointerdown", unlockAndPlay);
    window.addEventListener("keydown", unlockAndPlay);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pointerdown", unlockAndPlay);
      window.removeEventListener("keydown", unlockAndPlay);
      activeOscillators.forEach(oscillator => { try { oscillator.stop(); } catch {} });
      void audio.close().catch(() => {});
    };
  }, [ringing]);
  useEffect(() => {
    if (!user?._id) return undefined;
    const socketUrl = import.meta.env.VITE_SOCKET_URL || (api.defaults.baseURL.startsWith("http") ? api.defaults.baseURL.replace(/\/api\/?$/, "") : window.location.origin);
    const client = io(socketUrl, { auth: { token: localStorage.getItem("token") }, reconnection: true, reconnectionAttempts: 8 });
    socketRef.current = client;
    client.on("connect", () => setConnected(true));
    client.on("disconnect", () => { setConnected(false); setCall(null); setIncomingCall(null); });
    client.on("direct-call:incoming", data => setIncomingCall(data));
    client.on("direct-call:accepted", ({ callId, peer }) => setCall(current => current?.callId === callId ? { ...current, peer, accepted: true } : current));
    client.on("direct-call:signal", data => setSignals(current => [...current, { ...data, id: crypto.randomUUID() }]));
    const showResult = (message, callId) => {
      setCall(current => current?.callId === callId ? null : current);
      setIncomingCall(current => current?.callId === callId ? null : current);
      setNotice(message);
      clearTimeout(noticeTimer.current);
      noticeTimer.current = setTimeout(() => setNotice(""), 3500);
    };
    client.on("direct-call:declined", ({ callId }) => showResult("Your call was declined.", callId));
    client.on("direct-call:missed", ({ callId }) => showResult("No answer. You can try calling again.", callId));
    client.on("direct-call:ended", ({ callId }) => showResult("The call ended.", callId));
    client.on("connect_error", () => setConnected(false));
    return () => { clearTimeout(noticeTimer.current); client.disconnect(); socketRef.current = null; };
  }, [user?._id]);

  const startCall = useCallback((student) => {
    const client = socketRef.current;
    if (!client?.connected) { setNotice("Connecting to UniHub calls. Try again in a moment."); return; }
    if (call || incomingCall) { setNotice("Finish your current call first."); return; }
    client.emit("direct-call:invite", { to: student._id }, result => {
      if (result?.error) { setNotice(result.error); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(""), 3500); return; }
      setCall({ callId: result.callId, peer: student, isCaller: true, accepted: false });
    });
  }, [call, incomingCall]);

  const acceptCall = useCallback(() => {
    const client = socketRef.current;
    if (!client?.connected || !incomingCall) return;
    const requested = incomingCall;
    client.emit("direct-call:accept", { callId: requested.callId }, result => {
      if (result?.error) { setIncomingCall(null); setNotice(result.error); return; }
      setCall({ callId: requested.callId, peer: requested.caller, isCaller: false, accepted: true });
      setIncomingCall(null);
    });
  }, [incomingCall]);
  const declineCall = useCallback(() => { if (incomingCall) socketRef.current?.emit("direct-call:decline", { callId: incomingCall.callId }); setIncomingCall(null); }, [incomingCall]);
  const endCall = useCallback(() => { if (call) socketRef.current?.emit("direct-call:hangup", { callId: call.callId }); setCall(null); setSignals([]); }, [call]);
  const sendSignal = useCallback((callId, signal) => socketRef.current?.emit("direct-call:signal", { callId, signal }), []);
  const value = useMemo(() => ({ connected, incomingCall, call, startCall }), [connected, incomingCall, call, startCall]);
  return <DirectCallContext.Provider value={value}>{children}<DirectCallOverlay self={user} incomingCall={incomingCall} call={call} notice={notice} connected={connected} acceptCall={acceptCall} declineCall={declineCall} endCall={endCall} sendSignal={sendSignal} signals={signals}/></DirectCallContext.Provider>;
}
