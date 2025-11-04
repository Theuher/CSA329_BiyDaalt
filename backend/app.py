import os
import json
import time
from typing import Tuple, Dict, Any

import requests
from flask import Flask, request, jsonify
from flask_cors import CORS


app = Flask(__name__)
CORS(app)


@app.get("/health")
def health() -> tuple:
    return jsonify({"status": "ok"}), 200


@app.post("/api/nearest-bus-stop")
def nearest_bus_stop() -> tuple:
    body = request.get_json(silent=True) or {}
    lat = body.get("lat")
    lng = body.get("lng")
    if lat is None or lng is None:
        return jsonify({"error": "lat and lng are required"}), 400

    def query_overpass(radius_deg: float):
        south = lat - radius_deg
        north = lat + radius_deg
        west = lng - radius_deg
        east = lng + radius_deg
        q = f"""
          [out:json];
          node["highway"="bus_stop"]({south},{west},{north},{east});
          out center;
        """
        r = requests.post("https://overpass-api.de/api/interpreter", data=q, timeout=30)
        r.raise_for_status()
        return r.json()

    try:
        # Try ~2km, then ~5km if nothing
        data = query_overpass(0.02)
        elements = data.get("elements", [])
        if not elements:
            data = query_overpass(0.045)
            elements = data.get("elements", [])
    except Exception as exc:
        return jsonify({"error": "Failed to query Overpass API", "details": str(exc)}), 502

    if not elements:
        return jsonify({"nearest": None}), 200

    def haversine(a: Tuple[float, float], b: Tuple[float, float]) -> float:
        from math import radians, sin, cos, sqrt, atan2
        R = 6371000.0
        dlat = radians(b[0] - a[0])
        dlon = radians(b[1] - a[1])
        la1 = radians(a[0])
        la2 = radians(b[0])
        h = sin(dlat/2)**2 + cos(la1) * cos(la2) * sin(dlon/2)**2
        return 2 * R * atan2(sqrt(h), sqrt(1 - h))

    nearest = min(
        elements,
        key=lambda e: haversine((lat, lng), (e.get("lat"), e.get("lon")))
    )

    return jsonify({"nearest": nearest}), 200


# --- OSRM proxy with simple TTL cache ---
_cache: Dict[str, Tuple[float, Any]] = {}
_CACHE_TTL_SECONDS = 300


def _cache_get(key: str):
    now = time.time()
    item = _cache.get(key)
    if not item:
        return None
    ts, value = item
    if now - ts > _CACHE_TTL_SECONDS:
        _cache.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: Any):
    _cache[key] = (time.time(), value)


def _get_osrm_base() -> str:
    return os.getenv("OSRM_BASE_URL", "https://router.project-osrm.org")


@app.post("/api/route")
def osrm_route() -> tuple:
    body = request.get_json(silent=True) or {}
    start = body.get("start")  # [lat, lon]
    end = body.get("end")
    profile = body.get("profile", "driving")  # driving | foot | bicycle
    if not start or not end:
        return jsonify({"error": "start and end are required"}), 400

    # OSRM expects lon,lat order
    start_lonlat = f"{start[1]},{start[0]}"
    end_lonlat = f"{end[1]},{end[0]}"

    base = _get_osrm_base()
    url = f"{base}/route/v1/{profile}/{start_lonlat};{end_lonlat}"
    params = {"overview": "full", "geometries": "geojson"}

    cache_key = f"route:{profile}:{start_lonlat}:{end_lonlat}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return jsonify(cached), 200

    try:
        r = requests.get(url, params=params, timeout=25)
        r.raise_for_status()
        data = r.json()
        _cache_set(cache_key, data)
        return jsonify(data), 200
    except Exception as exc:
        return jsonify({"error": "Failed to contact OSRM", "details": str(exc)}), 502


# --- Geocoding proxies (Nominatim) ---
@app.get("/api/geocode")
def geocode() -> tuple:
    q = request.args.get("q", "")
    if not q:
        return jsonify({"error": "q is required"}), 400
    params = {"q": q, "format": "json", "limit": 5}
    try:
        r = requests.get("https://nominatim.openstreetmap.org/search", params=params, headers={"User-Agent": "biydaalt-app/1.0"}, timeout=20)
        r.raise_for_status()
        return jsonify(r.json()), 200
    except Exception as exc:
        return jsonify({"error": "Failed to geocode", "details": str(exc)}), 502


@app.get("/api/reverse")
def reverse_geocode() -> tuple:
    lat = request.args.get("lat")
    lon = request.args.get("lon")
    if not lat or not lon:
        return jsonify({"error": "lat and lon are required"}), 400
    params = {"lat": lat, "lon": lon, "format": "jsonv2"}
    try:
        r = requests.get("https://nominatim.openstreetmap.org/reverse", params=params, headers={"User-Agent": "biydaalt-app/1.0"}, timeout=20)
        r.raise_for_status()
        return jsonify(r.json()), 200
    except Exception as exc:
        return jsonify({"error": "Failed to reverse geocode", "details": str(exc)}), 502



