// auth.js - JWT middleware and helpers

const jwt = require("jsonwebtoken");
const { getUserById } = require("./database");

const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret-change-in-production";
const JWT_EXPIRES = "30d"; // tokens last 30 days

// Generate a JWT token for a user
function generateToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

// Middleware: require valid token (blocks request if not authenticated)
async function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: "Authentication required", code: "NO_TOKEN" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await getUserById(decoded.userId);
    if (!user) {
      return res.status(401).json({ error: "User not found", code: "USER_NOT_FOUND" });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token", code: "INVALID_TOKEN" });
  }
}

// Middleware: optionally attach user if token present (doesn't block if not)
async function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await getUserById(decoded.userId);
    req.user = user || null;
  } catch {
    req.user = null;
  }
  next();
}

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    return header.slice(7);
  }
  return null;
}

// Check if a user's pro status is still valid
function isProActive(user) {
  if (!user.is_pro) return false;
  if (!user.pro_expires_at) return true; // lifetime deal
  return new Date(user.pro_expires_at) > new Date();
}

module.exports = { generateToken, requireAuth, optionalAuth, isProActive };
