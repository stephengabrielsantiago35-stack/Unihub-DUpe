import mongoose from "mongoose";
const groupSchema = new mongoose.Schema({
  name: { type: String, required: true },
  subject: { type: String, required: true },
  course: { type: String, default: "" },
  meetingDetails: { type: String, default: "" },
  description: { type: String, default: "" },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  university: { type: String, default: "" },
  meeting: {
    id: { type: String, default: "" },
    active: { type: Boolean, default: false },
    host: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    startedAt: { type: Date },
  },
  sessions: [{ title: String, startsAt: Date, status: { type: String, enum: ["scheduled", "live", "completed", "missed"], default: "scheduled" }, meetingId: { type: String, default: "" }, createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" } }],
  createdAt: { type: Date, default: Date.now },
});
export default mongoose.model("StudyGroup", groupSchema);
