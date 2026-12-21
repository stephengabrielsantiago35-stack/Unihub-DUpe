import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext.jsx";
import Avatar from "../components/Avatar.jsx";

export default function Profile() {
  const { user, updateProfile, deleteAccount } = useContext(AuthContext);
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: user?.name || "", university: user?.university || "", course: user?.course || "", yearOfStudy: user?.yearOfStudy || "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await updateProfile(form);
      setMessage("Your profile has been updated.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not update your profile.");
    } finally {
      setBusy(false);
    }
  };

  const removeAccount = async (event) => {
    event.preventDefault();
    if (deleteConfirmation !== "DELETE") return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await deleteAccount();
      navigate("/login", { replace: true });
    } catch (requestError) {
      setDeleteError(requestError.response?.data?.message || "Could not delete your account. Please try again.");
      setDeleteBusy(false);
    }
  };

  return <>
    <div className="page-header"><div><div className="eyebrow">Your account</div><h1>Profile</h1><p className="subtitle">Manage your student information.</p></div></div>
    <section className="panel">
      <div className="profile-card"><Avatar user={user} className="profile-large" imageClassName="profile-avatar-image"/><div><h2 style={{ margin: "0 0 4px" }}>{user?.name || "Student"}</h2><p className="subtitle">{user?.email}</p></div></div>
      <div className="divider"/><h3>Personal information</h3>
      {message && <p className="success-text" role="status">{message}</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <form className="form-grid profile-form" onSubmit={submit}>
        <label>Full name<input className="input" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label>
        <label>Email address<input className="input" value={user?.email || ""} disabled/></label>
        <label>University<input className="input" value={form.university} onChange={(event) => setForm({ ...form, university: event.target.value })} placeholder="Your university"/></label>
        <label>Course<input className="input" value={form.course} onChange={(event) => setForm({ ...form, course: event.target.value })} placeholder="Your course"/></label>
        <label>Year of study<select className="input" value={form.yearOfStudy} onChange={(event) => setForm({ ...form, yearOfStudy: event.target.value })}><option value="">Select year</option><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option><option>Year 5+</option><option>Postgraduate</option><option>Other</option></select></label>
        <button className="btn" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button>
      </form>
    </section>

    <section className="panel account-danger-zone" aria-labelledby="delete-account-heading">
      <div><h2 id="delete-account-heading">Delete account</h2><p>Permanently remove your UniHub account and personal data. This can’t be undone.</p></div>
      {!deleteOpen ? <button className="btn account-delete-button" type="button" onClick={() => { setDeleteOpen(true); setDeleteError(""); }}>Delete my account</button> : <form className="account-delete-confirm" onSubmit={removeAccount}>
        <p>Your assignments, messages, posts, replies, and uploaded resources will be removed. Events you organised will be deleted. Your study groups will pass to another member, or be deleted if you’re the only member.</p>
        {deleteError && <p className="error-text" role="alert">{deleteError}</p>}
        <label htmlFor="delete-account-confirmation">Type <strong>DELETE</strong> to confirm</label>
        <input id="delete-account-confirmation" className="input" autoComplete="off" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} />
        <div className="account-delete-actions"><button className="btn btn-ghost" type="button" disabled={deleteBusy} onClick={() => { setDeleteOpen(false); setDeleteConfirmation(""); setDeleteError(""); }}>Cancel</button><button className="btn account-delete-button" type="submit" disabled={deleteBusy || deleteConfirmation !== "DELETE"}>{deleteBusy ? "Deleting account..." : "Permanently delete account"}</button></div>
      </form>}
    </section>
  </>;
}
