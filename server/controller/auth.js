import mongoose from "mongoose";
import user from "../models/auth.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";

// In-memory OTP store { email: { otp, expiresAt } }
const otpStore = {};
// forgot-password daily limit { email: dateString }
const forgotPasswordLog = {};

// ── Mailer ──────────────────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});

async function sendMail(to, subject, html) {
  await transporter.sendMail({ from: process.env.EMAIL_USER, to, subject, html });
}

// ── Signup ───────────────────────────────────────────────────────────────────
export const Signup = async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const existinguser = await user.findOne({ email });
    if (existinguser) return res.status(404).json({ message: "User already exist" });
    const hashpassword = await bcrypt.hash(password, 12);
    const newuser = await user.create({ name, email, password: hashpassword });
    const token = jwt.sign(
      { email: newuser.email, id: newuser._id },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    res.status(200).json({ data: newuser, token });
  } catch (error) {
    res.status(500).json("something went wrong..");
  }
};

// ── Login ────────────────────────────────────────────────────────────────────
export const Login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const existinguser = await user.findOne({ email });
    if (!existinguser) return res.status(404).json({ message: "User does not exist" });
    const ispasswordcrct = await bcrypt.compare(password, existinguser.password);
    if (!ispasswordcrct) return res.status(400).json({ message: "Invalid password" });
    const token = jwt.sign(
      { email: existinguser.email, id: existinguser._id },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    res.status(200).json({ data: existinguser, token });
  } catch (error) {
    res.status(500).json("something went wrong..");
  }
};

// ── Get all users ────────────────────────────────────────────────────────────
export const getallusers = async (req, res) => {
  try {
    const alluser = await user.find();
    res.status(200).json({ data: alluser });
  } catch (error) {
    res.status(500).json("something went wrong..");
  }
};

// ── Update profile ───────────────────────────────────────────────────────────
export const updateprofile = async (req, res) => {
  const { id: _id } = req.params;
  const { name, about, tags } = req.body.editForm;
  if (!mongoose.Types.ObjectId.isValid(_id))
    return res.status(400).json({ message: "User unavailable" });
  try {
    const updateprofile = await user.findByIdAndUpdate(
      _id,
      { $set: { name, about, tags } },
      { new: true }
    );
    res.status(200).json({ data: updateprofile });
  } catch (error) {
    res.status(500).json("something went wrong..");
  }
};

// ── TASK 2: Forgot Password ──────────────────────────────────────────────────
// Password generator: only upper + lower letters, no numbers/special chars
function generatePassword(length = 12) {
  const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const lower = "abcdefghijklmnopqrstuvwxyz";
  const all = upper + lower;
  let pwd = "";
  // Ensure at least one upper and one lower
  pwd += upper[Math.floor(Math.random() * upper.length)];
  pwd += lower[Math.floor(Math.random() * lower.length)];
  for (let i = 2; i < length; i++) {
    pwd += all[Math.floor(Math.random() * all.length)];
  }
  return pwd.split("").sort(() => Math.random() - 0.5).join("");
}

export const forgotPassword = async (req, res) => {
  const { emailOrPhone } = req.body;
  if (!emailOrPhone)
    return res.status(400).json({ message: "Email or phone is required" });

  try {
    // Daily limit check
    const today = new Date().toDateString();
    const key = String(emailOrPhone).toLowerCase();
    if (forgotPasswordLog[key] === today) {
      return res.status(429).json({
        message: "You can use this option only one time per day.",
      });
    }

    // Find user by email or phone
    const foundUser = await user.findOne({
      $or: [{ email: emailOrPhone }, { phone: emailOrPhone }],
    });
    if (!foundUser) return res.status(404).json({ message: "User not found" });

    // Generate new password (letters only)
    const newPassword = generatePassword(12);
    const hashed = await bcrypt.hash(newPassword, 12);
    await user.findByIdAndUpdate(foundUser._id, { password: hashed });

    // Log usage
    forgotPasswordLog[key] = today;

    // Send email
    await sendMail(
      foundUser.email,
      "Your New Password - StackOverflow Clone",
      `<h2>Password Reset</h2>
       <p>Your new password is: <strong>${newPassword}</strong></p>
       <p>This password contains only letters. Please change it after logging in.</p>`
    );

    res.status(200).json({ message: "New password sent to your registered email." });
  } catch (error) {
    console.error(error);
    res.status(500).json("something went wrong..");
  }
};
