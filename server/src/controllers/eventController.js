import mongoose from "mongoose";
import Event from "../models/Event.js";

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cleanText = (value, maxLength) => typeof value === "string" ? value.trim().slice(0, maxLength) : "";
const validDate = value => value && !Number.isNaN(new Date(value).getTime());
const populated = query => query.populate("createdBy", "name avatarUrl role").populate("attendees", "name avatarUrl role");

export const listEvents = async (req, res) => {
  const query = {};
  const search = cleanText(req.query.q, 120);
  const category = cleanText(req.query.category, 60);
  const period = cleanText(req.query.period, 20);
  if (search) {
    const expression = new RegExp(escapeRegex(search), "i");
    query.$or = ["title", "description", "location", "category"].map(field => ({ [field]: expression }));
  }
  if (category) query.category = new RegExp(`^${escapeRegex(category)}$`, "i");
  if (period === "upcoming") query.date = { ...(query.date || {}), $gte: new Date() };
  if (period === "past") query.date = { ...(query.date || {}), $lt: new Date() };
  if (validDate(req.query.from) && validDate(req.query.to)) {
    query.date = { ...(query.date || {}), $gte: new Date(req.query.from), $lt: new Date(req.query.to) };
  }
  res.json(await populated(Event.find(query).sort({ date: 1 })));
};

export const getEvent = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid event ID." });
  const event = await populated(Event.findById(req.params.id));
  if (!event) return res.status(404).json({ message: "Event not found." });
  res.json(event);
};

export const createEvent = async (req, res) => {
  const title = cleanText(req.body.title, 120);
  if (!title || !validDate(req.body.date)) return res.status(400).json({ message: "Event title and a valid date and time are required." });
  const event = await Event.create({
    title,
    date: new Date(req.body.date),
    description: cleanText(req.body.description, 2000),
    location: cleanText(req.body.location, 200),
    category: cleanText(req.body.category, 60) || "Other",
    createdBy: req.user.id,
  });
  res.status(201).json(await populated(Event.findById(event._id)));
};

export const updateEvent = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid event ID." });
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  if (event.createdBy.toString() !== req.user.id) return res.status(403).json({ message: "Only the event organiser can edit this event." });
  const title = cleanText(req.body.title, 120);
  if (!title || !validDate(req.body.date)) return res.status(400).json({ message: "Event title and a valid date and time are required." });
  event.title = title;
  event.date = new Date(req.body.date);
  event.description = cleanText(req.body.description, 2000);
  event.location = cleanText(req.body.location, 200);
  event.category = cleanText(req.body.category, 60) || "Other";
  await event.save();
  res.json(await populated(Event.findById(event._id)));
};

export const deleteEvent = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid event ID." });
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  if (event.createdBy.toString() !== req.user.id) return res.status(403).json({ message: "Only the event organiser can delete this event." });
  await event.deleteOne();
  res.json({ ok: true });
};

export const rsvpEvent = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid event ID." });
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  if (event.date <= new Date()) return res.status(409).json({ message: "Registration is closed for this event." });
  const attending = event.attendees.some(id => id.toString() === req.user.id);
  if (attending) event.attendees = event.attendees.filter(id => id.toString() !== req.user.id);
  else event.attendees.push(req.user.id);
  await event.save();
  res.json({ attending: !attending, attendees: event.attendees.length });
};
