import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import AuthThemeToggle from "../components/AuthThemeToggle.jsx";

const initialForm = { name: "", email: "", password: "", university: "", course: "", yearOfStudy: "" };

export default function Register() {
  const { register, verifyEmail, resendEmailCode } = useContext(AuthContext);
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [code, setCode] = useState("");
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submitRegistration = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await register(form);
      setForm((current) => ({ ...current, email: result.email || current.email.trim().toLowerCase() }));
      setAwaitingCode(true);
      setNotice(result.message || "Enter the verification code sent to your email.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to create your account.");
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await verifyEmail(form.email, code);
      navigate("/");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "We could not verify that code.");
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await resendEmailCode(form.email);
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not send another code.");
    } finally {
      setBusy(false);
    }
  };

  return <div className="center"><AuthThemeToggle/><div className="auth-shell">
    <section className="auth-visual"><div className="auth-brand"><span className="auth-brand-mark"><Icon name="sparkle" size={20}/></span> UniHub</div><div className="auth-copy"><h1>Your campus.<br/><span>Your community.</span></h1><p>Create your account and find the people, events and resources that help you thrive at university.</p></div><small>Made for students, built for connection.</small></section>
    <section className="auth-form-wrap"><div className="auth-card">
      {awaitingCode ? <>
        <h1>Verify your email</h1>
        <p className="subtitle">Enter the 6-digit code we sent to <strong>{form.email}</strong>.</p>
        {notice && <p className="success-text" role="status">{notice}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
        <form onSubmit={submitCode}>
          <label className="auth-label" htmlFor="verification-code">Verification code</label>
          <input id="verification-code" className="input" type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required autoFocus placeholder="6-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}/>
          <button className="btn btn-full" type="submit" disabled={busy || code.length !== 6}>{busy ? "Verifying..." : "Verify email"}</button>
        </form>
        <p className="auth-foot"><button type="button" className="auth-link-button" disabled={busy} onClick={resendCode}>Send a new code</button></p>
        <p className="auth-foot"><button type="button" className="auth-link-button" onClick={() => { setAwaitingCode(false); setError(""); setNotice(""); }}>Change email or account details</button></p>
      </> : <>
        <h1>Create account</h1><p className="subtitle">Join your UniHub community</p>
        {error && <p className="error-text" role="alert">{error}</p>}
        <form onSubmit={submitRegistration}>
          <label className="auth-label" htmlFor="name">Full name</label><input id="name" className="input" required placeholder="Your full name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/>
          <label className="auth-label" htmlFor="reg-email">Email address</label><input id="reg-email" className="input" type="email" required autoComplete="email" placeholder="you@university.edu" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })}/>
          <label className="auth-label" htmlFor="reg-password">Password</label><div style={{ position: "relative" }}><input id="reg-password" className="input" type={showPassword ? "text" : "password"} required minLength="6" autoComplete="new-password" placeholder="Create a password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)} style={{ position: "absolute", right: 8, top: 5, border: 0, background: "transparent", padding: 7, color: "#6d7890" }}><Icon name={showPassword ? "eyeOff" : "eye"} size={18}/></button></div>
          <label className="auth-label" htmlFor="university">University</label><input id="university" className="input" placeholder="Your university (optional)" value={form.university} onChange={(event) => setForm({ ...form, university: event.target.value })}/>
          <label className="auth-label" htmlFor="course">Course</label><input id="course" className="input" placeholder="Your course (optional)" value={form.course} onChange={(event) => setForm({ ...form, course: event.target.value })}/>
          <label className="auth-label" htmlFor="year-of-study">Year of study</label><select id="year-of-study" className="input" value={form.yearOfStudy} onChange={(event) => setForm({ ...form, yearOfStudy: event.target.value })}><option value="">Select year (optional)</option><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option><option>Year 5+</option><option>Postgraduate</option><option>Other</option></select>
          <button className="btn btn-full" type="submit" disabled={busy}>{busy ? "Sending code..." : <>Create Account <Icon name="arrow" size={16}/></>}</button>
        </form>
        <p className="auth-foot">Already have an account? <Link to="/login">Sign in</Link></p>
      </>}
    </div></section>
  </div></div>;
}
