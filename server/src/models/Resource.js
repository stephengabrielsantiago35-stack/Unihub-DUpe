import mongoose from "mongoose";
const resourceSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, default: "", trim: true, maxlength: 2000 },
  url: { type: String, required: true },
  subject: { type: String, default: "", trim: true, maxlength: 100 },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now },
});
export default mongoose.model("Resource", resourceSchema);
