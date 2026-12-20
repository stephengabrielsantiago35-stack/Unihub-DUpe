import StudyGroup from "../models/StudyGroup.js";
export const listGroups = async (_req, res) => {
  const groups = await StudyGroup.find().populate("owner", "name").populate("members", "name").sort("-createdAt");
  res.json(groups);
};
export const createGroup = async (req, res) => {
  const { name, subject, description = "" } = req.body;
  if (!name?.trim() || !subject?.trim()) return res.status(400).json({ message: "Group name and subject are required." });
  const g = await StudyGroup.create({ name: name.trim(), subject: subject.trim(), description, owner: req.user.id, members: [req.user.id] });
  res.status(201).json(await g.populate("owner members", "name"));
};
export const joinGroup = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  if (!g.members.some(m => m.toString() === req.user.id)) g.members.push(req.user.id);
  await g.save();
  res.json(g);
};
export const leaveGroup = async (req, res) => {
  const g = await StudyGroup.findById(req.params.id);
  if (!g) return res.status(404).json({ message: "Group not found." });
  g.members = g.members.filter(m => m.toString() !== req.user.id);
  await g.save();
  res.json(g);
};