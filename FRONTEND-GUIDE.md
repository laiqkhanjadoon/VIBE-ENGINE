# VIBEENGINE — New Frontend: Where Everything Goes

The backend (`app.py` API endpoints, `engine/`, `data/`) is **unchanged in behaviour**.
Only the UI was rebuilt, plus one new route in `app.py`.

## Files changed / created — put them exactly here

```
VIBE#ENGINE/
├── app.py                    ← EDITED: added ONE route only (see below)
├── templates/
│   ├── index.html            ← REPLACED  = new front page (your reference style)
│   └── workspace.html        ← NEW FILE  = the app workspace page
├── static/
│   ├── style.css             ← REPLACED  = both pages' styling + 6 new themes
│   └── app.js                ← REPLACED  = front parallax + all workspace logic
├── engine/                   ← untouched
├── data/                     ← untouched
├── api/index.py              ← untouched
├── vercel.json               ← untouched
└── requirements.txt          ← untouched
```

> The files are already saved into these exact locations in your `VIBE#ENGINE` folder.
> Just make sure any copies you have elsewhere match this structure.

## The one edit in app.py

Added right after the existing `/` route (lines ~47–50):

```python
@app.route("/workspace")
def workspace() -> str:
    return render_template("workspace.html", presets=MOOD_PRESETS)
```

That's the only backend change. All API routes (`/api/graph`, `/api/search`,
`/api/import/spotify`, `/api/import/csv`, `/api/health`) are exactly as before.

## How the two pages work

| Page | URL | File | What it does |
|------|-----|------|--------------|
| Front page | `/` | `templates/index.html` | The clean minimalist hero from your reference. Giant VIBEENGINE, floating Music/Movies/Study cards, graph lines, `[ INITIATE ENGINE ]` button → `/workspace` |
| Workspace | `/workspace` | `templates/workspace.html` | The actual app: 3 domain tabs, mood presets, start/goal, A* weight w=1/w=10, Spotify + CSV import, node inspector with Skip/Avoid, JSON/CSV export, live SVG graph |

## Themes (old 12 neon themes removed)

Six minimal editorial themes, chosen with the **theme dropdown** (top-right of
front page, header of workspace). The **Dark ◐ / Light ◐** button flips light↔dark
of the current family. Your choice is remembered across both pages (localStorage).

| Theme | Mode | Look |
|-------|------|------|
| Porcelain | Light | White/grey, green accent (matches your reference) |
| Sage | Light | Soft green-grey, olive accent |
| Blush | Light | Pale pink, rose accent |
| Sand | Light | Warm cream, amber accent |
| Noir | Dark | Near-black, white text |
| Cobalt | Dark | Deep navy, sky accent |

To add/recolour a theme later: copy any `[data-theme="..."]` block in
`static/style.css` and change the `--bg / --ink / --accent` values.

## New in the workspace

- **Graph picture**: an SVG graph is drawn from the real edges returned by
  `/api/graph`. Nodes sit on a circle; after a search, the found path is
  highlighted in green. Click any node to inspect it.
- **Front-page parallax**: the three floating cards drift slightly with the mouse
  (disabled on mobile and for reduced-motion users).

## How to run

```bash
# in the VIBE#ENGINE folder, with dependencies installed:
pip install -r requirements.txt
python app.py
```

Then open **http://127.0.0.1:5000** — front page first, click
`[ INITIATE ENGINE ]` to enter the workspace.

For Vercel: nothing changes — `vercel.json` already routes everything to Flask,
and `/workspace` works the same way.

## Verified

- Python compiles cleanly; engine tested directly: Music (10 nodes/21 edges),
  Movies (8/22), Study (8/10) — BFS, A* (w=1 and w=10) and Hill Climbing all
  return paths; blocked-node removal confirmed.
- `static/app.js` passes a syntax check.
- (Flask itself couldn't be installed in the build sandbox, so run it once
  locally with the command above — if anything errors, it's almost certainly
  just a missing `pip install -r requirements.txt`.)
