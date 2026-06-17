import mongoose from "mongoose";

const commentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    authorName: { type: String, required: true },
    authorAvatar: { type: String, default: "" },
    text: { type: String, required: true },
  },
  { timestamps: true }
);

const socialPostSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    authorName: { type: String, required: true },
    authorAvatar: { type: String, default: "" },
    caption: { type: String, default: "" },
    mediaUrl: { type: String, default: "" },
    mediaType: { type: String, enum: ["image", "video", "none"], default: "none" },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    shares: { type: Number, default: 0 },
    comments: [commentSchema],
  },
  { timestamps: true }
);

export default mongoose.model("SocialPost", socialPostSchema);
