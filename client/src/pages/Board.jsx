import { useContext, useEffect, useState } from "react";
import api from "../api/axios.js";
import { AuthContext } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";
import Icon from "../components/Icon.jsx";
import AdminBadge from "../components/AdminBadge.jsx";
import "./DiscussionResources.css";

const emptyForm = { title: "", body: "", tags: "", category: "General" };
const categories = ["General", "Announcements", "Help"];

export default function Board() {
  const { user } = useContext(AuthContext);
  const [posts, setPosts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [reply, setReply] = useState({});
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (search = query, category = categoryFilter) => {
    try {
      const { data } = await api.get("/posts", { params: { search, category } });
      setPosts(data.items || []);
      setTotalCount(data.totalCount || 0);
      setError("");
    } catch {
      setError("Could not load discussions.");
    }
  };
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(query, categoryFilter); }, 200);
    return () => window.clearTimeout(timer);
  }, [query, categoryFilter]);

  const availableCategories = [...new Set([...categories, ...posts.map((post) => post.category || "General")])].sort();
  const filtered = posts;

  const resetForm = () => { setForm(emptyForm); setEditingId(null); setShowForm(false); };
  const savePost = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = { title: form.title.trim(), body: form.body.trim(), tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean), category: form.category };
    try {
      if (editingId) await api.patch(`/posts/${editingId}`, payload);
      else await api.post("/posts", payload);
      resetForm();
      await load(query, categoryFilter);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not save your post.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (post) => {
    setEditingId(post._id);
    setForm({ title: post.title, body: post.body, tags: (post.tags || []).join(", "), category: post.category || "General" });
    setShowForm(true);
    setError("");
  };

  const removePost = async (post) => {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    setError("");
    try {
      await api.delete(`/posts/${post._id}`);
      if (editingId === post._id) resetForm();
      await load(query, categoryFilter);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not delete your post.");
    }
  };

  const replyTo = async (event, postId) => {
    event.preventDefault();
    const body = (reply[postId] || "").trim();
    if (!body) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/posts/${postId}/reply`, { body });
      setReply((current) => ({ ...current, [postId]: "" }));
      await load(query, categoryFilter);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not send your reply.");
    } finally {
      setBusy(false);
    }
  };

  const like = async (postId) => {
    try {
      await api.post(`/posts/${postId}/like`);
      await load(query, categoryFilter);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not update the like.");
    }
  };

  return <div className="board ethan-board ethan-board-discussion">
    <div className="page-header heading"><div><div className="kicker">Learn together</div><h1>Discussion Board</h1><p className="subtitle">Share ideas, ask questions and discuss topics with your community.</p></div><button type="button" className="btn primary-button" onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}><Icon name="plus" size={16}/>{showForm ? "Close form" : "New post"}</button></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {showForm && <section className="card form-card"><h3>{editingId ? "Edit post" : "New post"}</h3><form className="form-grid" onSubmit={savePost}>
      <label>Post title<input className="input" maxLength={180} required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="What would you like to discuss?"/></label>
      <label>Category<select className="input" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label className="span-all">Description<textarea className="input" rows="4" maxLength={5000} required value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} placeholder="Add details or ask a question..."/></label>
      <label className="span-all">Tags<input className="input" value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} placeholder="Comma-separated, optional"/></label>
      <div className="row span-all"><button className="btn" disabled={busy}>{busy ? "Saving..." : editingId ? "Save changes" : "Publish post"}</button><button className="btn btn-ghost" type="button" disabled={busy} onClick={resetForm}>Cancel</button></div>
    </form></section>}
    <section className="card filters discussion-filters" role="search" aria-label="Filter discussions"><label className="discussion-search-label">Search posts<input className="input search-inline" aria-label="Search discussions" placeholder="Search discussions..." value={query} onChange={(event) => setQuery(event.target.value)}/></label><label>Category<select className="input search-inline" aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">All categories</option>{availableCategories.map((category) => <option key={category}>{category}</option>)}</select></label><span className="muted">{totalCount} {totalCount === 1 ? "post" : "posts"}</span></section>
    {filtered.length === 0 ? <div className="empty"><div className="icon"><Icon name="board" size={28}/></div><p>No discussions found.</p></div> : filtered.map((post) => {
      const isAuthor = post.author?._id === user?._id;
      const isLiked = (post.likes || []).some((item) => (typeof item === "string" ? item : item._id) === user?._id);
      return <article className="card post-card" key={post._id}>
        <div className="discussion-post-top"><div className="post-author author"><Avatar user={post.author}/><div><strong>{post.author?.name || "UniHub student"} <AdminBadge user={post.author}/></strong><small><time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleString()}</time></small></div></div>{isAuthor && <div className="discussion-owner-actions actions"><button className="icon-button" type="button" aria-label={`Edit ${post.title}`} title="Edit post" onClick={() => startEdit(post)}><Icon name="edit" size={17}/></button><button className="icon-button discussion-delete" type="button" aria-label={`Delete ${post.title}`} title="Delete post" onClick={() => removePost(post)}><Icon name="trash" size={17}/></button></div>}</div>
        <span className="badge discussion-category">{post.category || "General"}</span><h3>{post.title}</h3><p className="discussion-body">{post.body}</p>{post.tags?.length > 0 && <div className="tag-row">{post.tags.map((tag) => <span className="badge" key={tag}>#{tag}</span>)}</div>}
        <div className="post-actions"><button className={`post-action${isLiked ? " liked" : ""}`} type="button" onClick={() => like(post._id)}><Icon name="heart" size={16}/> {post.likes?.length || 0} likes</button><span><Icon name="reply" size={16}/> {post.replyCount ?? 0} replies</span></div>
        {post.replies?.map((item, index) => <div className="reply-item" key={item._id || `${post._id}-${index}`}><strong>{item.author?.name || "Student"} <AdminBadge user={item.author}/></strong><span>{item.body}</span></div>)}
        <form className="row reply-form" onSubmit={(event) => replyTo(event, post._id)}><input className="input" aria-label={`Reply to ${post.title}`} maxLength={2000} placeholder="Write a reply..." value={reply[post._id] || ""} onChange={(event) => setReply({ ...reply, [post._id]: event.target.value })}/><button className="btn btn-sm" disabled={busy || !reply[post._id]?.trim()}>Reply</button></form>
      </article>;
    })}
  </div>;
}
