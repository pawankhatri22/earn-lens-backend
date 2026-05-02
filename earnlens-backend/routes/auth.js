// routes/auth.js - User signup, login, profile

const express = require("express");
const bcrypt = require("bcryptjs");
const router = express.Router();

const { createUser, getUserByEmail } = require("../database");
const { generateToken, requireAuth, isProActive } = require("../auth");

// ─── POST /auth/signup ────────────────────────────────────────────────────────
router.post("/signup", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    // Check if email already exists
    const existing = await getUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "Email already registered. Please log in." });
    }

    // Hash password and create user
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await createUser(email, passwordHash);

    const token = generateToken(user.id);

    return res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        isPro: false,
      },
    });
  } catch (err) {
    console.error("Signup error:", err);
    return res.status(500).json({ error: "Signup failed. Please try again." });
  }
});

// ─── POST /auth/login ─────────────────────────────────────────────────────────
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await getUserByEmail(email);
    if (!user) {
      // Don't reveal which field is wrong
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = generateToken(user.id);
    const proActive = isProActive(user);

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        isPro: proActive,
        proExpiresAt: user.pro_expires_at,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
});

// ─── GET /auth/me ─────────────────────────────────────────────────────────────
router.get("/me", requireAuth, async (req, res) => {
  try {
    const proActive = isProActive(req.user);
    return res.json({
      success: true,
      user: {
        id: req.user.id,
        email: req.user.email,
        isPro: proActive,
        proExpiresAt: req.user.pro_expires_at,
        createdAt: req.user.created_at,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch profile" });
  }
});

module.exports = router;
