import React from "react";
import { AuthContext } from "../context/AuthContext.jsx";

export default function Profile() {
  const { user } = React.useContext(AuthContext);
  const initials = (user?.name || "U").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase();
  return <>
    <div className="page-header">
      <div><div className="eyebrow">Your account</div><h1>Profile</h1><p className="subtitle">View your UniHub account information.</p></div>
    </div>
    <section className="panel">
      <div className="profile-card">
        <div className="profile-large">{initials}</div>
        <div><h2 style={{margin:"0 0 4px"}}>{user?.name || "Student"}</h2><p className="subtitle">{user?.email}</p></div>
      </div>
      <div className="divider"/>
      <div className="grid" style={{gridTemplateColumns:"repeat(2,minmax(0,1fr))"}}>
        <div><small className="muted">University</small><p><strong>{user?.university || "Not provided"}</strong></p></div>
        <div><small className="muted">Course</small><p><strong>{user?.course || "Not provided"}</strong></p></div>
        <div><small className="muted">Account</small><p><strong>UniHub student</strong></p></div>
        <div><small className="muted">Email</small><p><strong>{user?.email || "—"}</strong></p></div>
      </div>
    </section>
  </>;
}