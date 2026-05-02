// server.js - EarnLens Backend Main Entry Point

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { setupDatabase } = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ────────────────────────────────────────────────────────────────

// CORS - allow Chrome extension to call this API
app.use(cors({
  origin: "*", // Chrome extensions use chrome-extension:// origin
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

// Body parsing (skip for webhook route which needs raw body)
app.use((req, res, next) => {
  if (req.path === "/webhook/lemonsqueezy") return next();
  express.json({ limit: "50kb" })(req, res, next);
});

// Global rate limiter - max 100 requests per minute per IP
const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please slow down" },
});
app.use(globalLimiter);

// Stricter limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // max 20 login/signup attempts per 15 min
  message: { error: "Too many auth attempts, please try again later" },
});

// ─── Routes ───────────────────────────────────────────────────────────────────

// Health check - Railway uses this to know your server is alive
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "EarnLens API",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

// Core routes
app.use("/auth", authLimiter, require("./routes/auth"));
app.use("/analyze", require("./routes/analyze"));
app.use("/ideas", require("./routes/ideas"));
app.use("/webhook", require("./routes/webhook"));

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// ─── Start server ─────────────────────────────────────────────────────────────

async function start() {
  try {
    // Set up database tables first
    await setupDatabase();

    app.listen(PORT, () => {
      console.log(`
╔═══════════════════════════════════════╗
║   EarnLens Backend Running            ║
║   Port: ${PORT}                          ║
║   Health: http://localhost:${PORT}/health ║
╚═══════════════════════════════════════╝
      `);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

start();
