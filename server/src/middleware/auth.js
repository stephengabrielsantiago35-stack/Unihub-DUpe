import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized" });
  }
  try {
    const token = header.split(" ")[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    if (!await User.exists({ _id: req.user.id })) {
      return res.status(401).json({ message: "Account not found. Please sign in again." });
    }
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
};
