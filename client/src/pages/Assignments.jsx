import React, { useEffect, useRef, useState } from "react";
import api from "../api/axios.js";

// Formats a due date in UK style, e.g. "18/12/2026" (day/month/year).
// - "en-GB" forces day-month-year order on every computer, whatever the browser's language.
// - "2-digit" pads day and month with a leading zero, e.g. "05/01/2027".
// - timeZone "UTC" matches how MongoDB stores the date (midnight UTC), so the day
//   never shifts back by one for users in a different time zone.
const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });

// Use the same UTC date as the full UK date on each assignment card.
const monthName = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

// Each deadline gets a compact month/day display and a full date for screen readers.
function UpcomingRow({ assignment }) {
  const { title, module, dueDate } = assignment;
  const date = new Date(dueDate);
  const warning = deadlineWarning(assignment);
  return (
    <li>
      <time dateTime={date.toISOString().slice(0, 10)} aria-label={formatDate(date)} title={formatDate(date)}>
        {monthName.format(date)}
        <b>{date.getUTCDate()}</b>
      </time>
      <div className="deadline-details">
        <strong>{title}</strong>
        {module && <p>{module}</p>}
      </div>
      {/* Keep the warning rules in sync with the assignment cards below. */}
      <span className={warning?.className || "deadline-later"}>
        {warning?.text || dueLabel(daysUntil(dueDate))}
      </span>
    </li>
  );
}

// The three statuses an assignment can have.
// - value: what is stored in MongoDB (must match the enum in models/Assignment.js)
// - label: the friendly name shown to students on the page
// Every status dropdown reads from this one list, so a label
// only ever needs changing here.
const STATUSES = [
  { value: "todo", label: "To Do" },
  { value: "in-progress", label: "In Progress" },
  { value: "done", label: "Completed" },
];

// How many days ahead count as "upcoming" in the Upcoming deadlines section
const UPCOMING_DAYS = 7;

// Returns how many whole days until a due date: 0 = today, 1 = tomorrow,
// negative = already overdue. Both dates are compared as midnight UTC (the same
// way MongoDB stores dueDate), so the time of day doesn't affect the result.
const daysUntil = (date) => {
  const now = new Date();
  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const dueUTC = new Date(date).getTime();
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((dueUTC - todayUTC) / msPerDay);
};

// Turns a number of days into friendly text, e.g. "Due today", "Due in 3 days"
const dueLabel = (days) => {
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
};

// Assignments due within this many days get an orange "due soon" warning
const SOON_DAYS = 3;

// Decides whether an assignment needs a deadline warning, and what it looks like.
// Returns { text, className } for a badge, or null for no warning.
//   - Completed           -> no warning (it's finished)
//   - Past its due date   -> red "Overdue by N days"
//   - Due within SOON_DAYS-> orange "Due today" / "Due tomorrow" / "Due in N days"
//   - Anything later      -> no warning
const deadlineWarning = (a) => {
  if (a.status === "done") return null;
  const days = daysUntil(a.dueDate);
  if (days < 0) {
    const late = -days; // turn e.g. -4 into 4
    return { text: `Overdue by ${late} ${late === 1 ? "day" : "days"}`, className: "badge badge-red" };
  }
  if (days <= SOON_DAYS) {
    return { text: dueLabel(days), className: "badge badge-orange" };
  }
  return null;
};

// A single compact row. The parent still handles saving, sorting and permissions.
function AssignmentRow({ assignment, onStatus, onEdit, onDelete }) {
  const { _id, title, module, notes, status, dueDate } = assignment;
  const done = status === "done";
  const warning = deadlineWarning(assignment);
  const [open, setOpen] = useState(false);
  const actions = useRef(null);
  const trigger = useRef(null);

  // Listen for outside clicks only while this row's actions are visible.
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event) => {
      if (!actions.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  const closeActions = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  return (
    <li className="assignment-row" data-status={status}>
      {/* Both controls use the same API. Reopening returns a completed task to To Do. */}
      <button type="button" className="completion-circle"
        aria-label={`${done ? "Reopen" : "Mark complete"} ${title}`}
        onClick={() => onStatus(_id, done ? "todo" : "done")}>
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill={done ? "currentColor" : "none"}
            stroke="currentColor" strokeWidth="1.6" />
          {done && <path d="m7 12 3.5 3.5 6.5-7" fill="none" stroke="white" strokeWidth="2" />}
        </svg>
      </button>
      <div className="row-details">
        <button type="button" className="row-title" aria-label={`Edit ${title}`}
          onClick={() => onEdit(assignment)}>{title}</button>
        {module && <p>{module}</p>}
        {/* Preserve long descriptions without making every row taller. */}
        {notes && <details><summary>Notes</summary><p>{notes}</p></details>}
      </div>
      <div className="row-date">
        {warning && <strong className={warning.className}>{warning.text}</strong>}
        <time dateTime={dueDate.slice(0, 10)}>{formatDate(dueDate)}</time>
      </div>
      <select className="input row-status" aria-label={`Status for ${title}`}
        value={status} onChange={(e) => onStatus(_id, e.target.value)}>
        {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      {/* A disclosure keeps Edit and Delete accessible with Tab, Enter and Escape. */}
      <div className="row-actions" ref={actions}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
        onKeyDown={(e) => { if (e.key === "Escape") closeActions(); }}>
        <button type="button" ref={trigger} className="more-actions"
          aria-expanded={open} aria-label={`Actions for ${title}`} onClick={() => setOpen(!open)}>
          <svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true">
            <circle cx="4" cy="11" r="1.8" /><circle cx="11" cy="11" r="1.8" /><circle cx="18" cy="11" r="1.8" />
          </svg>
        </button>
        {open && (
          <div className="row-menu">
            <button type="button" onClick={() => { closeActions(); onEdit(assignment); }}>Edit</button>
            <button type="button" onClick={() => { closeActions(); onDelete(assignment); }}>Delete</button>
          </div>
        )}
      </div>
    </li>
  );
}

// The choices in the due-date filter dropdown.
// Labels are kept short so they fit inside the compact (180px) dropdown.
const DATE_FILTERS = [
  { value: "all", label: "All dates" },
  { value: "overdue", label: "Overdue" },
  { value: "week", label: "Next 7 days" },
  { value: "month", label: "Next 30 days" },
  { value: "later", label: "30+ days away" },
];

// Checks whether one assignment fits the chosen due-date filter
const matchesDateFilter = (a, filter) => {
  const days = daysUntil(a.dueDate);
  switch (filter) {
    case "overdue":
      // Same rule as the red badge: past its date AND not completed
      return days < 0 && a.status !== "done";
    case "week":
      return days >= 0 && days <= 7;
    case "month":
      return days >= 0 && days <= 30;
    case "later":
      return days > 30;
    default:
      return true; // "all": no date filtering
  }
};

// A blank form, used when the page loads and to clear the form after saving or cancelling
const emptyForm = { title: "", module: "", dueDate: "", notes: "", status: "todo" };

export default function Assignments() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  // Empty means no selection, so even a module named "all" is filterable.
  const [moduleFilter, setModuleFilter] = useState("");
  // Due-date filter: one of the values in DATE_FILTERS (top of file)
  const [dateFilter, setDateFilter] = useState("all");
  const [error, setError] = useState("");
  // Error message for actions on the list (e.g. a failed delete), shown above the cards
  const [listError, setListError] = useState("");
  // Which assignment is being edited: null = the form is adding a new one,
  // an id = the form is editing that assignment
  const [editingId, setEditingId] = useState(null);
  // Visibility is separate from the draft so collapsing never clears typed fields.
  const [formOpen, setFormOpen] = useState(false);
  const toggleRef = useRef(null);
  const titleRef = useRef(null);

  // Move focus into the form after React makes its fields accessible.
  useEffect(() => {
    if (formOpen) titleRef.current?.focus({ preventScroll: true });
  }, [formOpen, editingId]);

  const collapseForm = () => {
    setFormOpen(false);
    toggleRef.current?.focus({ preventScroll: true });
  };

  const load = async () => {
    try {
      const { data } = await api.get("/assignments");
      setItems(data);
      // Editing or deleting the last item in a module removes its dropdown option.
      // Clear only that missing selection, preserving search, status and date.
      setModuleFilter((selected) => data.some((a) => a.module === selected) ? selected : "");
    } catch {
      setListError("Could not refresh assignments. Reload the page to try again.");
    }
  };
  useEffect(() => { load(); }, []);

  // The module dropdown's choices: every module name the student has used, once each,
  // in A-Z order. new Set(...) removes duplicates; .filter(Boolean) drops empty modules.
  const modules = [...new Set(items.map((a) => a.module).filter(Boolean))].sort();

  // True when any filter or the search box is in use (shows the "Clear filters" button)
  const filtersActive =
    q !== "" || statusFilter !== "all" || moduleFilter !== "" || dateFilter !== "all";

  // Puts every filter and the search box back to their defaults
  const clearFilters = () => {
    setQ("");
    setStatusFilter("all");
    setModuleFilter("");
    setDateFilter("all");
  };

  // An assignment is shown only if it passes ALL four checks
  const filtered = items.filter((a) => {
    const matchQ = (a.title + a.module).toLowerCase().includes(q.toLowerCase());
    const matchS = statusFilter === "all" || a.status === statusFilter;
    const matchM = !moduleFilter || a.module === moduleFilter;
    const matchD = matchesDateFilter(a, dateFilter);
    return matchQ && matchS && matchM && matchD;
  });

  // Order the main list by due date, with finished work moved to the bottom:
  //   1. Unfinished assignments (To do / In progress), earliest due date first
  //   2. Done assignments, earliest due date first
  // [...filtered] makes a copy, because .sort() changes the array it's called on.
  const sorted = [...filtered].sort((x, y) => {
    const xDone = x.status === "done";
    const yDone = y.status === "done";
    // If one is done and the other isn't, the unfinished one goes first
    if (xDone !== yDone) return xDone ? 1 : -1;
    // Otherwise, earlier due date goes first
    return new Date(x.dueDate) - new Date(y.dueDate);
  });

  // Upcoming deadlines: assignments that are not done and are due between today
  // and UPCOMING_DAYS from now. Built from all assignments (not the filtered list),
  // so searching or filtering below doesn't hide them. Overdue ones are left out here.
  const upcoming = items
    .filter((a) => a.status !== "done")
    .filter((a) => {
      const days = daysUntil(a.dueDate);
      return days >= 0 && days <= UPCOMING_DAYS;
    })
    // Soonest first
    .sort((x, y) => new Date(x.dueDate) - new Date(y.dueDate));

  // Count all of this student's work, even when the list below is filtered.
  // Reuse the deadline list and overdue rule so the numbers match the page.
  const completedCount = items.filter((a) => a.status === "done").length;
  const summary = [
    { label: "Total", count: items.length },
    { label: "Upcoming", count: upcoming.length },
    { label: "Overdue", count: items.filter((a) => matchesDateFilter(a, "overdue")).length },
    { label: "Completed", count: completedCount },
  ];

  // Runs when the form is submitted: adds a new assignment, or saves changes to
  // the one being edited (the same form and checks are used for both)
  const save = async (e) => {
    e.preventDefault();
    setError("");

    // Check required fields before sending anything to the server
    if (!form.title.trim()) return setError("Please enter a title.");
    if (!form.dueDate) return setError("Please choose a due date.");

    try {
      if (editingId) {
        // Editing: PUT sends the changes for this assignment's id
        await api.put(`/assignments/${editingId}`, form);
      } else {
        // Adding: POST creates a new assignment
        await api.post("/assignments", form);
      }
      // Success: clear the form, leave edit mode and reload the list
      cancelEdit();
      load();
    } catch (err) {
      // Show the server's message if it sent one, otherwise a generic one
      setError(err.response?.data?.message || "Could not save the assignment. Please try again.");
    }
  };

  // Runs when "Edit" is clicked on a card: copies that assignment into the form
  const startEdit = (a) => {
    setForm({
      title: a.title,
      module: a.module,
      // The date box needs "YYYY-MM-DD"; the server sends "YYYY-MM-DDT00:00:00.000Z",
      // so keep only the first 10 characters
      dueDate: a.dueDate.slice(0, 10),
      notes: a.notes,
      status: a.status,
    });
    setEditingId(a._id);
    setError("");
    // Editing uses the same dropdown, even when opened from the last card.
    setFormOpen(true);
    toggleRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  };

  // Runs when "Cancel" is clicked: leaves edit mode without saving anything
  const cancelEdit = () => {
    collapseForm();
    setForm(emptyForm);
    setEditingId(null);
    setError("");
  };

  // Runs when the status dropdown on a card is changed: saves only the new status
  const updateStatus = async (id, status) => {
    setListError("");
    try {
      await api.put(`/assignments/${id}`, { status });
      // A later save from the open editor should keep a status changed in this row.
      if (editingId === id) setForm((current) => ({ ...current, status }));
      load();
    } catch (err) {
      // Show the error above the list, then reload so the dropdown goes back
      // to the status that is actually saved
      setListError(err.response?.data?.message || "Could not update the status. Please try again.");
      load();
    }
  };

  // Runs when "Delete" is clicked on a card
  const remove = async (a) => {
    // Ask first: window.confirm shows the browser's OK/Cancel pop-up and
    // returns false if the student clicks Cancel, so nothing is deleted
    if (!window.confirm(`Delete "${a.title}"? This can't be undone.`)) return;

    setListError("");
    try {
      await api.delete(`/assignments/${a._id}`);
      // If the deleted assignment was open in the form, clear the form too
      if (editingId === a._id) cancelEdit();
      load();
    } catch (err) {
      setListError(err.response?.data?.message || "Could not delete the assignment. Please try again.");
    }
  };

  return (
    <>
      {/* Keep these rules specific to this form. The shared UniHub classes supply
          the colours, typography, card, button and input styles. */}
      <style>{`
        /* One line of controls on desktop. Keep long names inside their column. */
        .assignment-list { list-style: none; container-type: inline-size; }
        .assignment-row {
          display: grid; align-items: center; gap: 8px;
          grid-template-columns: 44px minmax(0, 1fr) 132px 126px 44px;
          border-top: 1px solid var(--line); padding: 13px 0;
        }
        .assignment-row button {
          background: none; color: inherit; border: 0; font: inherit; cursor: pointer;
        }
        .assignment-row button:hover, .assignment-row .completion-circle:hover { color: var(--blue); }
        .assignment-row .completion-circle, .assignment-row .more-actions {
          display: grid; place-items: center; width: 44px; height: 44px;
          color: var(--muted); border-radius: 50%;
        }
        .assignment-row[data-status="done"] .completion-circle { color: var(--blue); }
        .assignment-row .row-title { font-size: 16px; font-weight: 600; text-align: left; overflow-wrap: anywhere; }
        .assignment-row[data-status="done"] .row-title { color: var(--muted); text-decoration: line-through; }
        .assignment-row .row-details { overflow-wrap: anywhere; }
        .assignment-row .row-details p, .assignment-row details {
          font-size: 14px; color: var(--muted); margin-top: 4px; line-height: 1.35;
        }
        .assignment-row summary { color: var(--blue); cursor: pointer; }
        .assignment-row details p { white-space: pre-wrap; }
        .assignment-row .row-date { text-align: right; font-size: 13px; color: var(--muted); margin-right: 6px; }
        .assignment-row .row-date strong {
          display: block; background: none; padding: 0; font-size: 13px;
          color: #914700; line-height: 1.4; white-space: normal;
        }
        .assignment-row .row-date .badge-red { color: #c32623; }
        .assignment-row .row-status {
          font-size: 13px; font-weight: 600; padding: 8px 27px 8px 12px; margin: 0;
          border-radius: 999px; border-color: transparent; color: #005ab5; background-color: #e8f1fd;
        }
        .assignment-row[data-status="in-progress"] .row-status { background-color: #fff4e0; color: #914700; }
        .assignment-row[data-status="done"] .row-status { background-color: #e3f5e9; color: #197943; }
        .assignment-row .row-status option { background: var(--canvas); color: var(--ink); }
        .assignment-row .row-actions { position: relative; }
        .assignment-row .more-actions:hover, .assignment-row .more-actions[aria-expanded=true] {
          background: var(--surface); color: var(--blue);
        }
        .assignment-row .row-menu {
          position: absolute; right: 0; top: 100%; z-index: 2; width: 146px; padding: 4px;
          border: 1px solid var(--line); border-radius: 12px; background: var(--canvas);
        }
        .assignment-row:last-child .row-menu { top: auto; bottom: 100%; }
        .assignment-row .row-menu button { width: 100%; padding: 12px; text-align: left; font-size: 15px; }
        .assignment-row .row-menu button:hover { background: var(--surface); }
        .assignment-row .row-menu button:last-child { color: #c32623; }
        /* Stack the date and status under the title on narrow screens. */
        @container (max-width: 625px) {
          .assignment-row { grid-template-columns: 44px minmax(0, 1fr) 44px; gap: 5px; }
          .assignment-row .row-actions { grid-area: 1 / 3; }
          .assignment-row .row-date { grid-column: 2 / -1; text-align: left; }
          .assignment-row .row-date strong { display: inline; margin-right: 8px; }
          .assignment-row .row-status { grid-column: 2 / -1; width: 126px; }
        }
        @media (pointer: coarse) { .assignment-row .row-status { min-height: 44px; } }
        /* The toolbar responds to its available space, including the sidebar. */
        .assignment-tools { container-type: inline-size; margin-bottom: 16px; }
        .assignment-tools header {
          display: flex; align-items: center; justify-content: space-between;
          gap: 8px; flex-wrap: wrap; margin-bottom: 8px;
        }
        .assignment-tools h2 { font-size: 19px; font-weight: 600; }
        .assignment-tools .clear-filters {
          border: none; background: transparent; color: var(--blue);
          font: inherit; font-size: 14px; cursor: pointer;
        }
        .assignment-tools .clear-filters:hover { text-decoration: underline; }
        .assignment-tools .tool-fields {
          display: grid; gap: 4px;
          grid-template-columns: 1fr 140px minmax(242px, 1fr) 158px;
        }
        .assignment-tools .input {
          min-width: 0; height: 44px; margin: 0; font-size: 14px;
          text-overflow: ellipsis; background-color: var(--surface); border-color: transparent;
        }
        .assignment-tools .input:focus { border-color: var(--blue); }
        .assignment-tools select[data-active="true"] {
          background-color: #e8f1fd; color: #005ab5; border-color: #b8d6fa;
        }
        .assignment-tools .search-field { position: relative; min-width: 0; }
        .assignment-tools .search-field svg {
          position: absolute; left: 12px; top: 13px; color: var(--muted); pointer-events: none;
        }
        .assignment-tools .search-field input { padding-left: 38px; }
        .assignment-tools .match-count { color: var(--muted); font-size: 14px; overflow-wrap: anywhere; }
        .assignment-tools .match-count:not(:empty) { margin-top: 10px; }
        @container (max-width: 780px) {
          .assignment-tools .tool-fields { grid-template-columns: 140px 1fr 158px; }
          .assignment-tools .search-field { grid-column: 1 / -1; }
        }
        @container (max-width: 555px) {
          .assignment-tools .tool-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .assignment-tools .module-filter { grid-column: 1 / -1; grid-row: 2; }
          .assignment-tools .search-field input { font-size: 16px; }
        }
        @container (max-width: 312px) {
          .assignment-tools .tool-fields { grid-template-columns: minmax(0, 1fr); }
        }
        /* One compact list, with dates and urgency labels aligned across rows. */
        .assignment-deadlines { container-type: inline-size; margin-bottom: 24px; }
        .assignment-deadlines h2 { font-size: 19px; font-weight: 600; }
        .assignment-deadlines p { margin-top: 4px; color: var(--muted); font-size: 14px; }
        .assignment-deadlines ul { list-style: none; margin-top: 8px; }
        .assignment-deadlines li {
          display: grid; grid-template-columns: 44px minmax(0, 1fr) auto;
          gap: 8px; align-items: center; padding: 8px 0;
          border-top: 1px solid var(--line);
        }
        .assignment-deadlines time {
          text-align: center; text-transform: uppercase; font-size: 11px;
          font-weight: 600; letter-spacing: .5px; color: var(--muted);
        }
        .assignment-deadlines time b {
          display: block; font-size: 22px; color: var(--ink); font-variant-numeric: tabular-nums;
        }
        .deadline-details { overflow-wrap: anywhere; font-size: 16px; }
        .assignment-deadlines li > span {
          font-size: 13px; line-height: 1.3; white-space: nowrap; padding: 5px 9px;
          border-radius: 8px;
        }
        .assignment-deadlines .badge-orange { color: #914700; }
        .deadline-later { background: var(--surface); color: var(--ink); }
        /* Leave the full title readable on phones by moving the label beneath it. */
        @container (max-width: 390px) {
          .assignment-deadlines li { grid-template-columns: 40px minmax(0, 1fr); row-gap: 6px; }
          .assignment-deadlines li > span { grid-column: 2; justify-self: start; }
        }
        /* Four compact cards leave the next deadlines near the top of the page. */
        .assignment-summary.stats-grid {
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px; margin-bottom: 24px;
        }
        .assignment-summary .stat-card { display: flex; flex-direction: column-reverse; padding: 16px; }
        .assignment-summary .label { margin: 4px 0 0; }
        .assignment-summary .value { font-variant-numeric: tabular-nums; }
        .assignment-summary .upcoming { color: var(--blue); }
        .assignment-summary .overdue { color: #C32623; }
        .assignment-summary .completed { color: #197943; }
        @media (max-width: 560px), (min-width: 768px) and (max-width: 830px) {
          .assignment-summary.stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .assignment-summary .stat-card { padding: 8px; }
        }
        .assignment-editor { container-type: inline-size; margin-bottom: 24px; }
        .assignment-editor header { display: flex; justify-content: space-between; gap: 16px; }
        .assignment-editor .btn { line-height: 1.2; font-size: 15px; justify-content: center; }
        .assignment-editor .editor-toggle {
          align-self: center; min-height: 38px; padding: 8px 11px; gap: 7px;
          font-size: 13px; scroll-margin-top: 16px;
          transition: border-radius 320ms ease, background 150ms;
        }
        .assignment-editor .editor-toggle[aria-expanded=true] { border-radius: 20px 20px 0 0; }
        .assignment-editor svg { transition: transform 340ms ease; }
        .assignment-editor [aria-expanded=true] svg:first-child { transform: rotate(45deg); }
        .assignment-editor [aria-expanded=true] svg:last-child { transform: rotate(180deg); }
        /* Animate to the form's natural height, including validation messages. */
        .assignment-editor .editor-drop {
          display: grid; grid-template-rows: 0fr;
          clip-path: inset(0 0 0 max(0px, 100% - 200px));
          transition: grid-template-rows 420ms ease, clip-path 420ms ease;
        }
        .assignment-editor .editor-drop.is-open {
          grid-template-rows: 1fr; clip-path: inset(0);
        }
        .assignment-editor .editor-inner { min-height: 0; overflow: hidden; }
        .assignment-editor form {
          display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px;
          border-top: 3px solid var(--blue); margin: 0;
        }
        .assignment-editor label { min-width: 0; font-size: 14px; font-weight: 500; }
        .assignment-editor .input { display: block; min-width: 0; margin: 6px 0 0; }
        .assignment-editor .wide { grid-column: 1 / -1; }
        .assignment-editor footer { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
        @container (max-width: 520px) {
          .assignment-editor header { flex-direction: column; }
          .assignment-editor form { grid-template-columns: minmax(0, 1fr); padding: 14px; }
          .assignment-editor .editor-drop { clip-path: none; }
          .assignment-editor .btn { padding-inline: 14px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .assignment-editor .editor-drop, .assignment-editor .editor-toggle,
          .assignment-editor svg { transition: none; }
        }
      `}</style>
      <div className="assignment-editor" onKeyDown={(event) => {
        if (event.key === "Escape" && formOpen) collapseForm();
      }}>
        <header>
          <div>
            <h1>Assignments</h1>
            <p className="subtitle">Track deadlines and progress.</p>
          </div>
          {/* The button stays attached to the form and doubles as its collapse control. */}
          <button type="button" className="btn editor-toggle" ref={toggleRef}
            aria-expanded={formOpen} aria-controls="assignment-form"
            onClick={() => formOpen ? collapseForm() : setFormOpen(true)}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M9 2v14M2 9h14" stroke="currentColor" strokeWidth="1.8" />
            </svg>
            {editingId ? "Edit assignment" : "Add assignment"}
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="m2 5 5 5 5-5" stroke="currentColor" fill="none" strokeWidth="1.6" />
            </svg>
          </button>
        </header>
        <div className={formOpen ? "editor-drop is-open" : "editor-drop"}
          id="assignment-form" inert={formOpen ? undefined : ""}>
          <div className="editor-inner">
            <form onSubmit={save} className="card">
              {error && <p role="alert" className="wide error-text">{error}</p>}
              <label>Title
                <input ref={titleRef} className="input" placeholder="Title" value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </label>
              <label>Module
                <input className="input" placeholder="Module" value={form.module}
                  onChange={(e) => setForm({ ...form, module: e.target.value })} />
              </label>
              <label>Due date
                <input className="input" type="date" value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </label>
              <label>Status
                <select className="input" value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
              <label className="wide">Notes (optional)
                <textarea className="input" placeholder="Add a description…" rows={2} value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
              {/* Cancel discards the draft. The toggle above only hides it. */}
              <footer className="wide">
                <button type="button" className="btn btn-ghost" onClick={cancelEdit}>Cancel</button>
                <button className="btn">{editingId ? "Save changes" : "Save assignment"}</button>
              </footer>
            </form>
          </div>
        </div>
      </div>

      {/* React recalculates the summary when the assignment list changes. */}
      <dl className="stats-grid assignment-summary" aria-label="Assignment summary" aria-live="polite">
        {summary.map(({ label, count }) => (
          <div className="stat-card" key={label}>
            <dt className="label">{label}</dt>
            <dd className={`value ${label.toLowerCase()}`}>{count}</dd>
          </div>
        ))}
      </dl>

      {/* Keep the next deadlines directly below their summary. */}
      <section className="assignment-deadlines" aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading">Upcoming deadlines</h2>
        {upcoming.length === 0 ? (
          <p>Nothing due in the next {UPCOMING_DAYS} days.</p>
        ) : (
          <>
            <p>Next {UPCOMING_DAYS} days</p>
            <ul>
              {upcoming.map((a) => <UpcomingRow key={a._id} assignment={a} />)}
            </ul>
          </>
        )}
      </section>

      {/* Only the main list is filtered. The summary and deadlines stay visible. */}
      <section className="assignment-tools" role="search" aria-label="Filter assignments">
        <header>
          <h2>My assignments</h2>
          {/* When filtering, give this space to the Clear filters action. */}
          {!filtersActive && <small className="muted">{completedCount} of {items.length} completed</small>}
          {filtersActive && (
            <button type="button" className="clear-filters" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </header>
        <div className="tool-fields">
          <div className="search-field">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
            <input type="search" className="input" aria-label="Search assignments by title or module"
              placeholder="Search assignments…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select
            className="input" aria-label="Filter by status" data-active={statusFilter !== "all"}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            {/* Same STATUSES list, after the extra "All statuses" choice */}
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          {/* Module filter: options are built from the student's own module names */}
          <select
            className="input module-filter" aria-label="Filter by module" data-active={Boolean(moduleFilter)}
            title={moduleFilter || "All modules"}
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <option value="">All modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          {/* Due-date filter: options come from DATE_FILTERS at the top of the file */}
          <select
            className="input" aria-label="Filter by due date" data-active={dateFilter !== "all"}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          >
            {DATE_FILTERS.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
        </div>
        {/* Include the full module name here even when the dropdown is too narrow. */}
        <p className="match-count" role="status">
          {filtersActive && (
            <>Showing {filtered.length} of {items.length} assignments{moduleFilter && ` · ${moduleFilter}`}</>
          )}
        </p>
      </section>

      {/* Shows if deleting an assignment or changing its status fails */}
      {listError && <p className="error-text">{listError}</p>}

      {/* The existing sort keeps completed rows together at the bottom. */}
      {sorted.length === 0 ? (
        <div className="empty"><p>No assignments found.</p></div>
      ) : (
        <ul className="assignment-list" aria-label="My assignments">
          {sorted.map((a) => (
            <AssignmentRow key={a._id} assignment={a} onStatus={updateStatus}
              onEdit={startEdit} onDelete={remove} />
          ))}
        </ul>
      )}
    </>
  );
}


