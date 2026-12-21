import Assignment from "../models/Assignment.js";

// ---------------------------------------------------------------------------
// Helpers shared by all four endpoints
// ---------------------------------------------------------------------------

// The only fields a student is allowed to set or change.
// "owner" and "_id" are deliberately NOT in this list: the owner always comes
// from the login token (req.user.id), never from the request body.
const ALLOWED_FIELDS = ["title", "module", "dueDate", "notes", "status"];

// Copies only the allowed fields out of the request body and ignores everything
// else. e.g. { title: "Essay", owner: "someone-else" } -> { title: "Essay" }
const pickAllowedFields = (body = {}) => {
  const data = {};
  for (const field of ALLOWED_FIELDS) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  return data;
};

// Friendly names for fields, used in "… is not valid" messages
const FIELD_LABELS = { _id: "Assignment id", dueDate: "Due date", title: "Title", module: "Module", notes: "Notes", status: "Status" };

// Turns any error into a clear JSON response with the right HTTP status code:
//   400 Bad Request  -> the request had invalid data (the student can fix it)
//   500 Server Error -> something unexpected went wrong on our side
const sendError = (res, err) => {
  // A model rule was broken (e.g. missing title). Collect every rule's message,
  // e.g. "Title is required. Due date is required."
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) =>
      // A value of the wrong type (e.g. dueDate: "banana") becomes "Due date is not valid"
      e.name === "CastError" ? `${FIELD_LABELS[e.path] || e.path} is not valid` : e.message
    );
    return res.status(400).json({ message: messages.join(". ") });
  }
  // A value couldn't be converted to the right type, e.g. a malformed id in the URL
  if (err.name === "CastError") {
    return res.status(400).json({ message: `${FIELD_LABELS[err.path] || err.path} is not valid` });
  }
  // Anything else is unexpected: log the details on the server, send a general message
  console.error(err);
  return res.status(500).json({ message: "Something went wrong on the server. Please try again." });
};

// ---------------------------------------------------------------------------
// Endpoints (all require login: see routes/assignmentRoutes.js)
// ---------------------------------------------------------------------------

// GET /api/assignments — list the logged-in student's assignments, earliest due first
export const listAssignments = async (req, res) => {
  try {
    const list = await Assignment.find({ owner: req.user.id }).sort("dueDate");
    res.json(list);
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/assignments — create a new assignment for the logged-in student
export const createAssignment = async (req, res) => {
  try {
    const a = await Assignment.create({
      ...pickAllowedFields(req.body), // only title, module, dueDate, notes, status
      owner: req.user.id,             // owner always comes from the login token
    });
    res.status(201).json(a); // 201 Created
  } catch (err) {
    sendError(res, err);
  }
};

// PUT /api/assignments/:id — edit one of the logged-in student's assignments
export const updateAssignment = async (req, res) => {
  try {
    const a = await Assignment.findOneAndUpdate(
      { _id: req.params.id, owner: req.user.id }, // only match if this student owns it
      pickAllowedFields(req.body),                // ignore owner, _id or any unknown field
      {
        new: true,           // return the updated document, not the old one
        runValidators: true, // apply the model's rules (e.g. title required) to edits too
      }
    );
    // No match = the assignment doesn't exist or belongs to someone else
    if (!a) return res.status(404).json({ message: "Assignment not found" });
    res.json(a);
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/assignments/:id — delete one of the logged-in student's assignments
export const deleteAssignment = async (req, res) => {
  try {
    const a = await Assignment.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
    // No match = the assignment doesn't exist or belongs to someone else
    if (!a) return res.status(404).json({ message: "Assignment not found" });
    res.json({ message: "Deleted" });
  } catch (err) {
    sendError(res, err);
  }
};
