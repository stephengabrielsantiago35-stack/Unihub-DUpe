import { Router } from "express";
import { deleteContent, deleteUser, listContent, listUsers } from "../controllers/adminController.js";
import { protect, requireAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const r = Router();
r.use(protect, requireAdmin);
r.get("/users", asyncHandler(listUsers));
r.delete("/users/:id", asyncHandler(deleteUser));
r.get("/content/:type", asyncHandler(listContent));
r.delete("/content/:type/:id", asyncHandler(deleteContent));
export default r;
