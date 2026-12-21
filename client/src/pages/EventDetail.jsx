import React, { useContext, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios.js";
import Avatar from "../components/Avatar.jsx";
import AdminBadge from "../components/AdminBadge.jsx";
import { AuthContext } from "../context/AuthContext.jsx";

export default function EventDetail() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const [event, setEvent] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api.get(`/events/${eventId}`).then(({ data }) => { if (active) setEvent(data); }).catch(requestError => { if (active) setError(requestError.response?.data?.message || "Could not load this event."); });
    return () => { active = false; };
  }, [eventId]);
  const isAttending = (event?.attendees || []).some(person => person._id === user?._id);
  const register = async () => {
    setBusy(true); setError("");
    try { await api.post(`/events/${eventId}/rsvp`); const { data } = await api.get(`/events/${eventId}`); setEvent(data); }
    catch (requestError) { setError(requestError.response?.data?.message || "Could not update registration."); }
    finally { setBusy(false); }
  };
  if (error && !event) return <section className="panel event-detail-error"><p className="error-text">{error}</p><button className="btn btn-ghost" onClick={() => navigate("/events")}>Back to events</button></section>;
  if (!event) return <div className="empty">Loading event…</div>;
  const past = new Date(event.date) <= new Date();
  return <>
    <div className="page-header"><div><div className="eyebrow">University event</div><h1>{event.title}</h1><p className="subtitle">Organised by {event.createdBy?.name || "UniHub student"} <AdminBadge user={event.createdBy}/></p></div><button className="btn btn-ghost" onClick={() => navigate("/events")}>Back to events</button></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="event-detail-layout"><article className="panel event-detail-card"><span className="event-category-tag">{event.category || "Other"}</span><p className="event-detail-line"><strong>Date and time</strong>{new Date(event.date).toLocaleString([], { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</p><p className="event-detail-line"><strong>Location</strong>{event.location || "Location to be announced"}</p><div className="event-detail-description"><h2>About this event</h2><p>{event.description || "No description provided."}</p></div><button className={`btn${isAttending ? " btn-ghost" : ""}`} disabled={busy || past} onClick={() => void register()}>{past ? "Registration closed" : isAttending ? "Cancel registration" : "Register for event"}</button></article>
      <aside className="panel event-attendees"><h2>{event.attendees?.length || 0} registered</h2>{event.attendees?.length ? <div className="event-attendee-list">{event.attendees.map(person => <div className="event-attendee" key={person._id}><Avatar user={person} className="avatar"/><span>{person.name}{person._id === user?._id ? " (you)" : ""}</span></div>)}</div> : <p className="muted">No one has registered yet.</p>}</aside>
    </div>
  </>;
}
