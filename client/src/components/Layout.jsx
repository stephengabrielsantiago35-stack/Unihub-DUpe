import React,{useEffect,useState}from"react";
import{NavLink,Outlet,useLocation,useNavigate}from"react-router-dom";
import{AuthContext}from"../context/AuthContext.jsx";
import api from"../api/axios.js";
import Avatar from"./Avatar.jsx";
import Icon from"./Icon.jsx";
const items=[["/","Dashboard","dashboard"],["/groups","Study Groups","groups"],["/events","Events","calendar"],["/assignments","Assignments","assignments"],["/board","Discussion Board","board"],["/resources","Resources","resources"],["/profile","Profile","profile"],["/students","Students","students"],["/messages","Messages","messages"]];
export default function Layout(){
 const{user,logout}=React.useContext(AuthContext),nav=useNavigate(),location=useLocation();
 const[query,setQuery]=useState(""),[notices,setNotices]=useState([]),[messageConversations,setMessageConversations]=useState([]),[showNotices,setShowNotices]=useState(false);
 const[dark,setDark]=useState(()=>localStorage.getItem("unihub-theme")==="dark");
 const firstName=user?.name?.split(" ")[0]||"Student";
 useEffect(()=>{document.documentElement.dataset.theme=dark?"dark":"light";localStorage.setItem("unihub-theme",dark?"dark":"light")},[dark]);
 useEffect(()=>{let alive=true;Promise.all([api.get("/assignments"),api.get("/events")]).then(([a,e])=>{if(!alive)return;const now=new Date();const tasks=a.data.filter(x=>x.status!=="done"&&x.dueDate).map(x=>({title:x.title,detail:"Assignment due "+new Date(x.dueDate).toLocaleDateString(),date:new Date(x.dueDate),kind:"assignment"}));const events=e.data.filter(x=>new Date(x.date)>=now).slice(0,5).map(x=>({title:x.title,detail:"Event \u00B7 "+new Date(x.date).toLocaleString(),date:new Date(x.date),kind:"event"}));setNotices([...tasks,...events].sort((x,y)=>x.date-y.date).slice(0,8))}).catch(()=>{});return()=>{alive=false}},[]);
 useEffect(()=>{let alive=true;const refresh=()=>api.get("/messages").then(response=>{if(alive)setMessageConversations(response.data)}).catch(()=>{});refresh();const timer=setInterval(refresh,15000);return()=>{alive=false;clearInterval(timer)}},[location.pathname]);
 const activeStudentId=location.pathname.match(/^\/messages\/([^/]+)/)?.[1]||"";
 const unreadConversations=messageConversations.filter(conversation=>conversation.unreadCount>0&&conversation.student._id!==activeStudentId);
 const unreadMessageCount=unreadConversations.reduce((total,conversation)=>total+conversation.unreadCount,0);
 const search=e=>{e.preventDefault();nav("/groups?q="+encodeURIComponent(query.trim()))};
 return <div className="layout">
  <aside className="sidebar">
   <div className="brand"><div className="brand-identity"><div className="brand-mark"><Icon name="groups"/></div><h2>UniHub</h2></div><div className="mobile-account-actions"><button className="mobile-profile-button" onClick={()=>nav("/profile")} aria-label="Open profile"><Avatar user={user}/><span>Profile</span></button><button className="mobile-logout" onClick={()=>{logout();nav("/login")}} aria-label="Sign out"><Icon name="logout"/> <span>Sign out</span></button></div></div>
   <div className="nav-caption">Workspace</div>
   <nav>{items.map(([to,label,icon])=><NavLink key={to} end={to==="/"} to={to} className={({isActive})=>"navlink"+(isActive?" active":"")}><span className="nav-icon"><Icon name={icon}/></span>{label}{to==="/messages"&&unreadMessageCount>0&&<span className="nav-unread-badge" aria-label={`${unreadMessageCount} unread messages`}>{unreadMessageCount>99?"99+":unreadMessageCount}</span>}</NavLink>)}</nav>
   <div className="sidebar-bottom">
    <div className="sidebar-user"><Avatar user={user}/><div><strong>{user?.name||"UniHub Student"}</strong><small>{user?.course||"Student account"}</small></div></div>
    <button className="logout" onClick={()=>{logout();nav("/login")}}><Icon name="logout"/> Sign Out</button>
   </div>
  </aside>
  <div className="app-main">
   <header className="topbar">
    <form className="global-search" onSubmit={search}><Icon name="search"/><input aria-label="Search UniHub" placeholder="Search groups and subjects..." value={query} onChange={e=>setQuery(e.target.value)}/></form>
    <div className="top-actions">
     <div className="notice-wrap">
       <button className="icon-button" aria-label="Notifications" title="Notifications" onClick={()=>setShowNotices(v=>!v)}><Icon name="bell"/>{(notices.length>0||unreadMessageCount>0)&&<i className="notification-dot"/>}</button>
       {showNotices&&<div className="notice-menu"><div className="panel-heading"><strong>Notifications</strong><button className="icon-button" aria-label="Close notifications" onClick={()=>setShowNotices(false)}><Icon name="close"/></button></div>{unreadConversations.map(conversation=><button className="notice-item" key={`message-${conversation.student._id}`} onClick={()=>{nav(`/messages/${conversation.student._id}`);setShowNotices(false)}}><span className="notice-symbol message"><Icon name="messages"/></span><span><strong>New message from {conversation.student.name}</strong><small>{conversation.lastMessage?.body||"Open conversation"}</small></span><i className="notice-unread-dot"/></button>)}{notices.map((n,i)=><button className="notice-item" key={`${n.kind}-${i}`} onClick={()=>{nav(n.kind==="assignment"?"/assignments":"/events");setShowNotices(false)}}><span className={"notice-symbol "+n.kind}><Icon name={n.kind==="assignment"?"assignments":"calendar"}/></span><span><strong>{n.title}</strong><small>{n.detail}</small></span></button>)}{!notices.length&&!unreadConversations.length&&<p className="muted">You're all caught up.</p>}</div>}
     </div>
     <button className="icon-button theme-toggle" aria-label="Toggle dark mode" title={dark?"Switch to light mode":"Switch to dark mode"} onClick={()=>setDark(v=>!v)}><Icon name={dark?"sun":"moon"}/></button>
     <button className="top-profile profile-trigger" onClick={()=>nav("/profile")}><Avatar user={user}/><span>{firstName}</span></button>
    </div>
   </header>
   <main className="content"><Outlet/></main>
  </div>
 </div>;
}
