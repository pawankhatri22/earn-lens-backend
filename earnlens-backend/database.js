// database.js - PostgreSQL connection and all queries

const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

// ─── Setup: create tables if they don't exist ────────────────────────────────

async function setupDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        is_pro BOOLEAN DEFAULT FALSE,
        pro_expires_at TIMESTAMP,
        lemonsqueezy_customer_id VARCHAR(255),
        lemonsqueezy_subscription_id VARCHAR(255),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS usage_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        fingerprint VARCHAR(255),
        date DATE DEFAULT CURRENT_DATE,
        count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, date),
        UNIQUE(fingerprint, date)
      );

      CREATE TABLE IF NOT EXISTS saved_ideas (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        domain VARCHAR(255),
        idea_data JSONB NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_usage_user_date ON usage_log(user_id, date);
      CREATE INDEX IF NOT EXISTS idx_usage_fp_date ON usage_log(fingerprint, date);
      CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_ideas(user_id);
    `);
    console.log("✅ Database tables ready");
  } catch (err) {
    console.error("❌ Database setup failed:", err.message);
    throw err;
  } finally {
    client.release();
  }
}

// ─── User queries ─────────────────────────────────────────────────────────────

async function createUser(email, passwordHash) {
  const result = await pool.query(
    "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, is_pro, created_at",
    [email.toLowerCase(), passwordHash]
  );
  return result.rows[0];
}

async function getUserByEmail(email) {
  const result = await pool.query(
    "SELECT * FROM users WHERE email = $1",
    [email.toLowerCase()]
  );
  return result.rows[0] || null;
}

async function getUserById(id) {
  const result = await pool.query(
    "SELECT id, email, is_pro, pro_expires_at, created_at FROM users WHERE id = $1",
    [id]
  );
  return result.rows[0] || null;
}

async function setUserPro(userId, subscriptionId, customerId, expiresAt) {
  const result = await pool.query(
    `UPDATE users 
     SET is_pro = TRUE, 
         lemonsqueezy_subscription_id = $2,
         lemonsqueezy_customer_id = $3,
         pro_expires_at = $4,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, email, is_pro`,
    [userId, subscriptionId, customerId, expiresAt]
  );
  return result.rows[0];
}

async function setUserProByEmail(email, subscriptionId, customerId, expiresAt) {
  const result = await pool.query(
    `UPDATE users 
     SET is_pro = TRUE, 
         lemonsqueezy_subscription_id = $2,
         lemonsqueezy_customer_id = $3,
         pro_expires_at = $4,
         updated_at = NOW()
     WHERE email = $1
     RETURNING id, email, is_pro`,
    [email.toLowerCase(), subscriptionId, customerId, expiresAt]
  );
  return result.rows[0];
}

async function cancelUserPro(subscriptionId) {
  const result = await pool.query(
    `UPDATE users 
     SET is_pro = FALSE, updated_at = NOW()
     WHERE lemonsqueezy_subscription_id = $1
     RETURNING id, email`,
    [subscriptionId]
  );
  return result.rows[0];
}

// ─── Usage tracking ───────────────────────────────────────────────────────────

// Get today's usage count for a logged-in user
async function getUserUsageToday(userId) {
  const result = await pool.query(
    "SELECT count FROM usage_log WHERE user_id = $1 AND date = CURRENT_DATE",
    [userId]
  );
  return result.rows[0]?.count || 0;
}

// Get today's usage count for anonymous user by fingerprint
async function getFingerprintUsageToday(fingerprint) {
  const result = await pool.query(
    "SELECT count FROM usage_log WHERE fingerprint = $1 AND date = CURRENT_DATE",
    [fingerprint]
  );
  return result.rows[0]?.count || 0;
}

// Increment usage for logged-in user
async function incrementUserUsage(userId) {
  await pool.query(
    `INSERT INTO usage_log (user_id, date, count) VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (user_id, date) DO UPDATE SET count = usage_log.count + 1`,
    [userId]
  );
}

// Increment usage for anonymous user
async function incrementFingerprintUsage(fingerprint) {
  await pool.query(
    `INSERT INTO usage_log (fingerprint, date, count) VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (fingerprint, date) DO UPDATE SET count = usage_log.count + 1`,
    [fingerprint]
  );
}

// ─── Saved ideas ──────────────────────────────────────────────────────────────

async function saveIdea(userId, domain, ideaData) {
  const result = await pool.query(
    "INSERT INTO saved_ideas (user_id, domain, idea_data) VALUES ($1, $2, $3) RETURNING *",
    [userId, domain, JSON.stringify(ideaData)]
  );
  return result.rows[0];
}

async function getUserIdeas(userId) {
  const result = await pool.query(
    "SELECT * FROM saved_ideas WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100",
    [userId]
  );
  return result.rows;
}

async function deleteIdea(ideaId, userId) {
  const result = await pool.query(
    "DELETE FROM saved_ideas WHERE id = $1 AND user_id = $2 RETURNING id",
    [ideaId, userId]
  );
  return result.rows[0];
}

module.exports = {
  pool,
  setupDatabase,
  createUser,
  getUserByEmail,
  getUserById,
  setUserPro,
  setUserProByEmail,
  cancelUserPro,
  getUserUsageToday,
  getFingerprintUsageToday,
  incrementUserUsage,
  incrementFingerprintUsage,
  saveIdea,
  getUserIdeas,
  deleteIdea,
};
