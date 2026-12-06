# Voyager backend

Flask API backed by Supabase.

## Deploy to Render

Create a Blueprint from this repository and select `backend/render.yaml`, or create a Python web service with:

- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn --bind 0.0.0.0:$PORT app:app`
- Health check path: `/healthz`

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the Render service environment. Use the Supabase publishable/anon key only with appropriate Row Level Security policies; never put a service role key in frontend code.

Render injects `PORT` automatically. The included Gunicorn command binds to that port. For local development, create a `.env` in this directory with the two Supabase values and run:

```sh
python -m pip install -r requirements.txt
python app.py
```

`/` returns a basic service status and `/healthz` is intended for Render health checks. User records are not exposed by these public routes.
