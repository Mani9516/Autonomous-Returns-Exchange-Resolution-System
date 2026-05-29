# Deploy the frontend on Vercel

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

1. Go to [vercel.com](https://vercel.com) → **Add New…** → **Project** → import `Mani9516/Autonomous-Returns-Exchange-Resolution-Agent` (or your fork).
2. Under **Root Directory**, choose **`frontend`** (important).
3. Framework: **Next.js** (auto-detected). Build: `npm run build`, Output: default.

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

- **API calls fail / CORS**: Ensure `NEXT_PUBLIC_API_URL` is correct and the backend allows your Vercel origin.
- **Build fails**: Run `npm run build` locally inside `frontend` and fix errors before pushing.
- **Turbopack / lockfile warnings**: `next.config.mjs` sets `turbopack.root` to this app folder so builds are stable when another `package-lock.json` exists higher in the tree.
