# Deploy the frontend on Vercel

**Recommended setup:** In Vercel → **Project → Settings → General → Root Directory**, set **`frontend`**. Leave **Install Command**, **Build Command**, and **Output Directory** on **defaults** (turn **Override** off for each). Vercel runs `npm install` and `npm run build` inside `frontend/` and those fields stay **editable** in the UI whenever you need a one-off change.

This repo’s UI is the **Next.js app** in `frontend/`. The **Python API** (`backend/`) is not run by Vercel in this setup—you host the API elsewhere and point the UI at it.

Root **`vercel.json`** only sets `"framework": "nextjs"` so the preset is explicit. It does **not** set install/build commands, so the dashboard is not overridden by the repo for those fields.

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
2. **Root Directory:** set to **`frontend`** (required for the default install/build flow without custom repo commands).
3. **Build & Development:** Open **Settings → General → Build & Development**. For **Install Command**, **Build Command**, and **Output Directory**, ensure **Override** is **off** unless you intentionally want to replace Vercel’s defaults. With overrides off, the fields show the computed defaults and remain **editable** whenever you enable override later.
4. Framework preset: **Next.js** (should match root **`vercel.json`** `"framework": "nextjs"`).

### If you must keep Root Directory as `.` (repository root)

Defaults run `npm install` at the repo root, which is **not** the full Next app. Turn **Override** **on** and set, for example:

- **Install Command:** `npm install --prefix frontend`
- **Build Command:** `npm run build --prefix frontend`

Those are fully editable because they live in the project settings, not in `vercel.json`.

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

- **Install / Build look locked in the UI** — Usually **`vercel.json`** used to define `installCommand` / `buildCommand`. This repo no longer does; if fields still look read-only, an **Override** may be stuck—toggle it off or remove old project-level commands. If a parent **Team** preset forces commands, adjust team defaults or ask an admin.
- **Local dev: `Cannot find module '../../segment'`** — Usually two copies of Next.js (repo root `node_modules` plus `frontend/node_modules`). For local work, only run `npm install` inside `frontend/`. Remove **root** `node_modules` if it exists, remove `frontend/.next`, then reinstall in `frontend/` only.
- **`npm error path .../package.json` / ENOENT:** Root Directory is probably `.` without an install override. Set Root Directory to **`frontend`** or use the install override in §2.
- **API calls fail / CORS**: Ensure `NEXT_PUBLIC_API_URL` is correct and the backend allows your Vercel origin.
- **Build fails**: Run `npm run build` locally inside `frontend` and fix errors before pushing.
- **Turbopack / lockfile warnings**: `next.config.mjs` sets `turbopack.root` to this app folder so builds are stable when another `package-lock.json` exists higher in the tree.
