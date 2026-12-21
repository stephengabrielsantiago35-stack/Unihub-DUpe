import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";

const categories = ["Academic", "Career", "Social", "Sports", "Workshop", "Other"];
const blankEvent = { title: "", description: "", date: "", location: "", category: "Academic" };
const dayKey = value => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const localDateTime = value => {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function Events() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(blankEvent);
  const [editingId, setEditingId] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [period, setPeriod] = useState("upcoming");
  const [selectedDate, setSelectedDate] = useState("");
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async signal => {
    setLoading(true);
    try {
      const { data } = await api.get("/events", { params: { q: q.trim(), category, period }, signal });
      setEvents(data); setError("");
    } catch (requestError) {
      if (requestError.code !== "ERR_CANCELED") setError(requestError.response?.data?.message || "Could not load events.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [q, category, period]);

  useEffect(() => {
    const controller = new AbortController();
    const debounce = setTimeout(() => void load(controller.signal), 180);
    return () => { clearTimeout(debounce); controller.abort(); };
  }, [load]);

  const visibleEvents = useMemo(() => selectedDate ? events.filter(event => dayKey(event.date) === selectedDate) : events, [events, selectedDate]);
  const eventDays = useMemo(() => {
    const counts = new Map();
    events.forEach(event => {
      const key = dayKey(event.date);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [events]);
  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
  }, [month]);

  const attending = event => (event.attendees || []).some(person => (typeof person === "string" ? person : person._id) === user?._id);
  const organizer = event => (typeof event.createdBy === "string" ? event.createdBy : event.createdBy?._id) === user?._id;
  const closeForm = () => { setForm(blankEvent); setEditingId(""); setShowForm(false); };

  const submit = async submitEvent => {
    submitEvent.preventDefault(); setBusy(true); setError("");
    try {
      const payload = { ...form, date: new Date(form.date).toISOString() };
      if (editingId) await api.put(`/events/${editingId}`, payload);
      else await api.post("/events", payload);
      closeForm(); await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || (editingId ? "Could not update the event." : "Could not create the event."));
    } finally { setBusy(false); }
  };
  const edit = event => {
    setForm({ title: event.title || "", description: event.description || "", date: localDateTime(event.date), location: event.location || "", category: event.category || "Other" });
    setEditingId(event._id); setShowForm(true); setError("");
  };
  const remove = async event => {
    if (!window.confirm(`Delete “${event.title}”? Student registrations will be removed too.`)) return;
    setBusy(true); setError("");
    try { await api.delete(`/events/${event._id}`); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || "Could not delete the event."); }
    finally { setBusy(false); }
  };
  const rsvp = async event => {
    setBusy(true); setError("");
    try { await api.post(`/events/${event._id}/rsvp`); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || "Could not update registration."); }
    finally { setBusy(false); }
  };
  const selectDay = date => {
    setSelectedDate(current => current === dayKey(date) ? "" : dayKey(date));
    setPeriod("all");
  };
  const minDateTime = editingId ? undefined : localDateTime(Date.now());

  return <>
    <div className="page-header events-page-header">
      <div><div className="eyebrow">What’s happening on campus</div><h1>University Events</h1><p className="subtitle">Browse campus events, register, and keep track of what’s coming up.</p></div>
      <button className="btn" onClick={() => { if (showForm) closeForm(); else { setForm(blankEvent); setEditingId(""); setShowForm(true); } }}><Icon name="plus"/> Add event</button>
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {showForm && <section className="card event-form-card"><div className="panel-heading"><h2>{editingId ? "Edit event" : "Create an event"}</h2><button className="icon-button" aria-label="Close event form" onClick={closeForm}><Icon name="close"/></button></div>
      <form className="form-grid event-form" onSubmit={submit}>
        <label>Event title<input className="input" required maxLength="120" value={form.title} onChange={event => setForm({ ...form, title: event.target.value })}/></label>
        <label>Date and time<input className="input" required type="datetime-local" min={minDateTime} value={form.date} onChange={event => setForm({ ...form, date: event.target.value })}/></label>
        <label>Category<select className="input" value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Location<input className="input" maxLength="200" value={form.location} onChange={event => setForm({ ...form, location: event.target.value })} placeholder="Room, building, or online"/></label>
        <label className="span-all">Description<textarea className="input" rows="3" maxLength="2000" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })}/></label>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : editingId ? "Save changes" : "Publish event"}</button>
        <button className="btn btn-ghost" type="button" onClick={closeForm}>Cancel</button>
      </form>
    </section>}

    <div className="events-toolbar panel">
      <input className="input" aria-label="Search events" placeholder="Search title, location, or description" value={q} onChange={event => setQ(event.target.value)}/>
      <select className="input" aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select>
      <select className="input" aria-label="Filter by date" value={period} onChange={event => { setPeriod(event.target.value); setSelectedDate(""); }}><option value="upcoming">Upcoming events</option><option value="all">All dates</option><option value="past">Past events</option></select>
      {selectedDate && <button className="event-clear-date" onClick={() => setSelectedDate("")}>Clear date · {new Date(`${selectedDate}T12:00:00`).toLocaleDateString()}</button>}
    </div>

    <div className="events-layout">
      <section className="panel events-calendar-panel" aria-label="Events calendar">
        <div className="events-calendar-heading"><button aria-label="Previous month" onClick={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1))}>‹</button><h2>{month.toLocaleDateString([], { month: "long", year: "numeric" })}</h2><button aria-label="Next month" onClick={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1))}>›</button></div>
        <div className="events-calendar-grid calendar-weekdays">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <span key={day}>{day}</span>)}</div>
        <div className="events-calendar-grid">{calendarDays.map(date => {
          const key = dayKey(date); const count = eventDays.get(key) || 0; const outside = date.getMonth() !== month.getMonth();
          return <button key={key} className={`calendar-day${outside ? " outside-month" : ""}${selectedDate === key ? " selected" : ""}${count ? " has-events" : ""}`} onClick={() => selectDay(date)} aria-label={`${date.toLocaleDateString()}, ${count} events`} aria-pressed={selectedDate === key}><span>{date.getDate()}</span>{count > 0 && <i>{count}</i>}</button>;
        })}</div>
        <p className="calendar-hint">Select a date to filter the events list.</p>
      </section>

      <section className="panel event-list-panel"><div className="panel-heading"><h2>{selectedDate ? `Events on ${new Date(`${selectedDate}T12:00:00`).toLocaleDateString()}` : period === "past" ? "Past events" : period === "all" ? "All events" : "Upcoming events"}</h2><span className="muted">{loading ? "Loading…" : `${visibleEvents.length} ${visibleEvents.length === 1 ? "event" : "events"}`}</span></div>
        {loading ? <div className="empty">Loading events…</div> : visibleEvents.length === 0 ? <div className="empty"><div className="icon"><Icon name="calendar" size={28}/></div><p>No events match these filters.</p></div> : <div className="event-list">{visibleEvents.map((event, index) => <article className="event-row" key={event._id}>
          <div className={`event-art event-art-${index % 3}`}>{event.category || "EVENT"}</div>
          <div className="event-info"><div className="event-card-heading"><span className="event-category-tag">{event.category || "Other"}</span><small>{event.attendees?.length || 0} registered</small></div><h3>{event.title}</h3><p><Icon name="clock" size={16}/> &nbsp;{new Date(event.date).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p><p><Icon name="location" size={16}/> &nbsp;{event.location || "Location to be announced"}</p><p className="event-description">{event.description || "No description provided."}</p><small className="muted">Organised by {event.createdBy?.name || "UniHub student"} <AdminBadge user={event.createdBy}/></small></div>
          <div className="event-actions"><button className="btn btn-sm btn-ghost" onClick={() => navigate(`/events/${event._id}`)}>Details</button>{organizer(event) && <><button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => edit(event)}>Edit</button><button className="btn btn-sm btn-danger" disabled={busy} onClick={() => remove(event)}>Delete</button></>}{!organizer(event) && <button className={`btn btn-sm${attending(event) ? " btn-ghost" : ""}`} disabled={busy || new Date(event.date) <= new Date()} onClick={() => rsvp(event)}>{attending(event) ? "Cancel registration" : "Register"}</button>}</div>
        </article>)}</div>}
      </section>
    </div>
  </>;
}
