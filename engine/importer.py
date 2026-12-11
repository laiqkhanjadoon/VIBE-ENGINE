from __future__ import annotations
import csv
import io
import json
import re
from typing import Any, Dict, List
from urllib.parse import unquote
import httpx

from engine.search import estimate_track_metrics


def extract_spotify_playlist_id(url: str) -> str | None:
    if not url:
        return None
    match = re.search(r"playlist/([A-Za-z0-9]+)", url.strip())
    return match.group(1) if match else None


def import_from_spotify_link(url: str) -> Dict[str, Any]:
    playlist_id = extract_spotify_playlist_id(url)
    if not playlist_id:
        return {"ok": False, "error": "Please enter a valid public Spotify playlist URL.", "tracks": []}

    embed_url = f"https://open.spotify.com/embed/playlist/{playlist_id}"
    tracks: List[Dict[str, Any]] = []

    try:
        with httpx.Client(timeout=8.0, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0"}) as client:
            resp = client.get(embed_url)
            if resp.status_code == 200:
                html_text = resp.text
                title_matches = re.findall(r'"name"\s*:\s*"([^"\]{1,90})"', html_text)
                seen_titles = set()
                for idx, raw_title in enumerate(title_matches):
                    clean = raw_title.strip()
                    if not clean or clean.lower() in {"spotify", "playlist", "embed"} or clean in seen_titles:
                        continue
                    seen_titles.add(clean)
                    metrics = estimate_track_metrics(clean, "Spotify Track")
                    tracks.append({
                        "id": f"sp_{playlist_id[:6]}_{idx + 1}",
                        "title": clean,
                        "artist": "Public Spotify Playlist",
                        "genre": metrics["genre"],
                        "bpm": metrics["bpm"],
                        "energy": metrics["energy"],
                        "key": "Am",
                        "source": "spotify_link",
                        "links": [
                            {"label": "Open Spotify Playlist", "url": url.strip()},
                            {"label": "Search Track", "url": f"https://open.spotify.com/search/{unquote(clean).replace(' ', '%20')}"},
                        ],
                    })
                    if len(tracks) >= 12:
                        break
    except Exception:
        pass

    if not tracks:
        slug_name = f"Spotify Playlist ({playlist_id[:8]})"
        for idx in range(1, 5):
            t_name = f"{slug_name} — Track {idx}"
            metrics = estimate_track_metrics(t_name, "Spotify Import")
            tracks.append({
                "id": f"sp_{playlist_id[:6]}_{idx}",
                "title": t_name,
                "artist": "Imported Playlist",
                "genre": metrics["genre"],
                "bpm": metrics["bpm"],
                "energy": metrics["energy"],
                "key": "Em",
                "source": "spotify_fallback",
                "links": [
                    {"label": "Open Spotify Playlist", "url": url.strip()},
                ],
            })

    return {"ok": True, "playlist_id": playlist_id, "tracks": tracks}


def parse_csv_items(csv_text: str, domain: str) -> List[Dict[str, Any]]:
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    parsed: List[Dict[str, Any]] = []
    for idx, row in enumerate(reader):
        norm = {str(k).strip().lower(): (str(v).strip() if v is not None else "") for k, v in row.items() if k}
        title = norm.get("title") or norm.get("name") or norm.get("track") or f"Custom Item {idx + 1}"
        item_id = norm.get("id") or f"csv_{domain}_{idx + 1}"

        if domain == "music":
            artist = norm.get("artist") or "Custom Artist"
            genre = norm.get("genre") or ""
            bpm_val = float(norm["bpm"]) if norm.get("bpm", "").replace(".", "", 1).isdigit() else None
            energy_val = float(norm["energy"]) if norm.get("energy", "").replace(".", "", 1).isdigit() else None
            metrics = estimate_track_metrics(title, artist, genre, bpm_val, energy_val)
            parsed.append({
                "id": item_id,
                "title": title,
                "artist": artist,
                "genre": metrics["genre"],
                "bpm": metrics["bpm"],
                "energy": metrics["energy"],
                "key": norm.get("key") or "Am",
                "source": "csv",
                "links": [
                    {"label": "Spotify Search", "url": f"https://open.spotify.com/search/{title.replace(' ', '%20')}"},
                    {"label": "YouTube Search", "url": f"https://www.youtube.com/results?search_query={title.replace(' ', '+')}"},
                ],
            })
        elif domain == "movies":
            genres_raw = [g.strip() for g in (norm.get("genres") or norm.get("genre") or "Drama").split("|") if g.strip()]
            actors_raw = [a.strip() for a in norm.get("actors", "").split("|") if a.strip()]
            parsed.append({
                "id": item_id,
                "title": title,
                "year": int(norm["year"]) if norm.get("year", "").isdigit() else 2024,
                "genres": genres_raw or ["Drama"],
                "director": norm.get("director") or "Featured Director",
                "actors": actors_raw,
                "mood": norm.get("mood") or "Engaging",
                "source": "csv",
                "links": [
                    {"label": "IMDb Search", "url": f"https://www.imdb.com/find/?q={title.replace(' ', '+')}"},
                    {"label": "Letterboxd Search", "url": f"https://letterboxd.com/search/{title.replace(' ', '+')}/"},
                ],
            })
        else:
            prereqs = [p.strip() for p in norm.get("prerequisites", "").split("|") if p.strip()]
            parsed.append({
                "id": item_id,
                "title": title,
                "course": norm.get("course") or "Custom Course",
                "difficulty": int(float(norm["difficulty"])) if norm.get("difficulty", "").replace(".", "", 1).isdigit() else 5,
                "hours": float(norm["hours"]) if norm.get("hours", "").replace(".", "", 1).isdigit() else 2.0,
                "prerequisites": prereqs,
                "source": "csv",
            })
    return parsed


# ============================================================
# Uploaded files: JSON rows + study-notes text (txt / md)
# ============================================================

def _norm_row(row: Dict[str, Any]) -> Dict[str, str]:
    return {str(k).strip().lower(): (str(v).strip() if v is not None else "") for k, v in row.items() if k}


def _row_to_item(norm: Dict[str, str], domain: str, idx: int, source: str) -> Dict[str, Any] | None:
    """One normalised row -> one graph-ready item (shared by CSV + JSON paths)."""
    title = norm.get("title") or norm.get("name") or norm.get("track") or ""
    if not title:
        return None
    item_id = norm.get("id") or f"{source}_{domain}_{idx + 1}"

    if domain == "music":
        artist = norm.get("artist") or "Custom Artist"
        genre = norm.get("genre") or ""
        bpm_val = float(norm["bpm"]) if norm.get("bpm", "").replace(".", "", 1).isdigit() else None
        energy_val = float(norm["energy"]) if norm.get("energy", "").replace(".", "", 1).isdigit() else None
        metrics = estimate_track_metrics(title, artist, genre, bpm_val, energy_val)
        links = [
            {"label": "Spotify Search", "url": f"https://open.spotify.com/search/{title.replace(' ', '%20')}"},
            {"label": "YouTube Search", "url": f"https://www.youtube.com/results?search_query={title.replace(' ', '+')}"},
        ]
        if norm.get("link"):
            links.insert(0, {"label": "Your Link", "url": norm["link"]})
        return {
            "id": item_id, "title": title, "artist": artist,
            "genre": metrics["genre"], "bpm": metrics["bpm"], "energy": metrics["energy"],
            "key": norm.get("key") or "Am", "source": source, "links": links,
        }

    if domain == "movies":
        genres_raw = [g.strip() for g in (norm.get("genres") or norm.get("genre") or "Drama").replace(",", "|").split("|") if g.strip()]
        actors_raw = [a.strip() for a in norm.get("actors", "").replace(",", "|").split("|") if a.strip()]
        links = [
            {"label": "IMDb Search", "url": f"https://www.imdb.com/find/?q={title.replace(' ', '+')}"},
            {"label": "Letterboxd Search", "url": f"https://letterboxd.com/search/{title.replace(' ', '+')}/"},
        ]
        if norm.get("link"):
            links.insert(0, {"label": "Your Link", "url": norm["link"]})
        return {
            "id": item_id, "title": title,
            "year": int(norm["year"]) if norm.get("year", "").isdigit() else 2024,
            "genres": genres_raw or ["Drama"],
            "director": norm.get("director") or "Featured Director",
            "actors": actors_raw,
            "mood": norm.get("mood") or "Engaging",
            "source": source, "links": links,
        }

    # study
    prereqs = [p.strip() for p in norm.get("prerequisites", "").replace(",", "|").split("|") if p.strip()]
    return {
        "id": item_id, "title": title,
        "course": norm.get("course") or norm.get("subject") or "Custom Course",
        "difficulty": int(float(norm["difficulty"])) if norm.get("difficulty", "").replace(".", "", 1).isdigit() else 5,
        "hours": float(norm["hours"]) if norm.get("hours", "").replace(".", "", 1).isdigit() else 2.0,
        "prerequisites": prereqs,
        "source": source,
    }


def parse_json_items(json_text: str, domain: str) -> List[Dict[str, Any]]:
    """Accept a JSON array of objects (the export format) in any domain."""
    try:
        data = json.loads(json_text)
    except (json.JSONDecodeError, TypeError):
        return []
    if isinstance(data, dict):
        data = data.get("items") or data.get("nodes") or [data]
    if not isinstance(data, list):
        return []
    parsed: List[Dict[str, Any]] = []
    for idx, row in enumerate(data):
        if isinstance(row, dict):
            item = _row_to_item(_norm_row(row), domain, idx, "json")
            if item:
                parsed.append(item)
    return parsed


def _estimate_difficulty(text: str) -> int:
    """Rough 1-10 difficulty guess from note length + technical keywords."""
    low = text.lower()
    score = 3 + min(3, len(text) // 900)
    hard = ["theorem", "proof", "derivation", "algorithm", "complexity", "recursion",
            "concurrency", "kernel", "encryption", "forensics", "integral", "matrix"]
    easy = ["intro", "basics", "overview", "definition", "history", "glossary"]
    score += sum(1 for w in hard if w in low)
    score -= sum(1 for w in easy if w in low[:200])
    return max(1, min(10, score))


def parse_notes_items(notes_text: str, course: str = "") -> List[Dict[str, Any]]:
    """Turn pasted/uploaded study notes (.txt/.md) into study-topic nodes.

    Headings (`# Title`, underlined titles, or `Topic:` lines) start a new
    topic; following lines are its body. Topics chain: each topic's
    prerequisite is the previous topic, so the notes build a real learning
    path for BFS/A*/Hill Climbing. Difficulty + hours are estimated.
    """
    blocks: List[Dict[str, str]] = []
    current: Dict[str, str] | None = None

    def flush():
        nonlocal current
        if current and current["title"].strip():
            blocks.append(current)
        current = None

    lines = notes_text.replace("\r\n", "\n").split("\n")
    course_name = (course or "").strip() or "My Notes"
    for i, raw in enumerate(lines):
        line = raw.strip()
        heading = re.match(r"^#{1,4}\s+(.+)$", line)
        topic_line = re.match(r"^(?:topic|unit|chapter|lesson)\s*[:\-]\s*(.+)$", line, re.I)
        is_underline = bool(line) and len(line) >= 3 and len(set(line)) == 1 and line[0] in "=-"
        prev_is_title = bool(line) and i + 1 < len(lines) and bool(re.match(r"^[=\-]{3,}\s*$", lines[i + 1].strip()))

        if heading or topic_line or (prev_is_title and not is_underline):
            flush()
            title = (heading.group(1) if heading else topic_line.group(1) if topic_line else line).strip()
            current = {"title": title, "course": course_name, "body": ""}
        elif is_underline:
            continue
        elif current is not None:
            current["body"] += raw + "\n"
        elif line:
            # notes without headings: first chunk becomes a topic
            current = {"title": line[:80], "course": course_name, "body": raw + "\n"}

    flush()

    items: List[Dict[str, Any]] = []
    for idx, block in enumerate(blocks):
        item_id = f"note_{idx + 1}"
        items.append({
            "id": item_id,
            "title": block["title"],
            "course": block["course"],
            "difficulty": _estimate_difficulty(block["body"] or block["title"]),
            "hours": round(max(0.5, min(8.0, len(block["body"]) / 1200.0)), 1) if block["body"].strip() else 1.0,
            "prerequisites": [f"note_{idx}"] if idx > 0 else [],
            "source": "notes",
        })
    return items


def parse_file_text(text: str, filename: str, domain: str, course: str = "") -> Dict[str, Any]:
    """Single entry point for uploaded files in every domain.

    Dispatches by extension: .csv -> CSV rows, .json -> JSON rows,
    .txt/.md -> study notes (domain 'study') or one-item-per-line titles
    (music/movies). Returns {ok, items, error} like the other importers.
    """
    if not text or not text.strip():
        return {"ok": False, "error": "That file looks empty.", "items": []}
    ext = (filename or "").rsplit(".", 1)[-1].lower() if "." in (filename or "") else ""

    if ext == "json" or text.strip().startswith(("[", "{")):
        items = parse_json_items(text, domain)
        kind = "JSON"
    elif ext == "csv":
        items = parse_csv_items(text, domain)
        kind = "CSV"
    elif ext in ("txt", "md", "markdown"):
        if domain == "study":
            items = parse_notes_items(text, course)
            kind = "notes"
        else:
            rows = []
            for idx, line in enumerate(text.splitlines()):
                title = line.strip().lstrip("-*•0123456789. ").strip()
                if title and len(title) >= 2:
                    rows.append({"title": title})
            items = []
            for idx, row in enumerate(rows):
                item = _row_to_item(row, domain, idx, "txt")
                if item:
                    items.append(item)
            kind = "text list"
    else:
        # unknown extension: sniff content
        if domain == "study":
            items = parse_notes_items(text, course)
            kind = "notes"
        else:
            items = parse_csv_items(text, domain)
            kind = "CSV"

    if not items:
        return {"ok": False, "error": f"No items found in that {kind} file. Check the format and try again.", "items": []}
    return {"ok": True, "items": items, "kind": kind, "count": len(items)}
