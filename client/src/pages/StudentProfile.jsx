import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/axios.js";
import Avatar from "../components/Avatar.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";

export default function StudentProfile() {
  const { studentId } = useParams();
  const [student, setStudent] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get(`/students/${studentId}`).then(response => { if (active) setStudent(response.data); }).catch(() => { if (active) setError("This student profile isn't available."); });
    return () => { active = false; };
  }, [studentId]);
  if (error) return <div className="empty"><p>{error}</p><Link className="btn" to="/students">Back to students</Link></div>;
  if (!student) return <div className="loading-card">Loading profile...</div>;
  const details = [["University", student.university], ["Course", student.course], ["Year of study", student.yearOfStudy]].filter(([, value]) => value);
  return <>
    <div className="page-header"><div><div className="eyebrow">Student profile</div><h1>About {student.name.split(" ")[0]}</h1><p className="subtitle">Profile information shared with the UniHub student community.</p></div><Link className="btn btn-ghost" to="/students">Back to students</Link></div>
    <section className="panel student-profile-panel"><div className="student-profile-heading"><Avatar user={student} className="avatar student-profile-avatar" imageClassName="student-avatar-image"/><div><h2>{student.name} <AdminBadge user={student}/></h2><p className="subtitle">{student.isAdmin ? "UniHub administrator" : "UniHub student"}</p></div></div><div className="student-profile-details">{details.length ? details.map(([label, value]) => <div className="student-detail" key={label}><span>{label}</span><strong>{value}</strong></div>) : <p className="muted">This student hasn't added their university or course yet.</p>}</div><Link className="btn" to={`/messages/${student._id}`}><Icon name="messages" size={17}/> Send a message</Link><p className="student-privacy-note">Email addresses and private account details aren't shown here.</p></section>
  </>;
}
