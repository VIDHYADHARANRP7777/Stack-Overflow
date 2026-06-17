import Mainlayout from "@/layout/Mainlayout";
import { useAuth } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";

declare global { interface Window { Razorpay: any; } }

const PLANS = [
  { key: "free",   name: "Free",   price: 0,    color: "bg-gray-100 border-gray-300",   badge: "bg-gray-200 text-gray-700",   limit: "1 question/day",      features: ["1 question per day", "Unlimited answers", "Vote on questions"] },
  { key: "bronze", name: "Bronze", price: 100,  color: "bg-orange-50 border-orange-300", badge: "bg-orange-200 text-orange-800", limit: "5 questions/day",  features: ["5 questions per day", "Unlimited answers", "Priority support"] },
  { key: "silver", name: "Silver", price: 300,  color: "bg-gray-50 border-gray-400",    badge: "bg-gray-300 text-gray-800",   limit: "10 questions/day",     features: ["10 questions per day", "Unlimited answers", "Premium badge"] },
  { key: "gold",   name: "Gold",   price: 1000, color: "bg-yellow-50 border-yellow-400", badge: "bg-yellow-300 text-yellow-900", limit: "Unlimited",       features: ["Unlimited questions", "Unlimited answers", "Gold badge", "Priority support"] },
];

const SubscriptionPage = () => {
  const { user } = useAuth();
  const router = useRouter();
  const [currentPlan, setCurrentPlan] = useState("free");
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [isWindowOpen, setIsWindowOpen] = useState(false);

  useEffect(() => {
    // Check if current time is within payment window (10–11 AM IST)
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(now.getTime() + istOffset);
    const h = istDate.getUTCHours(), m = istDate.getUTCMinutes();
    const total = h * 60 + m;
    setIsWindowOpen(total >= 600 && total < 660);

    if (user) {
      axiosInstance.get("/api/subscription/my-plan")
        .then(res => { setCurrentPlan(res.data.plan); setValidUntil(res.data.validUntil); })
        .catch(() => {});
    }
  }, [user]);

  const loadRazorpay = () =>
    new Promise<boolean>((resolve) => {
      if (window.Razorpay) { resolve(true); return; }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleSubscribe = async (planKey: string) => {
    if (!user) { toast.error("Please login to subscribe"); router.push("/auth"); return; }
    if (!isWindowOpen) {
      toast.error("Payments are only allowed between 10:00 AM and 11:00 AM IST.");
      return;
    }
    setLoading(planKey);
    try {
      const loaded = await loadRazorpay();
      if (!loaded) { toast.error("Failed to load payment gateway"); return; }

      const orderRes = await axiosInstance.post("/api/subscription/create-order", { plan: planKey });
      const { orderId, amount, currency, keyId } = orderRes.data;

      const options = {
        key: keyId,
        amount,
        currency,
        name: "StackOverflow Clone",
        description: `${planKey.charAt(0).toUpperCase() + planKey.slice(1)} Plan Subscription`,
        order_id: orderId,
        handler: async (response: any) => {
          try {
            const verifyRes = await axiosInstance.post("/api/subscription/verify-payment", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              plan: planKey,
            });
            toast.success(verifyRes.data.message || "Subscription activated! Invoice sent to email.");
            setCurrentPlan(planKey);
          } catch (err: any) {
            toast.error(err.response?.data?.message || "Payment verification failed");
          }
        },
        prefill: { name: (user as any).name, email: (user as any).email },
        theme: { color: "#f48024" },
        modal: { ondismiss: () => setLoading(null) },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to initiate payment");
    } finally {
      setLoading(null);
    }
  };

  return (
    <Mainlayout>
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-gray-900 mb-3">Choose Your Plan</h1>
          <p className="text-gray-600">Unlock more questions per day with a premium subscription.</p>

          {!isWindowOpen && (
            <div className="mt-4 mx-auto max-w-xl bg-yellow-50 border border-yellow-300 rounded-lg p-4 text-sm text-yellow-800">
              ⚠️ Payments are only available between <strong>10:00 AM – 11:00 AM IST</strong>.
              Come back during that window to subscribe.
            </div>
          )}

          {currentPlan !== "free" && validUntil && (
            <div className="mt-4 mx-auto max-w-sm bg-green-50 border border-green-300 rounded-lg p-3 text-sm text-green-800">
              ✅ Active plan: <strong>{currentPlan.charAt(0).toUpperCase() + currentPlan.slice(1)}</strong> — valid until{" "}
              {new Date(validUntil).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLANS.map((plan) => (
            <div
              key={plan.key}
              className={`border-2 rounded-xl p-6 flex flex-col ${plan.color} ${currentPlan === plan.key ? "ring-2 ring-blue-500" : ""}`}
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-gray-900">{plan.name}</h2>
                {currentPlan === plan.key && (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${plan.badge}`}>Current</span>
                )}
              </div>
              <div className="mb-4">
                {plan.price === 0 ? (
                  <span className="text-3xl font-bold text-gray-900">Free</span>
                ) : (
                  <span className="text-3xl font-bold text-gray-900">₹{plan.price}<span className="text-sm font-normal text-gray-500">/mo</span></span>
                )}
              </div>
              <p className="text-sm font-semibold text-orange-600 mb-4">{plan.limit}</p>
              <ul className="text-sm text-gray-600 space-y-2 flex-1 mb-6">
                {plan.features.map(f => (
                  <li key={f} className="flex items-center gap-2">
                    <span className="text-green-500 font-bold">✓</span>{f}
                  </li>
                ))}
              </ul>

              {plan.key === "free" ? (
                <button
                  disabled
                  className="w-full py-2 rounded-lg bg-gray-200 text-gray-500 text-sm font-medium cursor-not-allowed"
                >
                  Default Plan
                </button>
              ) : currentPlan === plan.key ? (
                <button
                  disabled
                  className="w-full py-2 rounded-lg bg-green-100 text-green-700 text-sm font-medium cursor-not-allowed"
                >
                  Active
                </button>
              ) : (
                <button
                  onClick={() => handleSubscribe(plan.key)}
                  disabled={loading === plan.key || !isWindowOpen}
                  className="w-full py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading === plan.key ? "Processing..." : isWindowOpen ? `Subscribe ₹${plan.price}` : "Unavailable"}
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-8 bg-gray-50 border border-gray-200 rounded-lg p-5 text-sm text-gray-600">
          <h3 className="font-semibold text-gray-800 mb-2">Payment Information</h3>
          <ul className="space-y-1 list-disc list-inside">
            <li>Payments are processed securely via <strong>Razorpay</strong>.</li>
            <li>Payments are only allowed between <strong>10:00 AM – 11:00 AM IST</strong>.</li>
            <li>An invoice will be emailed to you upon successful payment.</li>
            <li>Subscriptions are valid for <strong>1 month</strong> from the date of payment.</li>
          </ul>
        </div>
      </div>
    </Mainlayout>
  );
};

export default SubscriptionPage;
