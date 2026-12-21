import Post from "../models/Post.js";

const populatePost = (query) => query.populate("author", "name avatarUrl role").populate("replies.author", "name avatarUrl role");
const cleanTags = (tags) => Array.isArray(tags) ? [...new Set(tags.filter((tag) => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean))].slice(0, 12) : [];
const validText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listPosts = async (req, res) => {
  const search = String(req.query.search || "").trim().slice(0, 100);
  const category = String(req.query.category || "").trim().slice(0, 60);
  const filter = {};
  if (search) {
    const expression = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ title: expression }, { body: expression }, { tags: expression }, { category: expression }];
  }
  if (category) filter.category = category;

  const [items, totalCount] = await Promise.all([
    Post.find(filter).sort("-createdAt").populate("author", "name avatarUrl role").populate("replies.author", "name avatarUrl role").lean(),
    Post.countDocuments(filter),
  ]);
  res.json({ items: items.map((post) => ({ ...post, replyCount: post.replies?.length || 0 })), totalCount });
};

export const createPost = async (req, res) => {
  const { title, body, tags, category = "General" } = req.body || {};
  if (!validText(title, 180) || !validText(body, 5000)) return res.status(400).json({ message: "Enter a title (up to 180 characters) and message (up to 5,000 characters)." });
  if (typeof category !== "string" || category.trim().length > 60) return res.status(400).json({ message: "Category must be 60 characters or fewer." });
  const post = await Post.create({ title: title.trim(), body: body.trim(), tags: cleanTags(tags), category: category.trim() || "General", author: req.user.id });
  res.status(201).json(await populatePost(Post.findById(post._id)));
};

export const updatePost = async (req, res) => {
  const { title, body, tags, category } = req.body || {};
  if (title !== undefined && !validText(title, 180)) return res.status(400).json({ message: "Enter a title up to 180 characters." });
  if (body !== undefined && !validText(body, 5000)) return res.status(400).json({ message: "Enter a message up to 5,000 characters." });
  if (category !== undefined && (typeof category !== "string" || category.trim().length > 60)) return res.status(400).json({ message: "Category must be 60 characters or fewer." });
  const changes = {};
  if (title !== undefined) changes.title = title.trim();
  if (body !== undefined) changes.body = body.trim();
  if (tags !== undefined) changes.tags = cleanTags(tags);
  if (category !== undefined) changes.category = category.trim() || "General";
  if (!Object.keys(changes).length) return res.status(400).json({ message: "No post changes were provided." });
  const post = await populatePost(Post.findOneAndUpdate({ _id: req.params.id, author: req.user.id }, { $set: changes }, { new: true, runValidators: true }));
  if (!post) return res.status(404).json({ message: "Post not found." });
  res.json(post);
};

export const deletePost = async (req, res) => {
  const post = await Post.findOneAndDelete({ _id: req.params.id, author: req.user.id });
  if (!post) return res.status(404).json({ message: "Post not found." });
  res.json({ message: "Post deleted." });
};

export const replyPost = async (req, res) => {
  const body = req.body?.body;
  if (!validText(body, 2000)) return res.status(400).json({ message: "Enter a reply up to 2,000 characters." });
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ message: "Post not found." });
  post.replies.push({ author: req.user.id, body: body.trim() });
  await post.save();
  await post.populate("replies.author", "name avatarUrl role");
  res.json(post);
};

export const toggleLike = async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ message: "Post not found." });
  const liked = post.likes.some((id) => id.toString() === req.user.id);
  if (liked) post.likes = post.likes.filter((id) => id.toString() !== req.user.id);
  else post.likes.push(req.user.id);
  await post.save();
  res.json({ liked: !liked, likes: post.likes.length });
};
