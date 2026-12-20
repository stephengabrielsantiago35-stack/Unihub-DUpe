import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { AuthContext } from "../context/AuthContext.jsx";

export default function Login() {
  const { login } = React.useContext(AuthContext);
  const nav = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    try { await login(form.email, form.password); nav("/"); }
    catch (x) { setErr(x.response?.data?.message || "Unable to sign in. Please check your details."); }
  };
  return <div className="center"><div className="auth-shell">
    <section className="auth-visual">
      <div className="auth-brand"><span className="auth-brand-mark">✦</span> UniHub</div>
      <div className="auth-copy"><h1>Connect. Learn.<br/><span>Thrive.</span></h1><p>Your all-in-one university hub for study groups, events, resources and more.</p></div>
      <small>Made for students, built for connection.</small>
    </section>
    <section className="auth-form-wrap"><div className="auth-card">
      <h1>Welcome Back</h1><p className="subtitle">Sign in to your UniHub account</p>
      {err && <p className="error-text" role="alert">{err}</p>}
      <form onSubmit={submit}>
        <label className="auth-label" htmlFor="email">Email Address</label>
        <input id="email" className="input" type="email" autoComplete="email" required placeholder="you@university.edu" value={form.email} onChange={e => setForm({...form,email:e.target.value})}/>
        <label className="auth-label" htmlFor="password">Password</label>
        <div style={{position:"relative"}}><input id="password" className="input" style={{paddingRight:48}} type={showPassword ? "text" : "password"} autoComplete="current-password" required placeholder="Enter your password" value={form.password} onChange={e => setForm({...form,password:e.target.value})}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)} style={{position:"absolute",right:8,top:5,border:0,background:"transparent",padding:7,color:"#6d7890"}}>{showPassword ? "◉" : "◎"}</button></div>
        <button className="btn btn-full" type="submit">Sign In <span>→</span></button>
      </form>
      <div className="auth-divider">or continue with</div>
      <div className="social-row"><button className="social-btn" type="button" title="Google OAuth is not configured yet" onClick={() => setErr("Google sign-in has not been connected to the UniHub server yet.")}><b style={{color:"#4285F4",fontSize:15}}>G</b> &nbsp; Google</button><button className="social-btn" type="button" title="Microsoft OAuth is not configured yet" onClick={() => setErr("Microsoft sign-in has not been connected to the UniHub server yet.")}><b style={{color:"#2675d8",fontSize:15}}>▦</b> &nbsp; Microsoft</button></div>
      <p className="notice">Social sign-in will be available once OAuth credentials are configured.</p>
      <p className="auth-foot">Don't have an account? <Link to="/register">Register here</Link></p>
    </div></section>
  </div></div>;
}
