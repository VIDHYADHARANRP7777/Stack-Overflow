import express from "express";
import auth from "../middleware/auth.js";
import { getPlans, createOrder, verifyPayment, getMyPlan } from "../controller/subscription.js";

const router = express.Router();
router.get("/plans", getPlans);
router.post("/create-order", auth, createOrder);
router.post("/verify-payment", auth, verifyPayment);
router.get("/my-plan", auth, getMyPlan);

export default router;
