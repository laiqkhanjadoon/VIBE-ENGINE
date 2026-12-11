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

## Update — front page is now LIVE 3D (round 2)

The clean layout is kept, but the front page now has real depth and motion:

- **Animated 3D scene** (`#scene3d` canvas, `initFrontScene()` in `app.js`):
  a small graph universe of glowing nodes linked by lines, slowly rotating
  on its own. Colours come from the active theme, so the scene recolours
  when you switch themes.
- **Mouse tilt universe** (`#tiltWorld`, `initFrontTilt()`): moving the mouse
  tilts the whole hero in perspective (`rotateX/rotateY`, `preserve-3d`).
  The title sits at `translateZ(45px)`, the Music/Movies/Study cards at
  70–120px, and each layer drifts by its own `data-depth` (title 26,
  cards 34/48/40) — so layers slide past each other like a real 3D scene.
- **3D title**: layered `text-shadow` extrusion + a soft coloured glow
  behind the giant VIBEENGINE (`--title-shade`, `--glow` per theme).
- **Shiny button**: `[ INITIATE ENGINE ]` is now a glossy gradient pill
  (accent → accent-2 → accent-3) with an animated shine sweep every ~3s,
  a coloured glow shadow, and a lift/scale on hover.
- **Alive details**: spinning vinyl, bouncing equaliser bars, glass cards
  with backdrop blur + inset highlight, and one orchestrated entrance rise.
- **Themes now have depth**: every theme has `--bg-grad` (radial gradient
  backdrop), `--glow`, and `--title-shade`, so Porcelain/Sage/Blush/Sand/
  Noir/Cobalt feel dimensional instead of flat. Workspace panels, primary
  buttons, tabs, and node rows picked up matching gradient/shadow depth.

Reduced-motion users get a static scene and no tilt (checked via
`prefers-reduced-motion`). On mobile (≤900px) the tilt turns off and the
cards stack vertically.

> **Git note:** these round-2 edits touch `templates/index.html`,
> `static/style.css`, and `static/app.js` again — you'll see them as new
> changes in GitHub Desktop. Commit them (e.g. `feat: live 3D front page,
> shiny button, dimensional themes`) and push.

## Update 3 — overlap fixed, mouse-reactive front, simple + live workspace

Round 2's front page broke on screen (title pushed to the bottom, corners
mid-screen, cards stacked on each other). Round 3 fixes the cause:

- **Front page is now a locked stage**: `position: fixed; height: 100dvh;
  overflow: hidden` — no scrolling, no overflow. The title is absolutely
  centred (`top: 50%`), corners are pinned to the viewport corners, and the
  three cards sit in safe zones (Music top-left, Movies top-right, Study
  below the title) using wrapper divs (`card-*-wrap`) so the CSS `floaty`
  animation and the JS mouse `translate` never fight over `transform`.
  Cards hide under 1000px wide so nothing can collide on small screens.
- **Button is black glossy now** (the rainbow gradient is gone): dark
  gradient + shine sweep + a cursor light (`--mx/--my` radial highlight that
  follows your mouse over the button). The workspace primary button and
  active tabs/w= buttons use the same black style.
- **Everything on the front page reacts to the mouse**: one smoothed pointer
  drives the world tilt, the title drift, each card's drift (by `data-depth`),
  the button light, and the background scene. The backdrop scene was calmed
  down (26 faint ink dots, thin links, very slow drift — no more big
  colourful blobs).
- **Workspace is now 3 simple steps**: 1) What are you exploring?
  2) Where from, where to? 3) Run it and watch the graph. Labels are plain
  English ("Careful (w = 1)", "Skip this item"), results explain themselves
  ("BFS — checks every step in order", "✓ Lowest effort route"), and the
  Spotify/custom-item tools are tucked into an "Optional" collapsible.
- **The workspace graph is LIVE 3D**: a canvas graph built from the real
  nodes/edges, auto-rotating, draggable to spin, clickable dots (opens the
  inspector), found path highlighted green. Replaces the old static SVG.

> **Git note (round 3):** commit `templates/index.html`,
> `templates/workspace.html`, `static/style.css`, `static/app.js` again,
> e.g. `fix: front page overlap, mouse-reactive UI, live 3D workspace graph`.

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
