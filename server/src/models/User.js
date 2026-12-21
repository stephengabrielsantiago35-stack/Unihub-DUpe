import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  role: { type: String, enum: ["student", "admin"], default: "student" },
  password: { type: String, required: true },
  university: { type: String, default: "" },
  course: { type: String, default: "" },
  yearOfStudy: { type: String, enum: ["", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5+", "Postgraduate", "Other"], default: "" },
  avatarUrl: { type: String,default: ""},
  emailVerified: { type: Boolean, default: true },
  emailVerificationCodeHash: { type: String, default: "" },
  emailVerificationExpiresAt: { type: Date, default: null },
  emailVerificationAttempts: { type: Number, default: 0 },
  emailVerificationSentAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = function (entered) {
  return bcrypt.compare(entered, this.password);
};

export default mongoose.model("User", userSchema);
