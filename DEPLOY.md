# Hosting Dungeon Escape Online (PC & Android + VOIP)

`server/index.js` serves the built frontend (`dist/`), Socket.IO multiplayer, WebRTC VOIP signaling, and `/api/ice-servers` from **one single HTTPS port**. Friends on PC and Android only need **one link**.

> **Important:** Microphone access (`getUserMedia`) for **VOIP** requires **`https://`** (or `http://localhost`). Deploying online automatically gives you an HTTPS URL so Android Chrome voice chat works everywhere!

---

## Step 1 — Push the Project to GitHub
This folder is not yet a Git repository. Initialize it and push to a new GitHub repo:
```powershell
git init
git add .
git commit -m "Ready for deployment"
git branch -M main
git remote add origin https://github.com/<your-username>/dungeon-escape.git
git push -u origin main
```

---

## Step 2 — Deploy Online (Choose One)

### Option A: Render (Easiest, Free HTTPS Tier)
A ready-to-use [`render.yaml`](./render.yaml) Blueprint is included.
1. Go to [render.com](https://render.com) → **New +** → **Blueprint**.
2. Select your `dungeon-escape` GitHub repository.
3. Click **Apply** — Render installs dependencies, runs `npm run build`, starts `npm start`, and monitors `/health`.
4. Share your `https://dungeon-escape.onrender.com` link with friends!

*(Or create a manual **Web Service** with Build Command `npm ci --include=dev && npm run build`, Start Command `npm start`, and Health Check Path `/health`.)*

### Option B: Railway
1. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
2. Railway auto-detects the [`Dockerfile`](./Dockerfile) (or Node scripts) and assigns an `https://` URL automatically.

### Option C: Docker (Fly.io, Cloud Run, VPS, or Local)
```powershell
docker build -t dungeon-escape .
docker run -p 3001:3001 dungeon-escape
```

---

## Optional: Environment Variables (VOIP TURN & Security)
See [`.env.example`](./.env.example). No rebuild is required when you add or change these in your host dashboard:
- `ALLOWED_ORIGINS` — Lock down Socket.IO CORS to your deployed URL (e.g. `https://dungeon-escape.onrender.com`).
- `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` — Enable a TURN relay server so WebRTC voice chat works reliably across strict mobile carrier NATs (Wi-Fi ↔ 4G/5G). `GET /api/ice-servers` serves them automatically when set.

---

## Quick Local Production Test (Before Pushing)
```powershell
npm.cmd run build
npm.cmd start
```
Then open `http://localhost:3001` (multiplayer + VOIP work on `localhost`). Verify `http://localhost:3001/health` returns `{"ok":true,...}`.

> **Android Install Tip:** Open your deployed `https://` URL in Android Chrome → tap **⋮ → Add to Home Screen** to launch Dungeon Escape in fullscreen landscape mode like a native app.

> **Free Tier Note:** Render's free plan sleeps after ~15 minutes of inactivity, so the first visit after idle may take ~30–60 seconds to wake up.
