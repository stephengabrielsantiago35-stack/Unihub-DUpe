import { Router } from "express";
import { listEvents, createEvent, rsvpEvent } from "../controllers/eventController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
const r = Router();
r.get("/", asyncHandler(listEvents));
r.post("/", protect, asyncHandler(createEvent));
r.post("/:id/rsvp", protect, asyncHandler(rsvpEvent));
export default r;
