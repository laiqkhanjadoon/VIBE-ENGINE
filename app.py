from __future__ import annotations
import json
import os
from typing import Any, Dict, List
from flask import Flask, jsonify, render_template, request

from engine.importer import import_from_spotify_link, parse_csv_items, parse_file_text
from engine.search import (
    MOOD_PRESETS,
    build_domain_graph,
    run_astar,
    run_bfs,
    run_hill_climbing,
)

app = Flask(__name__)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


def load_base_dataset(domain: str) -> List[Dict[str, Any]]:
    filename_map = {
        "music": "songs.json",
        "movies": "movies.json",
        "study": "topics.json",
    }
    path = os.path.join(BASE_DIR, "data", filename_map.get(domain, "songs.json"))
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def merge_items(base_items: List[Dict[str, Any]], extra_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    combined: List[Dict[str, Any]] = list(base_items)
    existing_ids = {str(x.get("id")) for x in combined}
    for item in extra_items:
        item_id = str(item.get("id"))
        if item_id not in existing_ids:
            combined.append(item)
            existing_ids.add(item_id)
    return combined


def select_items(domain: str, payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Combine built-in samples with the user's uploads per `mode`.

    mode="merge" (default): built-ins + uploads.
    mode="custom_only": uploads only (clean test of the user's own data).
    Falls back to built-ins if custom_only would leave the graph empty.
    """
    extra_items = payload.get("custom_items") or []
    if str(payload.get("mode", "merge")).lower() == "custom_only" and extra_items:
        return list(extra_items)
    return merge_items(load_base_dataset(domain), extra_items)


@app.route("/")
def index() -> str:
    return render_template("index.html", presets=MOOD_PRESETS)


@app.route("/workspace")
def workspace() -> str:
    return render_template("workspace.html", presets=MOOD_PRESETS)


@app.route("/api/health", methods=["GET"])
def health() -> Any:
    return jsonify({
        "status": "ok",
        "engine": "VibeEngine",
        "team": [
            "Laeeq Ahmed Khan Jadoon (B25F0637CYS011)",
            "Arwa Noor (B25F1175CYS031)"
        ]
    })


@app.route("/api/graph", methods=["POST"])
def api_graph() -> Any:
    payload = request.get_json(force=True, silent=True) or {}
    domain = str(payload.get("domain", "music")).lower()
    extra_items = payload.get("custom_items") or []
    blocked_ids = set(str(x) for x in (payload.get("blocked_ids") or []))
    mood_key = payload.get("mood")
    course_filter = str(payload.get("course_filter", "")).strip().lower()

    items = select_items(domain, payload)
    if domain == "study" and course_filter:
        filtered = [
            x for x in items
            if course_filter in str(x.get("course", "")).lower() or course_filter in str(x.get("title", "")).lower()
        ]
        if filtered:
            items = filtered

    nodes, adj = build_domain_graph(domain, items, blocked_ids=blocked_ids, mood_key=mood_key)
    ranked_topics = sorted(nodes.values(), key=lambda n: float(n.get("importance_score", 0.0)), reverse=True)

    edges_out = []
    seen_edges = set()
    for src, neighbors in adj.items():
        for dst, cost, reason in neighbors:
            key = tuple(sorted([src, dst])) if domain != "study" else (src, dst, reason)
            if key not in seen_edges:
                seen_edges.add(key)
                edges_out.append({"source": src, "target": dst, "cost": cost, "reason": reason})

    return jsonify({
        "domain": domain,
        "node_count": len(nodes),
        "edge_count": len(edges_out),
        "nodes": list(nodes.values()),
        "edges": edges_out,
        "important_topics": ranked_topics if domain == "study" else [],
    })


@app.route("/api/search", methods=["POST"])
def api_search() -> Any:
    payload = request.get_json(force=True, silent=True) or {}
    domain = str(payload.get("domain", "music")).lower()
    start_id = str(payload.get("start_id", ""))
    goal_id = str(payload.get("goal_id", ""))
    weight = float(payload.get("weight", 1.0))
    extra_items = payload.get("custom_items") or []
    blocked_ids = set(str(x) for x in (payload.get("blocked_ids") or []))
    mood_key = payload.get("mood")

    items = select_items(domain, payload)
    nodes, adj = build_domain_graph(domain, items, blocked_ids=blocked_ids, mood_key=mood_key)

    bfs_res = run_bfs(adj, start_id, goal_id)
    astar_res = run_astar(domain, nodes, adj, start_id, goal_id, weight=weight)
    hc_res = run_hill_climbing(domain, nodes, start_id=start_id, mood_key=mood_key, limit=6)

    return jsonify({
        "bfs": bfs_res,
        "astar": astar_res,
        "hill_climbing": hc_res,
        "nodes": nodes,
    })


@app.route("/api/import/spotify", methods=["POST"])
def api_import_spotify() -> Any:
    payload = request.get_json(force=True, silent=True) or {}
    url = str(payload.get("url", "")).strip()
    result = import_from_spotify_link(url)
    return jsonify(result)


@app.route("/api/import/csv", methods=["POST"])
def api_import_csv() -> Any:
    payload = request.get_json(force=True, silent=True) or {}
    domain = str(payload.get("domain", "music")).lower()
    csv_text = str(payload.get("csv_text", ""))
    if not csv_text.strip():
        return jsonify({"ok": False, "error": "CSV content is empty.", "items": []})
    items = parse_csv_items(csv_text, domain)
    return jsonify({"ok": True, "items": items})


@app.route("/api/import/file", methods=["POST"])
def api_import_file() -> Any:
    """Uploaded file (.csv/.json/.txt/.md) or pasted notes -> graph items.

    The browser reads the file as text and posts {domain, filename, text,
    course}; parsing happens here in pure Python so the graph/search logic
    stays identical for built-in and uploaded data. Nothing is written to
    disk — the returned items live in the browser (localStorage) and are
    sent back with /api/graph and /api/search, which keeps this
    serverless/Vercel-safe.
    """
    payload = request.get_json(force=True, silent=True) or {}
    domain = str(payload.get("domain", "music")).lower()
    filename = str(payload.get("filename", "")).strip()
    text = str(payload.get("text", ""))
    course = str(payload.get("course", "")).strip()
    if not text.strip():
        return jsonify({"ok": False, "error": "That file looks empty.", "items": []})
    result = parse_file_text(text, filename, domain, course=course)
    return jsonify(result)


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
