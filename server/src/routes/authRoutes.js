import { Router } from "express";
import { register, verifyEmail, resendEmailCode, login, me, updateProfile, deleteAccount, startOAuth, finishOAuth } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const r = Router();
r.post("/register", asyncHandler(register));
r.post("/verify-email", asyncHandler(verifyEmail));
r.post("/resend-email-code", asyncHandler(resendEmailCode));
r.post("/login", asyncHandler(login));
r.get("/me", protect, asyncHandler(me));
r.put("/me", protect, asyncHandler(updateProfile));
r.delete("/me", protect, asyncHandler(deleteAccount));
r.get("/google", startOAuth("google"));
r.get("/google/callback", finishOAuth("google"));
r.get("/microsoft", startOAuth("microsoft"));
r.get("/microsoft/callback", finishOAuth("microsoft"));
export default r;
