import { useContext, useEffect, useState } from "react";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";
import "./DiscussionResources.css";

const emptyForm = { title: "", description: "", url: "", subject: "" };
const resourceUrl = (value) => /^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`;

export default function Resources() {
  const { user } = useContext(AuthContext);
  const [items, setItems] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [query, setQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (search = query, subject = subjectFilter) => {
    try {
      const { data } = await api.get("/resources", { params: { search, subject } });
      setItems(data.items || []);
      setTotalCount(data.totalCount || 0);
      setError("");
    } catch {
      setError("Could not load resources.");
    }
  };
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(query, subjectFilter); }, 200);
    return () => window.clearTimeout(timer);
  }, [query, subjectFilter]);

  const subjects = [...new Set(items.map((item) => (item.subject || "").trim()).filter(Boolean))].sort();
  const filtered = items;
  const resetForm = () => { setForm(emptyForm); setEditingId(null); setShowForm(false); };

  const saveResource = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = { ...form, title: form.title.trim(), subject: form.subject.trim(), description: form.description.trim(), url: resourceUrl(form.url) };
      if (editingId) await api.patch(`/resources/${editingId}`, payload);
      else await api.post("/resources", payload);
      resetForm();
      await load(query, subjectFilter);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not save this resource.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (resource) => {
    setEditingId(resource._id);
    setForm({ title: resource.title, description: resource.description || "", url: resource.url, subject: resource.subject || "" });
    setShowForm(true);
    setError("");
  };

  const removeResource = async (resource) => {
    if (!window.confirm(`Delete “${resource.title}”? This cannot be undone.`)) return;
    setError("");
    try {
      await api.delete(`/resources/${resource._id}`);
      if (editingId === resource._id) resetForm();
      await load(query, subjectFilter);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not delete this resource.");
    }
  };

  return <div className="board ethan-board ethan-board-resources">
    <div className="page-header heading"><div><div className="kicker">Share together</div><h1>Resources</h1><p className="subtitle">Share and discover academic materials.</p></div><button type="button" className="btn primary-button" onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}><Icon name="plus" size={16}/>{showForm ? "Close form" : "Share a resource"}</button></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {showForm && <section className="card form-card"><h3>{editingId ? "Edit resource" : "Share a resource"}</h3><form className="form-grid resources-form" onSubmit={saveResource}>
      <label>Resource title<input className="input" maxLength={180} required placeholder="e.g. JavaScript guide" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}/></label>
      <label>Subject<input className="input" maxLength={100} placeholder="e.g. Web Development" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}/></label>
      <label className="span-all">Resource link<input className="input" type="url" required placeholder="https://example.com/study-guide" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })}/></label>
      <label className="span-all">Description<textarea className="input" maxLength={2000} rows="3" placeholder="What will students find here?" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })}/></label>
      <div className="row span-all"><button className="btn" disabled={busy}>{busy ? "Saving..." : editingId ? "Save changes" : "Share resource"}</button><button className="btn btn-ghost" type="button" disabled={busy} onClick={resetForm}>Cancel</button></div>
    </form></section>}
    <section className="card filters discussion-filters" role="search" aria-label="Filter resources"><label className="discussion-search-label">Search resources<input className="input search-inline" aria-label="Search resources" placeholder="Search resources..." value={query} onChange={(event) => setQuery(event.target.value)}/></label><label>Subject<select className="input search-inline" aria-label="Filter by subject" value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="">All subjects</option>{subjects.map((subject) => <option key={subject}>{subject}</option>)}</select></label><span className="muted">{totalCount} {totalCount === 1 ? "resource" : "resources"}</span></section>
    <div className="grid">{filtered.length === 0 ? <div className="empty"><div className="icon"><Icon name="resources" size={28}/></div><p>No resources found. Share the first one with your classmates.</p></div> : filtered.map((resource) => <article key={resource._id} className="item resource-card">
      <div className="resource-card-header"><div className="resource-icon"><Icon name="book"/></div>{resource.uploadedBy?._id === user?._id && <div className="discussion-owner-actions actions"><button className="icon-button" type="button" aria-label={`Edit ${resource.title}`} title="Edit resource" onClick={() => startEdit(resource)}><Icon name="edit" size={17}/></button><button className="icon-button discussion-delete" type="button" aria-label={`Delete ${resource.title}`} title="Delete resource" onClick={() => removeResource(resource)}><Icon name="trash" size={17}/></button></div>}</div>
      <span className="group-subject">{resource.subject || "Learning resource"}</span><h3>{resource.title}</h3><p className="muted2 resource-description">{resource.description || "No description provided."}</p><div className="resource-footer"><span className="muted">Shared by {resource.uploadedBy?.name || "a student"} <AdminBadge user={resource.uploadedBy}/></span><a className="btn btn-sm btn-ghost" href={resource.url} target="_blank" rel="noopener noreferrer">Open resource <Icon name="arrow" size={15}/></a></div>
    </article>)}</div>
  </div>;
}
