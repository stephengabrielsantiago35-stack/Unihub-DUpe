import User from "../models/User.js";
import jwt from "jsonwebtoken";
const sign = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
const publicUser = user => ({ _id: user._id, name: user.name, email: user.email, university: user.university || "", course: user.course || "" });
export const register = async (req, res) => {
  try {
    const { name, email, password, university, course } = req.body;
    if (!name?.trim() || !email?.trim() || !password) return res.status(400).json({ message: "Name, email and password are required." });
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters." });
    if (await User.findOne({ email: email.toLowerCase().trim() })) return res.status(400).json({ message: "Email already in use." });
    const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), password, university, course });
    res.status(201).json({ ...publicUser(user), token: sign(user._id) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase().trim() });
    if (!user || !(await user.matchPassword(password || ""))) return res.status(401).json({ message: "Invalid credentials." });
    res.json({ ...publicUser(user), token: sign(user._id) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};
export const me = async (req, res) => {
  const u = await User.findById(req.user.id).select("-password");
  if (!u) return res.status(404).json({ message: "Account not found." });
  res.json(publicUser(u));
};