import React,{useEffect,useState}from"react";
import api from"../api/axios.js";
import{AuthContext}from"../context/AuthContext.jsx";
import Avatar from"../components/Avatar.jsx";
export default function Board(){
 const{user}=React.useContext(AuthContext);
 const[posts,setPosts]=useState([]),[form,setForm]=useState({title:"",body:"",tags:""}),[reply,setReply]=useState({}),[q,setQ]=useState(""),[showForm,setShowForm]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const load=()=>api.get("/posts").then(r=>{setPosts(r.data);setError("")}).catch(()=>setError("Couldn't load discussions."));
 useEffect(()=>{load()},[]);
 const filtered=posts.filter(p=>(p.title+p.body+(p.tags||[]).join(" ")).toLowerCase().includes(q.toLowerCase()));
 const create=async e=>{e.preventDefault();setBusy(true);setError("");try{await api.post("/posts",{title:form.title,body:form.body,tags:form.tags.split(",").map(t=>t.trim()).filter(Boolean)});setForm({title:"",body:"",tags:""});setShowForm(false);await load()}catch(x){setError(x.response?.data?.message||"Could not publish your post.")}finally{setBusy(false)}};
 const replyTo=async id=>{if(!reply[id]?.trim())return;setBusy(true);try{await api.post(`/posts/${id}/reply`,{body:reply[id]});setReply({...reply,[id]:""});await load()}catch(x){setError(x.response?.data?.message||"Could not send reply.")}finally{setBusy(false)}};
 const like=async id=>{try{await api.post(`/posts/${id}/like`);await load()}catch(x){setError(x.response?.data?.message||"Could not update like.")}};
 return <><div className="page-header"><div><div className="eyebrow">Learn together</div><h1>Discussion Board</h1><p className="subtitle">Share ideas, ask questions and discuss topics with your community.</p></div><button className="btn" onClick={()=>setShowForm(v=>!v)}>＋ New Post</button></div>
 {error&&<p className="error-text" role="alert">{error}</p>}
 {showForm&&<section className="card"><h3>Start a discussion</h3><form onSubmit={create}><input className="input" required placeholder="Post title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/><textarea className="input" required rows="3" placeholder="What's on your mind?" value={form.body} onChange={e=>setForm({...form,body:e.target.value})}/><input className="input" placeholder="Tags (comma separated)" value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})}/><button className="btn" disabled={busy}>{busy?"Publishing...":"Publish post"}</button></form></section>}
 <section className="panel"><input className="input search-inline" placeholder="Search discussions..." value={q} onChange={e=>setQ(e.target.value)}/></section>
 {filtered.length===0?<div className="empty"><div className="icon">💬</div><p>No discussions yet. Be the first to start one.</p></div>:filtered.map(p=>{const liked=(p.likes||[]).some(x=>(typeof x==="string"?x:x._id)===user?._id);return <article className="post-card" key={p._id}><div className="post-author"><Avatar user={p.author}/><div><strong>{p.author?.name||"UniHub student"}</strong><small>{new Date(p.createdAt).toLocaleString()}</small></div></div><h3>{p.title}</h3><p>{p.body}</p>{p.tags?.length>0&&<div className="tag-row">{p.tags.map(t=><span className="badge" key={t}>#{t}</span>)}</div>}<div className="post-actions"><button className={"post-action"+(liked?" liked":"")} onClick={()=>like(p._id)}>♡ &nbsp;{p.likes?.length||0} Likes</button><span>▢ &nbsp;{p.replies?.length||0} replies</span></div>{p.replies?.map((r,i)=><div className="reply-item" key={i}><strong>{r.author?.name||"Student"} </strong><span>{r.body}</span></div>)}<form className="row reply-form" onSubmit={e=>{e.preventDefault();replyTo(p._id)}}><input className="input" placeholder="Write a reply..." value={reply[p._id]||""} onChange={e=>setReply({...reply,[p._id]:e.target.value})}/><button className="btn btn-sm" disabled={busy}>Reply</button></form></article>})}
 </>;
}
