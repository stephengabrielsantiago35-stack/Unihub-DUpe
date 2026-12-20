import{Router}from"express";
import{register,login,me,startOAuth,finishOAuth}from"../controllers/authController.js";
import{protect}from"../middleware/auth.js";
const r=Router();
r.post("/register",register);r.post("/login",login);r.get("/me",protect,me);
r.get("/google",startOAuth("google"));r.get("/google/callback",finishOAuth("google"));
r.get("/microsoft",startOAuth("microsoft"));r.get("/microsoft/callback",finishOAuth("microsoft"));
export default r;