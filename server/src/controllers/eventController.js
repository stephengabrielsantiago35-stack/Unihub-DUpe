import Event from "../models/Event.js";
export const listEvents = async (_req, res) => res.json(await Event.find().populate("createdBy", "name").populate("attendees", "name").sort("date"));
export const createEvent = async (req, res) => {
  const { title, date, description = "", location = "" } = req.body;
  if (!title?.trim() || !date) return res.status(400).json({ message: "Event title and date are required." });
  res.status(201).json(await Event.create({ title: title.trim(), date, description, location, createdBy: req.user.id }));
};
export const rsvpEvent = async (req, res) => {
  const e = await Event.findById(req.params.id);
  if (!e) return res.status(404).json({ message: "Event not found." });
  const attending = e.attendees.some(id => id.toString() === req.user.id);
  if (attending) e.attendees = e.attendees.filter(id => id.toString() !== req.user.id);
  else e.attendees.push(req.user.id);
  await e.save();
  res.json({ attending: !attending, attendees: e.attendees.length });
};