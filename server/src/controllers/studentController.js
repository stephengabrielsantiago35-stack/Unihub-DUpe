import mongoose from "mongoose";
import User from "../models/User.js";

const publicProfile = user => ({
  _id: user._id,
  name: user.name,
  university: user.university || "",
  course: user.course || "",
  yearOfStudy: user.yearOfStudy || "",
  avatarUrl: user.avatarUrl || "",
  isAdmin: user.role === "admin",
});

export const listStudents = async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const filter = { _id: { $ne: req.user.id } };
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escaped, "i");
    filter.$or = [{ name: expression }, { university: expression }, { course: expression }];
  }
  const students = await User.find(filter).select("name university course yearOfStudy avatarUrl role").sort({ name: 1 }).limit(60).lean();
  res.json(students.map(publicProfile));
};

export const getStudent = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Student not found." });
  if (req.params.id === req.user.id) return res.status(400).json({ message: "Open your own profile from the Profile page." });
  const student = await User.findById(req.params.id).select("name university course yearOfStudy avatarUrl role").lean();
  if (!student) return res.status(404).json({ message: "Student not found." });
  res.json(publicProfile(student));
};
