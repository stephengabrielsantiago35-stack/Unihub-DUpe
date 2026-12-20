import React, { useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";

export default function Groups() {
  const { user } = useContext(AuthContext); const navigate = useNavigate(); const [params, setParams] = useSearchParams();
  const [groups, setGroups] = useState([]), [form, setForm] = useState({ name: "", subject: "", course: "", university: "", description: "" });
  const [q, setQ] = useState(params.get("q") || ""), [filter, setFilter] = useState("All groups"), [showForm, setShowForm] = useState(false), [sessionFor, setSessionFor] = useState(""), [session, setSession] = useState({ title: "", startsAt: "" }), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const load = () => api.get("/groups").then(r => setGroups(r.data)).catch(() => setError("Couldn't load study groups. Please refresh and try again."));
  useEffect(() => { load(); const refresh = setInterval(load, 10_000); return () => clearInterval(refresh); }, []); useEffect(() => setQ(params.get("q") || ""), [params]);
  const memberIds = g => (g.members || []).map(m => typeof m === "string" ? m : m._id), mine = g => memberIds(g).includes(user?._id);
  const owner = g => (typeof g.owner === "string" ? g.owner : g.owner?._id) === user?._id;
  const filtered = useMemo(() => { let list = groups.filter(g => `${g.name} ${g.subject} ${g.description} ${g.university} ${g.course || ""}`.toLowerCase().includes(q.toLowerCase())); if (filter === "My groups") list = list.filter(mine); if (filter === "Live now") list = list.filter(g => g.meeting?.active); return list; }, [groups, q, filter, user]);
  const create = async e => { e.preventDefault(); setBusy(true); setError(""); try { await api.post("/groups", form); setForm({ name: "", subject: "", course: "", university: "", description: "" }); setShowForm(false); setFilter("My groups"); await load(); } catch (e) { setError(e.response?.data?.message || "Could not create group."); } finally { setBusy(false); } };
  const toggle = async g => { setBusy(true); setError(""); try { await api.post(`/groups/${g._id}/${mine(g) ? "leave" : "join"}`); await load(); } catch (e) { setError(e.response?.data?.message || "Could not update membership."); } finally { setBusy(false); } };
  const startMeeting = async g => { setError(""); try { const { data } = await api.post(`/groups/${g._id}/meetings`); navigate(`/meetings/${data.meetingId}`); } catch (e) { setError(e.response?.data?.message || "Could not start the meeting."); } };
  const openMeeting = async g => { try { const { data } = await api.get(`/groups/meetings/${g.meeting.id}`); navigate(`/meetings/${data.meetingId}`); } catch (e) { setError(e.response?.data?.message || "This meeting is unavailable."); } };
  const endMeeting = async g => {
    if (!window.confirm(`End the active meeting for ${g.name}? Everyone will be disconnected.`)) return;
    setError(""); setBusy(true);
    try { await api.post(`/groups/meetings/${g.meeting.id}/end`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not end the meeting."); }
    finally { setBusy(false); }
  };
  const removeSession = async (group, session) => {
    if (!window.confirm(`Remove the planned session “${session.title}”?`)) return;
    setError(""); setBusy(true);
    try { await api.delete(`/groups/${group._id}/sessions/${session._id}`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not remove the planned session."); }
    finally { setBusy(false); }
  };
  const schedule = async e => {
    e.preventDefault(); setBusy(true); setError("");
    const startsAt = new Date(session.startsAt);
    if (!session.title.trim() || !session.startsAt || Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) {
      setError("Choose a title and a date and time in the future."); setBusy(false); return;
    }
    try {
      await api.post(`/groups/${sessionFor}/sessions`, { title: session.title.trim(), startsAt: startsAt.toISOString() });
      setSession({ title: "", startsAt: "" }); setSessionFor(""); await load();
    } catch (e) { setError(e.response?.data?.message || e.message || "Could not schedule session."); }
    finally { setBusy(false); }
  };
  const sessionMin = (() => { const value = new Date(Date.now() + 60_000); value.setMinutes(value.getMinutes() - value.getTimezoneOffset()); return value.toISOString().slice(0, 16); })();
  const visibleSessions = group => {
    const all = [...(group.sessions || [])].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
    const live = all.filter(item => item.status === "live");
    const upcoming = all.filter(item => item.status === "scheduled" && new Date(item.startsAt) > new Date()).slice(0, 2);
    const past = all.filter(item => ["completed", "missed"].includes(item.status) || (item.status === "scheduled" && new Date(item.startsAt) <= new Date())).slice(-1);
    return [...live, ...upcoming, ...past.filter(item => !live.includes(item) && !upcoming.includes(item))];
  };
  return <><div className="page-header"><div><div className="eyebrow">Find your study circle</div><h1>Study Groups</h1><p className="subtitle">Discover classmates, plan study sessions, and meet face to face.</p></div><button className="btn" onClick={() => setShowForm(v => !v)}>＋ Create group</button></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {showForm && <section className="card"><div className="panel-heading"><h2>Create a study group</h2><button className="icon-button" onClick={() => setShowForm(false)}>×</button></div><form onSubmit={create} className="form-grid"><label>Group name<input className="input" required maxLength="80" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Computer Science Study Circle"/></label><label>Subject<input className="input" required maxLength="80" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Mathematics"/></label><label>Course<input className="input" maxLength="80" value={form.course} onChange={e => setForm({ ...form, course: e.target.value })} placeholder="e.g. Year 2 Engineering"/></label><label>University<input className="input" maxLength="100" value={form.university} onChange={e => setForm({ ...form, university: e.target.value })} placeholder={user?.university || "Your university"}/></label><label className="span-all">Description<textarea className="input" rows="2" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What will your group focus on?"/></label><button className="btn" disabled={busy}>{busy ? "Creating…" : "Create group"}</button></form></section>}
    <section className="panel"><div className="group-toolbar"><input className="input search-inline" aria-label="Search groups" placeholder="⌕  Search subjects, courses, universities…" value={q} onChange={e => { setQ(e.target.value); setParams(e.target.value ? { q: e.target.value } : {}); }}/><div className="filter-row">{["All groups", "My groups", "Live now"].map(f => <button key={f} className={`filter-chip${filter === f ? " active" : ""}`} onClick={() => setFilter(f)}>{f}</button>)}</div></div></section>
    <div className="group-discovery-grid">{filtered.length === 0 ? <div className="empty"><div className="icon">♧</div><p>{filter === "My groups" ? "You haven't joined a group yet." : "No study groups found. Try another search or create one."}</p></div> : filtered.map(g => <article className="group-discovery-card" key={g._id}><div className="group-card-top"><span className="group-subject">{g.subject}</span><span className={`meeting-badge${g.meeting?.active ? " is-live" : ""}`}><i/>{g.meeting?.active ? "Live now" : "No meeting"}</span></div><h3>{g.name}</h3><p className="muted group-description">{g.description || "Connect with students and learn together."}</p><div className="group-meta"><span>♙ {g.members?.length || 0} members</span>{g.course && <span>{g.course}</span>}{g.university && <span>⌂ {g