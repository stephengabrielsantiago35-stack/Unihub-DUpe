import mongoose from "mongoose";

// The shape of one assignment in the "assignments" collection in MongoDB.
// Same six fields as before; this file now also holds the validation rules,
// each with a friendly message that the API sends back when a rule is broken.
//   - [value, "message"] is Mongoose's way of attaching a custom error message
//   - trim: true removes spaces at the start/end, so a title of "   " counts as empty
const assignmentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Title is required"],
    trim: true,
    maxlength: [200, "Title must be 200 characters or fewer"],
  },
  module: {
    type: String,
    default: "",
    trim: true,
    maxlength: [100, "Module must be 100 characters or fewer"],
  },
  dueDate: {
    type: Date,
    required: [true, "Due date is required"],
  },
  notes: {
    type: String,
    default: "",
    trim: true,
    maxlength: [2000, "Notes must be 2000 characters or fewer"],
  },
  status: {
    type: String,
    enum: {
      values: ["todo", "in-progress", "done"],
      message: "Status must be todo, in-progress or done",
    },
    default: "todo",
  },
  // The student who owns this assignment (links to the User collection)
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
});

// Index for the list query in assignmentController.js:
//   Assignment.find({ owner: req.user.id }).sort("dueDate")
// Without it, MongoDB reads EVERY assignment in the collection to find one
// student's work. With it, MongoDB jumps straight to that student's assignments,
// already in due-date order, so no extra sorting is needed.
//   owner: 1   -> group entries by student first
//   dueDate: 1 -> then order each student's entries by due date (1 = ascending)
// Mongoose creates this index in MongoDB automatically when the server starts.
assignmentSchema.index({ owner: 1, dueDate: 1 });

export default mongoose.model("Assignment", assignmentSchema);
