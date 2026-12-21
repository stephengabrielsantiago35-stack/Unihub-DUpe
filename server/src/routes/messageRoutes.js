import { Router } from "express";
import { getConversation, listConversations, sendMessage } from "../controllers/messageController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const r = Router();
r.use(protect);
r.get("/", asyncHandler(listConversations));
r.get("/:studentId", asyncHandler(getConversation));
r.post("/:studentId", asyncHandler(sendMessage));
export default r;
