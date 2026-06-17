import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";
import userroutes from "./routes/auth.js";
import questionroute from "./routes/question.js";
import answerroutes from "./routes/answer.js";
import socialRoutes from "./routes/social.js";
import subscriptionRoutes from "./routes/subscription.js";

dotenv.config();
const app = express();

app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));
app.use(cors({ origin: process.env.CLIENT_URL || "*" }));

app.get("/", (req, res) => {
  res.send("Stackoverflow clone is running perfect");
});

app.use("/user", userroutes);
app.use("/question", questionroute);
app.use("/answer", answerroutes);
app.use("/api/social", socialRoutes);
app.use("/api/subscription", subscriptionRoutes);

const PORT = process.env.PORT || 5000;
const databaseurl = process.env.MONGODB_URL;

if (!databaseurl) {
  console.error(
    "❌ MONGODB_URL is not set. Create a server/.env file (see server/.env.example) " +
    "with a real MongoDB connection string, then restart the server."
  );
}

// Start the HTTP server immediately so routing/CORS work right away.
// (Previously app.listen() only ran *inside* the Mongo .then(), so if Mongo
// never connected, the server never started listening at all — meaning every
// frontend request, including the homepage question list, failed outright.)
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

if (databaseurl) {
  mongoose
    .connect(databaseurl, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(() => {
      console.log("✅ Connected to MongoDB");
    })
    .catch((err) => {
      console.error("❌ MongoDB connection error:", err.message);
      console.error("   Questions/posts/auth will not work until this is fixed.");
    });
}