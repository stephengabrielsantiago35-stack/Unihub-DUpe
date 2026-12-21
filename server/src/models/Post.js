import mongoose from "mongoose";
const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  body: { type: String, required: true, trim: true, maxlength: 5000 },
  tags: { type: [{ type: String, trim: true, maxlength: 40 }], default: [] },
  category: { type: String, default: "General", trim: true, maxlength: 60 },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  replies: [{ author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, body: { type: String, required: true, trim: true, maxlength: 2000 }, createdAt: { type: Date, default: Date.now } }],
  createdAt: { type: Date, default: Date.now },
});
export default mongoose.model("Post", postSchema);
