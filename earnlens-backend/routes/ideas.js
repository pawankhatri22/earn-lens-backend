// routes/ideas.js - Saved ideas vault (cloud sync for Pro users)

const express = require("express");
const router = express.Router();

const { requireAuth, isProActive } = require("../auth");
const { saveIdea, getUserIdeas, deleteIdea } = require("../database");

// ─── GET /ideas ───────────────────────────────────────────────────────────────
router.get("/", requireAuth, async (req, res) => {
  try {
    const ideas = await getUserIdeas(req.user.id);
    return res.json({ success: true, ideas });
  } catch (err) {
    console.error("Get ideas error:", err);
    return res.status(500).json({ error: "Failed to fetch ideas" });
  }
});

// ─── POST /ideas ──────────────────────────────────────────────────────────────
router.post("/", requireAuth, async (req, res) => {
  try {
    // Cloud vault sync is a Pro feature
    if (!isProActive(req.user)) {
      return res.status(403).json({
        error: "Cloud vault sync is a Pro feature",
        code: "PRO_REQUIRED",
        upgradeUrl: process.env.UPGRADE_URL || "https://earnlens.lemonsqueezy.com",
      });
    }

    const { domain, idea } = req.body;
    if (!idea || !idea.title) {
      return res.status(400).json({ error: "Invalid idea data" });
    }

    const saved = await saveIdea(req.user.id, domain, idea);
    return res.status(201).json({ success: true, idea: saved });
  } catch (err) {
    console.error("Save idea error:", err);
    return res.status(500).json({ error: "Failed to save idea" });
  }
});

// ─── DELETE /ideas/:id ────────────────────────────────────────────────────────
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const deleted = await deleteIdea(req.params.id, req.user.id);
    if (!deleted) {
      return res.status(404).json({ error: "Idea not found" });
    }
    return res.json({ success: true });
  } catch (err) {
    console.error("Delete idea error:", err);
    return res.status(500).json({ error: "Failed to delete idea" });
  }
});

module.exports = router;
