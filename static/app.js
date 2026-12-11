const state = {
  domain: "music",
  weight: 1,
  mood: "",
  courseFilter: "",
  nodes: [],
  nodeMap: {},
  customItems: { music: [], movies: [], study: [] },
  blockedIds: { music: new Set(), movies: new Set(), study: new Set() },
  selectedNodeId: null,
  activePathIds: new Set(),
};

// --- Full-Viewport Interactive 3D Particle & Graph Lattice ---
const canvas = document.getElementById("bg3dCanvas");
const ctx = canvas.getContext("2d");
let width = (canvas.width = window.innerWidth);
let height = (canvas.height = window.innerHeight);
const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

const points3D = Array.from({ length: 68 }, (_, i) => ({
  x: ((i * 73) % 200 - 100) * 6,
  y: ((i * 41) % 200 - 100) * 4.5,
  z: ((i * 29) % 160) + 40,
  vx: (((i % 5) - 2) * 0.14) || 0.1,
  vy: (((i % 7) - 3) * 0.12) || -0.1,
}));

window.addEventListener("resize", () => {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
});

window.addEventListener("mousemove", (e) => {
  pointer.targetX = (e.clientX / Math.max(1, width) - 0.5) * 2;
  pointer.targetY = (e.clientY / Math.max(1, height) - 0.5) * 2;
});

function getThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    accent: styles.getPropertyValue("--accent").trim() || "#ff1e42",
    accent2: styles.getPropertyValue("--accent-2").trim() || "#ff6b6b",
  };
}

function render3DField() {
  pointer.x += (pointer.targetX - pointer.x) * 0.06;
  pointer.y += (pointer.targetY - pointer.y) * 0.06;

  ctx.clearRect(0, 0, width, height);
  const { accent, accent2 } = getThemeColors();
  const fov = 420;
  const rotY = pointer.x * 0.42;
  const rotX = -pointer.y * 0.32;
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  const projected = points3D.map((p, idx) => {
    p.x += p.vx;
    p.y += p.vy;
    if (p.x > 620 || p.x < -620) p.vx *= -1;
    if (p.y > 460 || p.y < -460) p.vy *= -1;

    const x1 = p.x * cosY - (p.z - 120) * sinY;
    const z1 = (p.z - 120) * cosY + p.x * sinY + 180;
    const y2 = p.y * cosX - z1 * sinX;
    const z2 = Math.max(40, z1 * cosX + p.y * sinX);

    const scale = fov / (fov + z2);
    return {
      sx: width / 2 + x1 * scale,
      sy: height / 2 + y2 * scale,
      scale,
      highlighted: idx < state.activePathIds.size * 4,
    };
  });

  for (let i = 0; i < projected.length; i++) {
    for (let j = i + 1; j < projected.length; j++) {
      const dx = projected[i].sx - projected[j].sx;
      const dy = projected[i].sy - projected[j].sy;
      const dist = Math.hypot(dx, dy);
      if (dist < 135) {
        ctx.strokeStyle = projected[i].highlighted ? accent2 : accent;
        ctx.globalAlpha = (1 - dist / 135) * (projected[i].highlighted ? 0.42 : 0.22);
        ctx.lineWidth = projected[i].highlighted ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(projected[i].sx, projected[i].sy);
        ctx.lineTo(projected[j].sx, projected[j].sy);
        ctx.stroke();
      }
    }
  }

  projected.forEach((pt) => {
    ctx.fillStyle = pt.highlighted ? accent2 : accent;
    ctx.globalAlpha = Math.min(0.9, pt.scale * 0.95);
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, Math.max(1.5, pt.scale * 3.4), 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;
  requestAnimationFrame(render3DField);
}
requestAnimationFrame(render3DField);

// --- 3D Tilt & Backlight Tracking on Hero & Panels ---
const heroStage = document.getElementById("heroStage");
const hero3dCard = document.getElementById("hero3dCard");
const heroBacklight = document.getElementById("heroBacklight");

heroStage.addEventListener("mousemove", (e) => {
  const rect = heroStage.getBoundingClientRect();
  const normX = (e.clientX - rect.left) / rect.width - 0.5;
  const normY = (e.clientY - rect.top) / rect.height - 0.5;
  hero3dCard.style.transform = `rotateX(${(-normY * 14).toFixed(2)}deg) rotateY(${(normX * 14).toFixed(2)}deg)`;
  heroBacklight.style.left = `${(50 + normX * 26).toFixed(1)}%`;
  heroBacklight.style.top = `${(45 + normY * 22).toFixed(1)}%`;
});

heroStage.addEventListener("mouseleave", () => {
  hero3dCard.style.transform = "rotateX(0deg) rotateY(0deg)";
  heroBacklight.style.left = "50%";
  heroBacklight.style.top = "42%";
});

// --- Theme Switcher (12 Trending Themes) ---
const themeSelect = document.getElementById("themeSelect");
themeSelect.addEventListener("change", (e) => {
  document.documentElement.setAttribute("data-theme", e.target.value);
});

document.getElementById("enterWorkspaceBtn").addEventListener("click", () => {
  document.getElementById("workspace").scrollIntoView({ behavior: "smooth" });
});

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
    e.preventDefault();
    document.getElementById("nodeFilterInput").focus();
  }
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.domain = btn.dataset.domain;
    document.getElementById("hudDomain").textContent = state.domain.toUpperCase();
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

document.getElementById("nodeFilterInput").addEventListener("input", () => {
  renderNodeList();
});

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
  state.nodeMap = Object.fromEntries(state.nodes.map((n) => [n.id, n]));
  document.getElementById("hudNodes").textContent = String(data.node_count || 0);

  populateSelects();
  renderNodeList();
  if (state.domain === "study" && data.important_topics?.length) {
    const topNames = data.important_topics.slice(0, 3).map((t) => `${t.title} (${t.importance_score})`).join(" · ");
    setStatus(`Priority Topics: ${topNames}`);
  }
}

function populateSelects() {
  const startSel = document.getElementById("startSelect");
  const goalSel = document.getElementById("goalSelect");
  startSel.innerHTML = "";
  goalSel.innerHTML = "";

  state.nodes.forEach((n, idx) => {
    const label = `${n.title}${n.artist ? " — " + n.artist : n.year ? " (" + n.year + ")" : ""}`;
    startSel.add(new Option(label, n.id));
    goalSel.add(new Option(label, n.id));
    if (idx === state.nodes.length - 1) goalSel.selectedIndex = idx;
  });
}

function renderNodeList() {
  const filter = document.getElementById("nodeFilterInput").value.trim().toLowerCase();
  const listEl = document.getElementById("nodeList");
  listEl.innerHTML = "";

  const blockedSet = state.blockedIds[state.domain];
  const filtered = state.nodes.filter((n) => JSON.stringify(n).toLowerCase().includes(filter));

  filtered.forEach((n) => {
    const div = document.createElement("div");
    div.className = `node-item ${blockedSet.has(n.id) ? "blocked" : ""}`;
    div.innerHTML = `<span><strong>${n.title}</strong></span><span class="muted-note">${blockedSet.has(n.id) ? "SKIPPED" : n.genre || n.mood || n.course || ""}</span>`;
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
      .map((l) => `<a class="ext-link" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label} ↗</a>`)
      .join("")}</div>`;
  }

  box.innerHTML = `
    <div><strong>${n.title}</strong> <span class="muted-note">(${n.id})</span></div>
    <p class="muted-note" style="margin-top:0.35rem;">${
      n.artist ? `Artist: ${n.artist} · Genre: ${n.genre} · Energy: ${n.energy} · BPM: ${n.bpm}` :
      n.director ? `Director: ${n.director} · Mood: ${n.mood} · Genres: ${(n.genres || []).join(", ")}` :
      `Course: ${n.course} · Difficulty: ${n.difficulty}/10 · Hours: ${n.hours} · Importance: ${n.importance_score}`
    }</p>
    ${linksHtml}
    <div style="margin-top:0.75rem;">
      <button class="btn-ghost" id="toggleBlockBtn">${isBlocked ? "Unblock Node" : "Skip / Avoid Node"}</button>
    </div>
  `;

  document.getElementById("toggleBlockBtn").addEventListener("click", () => {
    if (blockedSet.has(n.id)) blockedSet.delete(n.id);
    else blockedSet.add(n.id);
    refreshGraph();
  });
}

document.getElementById("runSearchBtn").addEventListener("click", async () => {
  const startId = document.getElementById("startSelect").value;
  const goalId = document.getElementById("goalSelect").value;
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
  state.activePathIds = new Set([...(data.astar?.path || []), ...(data.bfs?.path || [])]);
  renderSearchResults(data);
});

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
      <strong>BFS</strong> — Nodes Expanded: ${bfs.expanded ?? 0} · Cost: ${bfs.total_cost ?? 0}
      <p class="muted-note" style="margin-top:0.35rem;">${formatPath(bfs.path, nmap)}</p>
    </div>
    <div class="algo-card">
      <strong>A* (w = ${astar.weight ?? state.weight})</strong> — Nodes Expanded: ${astar.expanded ?? 0} · Cost: ${astar.total_cost ?? 0}
      <p class="muted-note" style="margin-top:0.35rem;">${formatPath(astar.path, nmap)}</p>
    </div>
    <div class="algo-card">
      <strong>Hill Climbing</strong> — Score: ${hc.score ?? 0} · Steps: ${hc.steps ?? 0}
      <p class="muted-note" style="margin-top:0.35rem;">${formatPath(hc.sequence, nmap)}</p>
    </div>
  `;
}

document.getElementById("importSpotifyBtn").addEventListener("click", async () => {
  const url = document.getElementById("spotifyUrlInput").value.trim();
  const res = await fetch("/api/import/spotify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  if (!data.ok) {
    setStatus(data.error || "Could not import playlist.");
    return;
  }
  state.customItems.music = state.customItems.music.concat(data.tracks || []);
  setStatus(`Imported ${data.tracks.length} tracks from playlist.`);
  refreshGraph();
});

document.getElementById("importCsvBtn").addEventListener("click", async () => {
  const csvText = document.getElementById("csvInput").value;
  const res = await fetch("/api/import/csv", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: state.domain, csv_text: csvText }),
  });
  const data = await res.json();
  if (!data.ok) {
    setStatus(data.error || "CSV import failed.");
    return;
  }
  state.customItems[state.domain] = state.customItems[state.domain].concat(data.items || []);
  setStatus(`Added ${data.items.length} custom nodes.`);
  refreshGraph();
});

document.getElementById("exportJsonBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.nodes, null, 2)], { type: "application/json" });
  downloadBlob(blob, `vibeengine-${state.domain}.json`);
});

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  if (!state.nodes.length) return;
  const headers = Object.keys(state.nodes[0]).filter((k) => typeof state.nodes[0][k] !== "object");
  const lines = [headers.join(",")];
  state.nodes.forEach((row) => {
    lines.push(headers.map((h) => JSON.stringify(row[h] ?? "")).join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  downloadBlob(blob, `vibeengine-${state.domain}.csv`);
});

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function setStatus(msg) {
  document.getElementById("statusMsg").textContent = msg;
}

refreshGraph();
