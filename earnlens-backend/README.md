# EarnLens Backend 🚀

Node.js backend for the EarnLens Chrome Extension.

## What this does
- Handles AI analysis calls (so your OpenRouter key stays secret)
- Tracks free tier usage (5 analyses/day per user)
- User signup + login with JWT tokens
- Pro user management via Lemon Squeezy webhooks
- Cloud idea vault for Pro users

---

## Deploy to Railway (15 minutes)

### Step 1 — Push to GitHub

```bash
cd earnlens-backend
git init
git add .
git commit -m "Initial EarnLens backend"
```

Go to github.com → New repository → name it `earnlens-backend` → copy the commands it gives you:
```bash
git remote add origin https://github.com/YOURUSERNAME/earnlens-backend.git
git push -u origin main
```

### Step 2 — Create Railway project

1. Go to **railway.app** → sign up with GitHub (free)
2. Click **"New Project"** → **"Deploy from GitHub repo"**
3. Select your `earnlens-backend` repo
4. Railway auto-detects Node.js and deploys it ✅

### Step 3 — Add PostgreSQL database

1. Inside your Railway project, click **"+ New"** → **"Database"** → **"PostgreSQL"**
2. Railway creates a database and links it automatically
3. Click the PostgreSQL service → **"Variables"** tab
4. Copy the `DATABASE_URL` value (looks like `postgresql://postgres:...`)

### Step 4 — Set environment variables

In Railway → your backend service → **"Variables"** tab, add these:

| Variable | Value |
|----------|-------|
| `OPENROUTER_API_KEY` | `sk-or-v1-your-key` |
| `JWT_SECRET` | Any long random string (e.g. go to randomkeygen.com) |
| `DATABASE_URL` | Auto-filled from PostgreSQL service |
| `FREE_DAILY_LIMIT` | `5` |
| `NODE_ENV` | `production` |
| `UPGRADE_URL` | Your Lemon Squeezy payment link (add later) |
| `LEMONSQUEEZY_WEBHOOK_SECRET` | From Lemon Squeezy (add later) |

### Step 5 — Get your backend URL

Railway gives you a URL like: `https://earnlens-backend-production.up.railway.app`

Test it:
```
https://your-url.up.railway.app/health
```
Should return: `{"status":"ok","service":"EarnLens API"}`

---

## Update the Chrome Extension

Once you have your Railway URL, update `popup.js` in the extension.

Change the `callBackendAPI` function to use YOUR backend instead of OpenRouter directly.

---

## API Endpoints

### Health Check
```
GET /health
```

### Auth
```
POST /auth/signup
Body: { "email": "user@example.com", "password": "123456" }
Response: { "token": "...", "user": { "id": "...", "email": "...", "isPro": false } }

POST /auth/login
Body: { "email": "user@example.com", "password": "123456" }
Response: { "token": "...", "user": { ... } }

GET /auth/me
Header: Authorization: Bearer <token>
Response: { "user": { "id": "...", "email": "...", "isPro": false } }
```

### Analyze
```
POST /analyze
Header: Authorization: Bearer <token>  (optional - works without for anonymous)
Body: {
  "pageContext": {
    "domain": "amazon.com",
    "title": "Amazon.com",
    "description": "...",
    "headings": "...",
    "cleanText": "..."
  },
  "fingerprint": "abc123"  (for anonymous rate tracking)
}
Response: {
  "ideas": [...],
  "usage": { "isPro": false, "used": 1, "limit": 5, "remaining": 4 }
}
```

### Ideas (Pro only)
```
GET /ideas
Header: Authorization: Bearer <token>

POST /ideas
Header: Authorization: Bearer <token>
Body: { "domain": "amazon.com", "idea": { ... } }

DELETE /ideas/:id
Header: Authorization: Bearer <token>
```

### Webhook
```
POST /webhook/lemonsqueezy
(Called automatically by Lemon Squeezy when payment happens)
```

---

## Set Up Lemon Squeezy Payments

1. Go to **lemonsqueezy.com** → create account
2. Create a **Store**
3. Create a **Product**:
   - Name: "EarnLens Pro"
   - Price: $7/month (add subscription) + $29 one-time (add variant)
4. Go to **Settings → Webhooks** → Add webhook:
   - URL: `https://your-railway-url.up.railway.app/webhook/lemonsqueezy`
   - Events: `order_created`, `subscription_created`, `subscription_updated`, `subscription_expired`, `subscription_cancelled`
   - Copy the signing secret → add to Railway as `LEMONSQUEEZY_WEBHOOK_SECRET`
5. Copy your product checkout URL → add to Railway as `UPGRADE_URL`

---

## Local Development

```bash
npm install
cp .env.example .env
# Fill in .env with your values
npm run dev
```

Requires: Node.js 18+, PostgreSQL running locally (or use Railway's DB URL directly)
