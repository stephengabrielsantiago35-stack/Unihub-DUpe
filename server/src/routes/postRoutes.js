import { Router } from "express";
import { listPosts, createPost, replyPost, toggleLike } from "../controllers/postController.js";
import { protect } from "../middleware/auth.js";
const r = Router();
r.get("/", listPosts);
r.post("/", protect, createPost);
r.post("/:id/reply", protect, replyPost);
r.post("/:id/like", protect, toggleLike);
export default r;