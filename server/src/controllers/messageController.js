import mongoose from "mongoose";
import DirectMessage from "../models/DirectMessage.js";
import User from "../models/User.js";

const publicStudent = user => ({ _id: user._id, name: user.name, university: user.university || "", course: user.course || "", yearOfStudy: user.yearOfStudy || "", avatarUrl: user.avatarUrl || "", isAdmin: user.role === "admin" });

export const listConversations = async (req, res) => {
  const userId = req.user.id;
  const recent = await DirectMessage.find({ $or: [{ sender: userId }, { recipient: userId }] }).sort({ createdAt: -1 }).limit(500).lean();
  const latestByStudent = new Map();
  for (const message of recent) {
    const otherId = message.sender.toString() === userId ? message.recipient.toString() : message.sender.toString();
    if (!latestByStudent.has(otherId)) latestByStudent.set(otherId, message);
  }
  const ids = [...latestByStudent.keys()];
  const students = await User.find({ _id: { $in: ids } }).select("name university course yearOfStudy avatarUrl role").lean();
  const unread = await DirectMessage.aggregate([
    { $match: { recipient: new mongoose.Types.ObjectId(userId), readAt: null } },
    { $group: { _id: "$sender", count: { $sum: 1 } } },
  ]);
  const unreadById = new Map(unread.map(item => [item._id.toString(), item.count]));
  const byId = new Map(students.map(student => [student._id.toString(), student]));
  const conversations = ids.map(id => ({ student: publicStudent(byId.get(id)), lastMessage: latestByStudent.get(id), unreadCount: unreadById.get(id) || 0 })).filter(item => item.student);
  res.json(conversations);
};

export const getConversation = async (req, res) => {
  const userId = req.user.id;
  const otherId = req.params.studentId;
  if (!mongoose.isValidObjectId(otherId) || otherId === userId) return res.status(404).json({ message: "Conversation not found." });
  const student = await User.findById(otherId).select("name university course yearOfStudy avatarUrl role").lean();
  if (!student) return res.status(404).json({ message: "Student not found." });
  const messages = await DirectMessage.find({ $or: [{ sender: userId, recipient: otherId }, { sender: otherId, recipient: userId }] }).sort({ createdAt: -1 }).limit(200).lean();
  await DirectMessage.updateMany({ sender: otherId, recipient: userId, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ student: publicStudent(student), messages: messages.reverse() });
};

export const sendMessage = async (req, res) => {
  const sender = req.user.id;
  const recipient = req.params.studentId;
  const body = String(req.body.body || "").trim();
  if (!mongoose.isValidObjectId(recipient) || recipient === sender) return res.status(404).json({ message: "Student not found." });
  if (!body) return res.status(400).json({ message: "Write a message first." });
  if (body.length > 2000) return res.status(400).json({ message: "Messages can be up to 2,000 characters." });
  if (!await User.exists({ _id: recipient })) return res.status(404).json({ message: "Student not found." });
  const message = await DirectMessage.create({ sender, recipient, body });
  res.status(201).json(message);
};
