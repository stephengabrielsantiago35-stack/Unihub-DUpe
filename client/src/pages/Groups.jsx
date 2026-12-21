import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";

const blankGroup = { name: "", subject: "", course: "", university: "", meetingDetails: "", description: "" };

export default function Groups() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState(blankGroup);
  const [editingId, setEditingId] = useState("");
  const [q, setQ] = useState(params.get("q") || "");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [filter, setFilter] = useState("All groups");
  const [showForm, setShowForm] = useState(false);
  const [sessionFor, setSessionFor] = useState("");
  const [session, setSession] = useState({ title: "", startsAt: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async signal => {
    try {
      const { data } = await api.get("/groups", { params: { q: q.trim(), subject: subjectFilter.trim(), course: courseFilter.trim() }, signal });
      setGroups(data); setError("");
    } catch (error) {
      if (error.code !== "ERR_CANCELED") setError(error.response?.data?.message || "Couldn't load study groups. Please refresh and try again.");
    }
  }, [q, subjectFilter, courseFilter]);
  useEffect(() => {
    const controller = new AbortController();
    const debounce = setTimeout(() => void load(controller.signal), 220);
    const refresh = setInterval(() => void load(controller.signal), 10_000);
    return () => { clearTimeout(debounce); clearInterval(refresh); controller.abort(); };
  }, [load]);
  useEffect(() => setQ(params.get("q") || ""), [params]);

  const memberIds = group => (group.members || []).map(member => typeof member === "string" ? member : member._id);
  const mine = group => memberIds(group).includes(user?._id);
  const owner = group => (typeof group.owner === "string" ? group.owner : group.owner?._id) === user?._id;
  const filtered = useMemo(() => {
    let list = groups;
    if (filter === "My groups") list = list.filter(mine);
    if (filter === "Live now") list = list.filter(group => group.meeting?.active);
    return list;
  }, [groups, filter, user?._id]);

  const create = async event => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (editingId) await api.put(`/groups/${editingId}`, form);
      else await api.post("/groups", form);
      setForm(blankGroup); setEditingId(""); setShowForm(false); setFilter("My groups"); await load();
    } catch (e) { setError(e.response?.data?.message || (editingId ? "Could not update group." : "Could not create group.")); }
    finally { setBusy(false); }
  };
  const editGroup = group => {
    setForm({ name: group.name || "", subject: group.subject || "", course: group.course || "", university: group.university || "", meetingDetails: group.meetingDetails || "", description: group.description || "" });
    setEditingId(group._id); setShowForm(true); setError("");
  };
  const removeGroup = async group => {
    if (!window.confirm(`Delete ${group.name}? This removes its members and planned sessions.`)) return;
    setBusy(true); setError("");
    try { await api.delete(`/groups/${group._id}`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not delete group."); }
    finally { setBusy(false); }
  };
  const toggle = async group => {
    setBusy(true); setError("");
    try { await api.post(`/groups/${group._id}/${mine(group) ? "leave" : "join"}`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not update membership."); }
    finally { setBusy(false); }
  };
  const startMeeting = async group => {
    setError("");
    try { const { data } = await api.post(`/groups/${group._id}/meetings`); navigate(`/meetings/${data.meetingId}`); }
    catch (e) { setError(e.response?.data?.message || "Could not start the meeting."); }
  };
  const openMeeting = async group => {
    try { const { data } = await api.get(`/groups/meetings/${group.meeting.id}`); navigate(`/meetings/${data.meetingId}`); }
    catch (e) { setError(e.response?.data?.message || "This meeting is unavailable."); }
  };
  const endMeeting = async group => {
    if (!window.confirm(`End the active meeting for ${group.name}? Everyone will be disconnected.`)) return;
    setError(""); setBusy(true);
    try { await api.post(`/groups/meetings/${group.meeting.id}/end`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not end the meeting."); }
    finally { setBusy(false); }
  };
  const removeSession = async (group, planned) => {
    if (!window.confirm(`Remove the planned session “${planned.title}”?`)) return;
    setError(""); setBusy(true);
    try { await api.delete(`/groups/${group._id}/sessions/${planned._id}`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not remove the planned session."); }
    finally { setBusy(false); }
  };
  const schedule = async event => {
    event.preventDefault(); setBusy(true); setError("");
    const startsAt = new Date(session.startsAt);
    if (!session.title.trim() || !session.startsAt || Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) {
      setError("Choose a title and a date and time in the future."); setBusy(false); return;
    }
    try {
      await api.post(`/groups/${sessionFor}/sessions`, { title: session.title.trim(), startsAt: startsAt.toISOString() });
      setSession({ title: "", startsAt: "" }); setSessionFor(""); await load();
    } catch (e) { setError(e.response?.data?.message || "Could not schedule session."); }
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

  return <>
    <div className="page-header groups-page-header"><div><div className="eyebrow">Find your study circle</div><h1>Study Groups</h1><p className="subtitle">Discover classmates, plan study sessions, and meet face to face.</p></div><button className="btn" onClick={() => { setEditingId(""); setForm(blankGroup); setShowForm(value => !value); }}><Icon name="plus"/> Create group</button></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {showForm && <section className="card"><div className="panel-heading"><h2>{editingId ? "Edit your study group" : "Create a study group"}</h2><button className="icon-button" aria-label="Close group form" onClick={() => { setShowForm(false); setEditingId(""); setForm(blankGroup); }}><Icon name="close"/></button></div><form onSubmit={create} className="form-grid">
      <label>Group name<input className="input" required maxLength="80" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Computer Science Study Circle"/></label>
      <label>Subject<input className="input" required maxLength="80" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Mathematics"/></label>
      <label>Course<input className="input" maxLength="80" value={form.course} onChange={e => setForm({ ...form, course: e.target.value })} placeholder="e.g. Year 2 Engineering"/></label>
      <label>Meeting details<input className="input" maxLength="200" value={form.meetingDetails} onChange={e => setForm({ ...form, meetingDetails: e.target.value })} placeholder="e.g. Thursdays at 4 PM in the library"/></label>
      <label>University<input className="input" maxLength="100" value={form.university} onChange={e => setForm({ ...form, university: e.target.value })} placeholder={user?.university || "Your university"}/></label>
      <label className="span-all">Description<textarea className="input" rows="2" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What will your group focus on?"/></label>
      <button className="btn" disabled={busy}>{busy ? "Saving…" : editingId ? "Save changes" : "Create group"}</button>
    </form></section>}
    <section className="panel"><div className="group-toolbar"><div className="search-field"><Icon name="search"/><input className="input search-inline" aria-label="Search groups" placeholder="Search groups, subjects, courses…" value={q} onChange={e => { setQ(e.target.value); setParams(e.target.value ? { q: e.target.value } : {}, { replace: true }); }}/></div><input className="input group-filter-input" aria-label="Filter by subject" placeholder="Filter subject" value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)}/><input className="input group-filter-input" aria-label="Filter by course" placeholder="Filter course" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}/><button className="group-clear-filter" disabled={!q && !subjectFilter && !courseFilter} onClick={() => { setQ(""); setSubjectFilter(""); setCourseFilter(""); setParams({}, { replace: true }); }}>Clear filters</button><div className="filter-row">{["All groups", "My groups", "Live now"].map(value => <button key={value} className={`filter-chip${filter === value ? " active" : ""}`} onClick={() => setFilter(value)}>{value}</button>)}</div></div></section>
    <div className="group-discovery-grid">{filtered.length === 0 ? <div className="empty"><div className="icon"><Icon name="groups" size={28}/></div><p>{filter === "My groups" ? "You haven't joined a group yet." : "No study groups found. Try another search or create one."}</p></div> : filtered.map(group => <article className="group-discovery-card" key={group._id}>
      <div className="group-card-top"><span className="group-subject">{group.subject}</span><span className={`meeting-badge${group.meeting?.active ? " is-live" : ""}`}><i/>{group.meeting?.active ? "Live now" : "No meeting"}</span></div>
      <h3>{group.name}</h3><p className="muted group-description">{group.description || "Connect with students and learn together."}</p>
      <div className="group-meta"><span><Icon name="groups" size={16}/> {group.members?.length || 0} members</span>{group.course && <span>{group.course}</span>}{group.university && <span><Icon name="location" size={16}/> {group.university}</span>}{group.owner?.name && <span>Organized by {group.owner.name} <AdminBadge user={group.owner}/></span>}</div>
      {group.meetingDetails && <p className="group-meeting-details"><strong>Meeting:</strong> {group.meetingDetails}</p>}
      <div className="group-members"><strong>Members</strong><p>{group.members?.map(member => member.name).filter(Boolean).join(", ") || "No members yet"}</p></div>
      {visibleSessions(group).map(planned => <div className={`group-session${planned.status === "live" ? " session-live" : ""}`} key={planned._id || planned.startsAt}>
        <span>{planned.status === "live" ? "Meeting is live" : planned.status === "completed" ? "Session completed" : planned.status === "missed" ? "Session missed" : new Date(planned.startsAt) <= new Date() ? "Starting shortly" : "Upcoming session"}</span>
        <strong>{planned.title}</strong><small>{new Date(planned.startsAt).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small>
        {owner(group) && (!planned.status || planned.status === "scheduled") && <button className="session-remove" disabled={busy} onClick={() => removeSession(group, planned)} aria-label={`Remove planned session ${planned.title}`}>Remove</button>}
      </div>)}
      {sessionFor === group._id && <form className="session-form" onSubmit={schedule}><input className="input" required maxLength="100" placeholder="Session title" value={session.title} onChange={e => setSession({ ...session, title: e.target.value })}/><input className="input" aria-label="Session date and time" type="datetime-local" required min={sessionMin} value={session.startsAt} onChange={e => setSession({ ...session, startsAt: e.target.value })}/><button className="btn btn-sm" disabled={busy}>{busy ? "Saving…" : "Save session"}</button><button type="button" className="group-text-action" onClick={() => setSessionFor("")}>Cancel</button></form>}
      <div className="group-card-actions">{group.meeting?.active && mine(group) ? <button className="btn btn-sm" onClick={() => openMeeting(group)}>Join meeting</button> : owner(group) ? <button className="btn btn-sm" onClick={() => startMeeting(group)}>Start meeting</button> : null}
        {group.meeting?.active && owner(group) && <button className="btn btn-sm btn-end-group-meeting" disabled={busy} onClick={() => endMeeting(group)}>End meeting</button>}
        {mine(group) && <button className="btn btn-sm btn-ghost" onClick={() => setSessionFor(sessionFor === group._id ? "" : group._id)}>Schedule session</button>}
        {!mine(group) ? <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => toggle(group)}>Join group</button> : <button className="group-text-action" disabled={busy || owner(group)} onClick={() => toggle(group)}>Leave group</button>}
        {owner(group) && <><button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => editGroup(group)}>Edit group</button><button className="btn btn-sm btn-danger" disabled={busy || group.meeting?.active} title={group.meeting?.active ? "End the active meeting before deleting this group" : "Delete group"} onClick={() => removeGroup(group)}>Delete group</button></>}
      </div>
    </article>)}</div>
  </>;
}
