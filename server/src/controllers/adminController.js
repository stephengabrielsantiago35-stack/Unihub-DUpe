import mongoose from "mongoose";
import Assignment from "../models/Assignment.js";
import DirectMessage from "../models/DirectMessage.js";
import Event from "../models/Event.js";
import Post from "../models/Post.js";
import Resource from "../models/Resource.js";
import StudyGroup from "../models/StudyGroup.js";
import User from "../models/User.js";
import { isAdminEmail } from "../middleware/auth.js";

const contentModels = { posts: Post, resources: Resource, events: Event, groups: StudyGroup, assignments: Assignment };

export const listUsers = async (_req, res) => {
  const users = await User.find().select("name email role university course yearOfStudy createdAt").sort("-createdAt").limit(500).lean();
  res.json(users.map((user) => ({ ...user, role: isAdminEmail(user.email) ? "admin" : (user.role || "student") })));
};

export const deleteUser = async (req, res) => {
  const user = await User.findById(req.params.id).select("email");
  if (!user) return res.status(404).json({ message: "Account not found." });
  if (isAdminEmail(user.email) || user.role === "admin" || user._id.toString() === req.user.id) return res.status(403).json({ message: "Admin accounts cannot be deleted here." });

  const accountId = user._id;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const groups = await StudyGroup.find({ $or: [{ owner: accountId }, { members: accountId }] }).session(session);
      for (const group of groups) {
        const remaining = group.members.filter((member) => member.toString() !== accountId.toString());
        if (group.owner.toString() === accountId.toString()) {
          if (!remaining.length) { await StudyGroup.deleteOne({ _id: group._id }).session(session); continue; }
          group.owner = remaining[0];
          if (group.meeting?.host?.toString() === accountId.toString()) group.meeting.host = remaining[0];
          for (const planned of group.sessions) if (planned.createdBy?.toString() === accountId.toString()) planned.createdBy = remaining[0];
        }
        group.members = remaining;
        await group.save({ session });
      }
      await Assignment.deleteMany({ owner: accountId }).session(session);
      await DirectMessage.deleteMany({ $or: [{ sender: accountId }, { recipient: accountId }] }).session(session);
      await Event.deleteMany({ createdBy: accountId }).session(session);
      await Event.updateMany({ attendees: accountId }, { $pull: { attendees: accountId } }).session(session);
      await Post.deleteMany({ author: accountId }).session(session);
      await Post.updateMany({ likes: accountId }, { $pull: { likes: accountId } }).session(session);
      await Post.updateMany({ "replies.author": accountId }, { $pull: { replies: { author: accountId } } }).session(session);
      await Resource.deleteMany({ uploadedBy: accountId }).session(session);
      await User.deleteOne({ _id: accountId }).session(session);
    });
  } finally { await session.endSession(); }

  req.app.get("io")?.in(`user:${accountId.toString()}`).disconnectSockets(true);
  res.json({ message: "Account and associated personal data deleted." });
};

export const listContent = async (req, res) => {
  const Model = contentModels[req.params.type];
  if (!Model) return res.status(404).json({ message: "Unknown content type." });
  let query = Model.find().sort("-createdAt").limit(200);
  if (req.params.type === "posts") query = query.populate("author", "name email");
  if (req.params.type === "resources") query = query.populate("uploadedBy", "name email");
  if (req.params.type === "events") query = query.populate("createdBy", "name email");
  if (req.params.type === "groups") query = query.populate("owner", "name email");
  if (req.params.type === "assignments") query = query.populate("owner", "name email");
  res.json(await query.lean());
};

export const deleteContent = async (req, res) => {
  const Model = contentModels[req.params.type];
  if (!Model) return res.status(404).json({ message: "Unknown content type." });
  const item = await Model.findById(req.params.id);
  if (!item) return res.status(404).json({ message: "Content not found." });
  if (req.params.type === "groups" && item.meeting?.active) req.app.get("io")?.to(item.meeting.id).emit("meeting-ended");
  await item.deleteOne();
  res.json({ message: "Content deleted." });
};
