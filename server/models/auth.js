import mongoose from "mongoose";

const userschema = mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
  password: { type: String, required: true },
  phone: { type: String, default: "" },
  about: { type: String },
  tags: { type: [String] },
  joinDate: { type: Date, default: Date.now },
  friends: { type: [String], default: [] },
  // Subscription fields
  subscription: {
    plan: { type: String, enum: ["free", "bronze", "silver", "gold"], default: "free" },
    validUntil: { type: Date, default: null },
    razorpaySubscriptionId: { type: String, default: "" },
  },
  // Daily question count tracking
  questionCount: {
    date: { type: String, default: "" },
    count: { type: Number, default: 0 },
  },
});

export default mongoose.model("user", userschema);
