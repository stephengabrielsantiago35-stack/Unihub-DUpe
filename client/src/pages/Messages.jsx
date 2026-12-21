import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";
import { useDirectCall } from "../context/DirectCallContext.jsx";

export default function Messages() {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const { user } = React.useContext(AuthContext);
  const { connected: callConnected, startCall } = useDirectCall();
  const [conversations, setConversations] = useState([]);
  const [student, setStudent] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const bottom = useRef(null);

  const loadConversations = useCallback(() => api.get("/messages").then(response => setConversations(response.data)).catch(() => setError("Couldn't load conversations.")), []);
  const loadMessages = useCallback(async () => {
    if (!studentId) { setStudent(null); setMessages([]); return; }
    try {
      const response = await api.get(`/messages/${studentId}`);
      setStudent(response.data.student);
      setMessages(response.data.messages);
      setError("");
      loadConversations();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Couldn't load this conversation.");
    }
  }, [studentId, loadConversations]);

  useEffect(() => { loadConversations(); }, [loadConversations]);
  useEffect(() => {
    loadMessages();
    if (!studentId) return undefined;
    const interval = setInterval(loadMessages, 3000);
    return () => clearInterval(interval);
  }, [studentId, loadMessages]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, studentId]);

  const send = async event => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await api.post(`/messages/${studentId}`, { body });
      setMessages(current => [...current, response.data]);
      setDraft("");
      loadConversations();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Couldn't send the message.");
    } finally { setSending(false); }
  };

  return <>
    <div className="page-header"><div><div className="eyebrow">Private conversations</div><h1>Messages</h1><p className="subtitle">Message other students directly. New messages appear automatically.</p></div><div className="messages-header-actions">{studentId&&student&&<button className="btn" onClick={()=>startCall(student)} disabled={!callConnected}><Icon name="camera" size={17}/>{callConnected?"Video call":"Connecting..."}</button>}<Link className="btn btn-ghost" to="/students"><Icon name="students" size={16}/> Find students</Link></div></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    <section className="messages-layout">
      <aside className={`conversation-list${studentId ? " conversation-list-mobile-hidden" : ""}`}><div className="panel-heading"><h2>Conversations</h2></div>{conversations.length ? conversations.map(item => <Link className={`conversation-link${item.student._id === studentId ? " active" : ""}`} to={`/messages/${item.student._id}`} key={item.student._id}><Avatar user={item.student}/><span className="conversation-copy"><strong>{item.student.name} <AdminBadge user={item.student}/></strong><small>{item.lastMessage?.body || "Start a conversation"}</small></span>{item.unreadCount > 0 && <i className="unread-badge">{item.unreadCount}</i>}</Link>) : <p className="conversation-empty">Your conversations will appear here. Visit Students to start one.</p>}</aside>
      <div className={`message-thread${studentId ? " message-thread-mobile-active" : ""}`}>
        {studentId && student ? <><header className="message-thread-header"><button className="icon-button message-back" onClick={() => navigate("/messages")} aria-label="Back to conversations"><Icon name="arrow"/></button><Link to={`/students/${student._id}`}><Avatar user={student}/></Link><div><strong>{student.name} <AdminBadge user={student}/></strong><small>{[student.course, student.university].filter(Boolean).join(" · ") || (student.isAdmin ? "UniHub administrator" : "UniHub student")}</small></div></header><div className="message-history">{messages.length ? messages.map(message => { const own = (typeof message.sender === "string" ? message.sender : message.sender?._id) === user?._id; return <div className={`direct-message${own ? " own" : ""}`} key={message._id}><p>{message.body}</p><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></div>; }) : <div className="message-start"><Avatar user={student} className="avatar student-profile-avatar"/><strong>Say hello to {student.name.split(" ")[0]}</strong><span>Your messages are private between you and this student.</span></div>}<div ref={bottom}/></div><form className="direct-message-form" onSubmit={send}><textarea className="input" aria-label="Write a message" maxLength={2000} rows={2} placeholder={`Message ${student.name.split(" ")[0]}...`} value={draft} onChange={event => setDraft(event.target.value)}/><button className="btn" disabled={!draft.trim() || sending}>{sending ? "Sending..." : "Send"}<Icon name="arrow" size={16}/></button></form></> : <div className="message-placeholder"><div className="icon"><Icon name="messages" size={28}/></div><h2>Choose a conversation</h2><p>Select a student or find someone new to message.</p><Link className="btn" to="/students">Browse students</Link></div>}
      </div>
    </section>
  </>;
}
