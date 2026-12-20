import React from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/AuthContext.jsx";

const items = [
  ["/", "Dashboard", "⌂"],
  ["/groups", "Study Groups", "♧"],
  ["/events", "Events", "▣"],
  ["/assignments", "Assignments", "☑"],
  ["/board", "Discussion Board", "☷"],
  ["/resources", "Resources", "▤"],
  ["/profile", "Profile", "◉"],
];

export default function Layout() {
  const { user, logout } = React.useContext(AuthContext);
  const nav = useNavigate();
  const location = useLocation();
  const firstName = user?.name?.split(" ")[0] || "Student";
  const initials = (user?.name || "U").split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  return <div className="layout">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">✦</div><h2>UniHub</h2></div>
      <div className="nav-caption">Workspace</div>
      <nav>{items.map(([to, label, icon]) => <NavLink key={to} end={to === "/"} to={to} className={({isActive}) => "navlink" + (isActive ? " active" : "")}><span className="nav-icon">{icon}</span>{label}</NavLink>)}</nav>
      <div className="sidebar-bottom">
        <div className="sidebar-user"><div className="avatar">{initials}</div><div><strong>{user?.name || "UniHub Student"}</strong><small>{user?.course || "Student account"}</small></div></div>
        <button className="logout" onClick={() => { logout(); nav("/login"); }}>↪ &nbsp; Sign Out</button>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <label className="global-search"><input aria-label="Search UniHub" placeholder="Search UniHub..." onKeyDown={(e) => { if (e.key === "Enter") nav("/groups"); }} /></label>
        <div className="top-actions"><button className="icon-button" aria-label="Notifications" title="Notifications">♧<i className="notification-dot"/></button><div className="top-profile"><div className="avatar">{initials}</div><span>{firstName}</span></div></div>
      </header>
      <main className="content"><Outlet /></main>
    </div>
  </div>;
}
