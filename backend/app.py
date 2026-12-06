import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from supabase import create_client


# Load a local .env for development. Render injects environment variables directly.
load_dotenv()


def create_app() -> Flask:
    app = Flask(__name__)

    # This API is intentionally public. Browsers from any origin may call it.
    @app.after_request
    def add_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        return response

    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
    if not supabase_url or not supabase_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be configured"
        )

    # Keep the client available to future route handlers without exposing data here.
    app.extensions["supabase"] = create_client(supabase_url, supabase_key)

    def db():
        return app.extensions["supabase"]

    def missing(value):
        return jsonify({"error": value}), 400

    @app.get("/")
    def index():
        return jsonify({"service": "voyager-backend", "status": "ok"})

    @app.get("/healthz")
    def healthcheck():
        return jsonify({"status": "ok"}), 200

    @app.get("/api/events")
    def list_events():
        result = db().table("events").select("id,organizer_id,title,capacity,status").execute()
        return jsonify(result.data), 200

    @app.get("/api/events/<event_id>")
    def get_event(event_id):
        result = db().table("events").select("id,organizer_id,title,capacity,status").eq("id", event_id).limit(1).execute()
        if not result.data:
            return jsonify({"error": "Event not found"}), 404
        return jsonify(result.data[0]), 200

    @app.post("/api/registrations")
    def create_registration():
        payload = request.get_json(silent=True) or {}
        user_id = payload.get("user_id")
        event_id = payload.get("event_id")
        if not user_id or not event_id:
            return missing("user_id and event_id are required")

        event_result = db().table("events").select("id,capacity,status").eq("id", event_id).limit(1).execute()
        if not event_result.data:
            return jsonify({"error": "Event not found"}), 404
        event = event_result.data[0]
        if event.get("status", "").lower() not in ("open", "published", "active"):
            return jsonify({"error": "Event is not open for registration"}), 409

        existing = db().table("registrations").select("id").eq("user_id", user_id).eq("event_id", event_id).limit(1).execute()
        if existing.data:
            return jsonify({"error": "Already registered"}), 409

        registrations = db().table("registrations").select("id", count="exact").eq("event_id", event_id).execute()
        count = getattr(registrations, "count", None)
        if count is None:
            count = len(registrations.data or [])
        capacity = event.get("capacity")
        if capacity is not None and count >= capacity:
            return jsonify({"error": "Event is full"}), 409

        created = db().table("registrations").insert({"user_id": user_id, "event_id": event_id}).execute()
        if not created.data:
            return jsonify({"error": "Registration could not be created"}), 500
        return jsonify(created.data[0]), 201

    @app.get("/api/me/registrations")
    def my_registrations():
        # With authentication disabled, the caller supplies the user ID.
        user_id = request.args.get("user_id")
        if not user_id:
            return missing("user_id query parameter is required")
        result = db().table("registrations").select("id,user_id,event_id,created_at,events(id,organizer_id,title,capacity,status)").eq("user_id", user_id).execute()
        return jsonify(result.data), 200

    @app.get("/api/events/<event_id>/registrations")
    def event_registrations(event_id):
        # This checks the supplied ID only; without authentication, ownership
        # cannot be securely established.
        organizer_id = request.args.get("organizer_id")
        if not organizer_id:
            return missing("organizer_id query parameter is required")
        event_result = db().table("events").select("id,organizer_id").eq("id", event_id).limit(1).execute()
        if not event_result.data:
            return jsonify({"error": "Event not found"}), 404
        if event_result.data[0].get("organizer_id") != organizer_id:
            return jsonify({"error": "Organizer ID does not match"}), 403
        result = db().table("registrations").select("id,user_id,event_id,created_at,users(id,email,role)").eq("event_id", event_id).execute()
        return jsonify(result.data), 200

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "3000")))
