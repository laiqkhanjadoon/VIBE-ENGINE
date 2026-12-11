from __future__ import annotations
from collections import deque
import heapq
import math
from typing import Any, Dict, List, Optional, Tuple


MOOD_PRESETS: Dict[str, Dict[str, Any]] = {
    "late_night_focus": {
        "label": "Late-Night Focus",
        "target_energy": 0.30,
        "preferred_genres": ["Lo-Fi", "Ambient", "Drama"],
        "max_difficulty": 6,
    },
    "high_energy_sprint": {
        "label": "High-Energy Sprint",
        "target_energy": 0.88,
        "preferred_genres": ["Synthwave", "Electronic", "Action"],
        "max_difficulty": 8,
    },
    "weekend_marathon": {
        "label": "Weekend Marathon",
        "target_energy": 0.65,
        "preferred_genres": ["Crime", "Drama", "Sci-Fi", "Thriller"],
        "max_difficulty": 7,
    },
}


def estimate_track_metrics(title: str, artist: str = "", genre: str = "", bpm: Optional[float] = None, energy: Optional[float] = None) -> Dict[str, Any]:
    seed_val = sum(ord(ch) * (idx + 1) for idx, ch in enumerate(f"{title}:{artist}:{genre}"))
    clean_genre = genre.strip() if genre and genre.strip() else ["Synthwave", "Lo-Fi", "Electronic", "Ambient"][seed_val % 4]
    genre_defaults = {
        "synthwave": (120, 0.76),
        "lo-fi": (82, 0.32),
        "lofi": (82, 0.32),
        "electronic": (130, 0.86),
        "ambient": (72, 0.22),
    }
    base_bpm, base_energy = genre_defaults.get(clean_genre.lower(), (105, 0.55))
    final_bpm = int(bpm) if bpm is not None else int(base_bpm + ((seed_val % 15) - 7))
    final_energy = round(max(0.05, min(0.99, float(energy) if energy is not None else base_energy + (((seed_val % 19) - 9) / 100.0))), 2)
    return {
        "genre": clean_genre,
        "bpm": max(55, min(200, final_bpm)),
        "energy": final_energy,
    }


def build_domain_graph(domain: str, items: List[Dict[str, Any]], blocked_ids: Optional[set[str]] = None, mood_key: Optional[str] = None) -> Tuple[Dict[str, Dict[str, Any]], Dict[str, List[Tuple[str, float, str]]]]:
    blocked = blocked_ids or set()
    preset = MOOD_PRESETS.get(mood_key or "", {})
    pref_genres = {g.lower() for g in preset.get("preferred_genres", [])}
    target_energy = preset.get("target_energy", 0.55)

    nodes: Dict[str, Dict[str, Any]] = {}
    for item in items:
        nid = str(item["id"])
        if nid in blocked:
            continue
        copy_item = dict(item)
        copy_item["id"] = nid
        score = 1.0
        if domain == "music":
            g = str(copy_item.get("genre", "")).lower()
            if g in pref_genres:
                score += 0.45
            score += max(0.0, 0.5 - abs(float(copy_item.get("energy", 0.5)) - float(target_energy)))
        elif domain == "movies":
            m_genres = {str(x).lower() for x in copy_item.get("genres", [])}
            if m_genres & pref_genres:
                score += 0.5
        elif domain == "study":
            prereq_count = len(copy_item.get("prerequisites", []))
            diff = float(copy_item.get("difficulty", 5))
            hrs = float(copy_item.get("hours", 2.0))
            score = round(1.0 + prereq_count * 0.85 + (diff / 10.0) + min(1.0, hrs / 4.0), 2)
        copy_item["importance_score"] = round(score, 2)
        nodes[nid] = copy_item

    adj: Dict[str, List[Tuple[str, float, str]]] = {nid: [] for nid in nodes}
    node_ids = list(nodes.keys())

    for i in range(len(node_ids)):
        a_id = node_ids[i]
        a = nodes[a_id]
        for j in range(i + 1, len(node_ids)):
            b_id = node_ids[j]
            b = nodes[b_id]
            if domain == "music":
                same_genre = str(a.get("genre", "")).lower() == str(b.get("genre", "")).lower()
                e_diff = abs(float(a.get("energy", 0.5)) - float(b.get("energy", 0.5)))
                bpm_diff = abs(float(a.get("bpm", 110)) - float(b.get("bpm", 110))) / 100.0
                if same_genre or e_diff <= 0.25:
                    cost = round(max(0.15, (0.0 if same_genre else 0.4) + e_diff + bpm_diff * 0.5), 3)
                    reason = "Same Genre" if same_genre else "Energy Flow"
                    adj[a_id].append((b_id, cost, reason))
                    adj[b_id].append((a_id, cost, reason))
            elif domain == "movies":
                ga = {str(x).lower() for x in a.get("genres", [])}
                gb = {str(x).lower() for x in b.get("genres", [])}
                shared_g = ga & gb
                same_dir = str(a.get("director", "")).lower() == str(b.get("director", "")).lower() and bool(a.get("director"))
                same_mood = str(a.get("mood", "")).lower() == str(b.get("mood", "")).lower() and bool(a.get("mood"))
                if shared_g or same_dir or same_mood:
                    cost = round(max(0.2, 1.3 - (0.35 * len(shared_g)) - (0.4 if same_dir else 0.0) - (0.2 * int(same_mood))), 3)
                    reason = "Same Director" if same_dir else ("Shared Genre" if shared_g else "Similar Mood")
                    adj[a_id].append((b_id, cost, reason))
                    adj[b_id].append((a_id, cost, reason))
            elif domain == "study":
                prereqs_b = [str(p) for p in b.get("prerequisites", [])]
                prereqs_a = [str(p) for p in a.get("prerequisites", [])]
                if a_id in prereqs_b:
                    cost = round(max(0.5, float(b.get("hours", 2.0)) * 0.5 + float(b.get("difficulty", 5)) * 0.1), 3)
                    adj[a_id].append((b_id, cost, "Prerequisite"))
                if b_id in prereqs_a:
                    cost = round(max(0.5, float(a.get("hours", 2.0)) * 0.5 + float(a.get("difficulty", 5)) * 0.1), 3)
                    adj[b_id].append((a_id, cost, "Prerequisite"))
                if str(a.get("course", "")).lower() == str(b.get("course", "")).lower() and a_id not in prereqs_b and b_id not in prereqs_a:
                    cost = round(max(0.8, 1.0 + abs(float(a.get("difficulty", 5)) - float(b.get("difficulty", 5))) * 0.2), 3)
                    adj[a_id].append((b_id, cost, "Course Link"))
                    adj[b_id].append((a_id, cost, "Course Link"))

    return nodes, adj


def heuristic(domain: str, nodes: Dict[str, Dict[str, Any]], curr_id: str, goal_id: str, weight: float = 1.0) -> float:
    a = nodes.get(curr_id, {})
    b = nodes.get(goal_id, {})
    if domain == "music":
        h = abs(float(a.get("energy", 0.5)) - float(b.get("energy", 0.5)))
    elif domain == "movies":
        ga = {str(x).lower() for x in a.get("genres", [])}
        gb = {str(x).lower() for x in b.get("genres", [])}
        overlap = len(ga & gb) / max(1, len(ga | gb))
        h = round(max(0.05, 1.0 - overlap), 3)
    else:
        h = round(max(0.1, abs(float(b.get("difficulty", 5)) - float(a.get("difficulty", 5))) * 0.25), 3)
    return round(h * weight, 4)


def run_bfs(adj: Dict[str, List[Tuple[str, float, str]]], start_id: str, goal_id: str) -> Dict[str, Any]:
    if start_id not in adj or goal_id not in adj:
        return {"found": False, "path": [], "visited_order": [], "expanded": 0, "total_cost": 0.0}
    queue = deque([(start_id, [start_id], 0.0)])
    visited = {start_id}
    visited_order = [start_id]

    while queue:
        curr, path, cost = queue.popleft()
        if curr == goal_id:
            return {
                "found": True,
                "path": path,
                "visited_order": visited_order,
                "expanded": len(visited_order),
                "total_cost": round(cost, 3),
            }
        for nxt, edge_cost, _ in adj.get(curr, []):
            if nxt not in visited:
                visited.add(nxt)
                visited_order.append(nxt)
                queue.append((nxt, path + [nxt], cost + edge_cost))

    return {"found": False, "path": [], "visited_order": visited_order, "expanded": len(visited_order), "total_cost": 0.0}


def run_astar(domain: str, nodes: Dict[str, Dict[str, Any]], adj: Dict[str, List[Tuple[str, float, str]]], start_id: str, goal_id: str, weight: float = 1.0) -> Dict[str, Any]:
    if start_id not in adj or goal_id not in adj:
        return {"found": False, "path": [], "visited_order": [], "expanded": 0, "total_cost": 0.0, "weight": weight}

    open_heap: List[Tuple[float, float, str, List[str]]] = [
        (heuristic(domain, nodes, start_id, goal_id, weight), 0.0, start_id, [start_id])
    ]
    best_g: Dict[str, float] = {start_id: 0.0}
    visited_order: List[str] = []

    while open_heap:
        _, g_cost, curr, path = heapq.heappop(open_heap)
        if curr in visited_order:
            continue
        visited_order.append(curr)

        if curr == goal_id:
            return {
                "found": True,
                "path": path,
                "visited_order": visited_order,
                "expanded": len(visited_order),
                "total_cost": round(g_cost, 3),
                "weight": weight,
            }

        for nxt, edge_cost, _ in adj.get(curr, []):
            new_g = g_cost + edge_cost
            if new_g < best_g.get(nxt, math.inf):
                best_g[nxt] = new_g
                f_cost = new_g + heuristic(domain, nodes, nxt, goal_id, weight)
                heapq.heappush(open_heap, (f_cost, new_g, nxt, path + [nxt]))

    return {"found": False, "path": [], "visited_order": visited_order, "expanded": len(visited_order), "total_cost": 0.0, "weight": weight}


def _sequence_score(domain: str, nodes: Dict[str, Dict[str, Any]], seq: List[str], mood_key: Optional[str] = None) -> float:
    if not seq:
        return 0.0
    preset = MOOD_PRESETS.get(mood_key or "", {})
    target_energy = float(preset.get("target_energy", 0.55))
    score = 0.0
    for idx, nid in enumerate(seq):
        n = nodes.get(nid, {})
        if domain == "music":
            score += 1.0 - abs(float(n.get("energy", 0.5)) - target_energy)
            if idx > 0:
                prev = nodes.get(seq[idx - 1], {})
                score -= abs(float(n.get("energy", 0.5)) - float(prev.get("energy", 0.5))) * 0.4
        elif domain == "movies":
            score += float(n.get("importance_score", 1.0))
            if idx > 0:
                prev = nodes.get(seq[idx - 1], {})
                ga = set(n.get("genres", []))
                gb = set(prev.get("genres", []))
                if ga & gb:
                    score -= 0.25
                else:
                    score += 0.35
        else:
            score += float(n.get("importance_score", 1.0))
            if idx > 0:
                prev = nodes.get(seq[idx - 1], {})
                d_gap = abs(float(n.get("difficulty", 5)) - float(prev.get("difficulty", 5)))
                score -= d_gap * 0.15
    return round(score, 4)


def run_hill_climbing(domain: str, nodes: Dict[str, Dict[str, Any]], start_id: Optional[str] = None, mood_key: Optional[str] = None, limit: int = 6) -> Dict[str, Any]:
    ids = list(nodes.keys())
    if not ids:
        return {"sequence": [], "score": 0.0, "steps": 0}
    if start_id in nodes:
        ids.remove(start_id)
        ids.insert(0, start_id)

    current = ids[: min(len(ids), max(2, limit))]
    current_score = _sequence_score(domain, nodes, current, mood_key)
    steps = 0

    improved = True
    while improved and steps < 40:
        improved = False
        best_neighbor = current
        best_score = current_score
        for i in range(len(current)):
            for j in range(i + 1, len(current)):
                candidate = list(current)
                candidate[i], candidate[j] = candidate[j], candidate[i]
                c_score = _sequence_score(domain, nodes, candidate, mood_key)
                if c_score > best_score:
                    best_score = c_score
                    best_neighbor = candidate
        if best_score > current_score:
            current = best_neighbor
            current_score = best_score
            improved = True
            steps += 1

    return {
        "sequence": current,
        "score": round(current_score, 3),
        "steps": steps,
    }
