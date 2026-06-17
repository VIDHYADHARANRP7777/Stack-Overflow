import Razorpay from "razorpay";
import crypto from "crypto";
import nodemailer from "nodemailer";
import User from "../models/auth.js";
import Subscription from "../models/subscription.js";

const PLANS = {
  free:   { name: "Free",   price: 0,    dailyLimit: 1,        currency: "INR" },
  bronze: { name: "Bronze", price: 100,  dailyLimit: 5,        currency: "INR" },
  silver: { name: "Silver", price: 300,  dailyLimit: 10,       currency: "INR" },
  gold:   { name: "Gold",   price: 1000, dailyLimit: Infinity, currency: "INR" },
};

// Lazy Razorpay init (avoids crash when env vars not loaded at import time)
let razorpayInstance = null;
function getRazorpay() {
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayInstance;
}

// IST payment window: 10:00 AM – 11:00 AM IST
function isPaymentWindowOpen() {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffset);
  const total = istDate.getUTCHours() * 60 + istDate.getUTCMinutes();
  return total >= 600 && total < 660;
}

// Mailer
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});

async function sendInvoiceEmail(userEmail, userName, plan, amount, paymentId, endDate) {
  const planInfo = PLANS[plan];
  const limitText = planInfo.dailyLimit === Infinity ? "Unlimited" : String(planInfo.dailyLimit);
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #ddd;border-radius:8px;overflow:hidden;">
      <div style="background:#f48024;padding:20px;text-align:center;">
        <h1 style="color:white;margin:0;">StackOverflow Clone</h1>
        <p style="color:white;margin:5px 0;">Subscription Invoice</p>
      </div>
      <div style="padding:30px;">
        <h2>Thank you, ${userName}!</h2>
        <p>Your subscription has been activated successfully.</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0;">
          <tr style="background:#f8f9fa;"><td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Plan</td><td style="padding:10px;border:1px solid #ddd;">${planInfo.name} Plan</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Amount Paid</td><td style="padding:10px;border:1px solid #ddd;">₹${amount}</td></tr>
          <tr style="background:#f8f9fa;"><td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Daily Limit</td><td style="padding:10px;border:1px solid #ddd;">${limitText} questions/day</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Payment ID</td><td style="padding:10px;border:1px solid #ddd;">${paymentId}</td></tr>
          <tr style="background:#f8f9fa;"><td style="padding:10px;border:1px solid #ddd;font-weight:bold;">Valid Until</td><td style="padding:10px;border:1px solid #ddd;">${new Date(endDate).toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric"})}</td></tr>
        </table>
        <p style="color:#666;font-size:14px;">This is your official invoice. Keep it for your records.</p>
      </div>
    </div>`;
  await transporter.sendMail({ from: process.env.EMAIL_USER, to: userEmail, subject: `Invoice - ${planInfo.name} Plan Subscription`, html });
}

export const getPlans = (req, res) => {
  res.json({ success: true, plans: PLANS });
};

export const createOrder = async (req, res) => {
  if (!isPaymentWindowOpen()) {
    return res.status(403).json({ success: false, message: "Payments are only allowed between 10:00 AM and 11:00 AM IST." });
  }
  const { plan } = req.body;
  const planInfo = PLANS[plan];
  if (!planInfo) return res.status(400).json({ success: false, message: "Invalid plan" });
  if (planInfo.price === 0) return res.status(400).json({ success: false, message: "Free plan does not require payment" });
  try {
    const rzp = getRazorpay();
    const order = await rzp.orders.create({
      amount: planInfo.price * 100,
      currency: "INR",
      receipt: `sub_${req.userId}_${Date.now()}`,
      notes: { plan, userId: req.userId },
    });
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 1);
    await Subscription.create({ userId: req.userId, plan, amount: planInfo.price, razorpayOrderId: order.id, status: "pending", endDate });
    res.json({ success: true, orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to create order" });
  }
};

export const verifyPayment = async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } = req.body;
  const hmac = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET);
  hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
  if (hmac.digest("hex") !== razorpay_signature) {
    return res.status(400).json({ success: false, message: "Payment verification failed" });
  }
  try {
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 1);
    await Subscription.findOneAndUpdate({ razorpayOrderId: razorpay_order_id }, { razorpayPaymentId: razorpay_payment_id, status: "active" });
    const userDoc = await User.findByIdAndUpdate(req.userId,
      { "subscription.plan": plan, "subscription.validUntil": endDate, "subscription.razorpaySubscriptionId": razorpay_payment_id },
      { new: true }
    );
    await sendInvoiceEmail(userDoc.email, userDoc.name, plan, PLANS[plan].price, razorpay_payment_id, endDate);
    res.json({ success: true, message: "Payment verified. Subscription activated!", plan, endDate });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to activate subscription" });
  }
};

export const getMyPlan = async (req, res) => {
  try {
    const userDoc = await User.findById(req.userId).select("subscription");
    if (!userDoc) return res.status(404).json({ success: false, message: "User not found" });
    let plan = userDoc.subscription?.plan || "free";
    const validUntil = userDoc.subscription?.validUntil;
    if (plan !== "free" && validUntil && new Date(validUntil) < new Date()) {
      plan = "free";
      await User.findByIdAndUpdate(req.userId, { "subscription.plan": "free" });
    }
    res.json({ success: true, plan, dailyLimit: PLANS[plan].dailyLimit === Infinity ? -1 : PLANS[plan].dailyLimit, validUntil });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to get plan" });
  }
};

export const checkQuestionLimit = async (req, res, next) => {
  try {
    const userDoc = await User.findById(req.userId);
    if (!userDoc) return res.status(401).json({ message: "Unauthorized" });
    let plan = userDoc.subscription?.plan || "free";
    const validUntil = userDoc.subscription?.validUntil;
    if (plan !== "free" && validUntil && new Date(validUntil) < new Date()) {
      plan = "free";
      await User.findByIdAndUpdate(req.userId, { "subscription.plan": "free" });
    }
    const limit = PLANS[plan].dailyLimit;
    if (limit === Infinity) return next();
    const today = new Date().toDateString();
    const qc = userDoc.questionCount;
    const usedToday = qc?.date === today ? qc.count : 0;
    if (usedToday >= limit) {
      return res.status(429).json({
        message: `Daily question limit reached (${limit}/day on ${plan} plan). Upgrade your plan for more.`,
      });
    }
    await User.findByIdAndUpdate(req.userId, { "questionCount.date": today, "questionCount.count": usedToday + 1 });
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "something went wrong.." });
  }
};
