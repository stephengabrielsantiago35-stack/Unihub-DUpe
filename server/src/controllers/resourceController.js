import Resource from "../models/Resource.js";

const normalizeUrl = (value) => {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
};
const validOptionalText = (value, max) => value === undefined || (typeof value === "string" && value.trim().length <= max);

export const listResources = async (_req, res) => res.json(await Resource.find().populate("uploadedBy", "name avatarUrl").sort("-createdAt"));

export const createResource = async (req, res) => {
  const { title, description = "", url, subject = "" } = req.body || {};
  const normalizedUrl = normalizeUrl(url);
  if (typeof title !== "string" || !title.trim() || title.trim().length > 180) return res.status(400).json({ message: "Enter a resource title up to 180 characters." });
  if (!normalizedUrl) return res.status(400).json({ message: "Enter a valid HTTP or HTTPS resource link." });
  if (!validOptionalText(description, 2000) || !validOptionalText(subject, 100)) return res.status(400).json({ message: "Description or subject is too long." });
  const resource = await Resource.create({ title: title.trim(), description, subject, url: normalizedUrl, uploadedBy: req.user.id });
  res.status(201).json(await resource.populate("uploadedBy", "name avatarUrl"));
};

export const updateResource = async (req, res) => {
  const { title, description, url, subject } = req.body || {};
  const changes = {};
  if (title !== undefined) {
    if (typeof title !== "string" || !title.trim() || title.trim().length > 180) return res.status(400).json({ message: "Enter a resource title up to 180 characters." });
    changes.title = title.trim();
  }
  if (description !== undefined) {
    if (!validOptionalText(description, 2000)) return res.status(400).json({ message: "Description must be 2,000 characters or fewer." });
    changes.description = description.trim();
  }
  if (subject !== undefined) {
    if (!validOptionalText(subject, 100)) return res.status(400).json({ message: "Subject must be 100 characters or fewer." });
    changes.subject = subject.trim();
  }
  if (url !== undefined) {
    const normalizedUrl = normalizeUrl(url);
    if (!normalizedUrl) return res.status(400).json({ message: "Enter a valid HTTP or HTTPS resource link." });
    changes.url = normalizedUrl;
  }
  if (!Object.keys(changes).length) return res.status(400).json({ message: "No resource changes were provided." });
  const resource = await Resource.findOneAndUpdate({ _id: req.params.id, uploadedBy: req.user.id }, { $set: changes }, { new: true, runValidators: true }).populate("uploadedBy", "name avatarUrl");
  if (!resource) return res.status(404).json({ message: "Resource not found." });
  res.json(resource);
};

export const deleteResource = async (req, res) => {
  const resource = await Resource.findOneAndDelete({ _id: req.params.id, uploadedBy: req.user.id });
  if (!resource) return res.status(404).json({ message: "Resource not found." });
  res.json({ message: "Resource deleted." });
};
