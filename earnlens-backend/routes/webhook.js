// routes/webhook.js - Lemon Squeezy payment webhooks
// This is how your backend knows when someone paid

const express = require("express");
const crypto = require("crypto");
const router = express.Router();

const { setUserProByEmail, cancelUserPro } = require("../database");

const WEBHOOK_SECRET = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;

// ─── POST /webhook/lemonsqueezy ───────────────────────────────────────────────
router.post("/lemonsqueezy", express.raw({ type: "application/json" }), async (req, res) => {
  // Always respond 200 fast to acknowledge receipt
  res.status(200).json({ received: true });

  try {
    // 1. Verify the webhook signature (security - make sure it's really from LemonSqueezy)
    const signature = req.headers["x-signature"];
    if (WEBHOOK_SECRET && signature) {
      const hmac = crypto.createHmac("sha256", WEBHOOK_SECRET);
      const digest = hmac.update(req.body).digest("hex");
      if (digest !== signature) {
        console.warn("⚠️ Webhook signature mismatch - ignoring");
        return;
      }
    }

    // 2. Parse the event
    const event = JSON.parse(req.body.toString());
    const eventName = event.meta?.event_name;
    const data = event.data?.attributes;

    console.log(`📦 Webhook received: ${eventName}`);

    // 3. Handle different payment events
    switch (eventName) {

      // User just paid! Make them Pro.
      case "order_created": {
        const email = data?.user_email;
        const orderId = event.data?.id;
        const customerId = data?.customer_id?.toString();

        if (!email) break;

        // Lifetime deal = no expiry (null)
        await setUserProByEmail(email, `order_${orderId}`, customerId, null);
        console.log(`✅ Lifetime Pro activated for: ${email}`);
        break;
      }

      // Subscription started
      case "subscription_created": {
        const email = data?.user_email;
        const subscriptionId = event.data?.id?.toString();
        const customerId = data?.customer_id?.toString();
        const renewsAt = data?.renews_at ? new Date(data.renews_at) : null;

        if (!email) break;

        await setUserProByEmail(email, subscriptionId, customerId, renewsAt);
        console.log(`✅ Subscription Pro activated for: ${email}`);
        break;
      }

      // Subscription renewed - update expiry date
      case "subscription_updated": {
        const subscriptionId = event.data?.id?.toString();
        const renewsAt = data?.renews_at ? new Date(data.renews_at) : null;

        if (!subscriptionId || !renewsAt) break;

        // Update expiry without changing other fields
        const { pool } = require("../database");
        await pool.query(
          "UPDATE users SET pro_expires_at = $1, updated_at = NOW() WHERE lemonsqueezy_subscription_id = $2",
          [renewsAt, subscriptionId]
        );
        console.log(`🔄 Subscription renewed, new expiry: ${renewsAt}`);
        break;
      }

      // Subscription cancelled or expired - revoke Pro
      case "subscription_expired":
      case "subscription_cancelled": {
        const subscriptionId = event.data?.id?.toString();
        if (!subscriptionId) break;

        const user = await cancelUserPro(subscriptionId);
        if (user) {
          console.log(`❌ Pro cancelled for: ${user.email}`);
        }
        break;
      }

      default:
        console.log(`ℹ️ Unhandled event: ${eventName}`);
    }

  } catch (err) {
    console.error("Webhook processing error:", err);
  }
});

module.exports = router;
