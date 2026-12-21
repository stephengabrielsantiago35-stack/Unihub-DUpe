import jwt from "jsonwebtoken";
import User from "../models/User.js";

const defaultAdminEmails = ["santiagogabrielstephen@gmail.com", "gabrielsyephen@gmail.com"];
export const isAdminEmail = (email) => {
  const configuredAdmins = (process.env.ADMIN_EMAILS || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  return [...defaultAdminEmails, ...configuredAdmins].includes(String(email || "").trim().toLowerCase());
};

export const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized" });
  }
  try {
    const token = header.split(" ")[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(req.user.id).select("email role").lean();
    if (!user) {
      return res.status(401).json({ message: "Account not found. Please sign in again." });
    }
    req.user.email = user.email;
    if (isAdminEmail(user.email) && user.role !== "admin") {
      await User.updateOne({ _id: user._id }, { $set: { role: "admin" } });
      user.role = "admin";
    }
    req.user.role = user.role || "student";
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
};

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") return res.status(403).json({ message: "Administrator access is required." });
  next();
};
