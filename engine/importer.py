from __future__ import annotations
import csv
import io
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
