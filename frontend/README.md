# CampusPulse frontend

React + Vite frontend for the CampusPulse event hub.

## Run locally

```sh
npm install
npm run dev
```

The API defaults to `https://voyage-3-m1r1.onrender.com`. To override it for a different deployment, copy `.env.example` to `.env` and set `VITE_API_BASE_URL`.

## Deploy to Render

Create a Render Static Site from this repository and set the root directory to `backend/frontend`, the build command to `npm ci && npm run build`, and the publish directory to `dist`. Set `VITE_API_BASE_URL` to `https://voyage-3-m1r1.onrender.com` in the service environment. The same settings are in `render.yaml` if you use it as the Blueprint file. The frontend is a static React app; no server process or frontend secrets are required.

For Git, commit `package-lock.json` so Render can install the exact dependency tree. `node_modules`, build output, and `.env` files are excluded by `.gitignore`.

The app calls `GET /api/events`, `GET /api/events/:id`, `POST /api/registrations`, `GET /api/me/registrations?user_id=...`, and `GET /api/events/:id/registrations?organizer_id=...`. There is no frontend authentication or authorization. The tickets and organizer views accept the IDs expected by the public API and save them in local browser storage.
