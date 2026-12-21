import { useCallback, useContext, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import "./Admin.css";

const sections = [["users", "Accounts"], ["groups", "Study groups"], ["events", "Events"], ["assignments", "Assignments"], ["posts", "Discussions"], ["resources", "Resources"]];
const itemTitle = (item, type) => type === "users" ? item.name : item.title || item.name || "Untitled";
const itemOwner = (item, type) => type === "users" ? item.email : item.owner?.name || item.author?.name || item.uploadedBy?.name || item.createdBy?.name || "";

export default function Admin() {
  const { user } = useContext(AuthContext);
  const [section, setSection] = useState("users");
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    try {
      const { data } = section === "users" ? await api.get("/admin/users") : await api.get(`/admin/content/${section}`);
      setItems(data);
      setError("");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not load administrator data."); }
  }, [section]);
  useEffect(() => { void load(); }, [load]);
  if (!user?.isAdmin) return <Navigate to="/" replace/>;

  const remove = async (item) => {
    const title = itemTitle(item, section);
    if (!window.confirm(`Permanently delete ${title}${section === "users" ? " and their personal UniHub data" : ""}?`)) return;
    setBusyId(item._id);
    try {
      if (section === "users") await api.delete(`/admin/users/${item._id}`);
      else await api.delete(`/admin/content/${section}/${item._id}`);
      setItems((current) => current.filter((entry) => entry._id !== item._id));
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not delete this item."); }
    finally { setBusyId(""); }
  };

  return <main className="admin-page">
    <div className="page-header heading"><div><div className="kicker">Site controls</div><h1>Administrator</h1><p className="subtitle">Manage accounts and moderate UniHub content.</p></div><span className="admin-role-badge"><Icon name="settings" size={16}/> Admin</span></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    <nav className="admin-tabs" aria-label="Administrator sections">{sections.map(([id, label]) => <button type="button" key={id} className={section === id ? "active" : ""} onClick={() => setSection(id)}>{label}</button>)}</nav>
    <section className="card admin-list"><div className="admin-list-head"><h2>{sections.find(([id]) => id === section)?.[1]}</h2><span>{items.length} shown</span></div>
      {items.length === 0 ? <p className="muted admin-empty">Nothing to manage here.</p> : items.map((item) => <article className="admin-row" key={item._id}>
        <div className="admin-item-copy"><strong>{itemTitle(item, section)}</strong><span>{itemOwner(item, section)}{section === "users" ? ` · ${item.role || "student"}` : ""}</span>{section === "groups" && <small>{item.subject}{item.meeting?.active ? " · meeting live" : ""}</small>}</div>
        {section === "users" && item.role === "admin" ? <span className="admin-protected">Protected admin</span> : <button type="button" className="icon-button admin-delete" disabled={busyId === item._id} aria-label={`Delete ${itemTitle(item, section)}`} title="Delete" onClick={() => remove(item)}><Icon name="trash" size={17}/></button>}
      </article>)}
    </section>
  </main>;
}
