import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Avatar from "../components/Avatar.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";

export default function Students() {
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api.get("/students", { params: { q: query.trim() } })
        .then(response => { if (active) { setStudents(response.data); setError(""); } })
        .catch(() => { if (active) setError("Couldn't load students. Please try again."); })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  return <>
    <div className="page-header"><div><div className="eyebrow">Your UniHub community</div><h1>Students</h1><p className="subtitle">Find classmates, view their profiles, and start a private conversation.</p></div></div>
    <section className="panel student-search-panel"><label className="search-field"><Icon name="search"/><input className="input" aria-label="Search students" placeholder="Search by name, university, or course" value={query} onChange={event => setQuery(event.target.value)} /></label><span className="muted">{students.length} {students.length === 1 ? "student" : "students"}</span></section>
    {error && <p className="error-text" role="alert">{error}</p>}
    {loading ? <div className="loading-card">Finding students...</div> : students.length ? <div className="student-grid">{students.map(student => <article className="student-card" key={student._id}>
      <div className="student-card-main"><Avatar user={student} className="avatar student-avatar" imageClassName="student-avatar-image"/><div className="student-card-copy"><h2>{student.name} <AdminBadge user={student}/></h2><p>{[student.course, student.university].filter(Boolean).join(" · ") || "UniHub student"}</p>{student.yearOfStudy && <small>{student.yearOfStudy}</small>}</div></div>
      <div className="student-card-actions"><Link className="btn btn-ghost" to={`/students/${student._id}`}>View profile</Link><Link className="btn" to={`/messages/${student._id}`}><Icon name="messages" size={16}/> Message</Link></div>
    </article>)}</div> : <div className="empty"><div className="icon"><Icon name="students" size={28}/></div><p>{query ? "No students matched that search." : "No other students have joined yet."}</p></div>}
  </>;
}
