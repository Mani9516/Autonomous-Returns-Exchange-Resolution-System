# Deploy the frontend on Vercel

Short version: import this GitHub repo in Vercel, set **Root Directory** to **`frontend`** *or* leave root as `.` and use the repo’s root **`vercel.json`** (it runs install/build inside `frontend/`). Add **`NEXT_PUBLIC_API_URL`**, then deploy. The **FastAPI** app must be hosted separately (Railway, Render, Fly, etc.).

This repo’s UI is the **Next.js app** in `frontend/`. The **Python API** (`backend/`) is not run by Vercel in this setup—you host the API elsewhere and point the UI at it.

## 1. Deploy the API first (required)

Pick any host that can run **uvicorn** (e.g. [Railway](https://railway.app), [Render](https://render.com), [Fly.io](https://fly.io), your own VPS). Example:

```bash
cd backend
pip install -r requirements.txt   # or your lockfile / Poetry flow
uvicorn main:app --host 0.0.0.0 --port 8000
```

Note your public HTTPS origin, e.g. `https://ares-api.railway.app`.

- CORS: `backend/main.py` already allows `*` for development; tighten `allow_origins` in production to your Vercel domain(s).

## 2. Create a Vercel project

1. Go to [vercel.com](https://vercel.com) → **Add New…** → **Project** → import your GitHub repo.
2. **Clear dashboard overrides:** Open **Settings → General → Build & Development**. If **Install Command**, **Build Command**, or **Output Directory** are set to custom values (for example `cd frontend && npm install`), click **Override** toggles off so the repo’s **`vercel.json`** is used. Stale overrides are the usual cause of **“No Next.js version detected”** or failed installs.
3. **Option A (recommended):** Under **Root Directory**, choose **`frontend`**. Framework: **Next.js**. With overrides cleared, defaults plus root **`vercel.json`** work: install runs in **`frontend/`** when the build cwd is already **`frontend`**.
4. **Option B:** Leave **Root Directory** as **`.`** (repository root). Root **`package.json`** lists **`next`** so Vercel can detect the framework; **`vercel.json`** runs **`npm install`** at the root (minimal `next`/`react`) and **`npm install --prefix frontend`**, then **`npm run build --prefix frontend`**.
5. Framework preset: **Next.js** (or rely on `"framework": "nextjs"` in `vercel.json`).

## 3. Environment variables

In the Vercel project → **Settings** → **Environment Variables**, add:

| Name | Value | Environments |
|------|--------|----------------|
| `NEXT_PUBLIC_API_URL` | Your API base URL, e.g. `https://ares-api.railway.app` | Production, Preview |

Redeploy after saving.

## 4. Deploy

Push to `main` (Vercel auto-builds if Git is connected), or from your machine:

```bash
cd frontend
npx vercel
```

Follow the prompts; for production: `npx vercel --prod`.

## 5. Smoke test

- Open your `*.vercel.app` URL.
- Customer portal / admin login should call `NEXT_PUBLIC_API_URL` (check browser **Network** tab if something fails).

## Troubleshooting

- **Local dev: `Cannot find module '../../segment'`** — Usually two copies of Next.js are installed (repo root `node_modules` plus `frontend/node_modules`). This repo does not use a root npm workspace: only run `npm install` inside `frontend/`. Remove the **root** `node_modules` directory, remove `frontend/.next`, stop all Node/Next processes if files are locked on Windows, then `cd frontend && npm install` and `npm run dev` again.
- **Build log shows `next build` OK but deploy still fails:** In **Project → Settings → General**, set **Root Directory** to **`frontend`**, clear **Output Directory** / **Build Command** overrides in the dashboard, and **delete the root `vercel.json`** so Vercel uses the default Next.js flow. Redeploy. (Keeping repo root as `.` with **`vercel.json`** + **`outputDirectory`: `frontend/.next`** is the alternative; if that errors, prefer Root Directory `frontend` only.)
- **`npm error path .../package.json` / ENOENT:** Vercel ran `npm install` at the repo root. Use **Root Directory** `frontend` or the root **`vercel.json`** `installCommand` / `buildCommand`.
- **API calls fail / CORS**: Ensure `NEXT_PUBLIC_API_URL` is correct and the backend allows your Vercel origin.
- **Build fails**: Run `npm run build` locally inside `frontend` and fix errors before pushing.
- **Turbopack / lockfile warnings**: `next.config.mjs` sets `turbopack.root` to this app folder so builds are stable when another `package-lock.json` exists higher in the tree.
