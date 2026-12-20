import Assignment from "../models/Assignment.js";
export const listAssignments = async (req, res) => res.json(await Assignment.find({ owner: req.user.id }).sort("dueDate"));
export const createAssignment = async (req, res) => {
  const { title, module = "", dueDate, notes = "", status = "todo" } = req.body;
  if (typeof title !== "string" || !title.trim() || !dueDate || Number.isNaN(new Date(dueDate).getTime())) return res.status(400).json({ message: "Assignment title and a valid due date are required." });
  const assignment = await Assignment.create({ title: title.trim(), module, dueDate, notes, status, owner: req.user.id });
  res.status(201).json(assignment);
};
export const updateAssignment = async (req, res) => {
  const allowed = ["title", "module", "dueDate", "notes", "status"];
  const changes = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
  if (!Object.keys(changes).length) return res.status(400).json({ message: "No valid assignment changes were provided." });
  if (changes.title !== undefined && (typeof changes.title !== "string" || !changes.title.trim())) return res.status(400).json({ message: "Assignment title is required." });
  if (changes.dueDate !== undefined && Number.isNaN(new Date(changes.dueDate).getTime())) return res.status(400).json({ message: "Enter a valid due date." });
  if (typeof changes.title === "string") changes.title = changes.title.trim();
  const a = await Assignment.findOneAndUpdate({ _id: req.params.id, owner: req.user.id }, changes, { new: true, runValidators: true });
  if (!a) return res.status(404).json({ message: "Not found" });
  res.json(a);
};
export const deleteAssignment = async (req, res) => {
  const a = await Assignment.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
  if (!a) return res.status(404).json({ message: "Not found" });
  res.json({ message: "Deleted" });
};
