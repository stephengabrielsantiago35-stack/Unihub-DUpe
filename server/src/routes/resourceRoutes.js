import { Router } from "express";
import { listResources, createResource } from "../controllers/resourceController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
const r = Router();
r.get("/", asyncHandler(listResources));
r.post("/", protect, asyncHandler(createResource));
export default r;
