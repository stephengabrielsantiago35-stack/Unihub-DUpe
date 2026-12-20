import React,{useState}from"react";
import{useNavigate,Link}from"react-router-dom";
import{AuthContext}from"../context/AuthContext.jsx";
export default function Register(){
 const{register}=React.useContext(AuthContext),nav=useNavigate();
 const[form,setForm]=useState({name:"",email:"",password:"",university:"",course:""}),[err,setErr]=useState(""),[showPassword,setShowPassword]=useState(false);
 const submit=async e=>{e.preventDefault();setErr("");try{await register(form);nav("/")}catch(x){setErr(x.response?.data?.message||"Unable to create your account.")}};
 return <div className="center"><div className="auth-shell">
  <section className="auth-visual"><div className="auth-brand"><span className="auth-brand-mark">✦</span> UniHub</div><div className="auth-copy"><h1>Your campus.<br/><span>Your community.</span></h1><p>Create your account and find the people, events and resources that help you thrive at university.</p></div><small>Made for students, built for connection.</small></section>
  <section className="auth-form-wrap"><div className="auth-card"><h1>Create account</h1><p className="subtitle">Join your UniHub community</p>{err&&<p className="error-text" role="alert">{err}</p>}
   <form onSubmit={submit}>
    <label className="auth-label" htmlFor="name">Full name</label><input id="name" className="input" required placeholder="Your full name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/>
    <label className="auth-label" htmlFor="reg-email">Email address</label><input id="reg-email" className="input" type="email" required autoComplete="email" placeholder="you@university.edu" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/>
    <label className="auth-label" htmlFor="reg-password">Password</label><div style={{position:"relative"}}><input id="reg-password" className="input" type={showPassword?"text":"password"} required minLength="6" autoComplete="new-password" placeholder="Create a password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(!showPassword)} style={{position:"absolute",right:8,top:5,border:0,background:"transparent",padding:7,color:"#6d7890"}}>{showPassword?"◉":"◎"}</button></div>
    <label className="auth-label" htmlFor="university">University</label><input id="university" className="input" placeholder="Your university (optional)" value={form.university} onChange={e=>setForm({...form,university:e.target.value})}/>
    <label className="auth-label" htmlFor="course">Course</label><input id="course" className="input" placeholder="Your course (optional)" value={form.course} onChange={e=>setForm({...form,course:e.target.value})}/>
    <button className="btn btn-full" type="submit">Create Account →</button>
   </form><p className="auth-foot">Already have an account? <Link to="/login">Sign in</Link></p>
  </div></section>
 </div></div>;
}