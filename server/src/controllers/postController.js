import Post from "../models/Post.js";
export const listPosts = async (_req, res) => res.json(await Post.find().populate("author", "name avatarUrl").populate("replies.author", "name").sort("-createdAt"));
export const createPost = async (req, res) => {
  const { title, body, tags = [] } = req.body;
  if (!title?.trim() || !body?.trim()) return res.status(400).json({ message: "A title and message are required." });
  res.status(201).json(await Post.create({ title: title.trim(), body: body.trim(), tags, author: req.user.id }));
};
export const replyPost = async (req, res) => {
  const body = req.body.body?.trim();
  if (!body) return res.status(400).json({ message: "Reply cannot be empty." });
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ message: "Post not found." });
  p.replies.push({ author: req.user.id, body });
  await p.save();
  await p.populate("replies.author", "name");
  res.json(p);
};
export const toggleLike = async (req, res) => {
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ message: "Post not found." });
  const liked = p.likes.some(id => id.toString() === req.user.id);
  if (liked) p.likes = p.likes.filter(id => id.toString() !== req.user.id);
  else p.likes.push(req.user.id);
  await p.save();
  res.json({ liked: !liked, likes: p.likes.length });
};