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

  /* a small "graph universe": nodes drifting in 3D space, linked like the engine graph */
  const COUNT = 56;
  const nodes = Array.from({ length: COUNT }, (_, i) => ({
    x: ((i * 173) % 1000 - 500) / 500,
    y: ((i * 137) % 700 - 350) / 350,
    z: ((i * 89) % 1000) / 1000, // 0 near .. 1 far
    vx: (((i % 7) - 3) * 0.0009) || 0.0006,
    vy: (((i % 5) - 2) * 0.0008) || -0.0005,
    warm: i % 3 === 0,
  }));

  let mouseX = 0, mouseY = 0, tiltX = 0, tiltY = 0;
  window.addEventListener("mousemove", (e) => {
    mouseX = (e.clientX / Math.max(1, W) - 0.5) * 2;
    mouseY = (e.clientY / Math.max(1, H) - 0.5) * 2;
  });

  let t = 0;
  function project(p, rotY, rotX) {
    // slow auto-rotation + mouse influence
    const autoY = reduced ? 0 : t * 0.00035;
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

    // links
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].sx - pts[j].sx, dy = pts[i].sy - pts[j].sy;
        const d = Math.hypot(dx, dy);
        if (d < 165) {
          ctx.globalAlpha = (1 - d / 165) * 0.34;
          ctx.strokeStyle = nodes[i].warm ? cols.accent : cols.accent2;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pts[i].sx, pts[i].sy);
          ctx.lineTo(pts[j].sx, pts[j].sy);
          ctx.stroke();
        }
      }
    }

    // nodes (soft glow dots)
    pts.forEach((pt, i) => {
      const r = Math.max(1.4, pt.s * 4.2);
      const grad = ctx.createRadialGradient(pt.sx, pt.sy, 0, pt.sx, pt.sy, r * 3.2);
      const col = nodes[i].warm ? cols.accent : i % 3 === 0 ? cols.accent3 : cols.accent2;
      grad.addColorStop(0, col);
      grad.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy, r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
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
  let targetX = 0, targetY = 0, curX = 0, curY = 0;

  stage.addEventListener("mousemove", (e) => {
    const r = stage.getBoundingClientRect();
    targetX = (e.clientX - r.left) / r.width - 0.5;
    targetY = (e.clientY - r.top) / r.height - 0.5;
  });
  stage.addEventListener("mouseleave", () => { targetX = 0; targetY = 0; });

  (function tick() {
    curX += (targetX - curX) * 0.055;
    curY += (targetY - curY) * 0.055;

    // whole world tilts in 3D (rotateX/rotateY on a preserve-3d parent)
    world.style.transform =
      `rotateX(${(-curY * 13).toFixed(2)}deg) rotateY(${(curX * 16).toFixed(2)}deg)`;

    // each layer also drifts by its depth → parallax between title & cards
    layers.forEach((el) => {
      const depth = Number(el.dataset.depth || 20);
      el.style.translate = `${(curX * depth).toFixed(1)}px ${(curY * depth).toFixed(1)}px`;
    });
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
  blockedIds: { music: new Set(), movies: new Set(), study: new Set() },
  selectedNodeId: null,
  activePathIds: new Set(),
};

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
      <button class="btn-ghost" id="toggleBlockBtn" type="button">${isBlocked ? "Unblock node" : "Skip / avoid node"}</button>
    </div>
  `;

  document.getElementById("toggleBlockBtn").addEventListener("click", () => {
    if (blockedSet.has(n.id)) blockedSet.delete(n.id);
    else blockedSet.add(n.id);
    refreshGraph();
  });
}

/* ---------- SVG graph picture (nodes on a circle, edges as lines) ---------- */
function layoutPositions(nodes, w = 900, h = 520) {
  const cx = w / 2, cy = h / 2;
  const rx = w / 2 - 130, ry = h / 2 - 85;
  const pos = {};
  nodes.forEach((n, i) => {
    if (nodes.length === 1) {
      pos[n.id] = { x: cx, y: cy };
    } else {
      const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
      pos[n.id] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
    }
  });
  return pos;
}

function renderGraph() {
  const svg = document.getElementById("graphSvg");
  if (!svg) return;
  const pos = layoutPositions(state.nodes);
  const pathSet = state.activePathIds;

  const edgePathIds = new Set();
  if (pathSet.size) {
    for (const e of state.edges) {
      if (pathSet.has(e.source) && pathSet.has(e.target)) edgePathIds.add(`${e.source}|${e.target}`);
    }
  }

  const edgesSvg = state.edges.map((e) => {
    const a = pos[e.source], b = pos[e.target];
    if (!a || !b) return "";
    const onPath = edgePathIds.has(`${e.source}|${e.target}`) || edgePathIds.has(`${e.target}|${e.source}`);
    const title = `${esc(e.reason || "link")} · cost ${e.cost}`;
    return `<line class="graph-edge ${onPath ? "path" : ""}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"><title>${title}</title></line>`;
  }).join("");

  const nodesSvg = state.nodes.map((n) => {
    const p = pos[n.id];
    const onPath = pathSet.has(n.id);
    const label = n.title.length > 22 ? n.title.slice(0, 21) + "…" : n.title;
    const anchor = p.x < 450 ? "end" : "start";
    const lx = p.x < 450 ? p.x - 14 : p.x + 14;
    return `<g class="graph-node ${onPath ? "on-path" : ""}" data-node-id="${esc(n.id)}">
      <circle cx="${p.x}" cy="${p.y}" r="9"></circle>
      <text x="${lx}" y="${p.y + 4}" text-anchor="${anchor}">${esc(label)}</text>
    </g>`;
  }).join("");

  svg.innerHTML = edgesSvg + nodesSvg;

  svg.querySelectorAll(".graph-node").forEach((g) => {
    g.addEventListener("click", () => {
      const node = state.nodeMap[g.dataset.nodeId];
      if (node) {
        state.selectedNodeId = node.id;
        renderInspector(node);
      }
    });
  });
}

/* ---------- Search ---------- */
function formatPath(ids, nodeMap) {
  if (!ids || !ids.length) return "No path found";
  return ids.map((id) => nodeMap[id]?.title || id).join(" → ");
}

function renderSearchResults(data) {
  const container = document.getElementById("algoResults");
  const bfs = data.bfs || {};
  const astar = data.astar || {};
  const hc = data.hill_climbing || {};
  const nmap = data.nodes || state.nodeMap;

  container.innerHTML = `
    <div class="algo-card">
      <strong>BFS</strong> — Nodes expanded: ${bfs.expanded ?? 0} · Cost: ${bfs.total_cost ?? 0}
      <p class="path-str">${esc(formatPath(bfs.path, nmap))}</p>
    </div>
    <div class="algo-card">
      <strong>A* (w = ${astar.weight ?? state.weight})</strong> — Nodes expanded: ${astar.expanded ?? 0} · Cost: ${astar.total_cost ?? 0}
      <p class="path-str">${esc(formatPath(astar.path, nmap))}</p>
    </div>
    <div class="algo-card">
      <strong>Hill Climbing</strong> — Score: ${hc.score ?? 0} · Steps: ${hc.steps ?? 0}
      <p class="path-str">${esc(formatPath(hc.sequence, nmap))}</p>
    </div>
  `;
}

async function runSearch() {
  const startId = document.getElementById("startSelect").value;
  const goalId = document.getElementById("goalSelect").value;
  if (!startId || !goalId) { setStatus("Add at least one node first."); return; }

  const res = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: state.domain,
      start_id: startId,
      goal_id: goalId,
      weight: state.weight,
      custom_items: state.customItems[state.domain],
      blocked_ids: Array.from(state.blockedIds[state.domain]),
      mood: state.mood || null,
    }),
  });
  const data = await res.json();
  state.activePathIds = new Set([...(data.astar?.path || []), ...(data.bfs?.path || []), ...(data.hill_climbing?.sequence || [])]);
  renderSearchResults(data);
  renderGraph();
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
  state.customItems.music = state.customItems.music.concat(data.tracks || []);
  setStatus(`Imported ${data.tracks.length} tracks from playlist.`);
  refreshGraph();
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
  state.customItems[state.domain] = state.customItems[state.domain].concat(data.items || []);
  setStatus(`Added ${data.items.length} custom nodes.`);
  refreshGraph();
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

  refreshGraph();
}

/* ---------- Boot ---------- */
initThemeControls();
initFrontScene();
initFrontTilt();
initWorkspace();
