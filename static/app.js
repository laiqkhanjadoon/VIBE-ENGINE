/* ============================================================
   VIBEENGINE frontend
   One file serves both pages:
     - "/"          front page  → theme controls + card parallax
     - "/workspace" workspace   → graph, search, import, skip
   Theme is shared across pages via localStorage.
   ============================================================ */

/* ---------- Themes (shared by both pages) ---------- */
const LIGHT_THEMES = ["porcelain", "sage", "blush", "sand"];
const DARK_THEMES = ["noir", "cobalt"];
const LIGHT_TO_DARK = { porcelain: "noir", sage: "cobalt", blush: "noir", sand: "cobalt" };
const DARK_TO_LIGHT = { noir: "porcelain", cobalt: "sage" };

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") || "porcelain";
}

function applyTheme(theme, { save = true } = {}) {
  document.documentElement.setAttribute("data-theme", theme);
  const sel = document.getElementById("themeSelect");
  if (sel) sel.value = theme;
  const toggle = document.getElementById("modeToggle");
  if (toggle) {
    const isDark = DARK_THEMES.includes(theme);
    toggle.textContent = isDark ? "Light ◐" : "Dark ◐";
  }
  if (save) {
    try {
      localStorage.setItem("vibe-theme", theme);
      localStorage.setItem("vibe-mode", DARK_THEMES.includes(theme) ? "dark" : "light");
    } catch (e) { /* private mode — theme just won't persist */ }
  }
}

function initThemeControls() {
  const sel = document.getElementById("themeSelect");
  const toggle = document.getElementById("modeToggle");
  if (!sel && !toggle) return;

  applyTheme(currentTheme(), { save: false });

  if (sel) {
    sel.addEventListener("change", (e) => applyTheme(e.target.value));
  }
  if (toggle) {
    toggle.addEventListener("click", () => {
      const theme = currentTheme();
      if (DARK_THEMES.includes(theme)) {
        applyTheme(DARK_TO_LIGHT[theme] || "porcelain");
      } else {
        applyTheme(LIGHT_TO_DARK[theme] || "noir");
      }
    });
  }
}

/* ---------- Front page: live 3D scene + mouse tilt universe ---------- */
function themeColors() {
  const s = getComputedStyle(document.documentElement);
  const get = (n, f) => (s.getPropertyValue(n).trim() || f);
  return {
    accent: get("--accent", "#22c55e"),
    accent2: get("--accent-2", "#8b5cf6"),
    accent3: get("--accent-3", "#ec4899"),
    ink: get("--ink", "#111111"),
  };
}

function initFrontScene() {
  const canvas = document.getElementById("scene3d");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let W = (canvas.width = window.innerWidth);
  let H = (canvas.height = window.innerHeight);
  window.addEventListener("resize", () => {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  });

  /* Calm backdrop: few small dots, thin links, very slow. Colour = ink at
     low opacity so the scene whispers instead of shouting colourful blobs. */
  const COUNT = 40;
  const nodes = Array.from({ length: COUNT }, (_, i) => ({
    x: ((i * 173) % 1000 - 500) / 500,
    y: ((i * 137) % 700 - 350) / 350,
    z: ((i * 89) % 1000) / 1000,
    vx: (((i % 7) - 3) * 0.0011) || 0.0007,
    vy: (((i % 5) - 2) * 0.0009) || -0.0006,
  }));

  let mouseX = 0, mouseY = 0, tiltX = 0, tiltY = 0;
  window.addEventListener("mousemove", (e) => {
    mouseX = (e.clientX / Math.max(1, W) - 0.5) * 2;
    mouseY = (e.clientY / Math.max(1, H) - 0.5) * 2;
  });

  let t = 0;
  function project(p, rotY, rotX) {
    const autoY = reduced ? 0 : t * 0.0012;
    const y = rotY + autoY, x = rotX;
    const cosY = Math.cos(y), sinY = Math.sin(y), cosX = Math.cos(x), sinX = Math.sin(x);
    const x1 = p.x * cosY - (p.z - 0.5) * sinY * 0.9;
    const z1 = (p.z - 0.5) * sinY * 0.9 + p.x * cosY + 1.4;
    const y2 = p.y * cosX - z1 * sinX * 0.55;
    const z2 = Math.max(0.25, z1 * cosX + p.y * sinX * 0.55);
    const s = 1.05 / z2;
    return { sx: W / 2 + x1 * s * W * 0.42, sy: H / 2 + y2 * s * H * 0.42, s };
  }

  function frame() {
    t++;
    tiltX += (mouseX - tiltX) * 0.045;
    tiltY += (mouseY - tiltY) * 0.045;

    if (!reduced) {
      nodes.forEach((p) => {
        p.x += p.vx; p.y += p.vy;
        if (p.x > 1.15 || p.x < -1.15) p.vx *= -1;
        if (p.y > 1.05 || p.y < -1.05) p.vy *= -1;
      });
    }

    const cols = themeColors();
    const pts = nodes.map((p) => project(p, tiltX * 0.5, -tiltY * 0.32));

    ctx.clearRect(0, 0, W, H);

    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].sx - pts[j].sx, dy = pts[i].sy - pts[j].sy;
        const d = Math.hypot(dx, dy);
        if (d < 215) {
          ctx.globalAlpha = (1 - d / 215) * 0.32;
          ctx.strokeStyle = (i % 3 === 0 ? cols.accent : cols.accent2);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pts[i].sx, pts[i].sy);
          ctx.lineTo(pts[j].sx, pts[j].sy);
          ctx.stroke();
        }
      }
    }

    pts.forEach((pt, i) => {
      const r = Math.max(1.2, pt.s * 3.4);
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = (i % 3 === 0 ? cols.accent : i % 3 === 1 ? cols.accent2 : cols.accent3);
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2); ctx.fill();
    });

    ctx.globalAlpha = 1;
    if (!reduced) requestAnimationFrame(frame);
  }
  frame();
}

function initFrontTilt() {
  const world = document.getElementById("tiltWorld");
  const stage = document.getElementById("heroStage");
  if (!world || !stage) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || window.matchMedia("(max-width: 900px)").matches) return;

  const layers = world.querySelectorAll("[data-depth]");
  const btn = document.querySelector(".initiate-btn");
  let targetX = 0, targetY = 0, curX = 0, curY = 0;

  // listen on the whole window so layers react everywhere, not just inside the stage
  window.addEventListener("mousemove", (e) => {
    targetX = e.clientX / Math.max(1, window.innerWidth) - 0.5;
    targetY = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    if (btn) {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty("--mx", `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
      btn.style.setProperty("--my", `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
    }
  });

  (function tick() {
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;

    // gentle world tilt (small angles so nothing flies off-screen)
    world.style.transform =
      `rotateX(${(-curY * 7).toFixed(2)}deg) rotateY(${(curX * 9).toFixed(2)}deg)`;

    // each layer drifts toward the mouse by its depth (title least, cards most)
    layers.forEach((el) => {
      const depth = Number(el.dataset.depth || 20);
      el.style.translate = `${(curX * depth).toFixed(1)}px ${(curY * depth).toFixed(1)}px`;
    });
    requestAnimationFrame(tick);
  })();
}

/* Mouse-reactive title: gentle lerp tilt on .title-wrap via CSS vars.
   Targets only the title (the world tilt in initFrontTilt is untouched).
   Resets to neutral on mouseleave/idle; disabled for reduced-motion/mobile. */
function initTitleReactive() {
  const wrap = document.querySelector(".title-wrap");
  if (!wrap) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || window.matchMedia("(max-width: 900px)").matches) return;

  let tx = 0, ty = 0, cx = 0, cy = 0;
  let lastMove = 0;

  window.addEventListener("mousemove", (e) => {
    tx = e.clientX / Math.max(1, window.innerWidth) - 0.5;   // -0.5 .. 0.5
    ty = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    lastMove = performance.now();
  });
  document.addEventListener("mouseleave", () => { tx = 0; ty = 0; });

  (function tick() {
    // idle for over 2.5s -> ease back to neutral
    if (performance.now() - lastMove > 2500) { tx = 0; ty = 0; }
    cx += (tx - cx) * 0.07;   // lerp = smooth, no jitter
    cy += (ty - cy) * 0.07;
    // cx/cy are -0.5..0.5 -> visible but gentle: up to ~9deg tilt, ~18px drift
    const rx = (-cy * 2 * 6).toFixed(2);    // rotateX degrees
    const ry = (cx * 2 * 9).toFixed(2);     // rotateY degrees
    wrap.style.setProperty("--rx", rx + "deg");
    wrap.style.setProperty("--ry", ry + "deg");
    wrap.style.setProperty("--tx", (cx * 36).toFixed(1) + "px");
    wrap.style.setProperty("--ty", (cy * 24).toFixed(1) + "px");
    // rim-light shadow follows the same motion
    wrap.style.setProperty("--sx", (1 + cx * 6).toFixed(1) + "px");
    wrap.style.setProperty("--sy", (2 + cy * 4).toFixed(1) + "px");
    wrap.style.setProperty("--gx", (cx * -28).toFixed(1) + "px");
    wrap.style.setProperty("--gy", (cy * -20).toFixed(1) + "px");
    requestAnimationFrame(tick);
  })();
}

/* ============================================================
   WORKSPACE
   ============================================================ */
const state = {
  domain: "music",
  weight: 1,
  mood: "",
  courseFilter: "",
  nodes: [],
  edges: [],
  nodeMap: {},
  customItems: { music: [], movies: [], study: [] },
  mode: "merge",
  blockedIds: { music: new Set(), movies: new Set(), study: new Set() },
  selectedNodeId: null,
  activePathIds: new Set(),
};

/* ===== Persistence: uploads live in localStorage (Vercel-safe) ===== */
const STORE_KEY = "vibe-custom-items-v1";

function saveCustomItems() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      items: state.customItems,
      mode: state.mode,
    }));
  } catch (e) { /* private mode — uploads just won't persist */ }
}

function loadCustomItems() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.items) state.customItems = { music: [], movies: [], study: [], ...saved.items };
    if (saved.mode) state.mode = saved.mode === "custom_only" ? "custom_only" : "merge";
  } catch (e) { /* corrupted storage — start clean */ }
}

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

function setStatus(msg) {
  const el = document.getElementById("statusMsg");
  if (el) el.textContent = msg;
}

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

async function refreshGraph() {
  const res = await fetch("/api/graph", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: state.domain,
      custom_items: state.customItems[state.domain],
      mode: state.mode,
      blocked_ids: Array.from(state.blockedIds[state.domain]),
      mood: state.mood || null,
      course_filter: state.courseFilter,
    }),
  });
  const data = await res.json();
  state.nodes = data.nodes || [];
  state.edges = data.edges || [];
  state.nodeMap = Object.fromEntries(state.nodes.map((n) => [n.id, n]));
  state.activePathIds = new Set();

  document.getElementById("hudNodes").textContent = String(data.node_count || 0);
  populateSelects();
  renderNodeList();
  renderGraph();
  renderCustomList();
  refreshCourseList();

  if (state.domain === "study" && data.important_topics?.length) {
    const topNames = data.important_topics.slice(0, 3)
      .map((t) => `${t.title} (${t.importance_score})`).join(" · ");
    setStatus(`Priority topics: ${topNames}`);
  }
}

function populateSelects() {
  const startSel = document.getElementById("startSelect");
  const goalSel = document.getElementById("goalSelect");
  const prevStart = startSel.value, prevGoal = goalSel.value;
  startSel.innerHTML = "";
  goalSel.innerHTML = "";

  state.nodes.forEach((n, idx) => {
    const label = `${n.title}${n.artist ? " — " + n.artist : n.year ? " (" + n.year + ")" : ""}`;
    startSel.add(new Option(label, n.id));
    goalSel.add(new Option(label, n.id));
    if (idx === state.nodes.length - 1) goalSel.selectedIndex = idx;
  });

  if ([...startSel.options].some((o) => o.value === prevStart)) startSel.value = prevStart;
  if ([...goalSel.options].some((o) => o.value === prevGoal)) goalSel.value = prevGoal;
}

function renderNodeList() {
  const filter = (document.getElementById("nodeFilterInput").value || "").trim().toLowerCase();
  const listEl = document.getElementById("nodeList");
  listEl.innerHTML = "";

  const blockedSet = state.blockedIds[state.domain];
  const filtered = state.nodes.filter((n) => JSON.stringify(n).toLowerCase().includes(filter));

  filtered.forEach((n) => {
    const div = document.createElement("div");
    div.className = `node-item ${blockedSet.has(n.id) ? "blocked" : ""}`;
    div.innerHTML = `<span><strong>${esc(n.title)}</strong></span><span class="muted-note">${blockedSet.has(n.id) ? "SKIPPED" : esc(n.genre || n.mood || n.course || "")}</span>`;
    div.addEventListener("click", () => {
      state.selectedNodeId = n.id;
      renderInspector(n);
    });
    listEl.appendChild(div);
  });
}

function renderInspector(n) {
  const box = document.getElementById("inspectorBox");
  const blockedSet = state.blockedIds[state.domain];
  const isBlocked = blockedSet.has(n.id);

  let linksHtml = "";
  if (Array.isArray(n.links) && n.links.length) {
    linksHtml = `<div class="ext-links">${n.links
      .map((l) => `<a class="ext-link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`)
      .join("")}</div>`;
  }

  const detail = n.artist
    ? `Artist: ${esc(n.artist)} · Genre: ${esc(n.genre)} · Energy: ${n.energy} · BPM: ${n.bpm}`
    : n.director
      ? `Director: ${esc(n.director)} · Mood: ${esc(n.mood)} · Genres: ${esc((n.genres || []).join(", "))}`
      : `Course: ${esc(n.course)} · Difficulty: ${n.difficulty}/10 · Hours: ${n.hours} · Importance: ${n.importance_score}`;

  box.innerHTML = `
    <div><strong>${esc(n.title)}</strong> <span class="muted-note">(${esc(n.id)})</span></div>
    <p class="muted-note" style="margin-top:0.35rem;">${detail}</p>
    ${linksHtml}
    <div style="margin-top:0.75rem;">
      <button class="btn-ghost" id="toggleBlockBtn" type="button">${isBlocked ? "Include this item again" : "Skip this item (search will avoid it)"}</button>
    </div>
  `;

  document.getElementById("toggleBlockBtn").addEventListener("click", () => {
    if (blockedSet.has(n.id)) blockedSet.delete(n.id);
    else blockedSet.add(n.id);
    refreshGraph();
  });
}

/* ---------- LIVE 3D graph (canvas): real nodes/edges, auto-spin,
   drag to rotate, click a dot to inspect. Path nodes glow. ---------- */
const graph3d = { rotY: 0.4, rotX: 0.35, dragging: false, lastX: 0, lastY: 0, moved: false, pos3: {}, screen: {}, raf: null };

function build3DLayout() {
  // place nodes on a sphere-ish shell so rotation reads as true 3D
  const pos = {};
  const n = state.nodes.length;
  state.nodes.forEach((node, i) => {
    if (n <= 1) { pos[node.id] = { x: 0, y: 0, z: 0 }; return; }
    const phi = Math.acos(1 - 2 * (i + 0.5) / n);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 1;
    pos[node.id] = {
      x: r * Math.sin(phi) * Math.cos(theta),
      y: r * Math.cos(phi) * 0.8,
      z: r * Math.sin(phi) * Math.sin(theta),
    };
  });
  graph3d.pos3 = pos;
}

function project3D(p, W, H) {
  const cy = Math.cos(graph3d.rotY), sy = Math.sin(graph3d.rotY);
  const cx = Math.cos(graph3d.rotX), sx = Math.sin(graph3d.rotX);
  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;
  const y2 = p.y * cx - z1 * sx;
  const z2 = p.y * sx + z1 * cx;
  const scale = Math.min(W, H) * 0.62;
  const persp = 1 / (2.6 + z2 * 0.55);
  return { sx: W / 2 + x1 * scale * persp * 2.2, sy: H / 2 + y2 * scale * persp * 2.2, z: z2, persp };
}

function renderGraph() {
  const canvas = document.getElementById("graph3d");
  if (!canvas) return;
  build3DLayout();

  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(300, Math.round(rect.width * dpr));
    canvas.height = Math.max(220, Math.round(rect.height * dpr));
  }
  fitCanvas();
  window.addEventListener("resize", fitCanvas);

  if (graph3d.raf) cancelAnimationFrame(graph3d.raf);

  function frame() {
    const W = canvas.width, H = canvas.height;
    if (!graph3d.dragging && !reduced) graph3d.rotY += 0.0035;

    const cols = themeColors();
    const screen = {};
    state.nodes.forEach((node) => { screen[node.id] = project3D(graph3d.pos3[node.id], W, H); });
    graph3d.screen = screen;

    ctx.clearRect(0, 0, W, H);

    // edges (far edges fainter)
    state.edges.forEach((e) => {
      const a = screen[e.source], b = screen[e.target];
      if (!a || !b) return;
      const onPath = state.activePathIds.has(e.source) && state.activePathIds.has(e.target);
      const depthFade = 0.25 + 0.55 * (1 - ((a.z + b.z) / 2 + 1) / 2);
      ctx.globalAlpha = onPath ? 1 : Math.max(0.12, depthFade * 0.55);
      ctx.strokeStyle = onPath ? cols.accent : cols.ink;
      ctx.lineWidth = (onPath ? 3 : 1.2) * (window.devicePixelRatio > 1 ? 1 : 1);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    });

    // nodes sorted far → near so near dots draw on top
    const ordered = [...state.nodes].sort((n1, n2) => screen[n1.id].z - screen[n2.id].z);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ordered.forEach((node) => {
      const p = screen[node.id];
      const onPath = state.activePathIds.has(node.id);
      const r = (onPath ? 9 : 6.5) * dpr * (0.7 + p.persp);
      const label = node.title.length > 20 ? node.title.slice(0, 19) + "…" : node.title;

      if (onPath) {
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = cols.accent;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, r * 2.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = onPath ? cols.accent : cols.ink;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(p.sx - r * 0.3, p.sy - r * 0.3, r * 0.35, 0, Math.PI * 2); ctx.fill();

      ctx.globalAlpha = 0.92;
      ctx.fillStyle = cols.ink;
      ctx.font = `${11 * dpr}px Inter, sans-serif`;
      ctx.textAlign = p.sx < W / 2 ? "left" : "right";
      ctx.fillText(label, p.sx + (p.sx < W / 2 ? r + 5 * dpr : -r - 5 * dpr), p.sy + 4 * dpr);
    });

    ctx.globalAlpha = 1;
    graph3d.raf = requestAnimationFrame(frame);
  }
  frame();

  // drag to rotate + click (not drag) to inspect
  canvas.onpointerdown = (e) => {
    graph3d.dragging = true; graph3d.moved = false;
    graph3d.lastX = e.clientX; graph3d.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!graph3d.dragging) return;
    const dx = e.clientX - graph3d.lastX, dy = e.clientY - graph3d.lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) graph3d.moved = true;
    graph3d.rotY += dx * 0.008;
    graph3d.rotX = Math.max(-1.2, Math.min(1.2, graph3d.rotX + dy * 0.006));
    graph3d.lastX = e.clientX; graph3d.lastY = e.clientY;
  };
  canvas.onpointerup = (e) => {
    const wasDrag = graph3d.moved;
    graph3d.dragging = false;
    if (wasDrag) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    let best = null, bestD = 26 * Math.min(2, window.devicePixelRatio || 1);
    Object.entries(graph3d.screen).forEach(([id, p]) => {
      const d = Math.hypot(p.sx - mx, p.sy - my);
      if (d < bestD) { bestD = d; best = id; }
    });
    if (best && state.nodeMap[best]) {
      state.selectedNodeId = best;
      renderInspector(state.nodeMap[best]);
    }
  };
}

/* ---------- Search ---------- */
function formatPath(ids, nodeMap) {
  if (!ids || !ids.length) return "No path found";
  return ids.map((id) => nodeMap[id]?.title || id).join(" → ");
}

function stepsText(path, nmap) {
  if (!path || !path.length) return "";
  return path.map((id) => nmap[id]?.title || id).join(" → ");
}

function renderSearchResults(data) {
  const container = document.getElementById("algoResults");
  const bfs = data.bfs || {};
  const astar = data.astar || {};
  const hc = data.hill_climbing || {};
  const nmap = data.nodes || state.nodeMap;

  const startName = (nmap[bfs.path?.[0]]?.title) || "Start";
  const goalName = (nmap[bfs.path?.[bfs.path.length - 1]]?.title) || "Goal";

  const bestIsAstar = astar.found && (!bfs.found || astar.total_cost <= bfs.total_cost);
  const bestIsBfs = bfs.found && (!astar.found || bfs.total_cost < astar.total_cost);

  container.innerHTML = `
    <div class="algo-card ${bestIsBfs ? "best" : ""}" style="margin-top:0;">
      <strong>BFS — checks every step in order</strong>
      <p class="path-str">${bfs.found
        ? `${esc(stepsText(bfs.path, nmap))}<br/>${bfs.path.length - 1} hop${bfs.path.length - 1 === 1 ? "" : "s"} · checked ${bfs.expanded} items · effort ${bfs.total_cost}`
        : "No route found from " + esc(startName) + " to " + esc(goalName) + "."}</p>
      ${bestIsBfs ? '<p class="verdict">✓ Lowest effort route</p>' : ""}
    </div>
    <div class="algo-card ${bestIsAstar ? "best" : ""}">
      <strong>A* (smart shortcut, w = ${astar.weight ?? state.weight})</strong>
      <p class="path-str">${astar.found
        ? `${esc(stepsText(astar.path, nmap))}<br/>${astar.path.length - 1} hop${astar.path.length - 1 === 1 ? "" : "s"} · checked ${astar.expanded} items · effort ${astar.total_cost}`
        : "No route found from " + esc(startName) + " to " + esc(goalName) + "."}</p>
      ${bestIsAstar ? '<p class="verdict">✓ Lowest effort route</p>' : ""}
    </div>
    <div class="algo-card">
      <strong>Hill Climbing — best order to enjoy them</strong>
      <p class="path-str">${hc.sequence?.length
        ? esc(stepsText(hc.sequence, nmap)) + `<br/>Flow score ${hc.score} · polished in ${hc.steps} swaps`
        : "Nothing to order yet."}</p>
    </div>
  `;
}

async function runSearch() {
  const startId = document.getElementById("startSelect").value;
  const goalId = document.getElementById("goalSelect").value;
  if (!startId || !goalId) { setStatus("Pick a start and a target first."); return; }

  const res = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: state.domain,
      start_id: startId,
      goal_id: goalId,
      weight: state.weight,
      custom_items: state.customItems[state.domain],
      mode: state.mode,
      blocked_ids: Array.from(state.blockedIds[state.domain]),
      mood: state.mood || null,
    }),
  });
  const data = await res.json();
  state.activePathIds = new Set([...(data.astar?.path || []), ...(data.bfs?.path || []), ...(data.hill_climbing?.sequence || [])]);
  renderSearchResults(data);
  renderGraph();
}

/* ---------- Your uploaded items: list, add, remove ---------- */
function renderCustomList() {
  const listEl = document.getElementById("customList");
  const countEl = document.getElementById("customCount");
  if (!listEl) return;
  const items = state.customItems[state.domain] || [];
  if (countEl) countEl.textContent = String(items.length);

  listEl.innerHTML = "";
  if (!items.length) {
    listEl.innerHTML = '<p class="muted-note">Nothing uploaded here yet — use the forms above.</p>';
    return;
  }
  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "node-item custom-item-row";
    const tag = item.artist ? item.artist : item.director ? item.director : item.course || "";
    row.innerHTML = `<span><strong>${esc(item.title)}</strong> <span class="muted-note">· ${esc(tag)} · via ${esc(item.source || "custom")}</span></span>`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "remove-btn";
    btn.textContent = "Remove";
    btn.addEventListener("click", () => {
      state.customItems[state.domain] = state.customItems[state.domain].filter((x) => x.id !== item.id);
      state.blockedIds[state.domain].delete(item.id);
      saveCustomItems();
      setStatus(`Removed "${item.title}".`);
      refreshGraph();
    });
    row.appendChild(btn);
    listEl.appendChild(row);
  });
}

function refreshCourseList() {
  const dl = document.getElementById("courseList");
  if (!dl) return;
  const courses = new Set();
  (state.customItems.study || []).forEach((t) => { if (t.course) courses.add(t.course); });
  state.nodes.forEach((n) => { if (n.course) courses.add(n.course); });
  dl.innerHTML = [...courses].map((c) => `<option value="${esc(c)}">`).join("");
}

function addCustomItems(items, label) {
  const domain = state.domain;
  const existing = new Set(state.customItems[domain].map((x) => x.id));
  let added = 0;
  (items || []).forEach((item) => {
    if (item && item.id && !existing.has(item.id)) {
      state.customItems[domain].push(item);
      existing.add(item.id);
      added++;
    }
  });
  saveCustomItems();
  setStatus(added ? `Added ${added} ${label}.` : "Those items are already added.");
  refreshGraph();
}

/* Resolve prerequisite titles typed by the user (or IDs) to real node IDs. */
function resolvePrereqIds(text) {
  const raw = String(text || "").split(",").map((s) => s.trim()).filter(Boolean);
  const byId = new Map();
  const byTitle = new Map();
  [...state.nodes, ...state.customItems[state.domain]].forEach((n) => {
    byId.set(String(n.id).toLowerCase(), String(n.id));
    byTitle.set(String(n.title || "").toLowerCase(), String(n.id));
  });
  return [...new Set(raw.map((r) => byTitle.get(r.toLowerCase()) || byId.get(r.toLowerCase()) || r))];
}

/* ---------- Import / export ---------- */
async function importSpotify() {
  const url = document.getElementById("spotifyUrlInput").value.trim();
  if (!url) { setStatus("Paste a public Spotify playlist link first."); return; }
  const res = await fetch("/api/import/spotify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  if (!data.ok) { setStatus(data.error || "Could not import playlist."); return; }
  const prevDomain = state.domain;
  state.domain = "music";
  addCustomItems(data.tracks || [], "tracks from your playlist");
  state.domain = prevDomain;
}

async function importCsv() {
  const csvText = document.getElementById("csvInput").value;
  const res = await fetch("/api/import/csv", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: state.domain, csv_text: csvText }),
  });
  const data = await res.json();
  if (!data.ok) { setStatus(data.error || "CSV import failed."); return; }
  addCustomItems(data.items || [], "new items");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportJson() {
  const blob = new Blob([JSON.stringify(state.nodes, null, 2)], { type: "application/json" });
  downloadBlob(blob, `vibeengine-${state.domain}.json`);
}

function exportCsv() {
  if (!state.nodes.length) return;
  const headers = Object.keys(state.nodes[0]).filter((k) => typeof state.nodes[0][k] !== "object");
  const lines = [headers.join(",")];
  state.nodes.forEach((row) => {
    lines.push(headers.map((h) => JSON.stringify(row[h] ?? "")).join(","));
  });
  downloadBlob(new Blob([lines.join("\n")], { type: "text/csv" }), `vibeengine-${state.domain}.csv`);
}

/* ---------- Workspace wiring ---------- */
function initWorkspace() {
  if (!document.getElementById("runSearchBtn")) return;

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.domain = btn.dataset.domain;
      document.getElementById("hudDomain").textContent =
        state.domain.charAt(0).toUpperCase() + state.domain.slice(1);
      const gl = document.getElementById("graphLabel");
      if (gl) gl.textContent = state.domain.charAt(0).toUpperCase() + state.domain.slice(1);
      document.getElementById("musicInputBox").classList.toggle("hidden", state.domain !== "music");
      document.getElementById("moviesInputBox").classList.toggle("hidden", state.domain !== "movies");
      document.getElementById("studyInputBox").classList.toggle("hidden", state.domain !== "study");
      refreshGraph();
    });
  });

  document.querySelectorAll(".w-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".w-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.weight = Number(btn.dataset.weight);
      document.getElementById("hudWeight").textContent = String(state.weight);
    });
  });

  document.getElementById("moodSelect").addEventListener("change", (e) => {
    state.mood = e.target.value;
    refreshGraph();
  });

  document.getElementById("applyCourseBtn").addEventListener("click", () => {
    state.courseFilter = document.getElementById("courseFilterInput").value.trim();
    refreshGraph();
  });

  document.getElementById("nodeFilterInput").addEventListener("input", renderNodeList);
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      document.getElementById("nodeFilterInput").focus();
    }
  });

  document.getElementById("runSearchBtn").addEventListener("click", runSearch);
  document.getElementById("importSpotifyBtn").addEventListener("click", importSpotify);
  document.getElementById("importCsvBtn").addEventListener("click", importCsv);
  document.getElementById("exportJsonBtn").addEventListener("click", exportJson);
  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);

  /* ----- Upload Centre ----- */
  loadCustomItems();

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mode = btn.dataset.mode;
      saveCustomItems();
      setStatus(state.mode === "custom_only" ? "Showing only your uploads." : "Showing built-in + your uploads.");
      refreshGraph();
    });
  });

  // file upload -> backend parser (.csv/.json/.txt/.md)
  document.getElementById("importFileBtn").addEventListener("click", async () => {
    const file = document.getElementById("fileInput").files?.[0];
    if (!file) { setStatus("Choose a file first."); return; }
    if (file.size > 2_000_000) { setStatus("That file is over 2 MB — split it into smaller uploads."); return; }
    const text = await file.text();
    const course = document.getElementById("notesCourse")?.value.trim() || "";
    const res = await fetch("/api/import/file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: state.domain, filename: file.name, text, course }),
    });
    const data = await res.json();
    if (!data.ok) { setStatus(data.error || "Could not read that file."); return; }
    addCustomItems(data.items || [], `items from ${file.name}`);
  });

  // pasted study notes -> topics
  document.getElementById("importNotesBtn")?.addEventListener("click", async () => {
    const text = document.getElementById("notesInput").value;
    if (!text.trim()) { setStatus("Paste your notes first."); return; }
    const course = document.getElementById("notesCourse").value.trim();
    const res = await fetch("/api/import/file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: "study", filename: "notes.md", text, course }),
    });
    const data = await res.json();
    if (!data.ok) { setStatus(data.error || "Could not turn those notes into topics."); return; }
    const prevDomain = state.domain;
    state.domain = "study";
    addCustomItems(data.items || [], "topics from your notes");
    if (prevDomain !== "study") {
      document.querySelector('[data-domain="study"]')?.click();
    } else {
      state.domain = prevDomain;
    }
  });

  // manual add: song
  document.getElementById("musicForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("mTitle").value.trim();
    if (!title) return;
    const bpm = parseFloat(document.getElementById("mBpm").value);
    const energy = parseFloat(document.getElementById("mEnergy").value);
    const link = document.getElementById("mLink").value.trim();
    const item = {
      id: uid("my"),
      title,
      artist: document.getElementById("mArtist").value.trim() || "Custom Artist",
      genre: document.getElementById("mGenre").value.trim() || "",
      bpm: Number.isFinite(bpm) ? bpm : null,
      energy: Number.isFinite(energy) ? energy : null,
      key: "Am",
      source: "manual",
      links: [
        ...(link ? [{ label: "Your Link", url: link }] : []),
        { label: "Spotify Search", url: `https://open.spotify.com/search/${encodeURIComponent(title)}` },
      ],
    };
    e.target.reset();
    addCustomItems([item], "songs");
  });

  // manual add: movie
  document.getElementById("movieForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("vTitle").value.trim();
    if (!title) return;
    const split = (id) => document.getElementById(id).value.split(",").map((s) => s.trim()).filter(Boolean);
    const year = parseInt(document.getElementById("vYear").value, 10);
    const link = document.getElementById("vLink").value.trim();
    const item = {
      id: uid("my"),
      title,
      year: Number.isFinite(year) ? year : 2024,
      director: document.getElementById("vDirector").value.trim() || "Featured Director",
      genres: split("vGenres").length ? split("vGenres") : ["Drama"],
      mood: document.getElementById("vMood").value.trim() || "Engaging",
      actors: split("vActors"),
      source: "manual",
      links: [
        ...(link ? [{ label: "Your Link", url: link }] : []),
        { label: "IMDb Search", url: `https://www.imdb.com/find/?q=${encodeURIComponent(title).replaceAll("%20", "+")}` },
        { label: "Letterboxd Search", url: `https://letterboxd.com/search/${encodeURIComponent(title).replaceAll("%20", "+")}/` },
      ],
    };
    e.target.reset();
    addCustomItems([item], "movies");
  });

  // manual add: study topic (custom course + prerequisites by title/ID)
  document.getElementById("studyForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("sTitle").value.trim();
    if (!title) return;
    const diff = parseInt(document.getElementById("sDifficulty").value, 10);
    const hrs = parseFloat(document.getElementById("sHours").value);
    const item = {
      id: uid("my"),
      title,
      course: document.getElementById("sCourse").value.trim() || "My Course",
      difficulty: Number.isFinite(diff) ? Math.max(1, Math.min(10, diff)) : 5,
      hours: Number.isFinite(hrs) ? hrs : 2.0,
      prerequisites: resolvePrereqIds(document.getElementById("sPrereqs").value),
      source: "manual",
    };
    e.target.reset();
    addCustomItems([item], "study topics");
  });

  // clear this domain's uploads
  document.getElementById("clearCustomBtn")?.addEventListener("click", () => {
    const n = state.customItems[state.domain].length;
    if (!n) { setStatus("No uploads to clear in this domain."); return; }
    state.customItems[state.domain] = [];
    state.blockedIds[state.domain].clear();
    saveCustomItems();
    setStatus(`Cleared ${n} uploaded items.`);
    refreshGraph();
  });

  refreshGraph();
}

/* ---------- Boot ---------- */
initThemeControls();
initFrontScene();
initFrontTilt();
initTitleReactive();
initWorkspace();
