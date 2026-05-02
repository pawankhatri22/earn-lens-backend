// routes/analyze.js - Core AI analysis endpoint

const express = require("express");
const router = express.Router();

const { analyzeWebsite } = require("../ai");
const { optionalAuth, isProActive } = require("../auth");
const {
  getUserUsageToday,
  getFingerprintUsageToday,
  incrementUserUsage,
  incrementFingerprintUsage,
} = require("../database");

const FREE_DAILY_LIMIT = parseInt(process.env.FREE_DAILY_LIMIT) || 5;

// ─── POST /analyze ────────────────────────────────────────────────────────────
// Accepts page context, checks usage limits, returns AI ideas
router.post("/", optionalAuth, async (req, res) => {
  try {
    const { pageContext, fingerprint } = req.body;

    // Validate page context
    if (!pageContext || !pageContext.domain) {
      return res.status(400).json({ error: "Page context with domain is required" });
    }

    const user = req.user;
    const isPro = user ? isProActive(user) : false;

    // ── Rate limiting ──────────────────────────────────────────────────────────
    if (!isPro) {
      let usageToday = 0;

      if (user) {
        // Logged-in free user: track by user ID
        usageToday = await getUserUsageToday(user.id);
      } else if (fingerprint) {
        // Anonymous user: track by browser fingerprint
        usageToday = await getFingerprintUsageToday(fingerprint);
      }

      if (usageToday >= FREE_DAILY_LIMIT) {
        return res.status(429).json({
          error: "Daily limit reached",
          code: "LIMIT_REACHED",
          limit: FREE_DAILY_LIMIT,
          used: usageToday,
          message: `Free users get ${FREE_DAILY_LIMIT} analyses per day. Upgrade to Pro for unlimited access.`,
          upgradeUrl: process.env.UPGRADE_URL || "https://earnlens.lemonsqueezy.com",
        });
      }
    }

    // ── Call AI ────────────────────────────────────────────────────────────────
    const ideas = await analyzeWebsite(pageContext);

    // ── Track usage ────────────────────────────────────────────────────────────
    if (!isPro) {
      if (user) {
        await incrementUserUsage(user.id);
      } else if (fingerprint) {
        await incrementFingerprintUsage(fingerprint);
      }
    }

    // ── Get updated usage count ────────────────────────────────────────────────
    let usedToday = 0;
    if (!isPro) {
      if (user) {
        usedToday = await getUserUsageToday(user.id);
      } else if (fingerprint) {
        usedToday = await getFingerprintUsageToday(fingerprint);
      }
    }

    return res.json({
      success: true,
      ideas,
      usage: {
        isPro,
        used: isPro ? null : usedToday,
        limit: isPro ? null : FREE_DAILY_LIMIT,
        remaining: isPro ? null : Math.max(0, FREE_DAILY_LIMIT - usedToday),
      },
    });

  } catch (err) {
    console.error("Analyze error:", err.message);
    return res.status(500).json({ error: err.message || "Analysis failed. Please try again." });
  }
});

module.exports = router;
