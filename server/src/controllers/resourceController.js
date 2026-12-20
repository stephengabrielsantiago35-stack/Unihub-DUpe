import Resource from "../models/Resource.js";
export const listResources = async (_req, res) => res.json(await Resource.find().populate("uploadedBy", "name").sort("-createdAt"));
export const createResource = async (req, res) => {
  const { title, description = "", url, subject = "" } = req.body;
  if (typeof title !== "string" || !title.trim() || typeof url !== "string") return res.status(400).json({ message: "A resource title and URL are required." });
  let parsedUrl;
  try { parsedUrl = new URL(url); } catch { return res.status(400).json({ message: "Enter a valid resource URL." }); }
  if (!["http:", "https:"].includes(parsedUrl.protocol)) return res.status(400).json({ message: "Resource URLs must use HTTP or HTTPS." });
  const resource = await Resource.create({ title: title.trim(), description, url: parsedUrl.toString(), subject, uploadedBy: req.user.id });
  res.status(201).json(resource);
};
