import { Router } from "express";
import { listStudents, getStudent } from "../controllers/studentController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const r = Router();
r.use(protect);
r.get("/", asyncHandler(listStudents));
r.get("/:id", asyncHandler(getStudent));
export default r;
