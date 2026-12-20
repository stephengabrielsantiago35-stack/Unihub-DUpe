import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";

export default function Dashboard() {
  const { user } = React.useContext(AuthContext);
  const [data, setData] = useState({groups:[],events:[],assignments:[]});
  useEffect(() => {
    Promise.all([api.get("/groups"),api.get("/events"),api.get("/assignments")])
      .then(([g,e,a]) => setData({groups:g.data,events:e.data,assignments:a.data}))
      .catch(() => {});
  }, []);
  const pending = data.assignments.filter(a => a.status !== "done");
  const firstName = user?.name?.split(" ")[0] || "there";
  const today = new Date();
  const greeting = today.getHours() < 12 ? "Good morning" : today.getHours() < 18 ? "Good afternoon" : "Good evening";
  const stats = [
    ["Study Groups",data.groups.length,"♧","#e8f2ff","#1769e8","+ Explore groups"],
    ["Events",data.events.length,"▣","#f1eaff","#8954c8","Discover events"],
    ["Assignments",data.assignments.length,"✓","#e5f8ef","#20a477","Stay on track"],
    ["Pending",pending.length,"⌛","#fff0e5","#e58a38","Due soon"],
  ];
  const deadlines = [...data.assignments].filter(a=>a.status!=="done").sort((a,b)=>new Date(a.dueDate)-new Date(b.dueDate)).slice(0,4);
  return <>
    <div className="page-header"><div><div className="eyebrow">Your campus at a glance</div><h1>{greeting}, {firstName}! 👋</h1><p className="subtitle">Here's what's happening in your university community today.</p></div></div>
    <div className="stats-grid">{stats.map(([label,value,icon,bg,color,note])=><div className="stat-card" key={label}><div className="stat-top"><span className="stat-label">{label}</span><span className="stat-icon" style={{background:bg,color}}>{icon}</span></div><div className="stat-value">{value}</div><div className="stat-note neutral">{note}</div></div>)}</div>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-heading"><h2>▣ &nbsp; Upcoming Deadlines</h2><Link className="text-link" to="/assignments">View all →</Link></div>
        {deadlines.length===0 ? <div className="empty"><div className="icon">📭</div><p>No upcoming deadlines. You're all caught up!</p></div> : deadlines.map((a,i)=><div className="deadline" key={a._id}><span className="deadline-bar" style={{background:["#1769e8","#a15bc5","#27a77b","#e69a3d"][i%4]}}/><div className="deadline-main"><strong>{a.title}</strong><small>{a.module || "Assignment"} · Due {a.dueDate ? new Date(a.dueDate).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}) : "Date not set"}</small></div><span className="badge">{a.status==="in-progress"?"In progress":"Assignment"}</span></div>)}
      </section>
      <div><section className="promo"><h2>Study smarter with UniHub</h2><p>Find your people, share resources and keep every deadline in sight.</p><Link className="btn" to="/groups">Explore features →</Link></section>
      <section className="panel"><div className="panel-heading"><h2>Upcoming Events</h2><Link className="text-link" to="/events">View all →</Link></div>
        {data.events.slice(0,2).length===0 ? <p className="muted">No events have been added yet.</p> : data.events.slice(0,2).map(ev=><div className="deadline" key={ev._id}><span className="stat-icon" style={{background:"#f1eaff",color:"#8954c8"}}>▣</span><div className="deadline-main"><strong>{ev.title}</strong><small>{new Date(ev.date).toLocaleDateString()} · {ev.location}</small></div></div>)}
      </section></div>
    </div>
  </>;
}
