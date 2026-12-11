# VIBEENGINE — Upload / Custom Items Implementation Guide

Complete step-by-step record of how full upload & creation flows were added to
**every domain** (Music, Movies, Study), so users no longer depend on the
built-in sample items. All graph construction, heuristics, BFS, A*, and Hill
Climbing remain in pure Python (`engine/search.py`) — the lab requirement is
untouched, and everything stays serverless/Vercel-safe.

Run it: `pip install -r requirements.txt` → `python app.py` → open
`http://127.0.0.1:5000/workspace` → scroll to **“+ Add your own items”**.

---

## The big picture (how data flows)

```
User types / uploads / pastes
        │
        ▼
static/app.js  ── file read as TEXT in the browser
        │        manual forms build one item object directly
        ▼
POST /api/import/file  { domain, filename, text, course }      (app.py)
        │
        ▼
engine/importer.py  parse_file_text()  ── dispatches by extension
        ├─ .csv  → parse_csv_items()          (rows → items)
        ├─ .json → parse_json_items()         (export format round-trips)
        └─ .txt/.md → parse_notes_items()     (Study: headings → topics)
        │
        ▼  items returned as JSON → stored in localStorage
        │
        ▼  sent back with every /api/graph + /api/search call
select_items() in app.py merges per mode  ──►  engine/search.py builds the
graph and runs BFS / A* (w=1 vs w=10) / Hill Climbing exactly as before.
```

**Why localStorage instead of server storage?** Vercel serverless functions
lose disk writes between cold starts. Keeping uploads in the browser and
sending them in each API payload works identically on local Flask and on
Vercel, with zero database. (Trade-off: uploads are per-browser/device —
use the JSON/CSV export buttons to move them.)

---

## Step 1 — Backend: `engine/importer.py` (file & notes parsing)

New functions appended after `parse_csv_items()`; CSV parsing itself unchanged.

| Function | What it does |
|---|---|
| `_norm_row()` | Lowercases keys, stringifies values (shared by CSV/JSON). |
| `_row_to_item(norm, domain, idx, source)` | One row → one graph-ready item for music/movies/study. Missing BPM/energy/genre/day estimated via the existing `estimate_track_metrics()`; study difficulty/hours/prerequisites parsed; optional `link` column becomes the first external link. |
| `parse_csv_items()` | *(existing)* CSV rows via `_row_to_item`-equivalent logic. |
| `parse_json_items(text, domain)` | JSON array (or `{items:[…]}`) — i.e. our own export re-imports cleanly. |
| `_estimate_difficulty(text)` | 1–10 guess from note length + technical keywords (theorem, recursion…) minus intro keywords. |
| `parse_notes_items(text, course)` | Splits notes on headings (`# Title`, `Topic: …`, underlined titles). Each heading = one study topic; **each topic’s prerequisite is the previous topic**, forming a learning chain. Difficulty/hours estimated; course defaults to the typed name or “My Notes”. |
| `parse_file_text(text, filename, domain, course)` | Single entry point: dispatches by extension (`.csv/.json/.txt/.md`), sniffs content when the extension is unknown, returns `{ok, items, kind, count}` or `{ok:false, error}`. |

Study notes example → topics:

```
# Graph Basics            →  note_1  prereqs: []
# BFS and DFS Search      →  note_2  prereqs: [note_1]
# A* Search               →  note_3  prereqs: [note_2]
```

Then `build_domain_graph("study", …)` creates Prerequisite + Course Link
edges and `importance_score` rankings over these uploaded topics — no
search-code changes needed.

## Step 2 — Backend: `app.py` (endpoint + combine toggle)

1. **New endpoint** `POST /api/import/file` — accepts
   `{domain, filename, text, course}`, calls `parse_file_text`, returns
   `{ok, items, …}`. Nothing is written to disk.
2. **New helper** `select_items(domain, payload)`:
   - `mode="merge"` (default): built-in samples + uploads (deduped by id).
   - `mode="custom_only"`: **only the user’s uploads** — clean testing of
     pure user data; falls back to built-ins if uploads are empty.
3. `/api/graph` and `/api/search` now call `select_items()` instead of
   always merging. Payload gains one field: `"mode"`.

## Step 3 — Frontend: `templates/workspace.html` (Upload Centre)

New **“+ Add your own items”** section at the bottom of the workspace:

- **Mode toggle** — “Built-in + mine” vs “Only my uploads”.
- **Upload a file** — `<input type="file" accept=".csv,.json,.txt,.md">`
  plus a paste box for CSV/JSON rows (existing CSV flow kept).
- **Music** — manual song form (title*, artist, genre, BPM, energy, link)
  + public Spotify playlist import (existing).
- **Movies** — manual movie form (title*, year, director, genres, mood,
  actors, link).
- **Study** — manual topic form (title*, **course/subject free text with a
  `<datalist>` of known courses**, difficulty, hours, prerequisites typed as
  titles-or-IDs) + **notes box** (paste notes + course name → topics) +
  existing course filter (now also backed by the same datalist).
- **Your uploaded items** — per-domain list with a **Remove** button per
  item and **Clear all my uploads in this domain**.

Forms switch with the domain tabs (only the active domain’s form shows).
The old “Optional” `<details>` block was replaced by this section.

## Step 4 — Frontend JS: `static/app.js` (persistence + wiring)

| Piece | Behaviour |
|---|---|
| `STORE_KEY = "vibe-custom-items-v1"` | `saveCustomItems()` / `loadCustomItems()` persist `{items, mode}` in localStorage |
| `loadCustomItems()` at boot | Uploads survive refresh; restored before the first graph build |
| `mode: state.mode` in payloads | Graph/search requests include merge vs custom-only |
| `addCustomItems(items, label)` | Single funnel for **every** add path (manual, file, notes, CSV paste, Spotify): dedupes by id, saves, re-renders |
| `renderCustomList()` | “Your uploaded items” list + count; Remove per item |
| `refreshCourseList()` | Rebuilds the course `<datalist>` from built-in + custom courses — typed custom courses instantly become filterable |
| `resolvePrereqIds(text)` | “Comes after: BFS and DFS” → matches by title (or raw ID) against all current nodes |
| Manual forms | Build validated item objects client-side; music BPM/energy may be `null` (backend estimates); study difficulty clamped 1–10 |
| File upload | Reads file as text (2 MB guard), posts to `/api/import/file`; notes button posts with `filename: "notes.md"` + typed course and switches to the Study tab |

## Step 5 — Frontend CSS: `static/style.css`

Small additions only: `.add-form` responsive grid, number/file inputs styled
like the existing fields, `.remove-btn` pill for uploaded rows. All theme
tokens reused — forms work in every theme including dark.

---

## Try it (30-second tests)

1. **Music, pure uploads:** Upload Centre → “Only my uploads” → upload a CSV:
   ```
   title,artist,genre,bpm,energy
   Night Drive,My Band,Synthwave,122,0.8
   Quiet Rain,Soft Duo,Lo-Fi,82,0.3
   ```
   → graph rebuilds with only your songs; run BFS/A*/Hill Climbing on them.
2. **Study from notes:** switch to Study → paste notes with `# Heading` lines
   and course name `COMP-340L` → “Turn notes into topics”. Topics appear,
   chained by prerequisites; filter by course `COMP-340L`.
3. **Movies manually:** add a movie with genres `Action, Crime` → it links
   to other Action/Crime titles; add a custom link and open it from the
   inspector.
4. **Persistence:** refresh the page — your items are still there. Remove
   one, clear the domain, export JSON/CSV, then re-upload the JSON to
   round-trip your data.

## Files changed in this round

```
engine/importer.py   + parse_json_items, parse_notes_items, parse_file_text (+helpers)
app.py               + POST /api/import/file; select_items() + mode in /api/graph, /api/search
templates/workspace.html  Upload Centre (forms, file input, notes, mode toggle, your-items list)
static/app.js        localStorage persistence, mode payload, add/remove/clear, manual forms, file/notes handlers
static/style.css     .add-form, file/number inputs, .remove-btn
engine/search.py     UNCHANGED (all algorithms already domain-generic)
data/*.json          UNCHANGED (built-ins remain the merge-mode defaults)
```

**Git:** commit these 5 files, e.g.
`feat: full upload flows for all domains (CSV/JSON/notes/manual) + persistence`.
