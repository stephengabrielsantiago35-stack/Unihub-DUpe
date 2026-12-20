import mongoose from "mongoose";
const eventSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: "", trim: true, maxlength: 2000 },
  date: { type: Date, required: true },
  location: { type: String, default: "", trim: true, maxlength: 200 },
  category: { type: String, default: "Other", trim: true, maxlength: 60 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
}, { timestamps: true });
export default mongoose.model("Event", eventSchema);
