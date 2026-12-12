"use strict";

const API_BASE = "http://localhost:8000";

function escapeHTML(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// ---------- PAINTERLY OSRS-INSPIRED SVG ART ----------
function avatarSVG(race, gender, seedName = "?") {
  const palettes = {
    Human: { bg: "#3b2318", skin: "#e5b899", armor: "#6c7685", trim: "#ff981f" },
    Elf:   { bg: "#173326", skin: "#f0cbb0", armor: "#2e6b4e", trim: "#00ff00" },
    Orc:   { bg: "#2b1d14", skin: "#6d8c54", armor: "#4a3525", trim: "#ff3333" },
    Dwarf: { bg: "#2e1c14", skin: "#dfa886", armor: "#78583a", trim: "#ffff00" }
  };
  const p = palettes[race] || palettes.Human;
  const hair = gender === "Female"
    ? `<path d="M28,36 Q50,10 72,36 L76,72 L64,68 L64,42 Q50,32 36,42 L36,68 L24,72 Z" fill="#2b180c"/>`
    : `<path d="M32,32 Q50,14 68,32 Q66,24 50,22 Q34,24 32,32 Z" fill="#2b180c"/>`;
  return `<svg viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${p.bg}"/>
    <path d="M14,100 C18,68 35,62 50,62 C65,62 82,68 86,100 Z" fill="${p.armor}" stroke="${p.trim}" stroke-width="2.5"/>
    <circle cx="50" cy="40" r="16" fill="${p.skin}"/>
    ${hair}
    <circle cx="44" cy="39" r="1.8" fill="#111"/><circle cx="56" cy="39" r="1.8" fill="#111"/>
    <text x="50" y="90" text-anchor="middle" font-size="16" font-weight="bold" fill="${p.trim}" opacity="0.9">${(seedName || "?").charAt(0).toUpperCase()}</text>
  </svg>`;
}

const WORLD_SCENES = {
  forest: `<defs><linearGradient id="wf" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#28422b"/><stop offset="100%" stop-color="#6e8f5b"/></linearGradient></defs>
    <rect width="600" height="210" fill="url(#wf)"/><circle cx="480" cy="45" r="24" fill="#fff4c2" opacity="0.5"/>
    <path d="M0,140 Q150,90 300,135 T600,120 L600,210 L0,210 Z" fill="#192e1b"/>
    <path d="M40,210 L65,105 L90,210 M120,210 L145,115 L170,210 M430,210 L460,95 L490,210" fill="#0d1a0e"/>
    <path d="M0,175 Q200,150 400,180 T600,165 L600,210 L0,210 Z" fill="#09120a"/>`,
  desert: `<defs><linearGradient id="wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b5591e"/><stop offset="100%" stop-color="#edc070"/></linearGradient></defs>
    <rect width="600" height="210" fill="url(#wd)"/><circle cx="460" cy="48" r="26" fill="#fff" opacity="0.4"/>
    <polygon points="210,145 280,60 350,145" fill="#6b3e14"/><polygon points="310,148 375,78 440,148" fill="#522e0d"/>
    <path d="M0,150 Q160,115 330,155 T600,140 L600,210 L0,210 Z" fill="#7a4618"/>
    <path d="M0,180 Q220,160 440,188 T600,175 L600,210 L0,210 Z" fill="#422208"/>`,
  dungeon: `<defs><linearGradient id="wc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#120e1c"/><stop offset="100%" stop-color="#291f3d"/></linearGradient></defs>
    <rect width="600" height="210" fill="url(#wc)"/>
    <path d="M80,210 V115 Q115,80 150,115 V210 M380,210 V95 Q425,60 470,95 V210" fill="#191326" stroke="#ff981f" stroke-width="2"/>
    <circle cx="115" cy="110" r="5" fill="#ff9800"/><circle cx="425" cy="90" r="5" fill="#ff9800"/>
    <path d="M0,165 Q200,140 400,170 T600,155 L600,210 L0,210 Z" fill="#0b0812"/>`,
  volcanic: `<defs><linearGradient id="wv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2b0906"/><stop offset="100%" stop-color="#8f2711"/></linearGradient></defs>
    <rect width="600" height="210" fill="url(#wv)"/>
    <polygon points="230,170 340,45 450,170" fill="#170705"/>
    <path d="M336,52 Q345,100 365,170" stroke="#ff6f00" stroke-width="7" fill="none"/>
    <path d="M0,165 Q180,145 360,170 T600,155 L600,210 L0,210 Z" fill="#1a0805"/>`,
  snow: `<defs><linearGradient id="ws" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1e3552"/><stop offset="100%" stop-color="#8ba8cc"/></linearGradient></defs>
    <rect width="600" height="210" fill="url(#ws)"/>
    <polygon points="60,175 160,55 260,175" fill="#dce6f2"/><polygon points="220,180 340,40 460,180" fill="#b8cce4"/>
    <path d="M0,170 Q200,150 400,178 T600,165 L600,210 L0,210 Z" fill="#1b2a3d"/>`
};

function getWorldScene(name = "") {
  if (/desert|sand|kharid/i.test(name)) return WORLD_SCENES.desert;
  if (/crypt|dungeon|shadow|wild|abyss/i.test(name)) return WORLD_SCENES.dungeon;
  if (/ash|volcan|fire|lava|karamja/i.test(name)) return WORLD_SCENES.volcanic;
  if (/frost|snow|ice|peak|fremennik/i.test(name)) return WORLD_SCENES.snow;
  return WORLD_SCENES.forest;
}

// ---------- API CLIENT (FETCHES LIVE DATA FROM BACKEND) ----------
async function api(endpoint, options = {}) {
  const isForm = options.body instanceof URLSearchParams;
  const headers = {
    ...(isForm ? {} : { "Content-Type": "application/json" }),
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    ...(options.headers || {})
  };
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data?.detail)
      ? data.detail.map(e => `${(e.loc || []).slice(1).join(".") || "field"}: ${e.msg}`).join("; ")
      : data?.detail;
    throw new Error(detail || `Database/API Error (${res.status})`);
  }
  return data;
}

// ---------- ROUTER & UI STATE ----------
const state = {
  route: "home",
  params: {},
  selectedWorldId: null,
  profileTab: "abilities",
  adminTab: "app_user",
  adminSearch: "",
  ingestTarget: "all",
  ingestJson: "",
  ingestResult: null,
  consoleEndpointIdx: 0,
  consoleResult: null,
  charFilters: { search: "", world: "", race: "", minLevel: "" },
  lootFilters: { type: "", maxLevel: "" },
  token: localStorage.getItem("osrs_token") || "",
  username: localStorage.getItem("osrs_username") || "",
  userId: Number(localStorage.getItem("osrs_user_id")) || null
};

function renderAuthBar() {
  const bar = document.getElementById("auth-controls");
  if (!bar) return;
  if (state.token && state.username) {
    bar.innerHTML = `
      <span class="osrs-user-chip">⚔️ ${escapeHTML(state.username)}</span>
      <button class="btn btn-sm" onclick="logout()">Logout</button>
    `;
  } else {
    bar.innerHTML = `<button class="btn btn-gold btn-sm" onclick="openAuthModal('login')">Login / Register</button>`;
  }
}

function logout() {
  state.token = "";
  state.username = "";
  state.userId = null;
  localStorage.removeItem("osrs_token");
  localStorage.removeItem("osrs_username");
  localStorage.removeItem("osrs_user_id");
  renderAuthBar();
  showToast("Logged out.", true);
}

function openAuthModal(mode = "login") {
  const box = document.getElementById("modal-box");
  const isLogin = mode === "login";
  box.innerHTML = `
    <div class="section-header">
      <h2>${isLogin ? "Adventurer Login" : "Register Account"}</h2>
      <button class="btn btn-sm" onclick="closeModal()">✕</button>
    </div>
    <div class="tabs-bar">
      <button class="tab-btn ${isLogin ? "active" : ""}" onclick="openAuthModal('login')">Login</button>
      <button class="tab-btn ${!isLogin ? "active" : ""}" onclick="openAuthModal('register')">Register</button>
    </div>
    <form onsubmit="submitAuth(event, '${mode}')">
      <div class="form-group">
        <label>Username (3–30 chars)</label>
        <input id="auth-username" required minlength="3" maxlength="30" autocomplete="username">
      </div>
      <div class="form-group">
        <label>Password (min 8 chars)</label>
        <input id="auth-password" type="password" required minlength="8" maxlength="128" autocomplete="${isLogin ? "current-password" : "new-password"}">
      </div>
      <button type="submit" class="btn btn-gold" style="width:100%">${isLogin ? "Log In" : "Create Account"}</button>
    </form>
  `;
  document.getElementById("modal-backdrop").hidden = false;
}

async function submitAuth(event, mode) {
  event.preventDefault();
  const username = document.getElementById("auth-username").value.trim();
  const password = document.getElementById("auth-password").value;
  try {
    if (mode === "register") {
      await api("/register", { method: "POST", body: JSON.stringify({ username, password }) });
    }
    const form = new URLSearchParams({ username, password });
    const tok = await api("/login", { method: "POST", body: form });
    state.token = tok.access_token;
    state.username = username;
    const users = await api(`/users?q=${encodeURIComponent(username)}&limit=20`);
    const match = users.find(u => u.username === username);
    state.userId = match ? match.user_id : null;
    localStorage.setItem("osrs_token", state.token);
    localStorage.setItem("osrs_username", state.username);
    if (state.userId) localStorage.setItem("osrs_user_id", String(state.userId));
    closeModal();
    renderAuthBar();
    showToast(`${mode === "register" ? "Registered and logged" : "Logged"} in as "${username}"!`, true);
    render();
  } catch (err) {
    showToast(err.message);
  }
}

function navigate(route, params = {}) {
  state.route = route;
  state.params = params;
  document.querySelectorAll("#main-nav button").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.route === route);
  });
  render();
}

function showToast(msg, isSuccess = false) {
  const banner = document.getElementById("toast-banner");
  document.getElementById("toast-msg").textContent = msg;
  banner.className = isSuccess ? "osrs-banner success" : "osrs-banner";
  banner.hidden = false;
}
function hideToast() { document.getElementById("toast-banner").hidden = true; }

// ---------- VIEW: HOME (GET /api/home) ----------
async function renderHome() {
  // Expected JSON: { stats: { characters, worlds, quests, completed_quests, kills }, leaderboard: [...] }
  const { stats = {}, leaderboard = [] } = await api("/home");

  return `
    <div class="kpi-grid">
      <div class="kpi-card"><div><span>Total Adventurers</span><strong>${stats.characters ?? 0}</strong></div><span style="font-size:26px">🛡️</span></div>
      <div class="kpi-card"><div><span>Gielinor Regions</span><strong>${stats.worlds ?? 0}</strong></div><span style="font-size:26px">🗺️</span></div>
      <div class="kpi-card"><div><span>Quests Logged</span><strong>${stats.quests ?? 0} (${stats.completed_quests ?? 0} Done)</strong></div><span style="font-size:26px">📜</span></div>
      <div class="kpi-card"><div><span>Monster Kills</span><strong>${stats.kills ?? 0}</strong></div><span style="font-size:26px">💀</span></div>
    </div>

    <div class="panel">
      <div class="section-header">
        <h2>RuneScape World Hiscores (v_leaderboard)</h2>
        <button class="btn btn-gold btn-sm" onclick="navigate('characters')">View All Adventurers →</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Region / World</th>
              <th>Level Req</th>
              <th>Rank #1 Adventurer</th>
              <th>Combat Level</th>
              <th>Active Players</th>
            </tr>
          </thead>
          <tbody>
            ${leaderboard.length ? leaderboard.map(r => `
              <tr>
                <td><strong style="color:var(--osrs-gold); cursor:pointer" onclick="state.selectedWorldId=${r.world_id}; navigate('worlds')">${r.world_name}</strong></td>
                <td>Lvl ${r.level_req}+</td>
                <td>${r.top_character_id ? `<span style="cursor:pointer; text-decoration:underline; color:var(--osrs-orange)" onclick="navigate('profile', { id: ${r.top_character_id} })">${r.top_character_name}</span> (${r.top_character_race})` : '<em style="color:var(--osrs-muted)">Empty</em>'}</td>
                <td>${r.top_character_level ? `<span class="lvl-pill">Lvl ${r.top_character_level}</span>` : '-'}</td>
                <td>${r.character_count ?? 0}</td>
              </tr>
            `).join("") : `<tr><td colspan="5" style="color:var(--osrs-muted)">No world data returned from database.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---------- VIEW: CHARACTERS LIST + FILTERS (GET /api/characters & /api/worlds) ----------
async function renderCharacters() {
  const { search, world, race, minLevel } = state.charFilters;
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (world) query.set("world_id", world);
  if (race) query.set("race", race);
  if (minLevel) query.set("min_level", minLevel);

  const [characters, worlds] = await Promise.all([
    api(`/characters?${query.toString()}`),
    api("/worlds")
  ]);

  const races = [...new Set(characters.map(c => c.race))];

  return `
    <div class="panel">
      <div class="section-header">
        <h2>Adventurers Roster</h2>
        <button class="btn btn-gold btn-sm" onclick="openCharacterModal()">+ Create Character</button>
      </div>

      <div class="filter-bar">
        <input type="text" placeholder="Search adventurer name..." value="${search}" onchange="state.charFilters.search=this.value; render()">
        <select onchange="state.charFilters.world=this.value; render()">
          <option value="">All Regions</option>
          ${worlds.map(w => `<option value="${w.world_id}" ${String(w.world_id) === world ? "selected" : ""}>${w.name} (Lvl ${w.level_req}+)</option>`).join("")}
        </select>
        <select onchange="state.charFilters.race=this.value; render()">
          <option value="">All Races</option>
          ${races.map(r => `<option value="${r}" ${r === race ? "selected" : ""}>${r}</option>`).join("")}
        </select>
        <input type="number" min="1" max="100" placeholder="Min Level" style="width:120px" value="${minLevel}" onchange="state.charFilters.minLevel=this.value; render()">
        <button class="btn btn-sm" onclick="state.charFilters={search:'',world:'',race:'',minLevel:''}; render()">Reset</button>
      </div>

      <div class="cards-grid">
        ${characters.length === 0 ? `<p style="color:var(--osrs-muted)">No adventurers found in database.</p>` : characters.map(c => `
          <div class="char-card" onclick="navigate('profile', { id: ${c.character_id} })">
            <div class="avatar-circle">${c.image_url ? `<img src="${c.image_url}" style="width:100%;height:100%;object-fit:cover">` : avatarSVG(c.race, c.gender, c.name)}</div>
            <div class="char-card-body">
              <div class="char-card-title">
                <h3>${c.name}</h3>
                <span class="lvl-pill">Lvl ${c.level}</span>
              </div>
              <div class="char-meta">${c.gender} ${c.race} • Player: <span style="text-decoration:underline" onclick="event.stopPropagation(); navigate('user', { id: ${c.user_id} })">${c.owner}</span></div>
              <span class="char-world-tag">📍 ${c.world}</span>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

// ---------- VIEW: CHARACTER PROFILE (GET /api/characters/{id}) ----------
async function renderProfile(charId) {
  // Expected JSON from v_character_profile + joined tabs:
  // { character: {...}, abilities: [...], loot: [...], quests: [...], kills: [...], npcs: [...] }
  const data = await api(`/characters/${charId}`);
  const c = data.character;

  let tabContent = "";
  if (state.profileTab === "abilities") {
    const list = data.abilities || [];
    tabContent = `
      <table>
        <thead><tr><th>Spell / Prayer (Weak Entity)</th><th>Type</th><th>Damage</th><th>Healing</th></tr></thead>
        <tbody>
          ${list.length ? list.map(a => `
            <tr>
              <td><strong style="color:var(--osrs-gold)">${a.name}</strong></td>
              <td><span class="badge-type badge-${a.type}">${a.type}</span></td>
              <td>${a.damage > 0 ? `${a.damage} DMG` : "-"}</td>
              <td>${a.healing > 0 ? `+${a.healing} HP` : "-"}</td>
            </tr>
          `).join("") : `<tr><td colspan="4" style="color:var(--osrs-muted)">No abilities unlocked.</td></tr>`}
        </tbody>
      </table>`;
  } else if (state.profileTab === "loot") {
    const items = data.loot || [];
    tabContent = `
      <table>
        <thead><tr><th>Equipment / Item</th><th>Category</th><th>Level Req</th><th>Damage</th><th>Stats / Buff</th></tr></thead>
        <tbody>
          ${items.length ? items.map(l => `
            <tr>
              <td><strong style="color:var(--osrs-gold)">${l.name}</strong></td>
              <td><span class="badge-type">${l.type}</span></td>
              <td>Lvl ${l.level_req}</td>
              <td>${l.damage}</td>
              <td>${l.buff || "-"}</td>
            </tr>
          `).join("") : `<tr><td colspan="5" style="color:var(--osrs-muted)">Bank / Inventory is empty.</td></tr>`}
        </tbody>
      </table>`;
  } else if (state.profileTab === "quests") {
    const cQuests = data.quests || [];
    tabContent = `
      <table>
        <thead><tr><th>Quest Name</th><th>EXP</th><th>Started</th><th>Status</th><th>Action (Transaction Demo)</th></tr></thead>
        <tbody>
          ${cQuests.length ? cQuests.map(q => {
            const isDone = q.completed_at !== null;
            return `
              <tr>
                <td><strong style="cursor:pointer; text-decoration:underline; color:var(--osrs-orange)" onclick="navigate('quest_detail', { id: ${q.quest_id} })">${q.title}</strong></td>
                <td>+${q.exp} XP</td>
                <td>${q.started_at}</td>
                <td>${isDone ? `<span style="color:var(--osrs-green)">✔ Completed (${q.completed_at})</span>` : `<span style="color:var(--osrs-gold)">⏳ In Progress</span>`}</td>
                <td>${!isDone ? `<button class="btn btn-gold btn-sm" onclick="completeQuestTransaction(${c.character_id}, ${q.quest_id})">Complete Quest</button>` : "-"}</td>
              </tr>`;
          }).join("") : `<tr><td colspan="5" style="color:var(--osrs-muted)">No quests started.</td></tr>`}
        </tbody>
      </table>`;
  } else if (state.profileTab === "kills") {
    const rows = data.kills || [];
    tabContent = `
      <table>
        <thead><tr><th>Monster</th><th>Species</th><th>Combat Lvl</th><th>Region</th><th>Kill Count (COUNT*)</th></tr></thead>
        <tbody>
          ${rows.length ? rows.map(r => `
            <tr>
              <td><strong style="color:var(--osrs-gold)">${r.enemy_name}</strong></td>
              <td>${r.type}</td>
              <td>Lvl ${r.level}</td>
              <td>${r.world_name}</td>
              <td><strong style="color:var(--osrs-green)">${r.kill_count}</strong></td>
            </tr>
          `).join("") : `<tr><td colspan="5" style="color:var(--osrs-muted)">No monsters slain yet.</td></tr>`}
        </tbody>
      </table>`;
  } else if (state.profileTab === "npcs") {
    const rels = data.npcs || [];
    tabContent = `
      <table>
        <thead><tr><th>NPC Name</th><th>Location</th><th>Favor / Relation Level</th></tr></thead>
        <tbody>
          ${rels.length ? rels.map(r => `
            <tr>
              <td><strong style="cursor:pointer; text-decoration:underline; color:var(--osrs-orange)" onclick="navigate('npc_detail', { id: ${r.npc_id} })">${r.name}</strong></td>
              <td>${r.location}</td>
              <td><span class="lvl-pill">Favor ${r.relation_level} / 10</span></td>
            </tr>
          `).join("") : `<tr><td colspan="3" style="color:var(--osrs-muted)">No NPC favor earned yet.</td></tr>`}
        </tbody>
      </table>`;
  }

  return `
    <div style="margin-bottom:10px">
      <button class="btn btn-sm" onclick="navigate('characters')">← Back to Adventurers</button>
    </div>

    <div class="profile-banner">
      <div class="avatar-circle lg">${c.image_url ? `<img src="${c.image_url}" style="width:100%;height:100%;object-fit:cover">` : avatarSVG(c.race, c.gender, c.name)}</div>
      <div style="flex:1">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px">
          <div>
            <h2 style="color:var(--osrs-gold); font-size:1.7rem; text-shadow:2px 2px 0 #000">${c.name} <span class="lvl-pill">Combat Lvl ${c.level}</span></h2>
            <p style="color:var(--osrs-muted)">${c.gender} ${c.race} • Region: <strong style="color:var(--osrs-orange)">${c.world}</strong> • Account: <strong style="cursor:pointer; text-decoration:underline" onclick="navigate('user', { id: ${c.user_id} })">${c.owner}</strong></p>
          </div>
          <button class="btn btn-gold btn-sm" onclick="openCharacterModal(${c.character_id})">✎ Edit Character</button>
        </div>
        <p style="margin-top:6px; font-style:italic; color:var(--osrs-text)">"${c.appearance || "No appearance notes."}"</p>
        <div class="profile-stats-row">
          <div class="mini-stat">Monsters Slain:<strong>${c.enemies_killed ?? 0}</strong></div>
          <div class="mini-stat">Quests Completed:<strong>${c.quests_completed ?? 0}</strong></div>
          <div class="mini-stat">Spells &amp; Prayers:<strong>${c.abilities ?? 0}</strong></div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="tabs-bar">
        <button class="tab-btn ${state.profileTab === "abilities" ? "active" : ""}" onclick="state.profileTab='abilities'; render()">Abilities (${c.abilities ?? 0})</button>
        <button class="tab-btn ${state.profileTab === "loot" ? "active" : ""}" onclick="state.profileTab='loot'; render()">Loot &amp; Gear</button>
        <button class="tab-btn ${state.profileTab === "quests" ? "active" : ""}" onclick="state.profileTab='quests'; render()">Quest Log</button>
        <button class="tab-btn ${state.profileTab === "kills" ? "active" : ""}" onclick="state.profileTab='kills'; render()">Slayer Kills</button>
        <button class="tab-btn ${state.profileTab === "npcs" ? "active" : ""}" onclick="state.profileTab='npcs'; render()">NPC Relations</button>
      </div>
      <div class="table-wrap">${tabContent}</div>
    </div>
  `;
}

// POST /characters/{cid}/quests/{qid}/complete -> Executes SQL Transaction + Trigger Check
async function completeQuestTransaction(charId, questId) {
  try {
    const prefix = state.token ? "" : "/admin";
    await api(`${prefix}/characters/${charId}/quests/${questId}/complete`, { method: "POST" });
    showToast("TRANSACTION COMMITTED: Quest completed and loot rewards granted!", true);
    render();
  } catch (err) {
    // Displays trg_character_loot_level Rollback error directly from DB
    showToast(`TRANSACTION ROLLED BACK: ${err.message}`);
  }
}

// ---------- VIEW: WORLDS (GET /api/worlds & /api/worlds/{id}) ----------
async function renderWorlds() {
  const worlds = await api("/worlds");
  if (!worlds.length) return `<div class="panel"><p style="color:var(--osrs-muted)">No worlds found in database.</p></div>`;

  const selectedId = state.selectedWorldId || worlds[0].world_id;
  const worldDetail = await api(`/worlds/${selectedId}`);
  const activeWorld = worldDetail.world;
  const worldEnemies = worldDetail.enemies || [];
  const worldChars = worldDetail.characters || [];

  return `
    <div class="worlds-layout">
      <div class="panel">
        <div class="section-header"><h2>Gielinor Regions</h2></div>
        <div class="world-list-col">
          ${worlds.map(w => `
            <div class="world-nav-card ${w.world_id === activeWorld.world_id ? "active" : ""}" onclick="state.selectedWorldId=${w.world_id}; render()">
              <svg viewBox="0 0 600 210" preserveAspectRatio="xMidYMid slice">${getWorldScene(w.name)}</svg>
              <div class="world-nav-overlay">
                <strong>${w.name}</strong>
                <small>Level Req: ${w.level_req}+</small>
              </div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="panel">
        <div class="world-hero">
          <svg viewBox="0 0 600 210" preserveAspectRatio="xMidYMid slice">${getWorldScene(activeWorld.name)}</svg>
          <div class="world-hero-info">
            <span class="lvl-pill" style="align-self:flex-start; margin-bottom:6px">Minimum Entry Level: ${activeWorld.level_req}</span>
            <h2>${activeWorld.name}</h2>
          </div>
        </div>

        <div class="section-header"><h2>Monsters in ${activeWorld.name} (${worldEnemies.length})</h2></div>
        <div class="table-wrap" style="margin-bottom:20px">
          <table>
            <thead><tr><th>Monster Name</th><th>Species</th><th>Combat Level</th><th>Total Slain</th></tr></thead>
            <tbody>
              ${worldEnemies.length ? worldEnemies.map(e => `
                <tr><td><strong style="color:var(--osrs-gold)">${e.name}</strong></td><td><span class="badge-type">${e.type}</span></td><td>Lvl ${e.level}</td><td>${e.kill_count ?? 0}</td></tr>
              `).join("") : `<tr><td colspan="4" style="color:var(--osrs-muted)">No monsters in this world.</td></tr>`}
            </tbody>
          </table>
        </div>

        <div class="section-header"><h2>Adventurers in ${activeWorld.name} (${worldChars.length})</h2></div>
        <div class="cards-grid">
          ${worldChars.length ? worldChars.map(c => `
            <div class="char-card" onclick="navigate('profile', { id: ${c.character_id} })">
              <div class="avatar-circle">${avatarSVG(c.race, c.gender, c.name)}</div>
              <div class="char-card-body">
                <div class="char-card-title"><h3>${c.name}</h3><span class="lvl-pill">Lvl ${c.level}</span></div>
                <div class="char-meta">${c.gender} ${c.race}</div>
              </div>
            </div>
          `).join("") : `<p style="color:var(--osrs-muted)">No adventurers are currently in this region.</p>`}
        </div>
      </div>
    </div>
  `;
}

// ---------- VIEW: NPCS & NPC DETAIL (GET /api/npcs & /api/npcs/{id}) ----------
async function renderNPCs() {
  const npcs = await api("/npcs");
  return `
    <div class="panel">
      <div class="section-header"><h2>RuneScape NPCs &amp; Quest Givers</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>NPC Name</th><th>Location</th><th>Quests Offered</th><th>Highest Favor</th></tr></thead>
          <tbody>
            ${npcs.length ? npcs.map(n => `
              <tr>
                <td><strong style="color:var(--osrs-gold); cursor:pointer; text-decoration:underline" onclick="navigate('npc_detail', { id: ${n.npc_id} })">${n.name}</strong></td>
                <td>📍 ${n.location}</td>
                <td>${n.quest_count ?? 0} Quests</td>
                <td>${n.top_ally ? `${n.top_ally} (${n.top_relation}/10)` : "-"}</td>
              </tr>
            `).join("") : `<tr><td colspan="4" style="color:var(--osrs-muted)">No NPCs found in database.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renderNPCDetail(npcId) {
  const { npc, quests = [], relations = [] } = await api(`/npcs/${npcId}`);
  return `
    <div style="margin-bottom:10px"><button class="btn btn-sm" onclick="navigate('npcs')">← Back to NPCs</button></div>
    <div class="panel">
      <div class="section-header">
        <div><h2>${npc.name}</h2><small style="color:var(--osrs-orange)">📍 Location: ${npc.location}</small></div>
      </div>
      <h3 style="color:var(--osrs-gold); margin-bottom:8px">Quests Offered</h3>
      <table style="margin-bottom:20px">
        <thead><tr><th>Quest Title</th><th>EXP Reward</th><th>Level Req</th></tr></thead>
        <tbody>
          ${quests.map(q => `<tr><td><strong style="cursor:pointer; text-decoration:underline; color:var(--osrs-orange)" onclick="navigate('quest_detail', { id: ${q.quest_id} })">${q.title}</strong></td><td>+${q.exp} XP</td><td>Lvl ${q.level_req}+</td></tr>`).join("")}
        </tbody>
      </table>

      <h3 style="color:var(--osrs-gold); margin-bottom:8px">Adventurer Reputation Ranking</h3>
      <table>
        <thead><tr><th>Adventurer</th><th>Relation Level</th></tr></thead>
        <tbody>
          ${relations.map(r => `<tr><td>${r.character_name}</td><td><span class="lvl-pill">${r.relation_level} / 10</span></td></tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- VIEW: QUESTS & QUEST DETAIL (GET /api/quests & /api/quests/{id}) ----------
async function renderQuests() {
  const quests = await api("/quests");
  return `
    <div class="panel">
      <div class="section-header"><h2>RuneScape Quest Journal</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Quest Title</th><th>Quest Giver</th><th>Level Req</th><th>EXP Reward</th><th>Loot Rewards</th></tr></thead>
          <tbody>
            ${quests.length ? quests.map(q => `
              <tr>
                <td><strong style="color:var(--osrs-gold); cursor:pointer; text-decoration:underline" onclick="navigate('quest_detail', { id: ${q.quest_id} })">${q.title}</strong></td>
                <td>${q.npc_name}</td>
                <td>Lvl ${q.level_req}+</td>
                <td>+${q.exp} XP</td>
                <td>${q.rewards?.length ? q.rewards.join(", ") : "XP Only"}</td>
              </tr>
            `).join("") : `<tr><td colspan="5" style="color:var(--osrs-muted)">No quests found in database.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renderQuestDetail(questId) {
  const { quest: q, rewards = [], participants = [] } = await api(`/quests/${questId}`);
  return `
    <div style="margin-bottom:10px"><button class="btn btn-sm" onclick="navigate('quests')">← Back to Quest Log</button></div>
    <div class="panel">
      <div class="section-header">
        <div><h2>${q.title}</h2><small style="color:var(--osrs-orange)">Given by ${q.npc_name} (${q.npc_location}) • Level Req: ${q.level_req}+ • Reward: +${q.exp} XP</small></div>
      </div>

      <h3 style="color:var(--osrs-gold); margin-bottom:8px">Quest Loot Rewards (quest_loot)</h3>
      <table style="margin-bottom:20px">
        <thead><tr><th>Item</th><th>Type</th><th>Level Req</th><th>Buff</th></tr></thead>
        <tbody>
          ${rewards.length ? rewards.map(r => `<tr><td><strong style="color:var(--osrs-gold)">${r.name}</strong></td><td>${r.type}</td><td>Lvl ${r.level_req}</td><td>${r.buff || "-"}</td></tr>`).join("") : `<tr><td colspan="4">No item rewards.</td></tr>`}
        </tbody>
      </table>

      <h3 style="color:var(--osrs-gold); margin-bottom:8px">Adventurer Progress (character_quest)</h3>
      <table>
        <thead><tr><th>Adventurer</th><th>Started At</th><th>Completed At</th></tr></thead>
        <tbody>
          ${participants.map(p => `<tr><td>${p.character_name}</td><td>${p.started_at}</td><td>${p.completed_at || "In Progress"}</td></tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- VIEW: LOOT CATALOG (GET /api/loot) ----------
async function renderLoot() {
  const { type, maxLevel } = state.lootFilters;
  const query = new URLSearchParams();
  if (type) query.set("type", type);
  if (maxLevel) query.set("max_level", maxLevel);

  const items = await api(`/loot?${query.toString()}`);
  const types = [...new Set(items.map(l => l.type))];

  return `
    <div class="panel">
      <div class="section-header"><h2>Grand Exchange &amp; Loot Catalog</h2></div>
      <div class="filter-bar">
        <select onchange="state.lootFilters.type=this.value; render()">
          <option value="">All Item Types</option>
          ${types.map(t => `<option value="${t}" ${t === type ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <input type="number" min="1" max="100" placeholder="Max Level Req" style="width:140px" value="${maxLevel}" onchange="state.lootFilters.maxLevel=this.value; render()">
        <button class="btn btn-sm" onclick="state.lootFilters={type:'',maxLevel:''}; render()">Reset</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Item Name</th><th>Category</th><th>Level Req</th><th>Damage</th><th>Stat Buff</th><th>Current Owners</th></tr></thead>
          <tbody>
            ${items.length ? items.map(l => `
              <tr>
                <td><strong style="color:var(--osrs-gold)">${l.name}</strong></td>
                <td><span class="badge-type">${l.type}</span></td>
                <td>Lvl ${l.level_req}</td>
                <td>${l.damage}</td>
                <td>${l.buff || "-"}</td>
                <td>${l.owners?.length ? l.owners.join(", ") : "<em style='color:var(--osrs-muted)'>Unclaimed</em>"}</td>
              </tr>
            `).join("") : `<tr><td colspan="6" style="color:var(--osrs-muted)">No loot items found in database.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---------- VIEW: USER PROFILE & FRIENDSHIPS (GET /users/{id}) ----------
async function renderUserProfile(userId) {
  const [{ user: u, characters = [], friends = [] }, network = []] = await Promise.all([
    api(`/users/${userId}`),
    api(`/users/${userId}/friend-network`).catch(() => [])
  ]);
  return `
    <div style="margin-bottom:10px"><button class="btn btn-sm" onclick="navigate('characters')">← Back to Adventurers</button></div>
    <div class="panel">
      <div class="section-header">
        <h2>Player Account: ${escapeHTML(u.username)}</h2>
      </div>
      <h3 style="color:var(--osrs-gold); margin-bottom:10px">Owned Characters (${characters.length})</h3>
      <div class="cards-grid" style="margin-bottom:22px">
        ${characters.length ? characters.map(c => `
          <div class="char-card" onclick="navigate('profile', { id: ${c.character_id} })">
            <div class="avatar-circle">${c.image_url ? `<img src="${escapeHTML(c.image_url)}" style="width:100%;height:100%;object-fit:cover">` : avatarSVG(c.race, c.gender, c.name)}</div>
            <div class="char-card-body">
              <div class="char-card-title"><h3>${escapeHTML(c.name)}</h3><span class="lvl-pill">Lvl ${c.level}</span></div>
              <div class="char-meta">${escapeHTML(c.gender)} ${escapeHTML(c.race)}</div>
            </div>
          </div>
        `).join("") : `<p style="color:var(--osrs-muted)">No characters owned yet.</p>`}
      </div>

      <h3 style="color:var(--osrs-gold); margin-bottom:10px">Friends List (friendship table)</h3>
      <table style="margin-bottom:20px">
        <thead><tr><th>Friend Username</th><th>Status</th></tr></thead>
        <tbody>
          ${friends.length ? friends.map(f => `<tr><td><strong style="cursor:pointer; text-decoration:underline; color:var(--osrs-orange)" onclick="navigate('user', { id: ${f.user_id} })">${escapeHTML(f.username)}</strong></td><td><span class="badge-type">${escapeHTML(f.status)}</span></td></tr>`).join("") : `<tr><td colspan="2" style="color:var(--osrs-muted)">No friendships recorded.</td></tr>`}
        </tbody>
      </table>

      <h3 style="color:var(--osrs-gold); margin-bottom:10px">Friend Network up to 3 Hops (Recursive CTE)</h3>
      <table>
        <thead><tr><th>Username</th><th>Hops Away</th></tr></thead>
        <tbody>
          ${network.length ? network.map(n => `<tr><td><strong style="cursor:pointer; text-decoration:underline; color:var(--osrs-orange)" onclick="navigate('user', { id: ${n.user_id} })">${escapeHTML(n.username)}</strong></td><td><span class="lvl-pill">${n.min_depth} hop${n.min_depth > 1 ? "s" : ""}</span></td></tr>`).join("") : `<tr><td colspan="2" style="color:var(--osrs-muted)">No accepted friend network connections.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- MODAL: CREATE / EDIT CHARACTER (POST / PUT to Backend) ----------
async function openCharacterModal(editId = null) {
  const [worlds, users, charData] = await Promise.all([
    api("/worlds"),
    api("/users?limit=100"),
    editId ? api(`/characters/${editId}`) : Promise.resolve(null)
  ]);

  const c = charData ? charData.character : {
    name: "", gender: "Male", race: "Human", level: 1,
    world_id: worlds[0]?.world_id || 1,
    user_id: state.userId || users[0]?.user_id || 1,
    appearance: "", image_url: ""
  };
  const box = document.getElementById("modal-box");
  box.innerHTML = `
    <div class="section-header"><h2>${editId ? "Edit Adventurer" : "Create New Adventurer"}</h2><button class="btn btn-sm" onclick="closeModal()">✕</button></div>
    <div class="form-group"><label>Name (UNIQUE)</label><input id="f-name" value="${escapeHTML(c.name)}"></div>
    <div class="form-group"><label>Owner Account (app_user)</label>
      <select id="f-user">${users.map(u => `<option value="${u.user_id}" ${u.user_id===c.user_id?"selected":""}>${escapeHTML(u.username)} (#${u.user_id})</option>`).join("")}</select>
    </div>
    <div class="form-group"><label>Gender (CHECK Male/Female)</label>
      <select id="f-gender"><option ${c.gender==="Male"?"selected":""}>Male</option><option ${c.gender==="Female"?"selected":""}>Female</option></select>
    </div>
    <div class="form-group"><label>Race</label>
      <select id="f-race"><option ${c.race==="Human"?"selected":""}>Human</option><option ${c.race==="Elf"?"selected":""}>Elf</option><option ${c.race==="Orc"?"selected":""}>Orc</option><option ${c.race==="Dwarf"?"selected":""}>Dwarf</option></select>
    </div>
    <div class="form-group"><label>Combat Level (1–100)</label><input type="number" id="f-level" min="1" max="100" value="${c.level}"></div>
    <div class="form-group"><label>Current Region / World</label>
      <select id="f-world">${worlds.map(w => `<option value="${w.world_id}" ${w.world_id===c.world_id?"selected":""}>${escapeHTML(w.name)} (Requires Lvl ${w.level_req})</option>`).join("")}</select>
    </div>
    <div class="form-group"><label>Image URL (Optional)</label><input id="f-img" value="${escapeHTML(c.image_url || "")}" placeholder="https://..."></div>
    <div class="form-group"><label>Appearance</label><textarea id="f-app" rows="2">${escapeHTML(c.appearance || "")}</textarea></div>
    <button class="btn btn-gold" style="width:100%" onclick="saveCharacter(${editId})">${editId ? "Save Changes" : "Create Adventurer"}</button>
  `;
  document.getElementById("modal-backdrop").hidden = false;
}

async function saveCharacter(editId) {
  const payload = {
    name: document.getElementById("f-name").value.trim(),
    user_id: Number(document.getElementById("f-user").value),
    gender: document.getElementById("f-gender").value,
    race: document.getElementById("f-race").value,
    level: Number(document.getElementById("f-level").value),
    world_id: Number(document.getElementById("f-world").value),
    image_url: document.getElementById("f-img").value.trim() || null,
    appearance: document.getElementById("f-app").value.trim() || null
  };

  if (!payload.name) return showToast("Character name is required.");

  const useOwnerRoute = Boolean(state.token && payload.user_id === state.userId);
  const base = useOwnerRoute ? "/characters" : "/admin/characters";
  try {
    if (editId) {
      await api(`${base}/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
    } else {
      await api(base, { method: "POST", body: JSON.stringify(payload) });
    }
    closeModal();
    showToast(`Adventurer "${payload.name}" saved to database!`, true);
    render();
  } catch (err) {
    closeModal();
    showToast(`DATABASE TRIGGER ERROR: ${err.message}`);
  }
}

function closeModal() { document.getElementById("modal-backdrop").hidden = true; }

// =========================================================================
// ---------- ADMIN PANEL (FULL CRUD + INGESTION + API CONSOLE) ------------
// =========================================================================

const adminCache = { rows: [], lookups: {} };

const ADMIN_TABS = [
  { key: "app_user", label: "Users" },
  { key: "friendship", label: "Friendships" },
  { key: "world", label: "Worlds" },
  { key: "game_character", label: "Characters" },
  { key: "enemy", label: "Enemies" },
  { key: "npc", label: "NPCs" },
  { key: "quest", label: "Quests" },
  { key: "loot", label: "Loot" },
  { key: "ability", label: "Abilities" },
  { key: "character_enemy_kill", label: "Kills" },
  { key: "character_quest", label: "Char Quests" },
  { key: "character_loot", label: "Char Loot" },
  { key: "character_npc", label: "Char NPCs" },
  { key: "quest_loot", label: "Quest Loot" },
  { key: "ingest", label: "Bulk Ingest" },
  { key: "console", label: "API Console" }
];

const INGEST_SAMPLES = {
  all: {
    app_user: [{ username: "admin_hero", password: "password123" }],
    world: [{ name: "Tutorial Island", level_req: 1 }],
    npc: [{ name: "Sir Vant", location: "Tutorial Island" }],
    loot: [{ name: "Iron Dagger", type: "weapon", level_req: 1, damage: 4, buff: "+1 Attack" }]
  },
  app_user: [{ username: "new_player", password: "password123" }],
  friendship: [{ user_id: 1, friend_id: 2, status: "pending" }],
  world: [{ name: "Edgeville", level_req: 10 }],
  npc: [{ name: "Oziach", location: "Edgeville" }],
  loot: [{ name: "Rune Platebody", type: "armor", level_req: 40, damage: 0, buff: "+40 Defense" }],
  game_character: [{ user_id: 1, world_id: 1, name: "ZezimaJr", gender: "Male", race: "Human", level: 50 }],
  enemy: [{ world_id: 1, name: "Moss Giant", type: "Giant", level: 42 }],
  quest: [{ npc_id: 1, title: "Dragon Slayer", exp: 18650, level_req: 30 }],
  ability: [{ character_id: 1, name: "Protect from Melee", type: "passive", healing: 0, damage: 0 }],
  character_enemy_kill: [{ character_id: 1, enemy_id: 1 }],
  character_quest: [{ character_id: 1, quest_id: 1 }],
  character_loot: [{ character_id: 1, loot_id: 1 }],
  character_npc: [{ character_id: 1, npc_id: 1, relation_level: 7 }],
  quest_loot: [{ quest_id: 1, loot_id: 1 }]
};

const API_CONSOLE_PRESETS = [
  { label: "GET /home", method: "GET", path: "/home", body: "" },
  { label: "GET /leaderboard (v_leaderboard)", method: "GET", path: "/leaderboard", body: "" },
  { label: "POST /register", method: "POST", path: "/register", body: JSON.stringify({ username: "player1", password: "password123" }, null, 2) },
  { label: "GET /users", method: "GET", path: "/users?limit=20", body: "" },
  { label: "GET /users/1", method: "GET", path: "/users/1", body: "" },
  { label: "GET /users/1/friends", method: "GET", path: "/users/1/friends?status=accepted", body: "" },
  { label: "GET /users/1/friend-network (Recursive CTE)", method: "GET", path: "/users/1/friend-network", body: "" },
  { label: "PUT /admin/users/1", method: "PUT", path: "/admin/users/1", body: JSON.stringify({ username: "player1_updated" }, null, 2) },
  { label: "DELETE /admin/users/1", method: "DELETE", path: "/admin/users/1", body: "" },
  { label: "GET /admin/friendships", method: "GET", path: "/admin/friendships", body: "" },
  { label: "POST /admin/friendships", method: "POST", path: "/admin/friendships", body: JSON.stringify({ user_id: 1, friend_id: 2, status: "pending" }, null, 2) },
  { label: "PUT /admin/friendships/1/2", method: "PUT", path: "/admin/friendships/1/2", body: JSON.stringify({ status: "accepted" }, null, 2) },
  { label: "DELETE /admin/friendships/1/2", method: "DELETE", path: "/admin/friendships/1/2", body: "" },
  { label: "GET /worlds", method: "GET", path: "/worlds", body: "" },
  { label: "GET /worlds/1", method: "GET", path: "/worlds/1", body: "" },
  { label: "POST /worlds", method: "POST", path: "/worlds", body: JSON.stringify({ name: "Lumbridge", level_req: 1 }, null, 2) },
  { label: "PUT /worlds/1", method: "PUT", path: "/worlds/1", body: JSON.stringify({ name: "Lumbridge", level_req: 1 }, null, 2) },
  { label: "DELETE /worlds/1", method: "DELETE", path: "/worlds/1", body: "" },
  { label: "GET /characters", method: "GET", path: "/characters?limit=20", body: "" },
  { label: "GET /characters/1", method: "GET", path: "/characters/1", body: "" },
  { label: "POST /admin/characters", method: "POST", path: "/admin/characters", body: JSON.stringify({ user_id: 1, world_id: 1, name: "Hero", gender: "Male", race: "Human", level: 10 }, null, 2) },
  { label: "PUT /admin/characters/1", method: "PUT", path: "/admin/characters/1", body: JSON.stringify({ user_id: 1, world_id: 1, name: "Hero", gender: "Male", race: "Human", level: 15 }, null, 2) },
  { label: "DELETE /admin/characters/1", method: "DELETE", path: "/admin/characters/1", body: "" },
  { label: "GET /admin/abilities", method: "GET", path: "/admin/abilities", body: "" },
  { label: "POST /admin/characters/1/abilities", method: "POST", path: "/admin/characters/1/abilities", body: JSON.stringify({ name: "Fire Strike", type: "offensive", healing: 0, damage: 12 }, null, 2) },
  { label: "GET /enemies", method: "GET", path: "/enemies?limit=20", body: "" },
  { label: "POST /enemies", method: "POST", path: "/enemies", body: JSON.stringify({ world_id: 1, name: "Goblin", type: "Goblin", level: 2 }, null, 2) },
  { label: "PUT /enemies/1", method: "PUT", path: "/enemies/1", body: JSON.stringify({ world_id: 1, name: "Goblin", type: "Goblin", level: 3 }, null, 2) },
  { label: "DELETE /enemies/1", method: "DELETE", path: "/enemies/1", body: "" },
  { label: "GET /npcs", method: "GET", path: "/npcs?limit=20", body: "" },
  { label: "POST /npcs", method: "POST", path: "/npcs", body: JSON.stringify({ name: "Hans", location: "Lumbridge" }, null, 2) },
  { label: "GET /quests", method: "GET", path: "/quests?limit=20", body: "" },
  { label: "POST /quests", method: "POST", path: "/quests", body: JSON.stringify({ npc_id: 1, title: "Cook's Assistant", exp: 300, level_req: 1 }, null, 2) },
  { label: "POST /quests/1/rewards", method: "POST", path: "/quests/1/rewards", body: JSON.stringify({ loot_id: 1 }, null, 2) },
  { label: "GET /loot", method: "GET", path: "/loot?limit=20", body: "" },
  { label: "POST /loot", method: "POST", path: "/loot", body: JSON.stringify({ name: "Bronze Sword", type: "weapon", level_req: 1, damage: 5, buff: null }, null, 2) },
  { label: "POST /admin/characters/1/quests/1/complete (Transaction)", method: "POST", path: "/admin/characters/1/quests/1/complete", body: "" },
  { label: "GET /admin/summary", method: "GET", path: "/admin/summary", body: "" },
  { label: "POST /ingest", method: "POST", path: "/ingest", body: JSON.stringify(INGEST_SAMPLES.all, null, 2) }
];

const ADMIN_RESOURCES = {
  app_user: {
    title: "Users (app_user)",
    fetch: () => api("/users?limit=100"),
    columns: ["ID", "Username"],
    rowCells: r => [r.user_id, `<strong>${escapeHTML(r.username)}</strong>`],
    searchText: r => `${r.user_id} ${r.username}`,
    fields: [
      { key: "username", label: "Username (UNIQUE)", type: "text", required: true, maxLength: 30 },
      { key: "password", label: "Password (blank = keep on edit)", type: "password", placeholder: "Min 8 chars (required on create)" }
    ],
    create: v => api("/register", { method: "POST", body: JSON.stringify({ username: v.username, password: v.password }) }),
    update: (r, v) => {
      const body = { username: v.username };
      if (v.password) body.password = v.password;
      return api(`/admin/users/${r.user_id}`, { method: "PUT", body: JSON.stringify(body) });
    },
    del: r => api(`/admin/users/${r.user_id}`, { method: "DELETE" }),
    extraActions: r => `<button class="btn btn-sm" onclick="viewUserNetworkModal(${r.user_id}, '${escapeHTML(r.username)}')">3-Hop Network</button>`
  },
  friendship: {
    title: "Friendships (friendship)",
    fetch: () => api("/admin/friendships?limit=500"),
    loadLookups: async () => ({ users: await api("/users?limit=100") }),
    columns: ["Sender", "Receiver", "Status"],
    rowCells: r => [
      `${escapeHTML(r.username)} <small style="color:var(--osrs-muted)">(#${r.user_id})</small>`,
      `${escapeHTML(r.friend_username)} <small style="color:var(--osrs-muted)">(#${r.friend_id})</small>`,
      `<span class="badge-type">${escapeHTML(r.status)}</span>`
    ],
    searchText: r => `${r.username} ${r.friend_username} ${r.status}`,
    fields: [
      { key: "user_id", label: "Sender (user_id)", type: "select", options: l => l.users.map(u => [u.user_id, `${u.username} (#${u.user_id})`]), lockOnEdit: true },
      { key: "friend_id", label: "Receiver (friend_id)", type: "select", options: l => l.users.map(u => [u.user_id, `${u.username} (#${u.user_id})`]), lockOnEdit: true },
      { key: "status", label: "Status", type: "select", options: () => [["pending", "pending"], ["accepted", "accepted"], ["blocked", "blocked"]] }
    ],
    create: v => api("/admin/friendships", { method: "POST", body: JSON.stringify({ user_id: Number(v.user_id), friend_id: Number(v.friend_id), status: v.status }) }),
    update: (r, v) => api(`/admin/friendships/${r.user_id}/${r.friend_id}`, { method: "PUT", body: JSON.stringify({ status: v.status }) }),
    del: r => api(`/admin/friendships/${r.user_id}/${r.friend_id}`, { method: "DELETE" })
  },
  world: {
    title: "Worlds / Regions (world)",
    fetch: () => api("/worlds"),
    columns: ["ID", "Name", "Level Req", "Enemies", "Characters"],
    rowCells: r => [r.world_id, `<strong style="color:var(--osrs-gold)">${escapeHTML(r.name)}</strong>`, `<span class="lvl-pill">Lvl ${r.level_req}+</span>`, r.enemies, r.characters],
    searchText: r => `${r.world_id} ${r.name}`,
    fields: [
      { key: "name", label: "World Name (UNIQUE)", type: "text", required: true, maxLength: 50 },
      { key: "level_req", label: "Minimum Level Req (>= 1)", type: "number", min: 1, defaultValue: 1, required: true }
    ],
    create: v => api("/worlds", { method: "POST", body: JSON.stringify({ name: v.name, level_req: Number(v.level_req) }) }),
    update: (r, v) => api(`/worlds/${r.world_id}`, { method: "PUT", body: JSON.stringify({ name: v.name, level_req: Number(v.level_req) }) }),
    del: r => api(`/worlds/${r.world_id}`, { method: "DELETE" })
  },
  game_character: {
    title: "Characters (game_character)",
    fetch: () => api("/characters?limit=100"),
    loadLookups: async () => {
      const [users, worlds] = await Promise.all([api("/users?limit=100"), api("/worlds")]);
      return { users, worlds };
    },
    columns: ["ID", "Name", "Owner", "World", "Gender", "Race", "Level"],
    rowCells: r => [
      r.character_id,
      `<strong style="color:var(--osrs-gold); cursor:pointer" onclick="navigate('profile', { id: ${r.character_id} })">${escapeHTML(r.name)}</strong>`,
      escapeHTML(r.owner),
      escapeHTML(r.world),
      escapeHTML(r.gender),
      escapeHTML(r.race),
      `<span class="lvl-pill">Lvl ${r.level}</span>`
    ],
    searchText: r => `${r.character_id} ${r.name} ${r.owner} ${r.world} ${r.race}`,
    fields: [
      { key: "name", label: "Name (UNIQUE)", type: "text", required: true, maxLength: 40 },
      { key: "user_id", label: "Owner (app_user)", type: "select", options: l => l.users.map(u => [u.user_id, `${u.username} (#${u.user_id})`]) },
      { key: "world_id", label: "World", type: "select", options: l => l.worlds.map(w => [w.world_id, `${w.name} (Lvl ${w.level_req}+)`]) },
      { key: "gender", label: "Gender", type: "select", options: () => [["Male", "Male"], ["Female", "Female"]] },
      { key: "race", label: "Race", type: "text", defaultValue: "Human", required: true, maxLength: 30 },
      { key: "level", label: "Level (1–100)", type: "number", min: 1, max: 100, defaultValue: 1, required: true },
      { key: "image_url", label: "Image URL (Optional)", type: "text", maxLength: 500 },
      { key: "appearance", label: "Appearance (Optional)", type: "textarea" }
    ],
    fetchDetailForEdit: async r => (await api(`/characters/${r.character_id}`)).character,
    create: v => api("/admin/characters", { method: "POST", body: JSON.stringify({
      user_id: Number(v.user_id), world_id: Number(v.world_id), name: v.name,
      gender: v.gender, race: v.race, level: Number(v.level),
      image_url: v.image_url || null, appearance: v.appearance || null
    }) }),
    update: (r, v) => api(`/admin/characters/${r.character_id}`, { method: "PUT", body: JSON.stringify({
      user_id: Number(v.user_id), world_id: Number(v.world_id), name: v.name,
      gender: v.gender, race: v.race, level: Number(v.level),
      image_url: v.image_url || null, appearance: v.appearance || null
    }) }),
    del: r => api(`/admin/characters/${r.character_id}`, { method: "DELETE" })
  },
  enemy: {
    title: "Enemies (enemy)",
    fetch: () => api("/enemies?limit=100"),
    loadLookups: async () => ({ worlds: await api("/worlds") }),
    columns: ["ID", "Name", "Type", "Level", "World"],
    rowCells: r => [r.enemy_id, `<strong style="color:var(--osrs-gold)">${escapeHTML(r.name)}</strong>`, `<span class="badge-type">${escapeHTML(r.type)}</span>`, `<span class="lvl-pill">Lvl ${r.level}</span>`, escapeHTML(r.world)],
    searchText: r => `${r.enemy_id} ${r.name} ${r.type} ${r.world}`,
    fields: [
      { key: "world_id", label: "World", type: "select", options: l => l.worlds.map(w => [w.world_id, `${w.name} (#${w.world_id})`]) },
      { key: "name", label: "Enemy Name", type: "text", required: true, maxLength: 50 },
      { key: "type", label: "Species / Type", type: "text", required: true, maxLength: 30 },
      { key: "level", label: "Level (>= 1)", type: "number", min: 1, defaultValue: 1, required: true }
    ],
    create: v => api("/enemies", { method: "POST", body: JSON.stringify({ world_id: Number(v.world_id), name: v.name, type: v.type, level: Number(v.level) }) }),
    update: (r, v) => api(`/enemies/${r.enemy_id}`, { method: "PUT", body: JSON.stringify({ world_id: Number(v.world_id), name: v.name, type: v.type, level: Number(v.level) }) }),
    del: r => api(`/enemies/${r.enemy_id}`, { method: "DELETE" })
  },
  npc: {
    title: "NPCs (npc)",
    fetch: () => api("/npcs?limit=100"),
    columns: ["ID", "Name", "Location", "Quests", "Top Ally"],
    rowCells: r => [r.npc_id, `<strong style="color:var(--osrs-gold)">${escapeHTML(r.name)}</strong>`, escapeHTML(r.location), r.quest_count ?? 0, r.top_ally ? `${escapeHTML(r.top_ally)} (${r.top_relation})` : "-"],
    searchText: r => `${r.npc_id} ${r.name} ${r.location}`,
    fields: [
      { key: "name", label: "NPC Name", type: "text", required: true, maxLength: 50 },
      { key: "location", label: "Location", type: "text", required: true, maxLength: 80 }
    ],
    create: v => api("/npcs", { method: "POST", body: JSON.stringify({ name: v.name, location: v.location }) }),
    update: (r, v) => api(`/npcs/${r.npc_id}`, { method: "PUT", body: JSON.stringify({ name: v.name, location: v.location }) }),
    del: r => api(`/npcs/${r.npc_id}`, { method: "DELETE" })
  },
  quest: {
    title: "Quests (quest)",
    fetch: () => api("/quests?limit=100"),
    loadLookups: async () => ({ npcs: await api("/npcs?limit=100") }),
    columns: ["ID", "Title", "Giver (NPC)", "EXP", "Level Req", "Rewards"],
    rowCells: r => [r.quest_id, `<strong style="color:var(--osrs-gold)">${escapeHTML(r.title)}</strong>`, escapeHTML(r.npc_name), `+${r.exp}`, `<span class="lvl-pill">Lvl ${r.level_req}+</span>`, r.rewards?.length ? escapeHTML(r.rewards.join(", ")) : "-"],
    searchText: r => `${r.quest_id} ${r.title} ${r.npc_name}`,
    fields: [
      { key: "npc_id", label: "Quest Giver (NPC)", type: "select", options: l => l.npcs.map(n => [n.npc_id, `${n.name} (${n.location})`]) },
      { key: "title", label: "Quest Title", type: "text", required: true, maxLength: 80 },
      { key: "exp", label: "EXP (>= 0)", type: "number", min: 0, defaultValue: 100, required: true },
      { key: "level_req", label: "Level Req (>= 1)", type: "number", min: 1, defaultValue: 1, required: true }
    ],
    create: v => api("/quests", { method: "POST", body: JSON.stringify({ npc_id: Number(v.npc_id), title: v.title, exp: Number(v.exp), level_req: Number(v.level_req) }) }),
    update: (r, v) => api(`/quests/${r.quest_id}`, { method: "PUT", body: JSON.stringify({ npc_id: Number(v.npc_id), title: v.title, exp: Number(v.exp), level_req: Number(v.level_req) }) }),
    del: r => api(`/quests/${r.quest_id}`, { method: "DELETE" })
  },
  loot: {
    title: "Loot Catalog (loot)",
    fetch: () => api("/loot?limit=100"),
    columns: ["ID", "Name", "Type", "Level Req", "Damage", "Buff"],
    rowCells: r => [r.loot_id, `<strong style="color:var(--osrs-gold)">${escapeHTML(r.name)}</strong>`, `<span class="badge-type">${escapeHTML(r.type)}</span>`, `<span class="lvl-pill">Lvl ${r.level_req}+</span>`, r.damage, escapeHTML(r.buff || "-")],
    searchText: r => `${r.loot_id} ${r.name} ${r.type} ${r.buff || ""}`,
    fields: [
      { key: "name", label: "Item Name", type: "text", required: true, maxLength: 50 },
      { key: "type", label: "Type (weapon, armor, potion...)", type: "text", required: true, maxLength: 30 },
      { key: "level_req", label: "Level Req (>= 1)", type: "number", min: 1, defaultValue: 1, required: true },
      { key: "damage", label: "Damage (>= 0)", type: "number", min: 0, defaultValue: 0, required: true },
      { key: "buff", label: "Stat Buff (Optional)", type: "text", maxLength: 100 }
    ],
    create: v => api("/loot", { method: "POST", body: JSON.stringify({ name: v.name, type: v.type, level_req: Number(v.level_req), damage: Number(v.damage), buff: v.buff || null }) }),
    update: (r, v) => api(`/loot/${r.loot_id}`, { method: "PUT", body: JSON.stringify({ name: v.name, type: v.type, level_req: Number(v.level_req), damage: Number(v.damage), buff: v.buff || null }) }),
    del: r => api(`/loot/${r.loot_id}`, { method: "DELETE" })
  },
  ability: {
    title: "Abilities (Weak Entity: ability)",
    fetch: () => api("/admin/abilities?limit=500"),
    loadLookups: async () => ({ characters: await api("/characters?limit=100") }),
    columns: ["Character", "Ability Name", "Type", "Healing", "Damage"],
    rowCells: r => [escapeHTML(r.character_name), `<strong style="color:var(--osrs-gold)">${escapeHTML(r.name)}</strong>`, `<span class="badge-type badge-${escapeHTML(r.type)}">${escapeHTML(r.type)}</span>`, r.healing, r.damage],
    searchText: r => `${r.character_name} ${r.name} ${r.type}`,
    fields: [
      { key: "character_id", label: "Character", type: "select", options: l => l.characters.map(c => [c.character_id, `${c.name} (#${c.character_id})`]), lockOnEdit: true },
      { key: "name", label: "Ability Name", type: "text", required: true, maxLength: 50 },
      { key: "type", label: "Type (offensive, healing, passive...)", type: "text", required: true, maxLength: 30 },
      { key: "healing", label: "Healing (>= 0)", type: "number", min: 0, defaultValue: 0, required: true },
      { key: "damage", label: "Damage (>= 0)", type: "number", min: 0, defaultValue: 0, required: true }
    ],
    create: v => api(`/admin/characters/${Number(v.character_id)}/abilities`, { method: "POST", body: JSON.stringify({ name: v.name, type: v.type, healing: Number(v.healing), damage: Number(v.damage) }) }),
    update: (r, v) => api(`/admin/characters/${r.character_id}/abilities/${encodeURIComponent(r.name)}`, { method: "PUT", body: JSON.stringify({ name: v.name, type: v.type, healing: Number(v.healing), damage: Number(v.damage) }) }),
    del: r => api(`/admin/characters/${r.character_id}/abilities/${encodeURIComponent(r.name)}`, { method: "DELETE" })
  },
  character_enemy_kill: {
    title: "Enemy Kills (character_enemy_kill)",
    fetch: () => api("/admin/kills?limit=500"),
    loadLookups: async () => {
      const [characters, enemies] = await Promise.all([api("/characters?limit=100"), api("/enemies?limit=100")]);
      return { characters, enemies };
    },
    columns: ["Kill ID", "Character", "Enemy", "Killed At"],
    rowCells: r => [r.kill_id, escapeHTML(r.character_name), `<strong style="color:var(--osrs-gold)">${escapeHTML(r.enemy_name)}</strong>`, escapeHTML(r.killed_at)],
    searchText: r => `${r.kill_id} ${r.character_name} ${r.enemy_name}`,
    fields: [
      { key: "character_id", label: "Character", type: "select", options: l => l.characters.map(c => [c.character_id, `${c.name} (#${c.character_id})`]) },
      { key: "enemy_id", label: "Enemy", type: "select", options: l => l.enemies.map(e => [e.enemy_id, `${e.name} (Lvl ${e.level})`]) },
      { key: "killed_at", label: "Killed At (ISO, optional)", type: "text", placeholder: "2026-12-01T12:00:00" }
    ],
    create: v => api(`/admin/characters/${Number(v.character_id)}/kills`, { method: "POST", body: JSON.stringify({ enemy_id: Number(v.enemy_id), killed_at: v.killed_at || null }) }),
    update: (r, v) => api(`/admin/kills/${r.kill_id}`, { method: "PUT", body: JSON.stringify({ character_id: Number(v.character_id), enemy_id: Number(v.enemy_id), killed_at: v.killed_at || null }) }),
    del: r => api(`/admin/kills/${r.kill_id}`, { method: "DELETE" })
  },
  character_quest: {
    title: "Character Quest Progress (character_quest)",
    fetch: () => api("/admin/character-quests?limit=500"),
    loadLookups: async () => {
      const [characters, quests] = await Promise.all([api("/characters?limit=100"), api("/quests?limit=100")]);
      return { characters, quests };
    },
    columns: ["Character", "Quest", "Started At", "Completed At"],
    rowCells: r => [
      `${escapeHTML(r.character_name)} <small style="color:var(--osrs-muted)">(Lvl ${r.character_level})</small>`,
      `<strong style="color:var(--osrs-gold)">${escapeHTML(r.quest_title)}</strong> <small>(Req ${r.level_req})</small>`,
      escapeHTML(r.started_at),
      r.completed_at ? `<span style="color:var(--osrs-green)">${escapeHTML(r.completed_at)}</span>` : `<span style="color:var(--osrs-orange)">In Progress</span>`
    ],
    searchText: r => `${r.character_name} ${r.quest_title}`,
    fields: [
      { key: "character_id", label: "Character", type: "select", options: l => l.characters.map(c => [c.character_id, `${c.name} (Lvl ${c.level})`]), lockOnEdit: true },
      { key: "quest_id", label: "Quest", type: "select", options: l => l.quests.map(q => [q.quest_id, `${q.title} (Req Lvl ${q.level_req})`]), lockOnEdit: true },
      { key: "started_at", label: "Started At (ISO, required on edit)", type: "text", placeholder: "Leave blank on create for NOW()" },
      { key: "completed_at", label: "Completed At (ISO, optional on edit)", type: "text", hideOnCreate: true, placeholder: "Blank = In Progress" }
    ],
    create: v => api(`/admin/characters/${Number(v.character_id)}/quests`, { method: "POST", body: JSON.stringify({ quest_id: Number(v.quest_id), started_at: v.started_at || null }) }),
    update: (r, v) => api(`/admin/characters/${r.character_id}/quests/${r.quest_id}`, { method: "PUT", body: JSON.stringify({ started_at: v.started_at, completed_at: v.completed_at || null }) }),
    del: r => api(`/admin/characters/${r.character_id}/quests/${r.quest_id}`, { method: "DELETE" }),
    extraActions: r => !r.completed_at
      ? `<button class="btn btn-gold btn-sm" onclick="completeAdminQuest(${r.character_id}, ${r.quest_id})">Complete Tx</button>`
      : ""
  },
  character_loot: {
    title: "Character Loot (character_loot)",
    fetch: () => api("/admin/character-loot?limit=500"),
    loadLookups: async () => {
      const [characters, loot] = await Promise.all([api("/characters?limit=100"), api("/loot?limit=100")]);
      return { characters, loot };
    },
    columns: ["Character", "Loot Item", "Type", "Level Req"],
    rowCells: r => [`${escapeHTML(r.character_name)} (Lvl ${r.character_level})`, `<strong style="color:var(--osrs-gold)">${escapeHTML(r.loot_name)}</strong>`, `<span class="badge-type">${escapeHTML(r.loot_type)}</span>`, `<span class="lvl-pill">Lvl ${r.level_req}+</span>`],
    searchText: r => `${r.character_name} ${r.loot_name} ${r.loot_type}`,
    fields: [
      { key: "character_id", label: "Character", type: "select", options: l => l.characters.map(c => [c.character_id, `${c.name} (Lvl ${c.level})`]) },
      { key: "loot_id", label: "Loot Item", type: "select", options: l => l.loot.map(i => [i.loot_id, `${i.name} (Req Lvl ${i.level_req})`]) }
    ],
    create: v => api(`/admin/characters/${Number(v.character_id)}/loot`, { method: "POST", body: JSON.stringify({ loot_id: Number(v.loot_id) }) }),
    del: r => api(`/admin/characters/${r.character_id}/loot/${r.loot_id}`, { method: "DELETE" })
  },
  character_npc: {
    title: "Character-NPC Relations (character_npc)",
    fetch: () => api("/admin/character-npcs?limit=500"),
    loadLookups: async () => {
      const [characters, npcs] = await Promise.all([api("/characters?limit=100"), api("/npcs?limit=100")]);
      return { characters, npcs };
    },
    columns: ["Character", "NPC", "Relation Level"],
    rowCells: r => [escapeHTML(r.character_name), `<strong style="color:var(--osrs-gold)">${escapeHTML(r.npc_name)}</strong>`, `<span class="lvl-pill">${r.relation_level}</span>`],
    searchText: r => `${r.character_name} ${r.npc_name}`,
    fields: [
      { key: "character_id", label: "Character", type: "select", options: l => l.characters.map(c => [c.character_id, `${c.name} (#${c.character_id})`]), lockOnEdit: true },
      { key: "npc_id", label: "NPC", type: "select", options: l => l.npcs.map(n => [n.npc_id, `${n.name} (${n.location})`]), lockOnEdit: true },
      { key: "relation_level", label: "Relation Level (>= 0)", type: "number", min: 0, defaultValue: 0, required: true }
    ],
    create: v => api(`/admin/characters/${Number(v.character_id)}/npcs`, { method: "POST", body: JSON.stringify({ npc_id: Number(v.npc_id), relation_level: Number(v.relation_level) }) }),
    update: (r, v) => api(`/admin/characters/${r.character_id}/npcs/${r.npc_id}`, { method: "PUT", body: JSON.stringify({ relation_level: Number(v.relation_level) }) }),
    del: r => api(`/admin/characters/${r.character_id}/npcs/${r.npc_id}`, { method: "DELETE" })
  },
  quest_loot: {
    title: "Quest Rewards (quest_loot)",
    fetch: () => api("/admin/quest-loot?limit=500"),
    loadLookups: async () => {
      const [quests, loot] = await Promise.all([api("/quests?limit=100"), api("/loot?limit=100")]);
      return { quests, loot };
    },
    columns: ["Quest", "Reward Loot", "Level Req"],
    rowCells: r => [`<strong style="color:var(--osrs-gold)">${escapeHTML(r.quest_title)}</strong>`, escapeHTML(r.loot_name), `<span class="lvl-pill">Lvl ${r.level_req}+</span>`],
    searchText: r => `${r.quest_title} ${r.loot_name}`,
    fields: [
      { key: "quest_id", label: "Quest", type: "select", options: l => l.quests.map(q => [q.quest_id, `${q.title} (#${q.quest_id})`]) },
      { key: "loot_id", label: "Loot Item", type: "select", options: l => l.loot.map(i => [i.loot_id, `${i.name} (Req Lvl ${i.level_req})`]) }
    ],
    create: v => api(`/quests/${Number(v.quest_id)}/rewards`, { method: "POST", body: JSON.stringify({ loot_id: Number(v.loot_id) }) }),
    del: r => api(`/quests/${r.quest_id}/rewards/${r.loot_id}`, { method: "DELETE" })
  }
};

async function renderAdmin() {
  const summary = await api("/admin/summary");
  const totalEntities = (summary.app_user ?? 0) + (summary.world ?? 0) + (summary.game_character ?? 0) +
    (summary.enemy ?? 0) + (summary.npc ?? 0) + (summary.quest ?? 0) + (summary.loot ?? 0) + (summary.ability ?? 0);
  const totalRelations = (summary.friendship ?? 0) + (summary.character_enemy_kill ?? 0) +
    (summary.character_quest ?? 0) + (summary.character_loot ?? 0) + (summary.character_npc ?? 0) + (summary.quest_loot ?? 0);

  let bodyHtml = "";
  if (state.adminTab === "ingest") {
    bodyHtml = renderAdminIngestTab();
  } else if (state.adminTab === "console") {
    bodyHtml = renderAdminConsoleTab();
  } else {
    const cfg = ADMIN_RESOURCES[state.adminTab];
    const rows = await cfg.fetch();
    adminCache.rows = rows;
    const term = state.adminSearch.trim().toLowerCase();
    const filtered = rows
      .map((r, idx) => ({ r, idx }))
      .filter(({ r }) => !term || cfg.searchText(r).toLowerCase().includes(term));

    bodyHtml = `
      <div class="section-header">
        <h2>${cfg.title} (${filtered.length}${term ? ` / ${rows.length}` : ""})</h2>
        <div class="admin-actions">
          <button class="btn btn-sm" onclick="render()">↻ Refresh</button>
          <button class="btn btn-gold btn-sm" onclick="openAdminModal('${state.adminTab}', null)">+ Add Record</button>
        </div>
      </div>
      <div class="filter-bar">
        <input type="text" placeholder="Filter ${escapeHTML(state.adminTab)} rows..." value="${escapeHTML(state.adminSearch)}" oninput="state.adminSearch=this.value" onchange="render()">
        <button class="btn btn-sm" onclick="render()">Filter</button>
        ${term ? `<button class="btn btn-sm" onclick="state.adminSearch=''; render()">Reset</button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              ${cfg.columns.map(c => `<th>${c}</th>`).join("")}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length ? filtered.map(({ r, idx }) => `
              <tr>
                ${cfg.rowCells(r).map(cell => `<td>${cell}</td>`).join("")}
                <td>
                  <div class="admin-actions">
                    ${cfg.extraActions ? cfg.extraActions(r) : ""}
                    ${cfg.update ? `<button class="btn btn-sm" onclick="openAdminModal('${state.adminTab}', ${idx})">Edit</button>` : ""}
                    ${cfg.del ? `<button class="btn btn-danger btn-sm" onclick="deleteAdminRecord('${state.adminTab}', ${idx})">Delete</button>` : ""}
                  </div>
                </td>
              </tr>
            `).join("") : `<tr><td colspan="${cfg.columns.length + 1}" style="color:var(--osrs-muted)">No rows found in ${escapeHTML(state.adminTab)}.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  return `
    <div class="kpi-grid">
      <div class="kpi-card"><div><span>Users / Worlds / Chars</span><strong>${summary.app_user ?? 0} / ${summary.world ?? 0} / ${summary.game_character ?? 0}</strong></div><span style="font-size:26px">👑</span></div>
      <div class="kpi-card"><div><span>Entities (8 Tables)</span><strong>${totalEntities}</strong></div><span style="font-size:26px">📜</span></div>
      <div class="kpi-card"><div><span>Relations (6 Tables)</span><strong>${totalRelations}</strong></div><span style="font-size:26px">🔗</span></div>
      <div class="kpi-card"><div><span>Kills / Quests Active</span><strong>${summary.character_enemy_kill ?? 0} / ${summary.character_quest ?? 0}</strong></div><span style="font-size:26px">⚔️</span></div>
    </div>

    <div class="panel">
      <div class="section-header">
        <div>
          <h2>Grand Admin Ledger — All 14 Tables &amp; Endpoints</h2>
          <small style="color:var(--osrs-muted)">Create, update, delete, complete quest transactions, and bulk ingest across the entire schema.</small>
        </div>
      </div>

      <div class="tabs-bar">
        ${ADMIN_TABS.map(t => `
          <button class="tab-btn ${state.adminTab === t.key ? "active" : ""}" onclick="state.adminTab='${t.key}'; state.adminSearch=''; render()">${t.label}</button>
        `).join("")}
      </div>

      ${bodyHtml}
    </div>
  `;
}

async function openAdminModal(tabKey, rowIdx = null) {
  const cfg = ADMIN_RESOURCES[tabKey];
  const row = rowIdx !== null ? adminCache.rows[rowIdx] : null;
  const isEdit = row !== null;

  const [lookups, detailRow] = await Promise.all([
    cfg.loadLookups ? cfg.loadLookups() : Promise.resolve({}),
    isEdit && cfg.fetchDetailForEdit ? cfg.fetchDetailForEdit(row) : Promise.resolve(row)
  ]);
  adminCache.lookups = lookups;
  const source = detailRow || {};

  const visibleFields = cfg.fields.filter(f => !( !isEdit && f.hideOnCreate ));
  const formHtml = visibleFields.map(f => {
    const val = isEdit ? (source[f.key] ?? "") : (f.defaultValue ?? "");
    const disabled = isEdit && f.lockOnEdit ? "disabled" : "";
    if (f.type === "select") {
      const opts = f.options(lookups);
      return `
        <div class="form-group">
          <label>${escapeHTML(f.label)}</label>
          <select id="adm-f-${f.key}" ${disabled}>
            ${opts.map(([ov, ol]) => `<option value="${escapeHTML(ov)}" ${String(ov) === String(val) ? "selected" : ""}>${escapeHTML(ol)}</option>`).join("")}
          </select>
        </div>
      `;
    }
    if (f.type === "textarea") {
      return `
        <div class="form-group">
          <label>${escapeHTML(f.label)}</label>
          <textarea id="adm-f-${f.key}" rows="2" ${disabled}>${escapeHTML(val)}</textarea>
        </div>
      `;
    }
    const attrs = [
      `type="${f.type}"`,
      f.required && !(isEdit && f.key === "password") ? "required" : "",
      f.min !== undefined ? `min="${f.min}"` : "",
      f.max !== undefined ? `max="${f.max}"` : "",
      f.maxLength !== undefined ? `maxlength="${f.maxLength}"` : "",
      f.placeholder ? `placeholder="${escapeHTML(f.placeholder)}"` : "",
      disabled
    ].filter(Boolean).join(" ");
    return `
      <div class="form-group">
        <label>${escapeHTML(f.label)}</label>
        <input id="adm-f-${f.key}" value="${escapeHTML(val)}" ${attrs}>
      </div>
    `;
  }).join("");

  const box = document.getElementById("modal-box");
  box.innerHTML = `
    <div class="section-header">
      <h2>${isEdit ? "Edit" : "Create"} — ${escapeHTML(cfg.title)}</h2>
      <button class="btn btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="saveAdminRecord(event, '${tabKey}', ${rowIdx})">
      ${formHtml}
      <button type="submit" class="btn btn-gold" style="width:100%">${isEdit ? "Save Changes" : "Create Record"}</button>
    </form>
  `;
  document.getElementById("modal-backdrop").hidden = false;
}

async function saveAdminRecord(event, tabKey, rowIdx) {
  event.preventDefault();
  const cfg = ADMIN_RESOURCES[tabKey];
  const isEdit = rowIdx !== null;
  const row = isEdit ? adminCache.rows[rowIdx] : null;
  const values = {};

  for (const f of cfg.fields) {
    const el = document.getElementById(`adm-f-${f.key}`);
    if (el) values[f.key] = f.type === "password" ? el.value : el.value.trim();
  }

  try {
    if (isEdit) {
      await cfg.update(row, values);
    } else {
      await cfg.create(values);
    }
    closeModal();
    showToast(`Saved ${tabKey} record successfully!`, true);
    render();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteAdminRecord(tabKey, rowIdx) {
  const cfg = ADMIN_RESOURCES[tabKey];
  const row = adminCache.rows[rowIdx];
  if (!confirm(`Delete this record from ${tabKey}?`)) return;
  try {
    await cfg.del(row);
    showToast(`Deleted record from ${tabKey}.`, true);
    render();
  } catch (err) {
    showToast(err.message);
  }
}

async function completeAdminQuest(charId, questId) {
  try {
    await api(`/admin/characters/${charId}/quests/${questId}/complete`, { method: "POST" });
    showToast("TRANSACTION COMMITTED: Quest completed and loot rewards granted!", true);
    render();
  } catch (err) {
    showToast(`TRANSACTION ROLLED BACK: ${err.message}`);
  }
}

async function viewUserNetworkModal(userId, username) {
  try {
    const rows = await api(`/users/${userId}/friend-network`);
    const box = document.getElementById("modal-box");
    box.innerHTML = `
      <div class="section-header">
        <h2>3-Hop Friend Network: ${escapeHTML(username)}</h2>
        <button class="btn btn-sm" onclick="closeModal()">✕</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>User ID</th><th>Username</th><th>Min Hops</th></tr></thead>
          <tbody>
            ${rows.length ? rows.map(r => `<tr><td>${r.user_id}</td><td><strong>${escapeHTML(r.username)}</strong></td><td><span class="lvl-pill">${r.min_depth}</span></td></tr>`).join("") : `<tr><td colspan="3" style="color:var(--osrs-muted)">No accepted network connections within 3 hops.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById("modal-backdrop").hidden = false;
  } catch (err) {
    showToast(err.message);
  }
}

// ---------- ADMIN: BULK INGEST TAB ----------------------------------------

function renderAdminIngestTab() {
  const target = state.ingestTarget || "all";
  const jsonText = state.ingestJson || JSON.stringify(INGEST_SAMPLES[target], null, 2);
  const targets = Object.keys(INGEST_SAMPLES);

  return `
    <div class="section-header">
      <h2>Bulk Ingestion Endpoint (POST /ingest)</h2>
      <div class="admin-actions">
        <button class="btn btn-sm" onclick="loadIngestTemplate()">Load Sample JSON</button>
        <button class="btn btn-gold btn-sm" onclick="runAdminIngest()">▶ Run Ingestion</button>
      </div>
    </div>

    <div class="admin-split">
      <div>
        <div class="form-group">
          <label>Target Endpoint</label>
          <select id="ingest-target" onchange="state.ingestTarget=this.value; loadIngestTemplate()">
            <option value="all" ${target==="all"?"selected":""}>All 14 Tables — POST /ingest</option>
            ${targets.filter(t => t !== "all").map(t => `<option value="${t}" ${target===t?"selected":""}>Single Table — POST /ingest/${t}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>JSON Payload (atomic transaction; optional IDENTITY IDs supported)</label>
          <textarea id="ingest-json" class="admin-json" oninput="state.ingestJson=this.value">${escapeHTML(jsonText)}</textarea>
        </div>
      </div>

      <div>
        <div class="form-group">
          <label>Last Ingestion Result</label>
          <pre class="admin-response-pre">${escapeHTML(state.ingestResult ? JSON.stringify(state.ingestResult, null, 2) : "Run an ingestion request to inspect inserted counts and generated IDs.")}</pre>
        </div>
      </div>
    </div>
  `;
}

function loadIngestTemplate() {
  const target = document.getElementById("ingest-target")?.value || state.ingestTarget || "all";
  state.ingestTarget = target;
  state.ingestJson = JSON.stringify(INGEST_SAMPLES[target], null, 2);
  render();
}

async function runAdminIngest() {
  const target = document.getElementById("ingest-target").value;
  const raw = document.getElementById("ingest-json").value;
  state.ingestTarget = target;
  state.ingestJson = raw;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return showToast(`Invalid JSON: ${err.message}`);
  }

  const endpoint = target === "all" ? "/ingest" : `/ingest/${target}`;
  try {
    const res = await api(endpoint, { method: "POST", body: JSON.stringify(parsed) });
    state.ingestResult = res;
    showToast(`Ingestion committed: ${res.total_rows} row(s) inserted!`, true);
    render();
  } catch (err) {
    state.ingestResult = { error: err.message };
    showToast(`INGESTION ROLLED BACK: ${err.message}`);
    render();
  }
}

// ---------- ADMIN: API CONSOLE TAB ----------------------------------------

function renderAdminConsoleTab() {
  const preset = API_CONSOLE_PRESETS[state.consoleEndpointIdx] || API_CONSOLE_PRESETS[0];
  return `
    <div class="section-header">
      <h2>All-Endpoints API Console</h2>
      <button class="btn btn-gold btn-sm" onclick="runConsoleRequest()">▶ Send Request</button>
    </div>

    <div class="admin-split">
      <div>
        <div class="form-group">
          <label>Select Preset Endpoint (${API_CONSOLE_PRESETS.length} presets)</label>
          <select id="console-preset" onchange="selectConsolePreset(this.value)">
            ${API_CONSOLE_PRESETS.map((p, i) => `<option value="${i}" ${i===state.consoleEndpointIdx?"selected":""}>${escapeHTML(p.label)}</option>`).join("")}
          </select>
        </div>
        <div class="filter-bar" style="margin-bottom:12px">
          <select id="console-method">
            ${["GET", "POST", "PUT", "DELETE"].map(m => `<option ${m===preset.method?"selected":""}>${m}</option>`).join("")}
          </select>
          <input id="console-path" style="flex:1; min-width:180px" value="${escapeHTML(preset.path)}">
        </div>
        <div class="form-group">
          <label>JSON Body (for POST / PUT)</label>
          <textarea id="console-body" class="admin-json" style="min-height:190px">${escapeHTML(preset.body)}</textarea>
        </div>
      </div>

      <div>
        <div class="form-group">
          <label>Live Response</label>
          <pre id="console-output" class="admin-response-pre">${escapeHTML(state.consoleResult ? JSON.stringify(state.consoleResult, null, 2) : "Choose an endpoint and click Send Request.")}</pre>
        </div>
      </div>
    </div>
  `;
}

function selectConsolePreset(idx) {
  state.consoleEndpointIdx = Number(idx);
  const preset = API_CONSOLE_PRESETS[state.consoleEndpointIdx];
  document.getElementById("console-method").value = preset.method;
  document.getElementById("console-path").value = preset.path;
  document.getElementById("console-body").value = preset.body;
}

async function runConsoleRequest() {
  const method = document.getElementById("console-method").value;
  const path = document.getElementById("console-path").value.trim();
  const rawBody = document.getElementById("console-body").value.trim();

  const opts = { method };
  if (method === "POST" || method === "PUT") {
    if (rawBody) {
      try {
        JSON.parse(rawBody);
      } catch (err) {
        return showToast(`Invalid JSON body: ${err.message}`);
      }
      opts.body = rawBody;
    }
  }

  try {
    const res = await api(path, opts);
    state.consoleResult = res ?? { status: "204 No Content" };
    document.getElementById("console-output").textContent = JSON.stringify(state.consoleResult, null, 2);
    showToast(`${method} ${path} succeeded.`, true);
  } catch (err) {
    state.consoleResult = { error: err.message };
    document.getElementById("console-output").textContent = JSON.stringify(state.consoleResult, null, 2);
    showToast(`${method} ${path}: ${err.message}`);
  }
}

// ---------- MAIN ASYNC RENDER DISPATCHER ----------
async function render() {
  const view = document.getElementById("app-view");
  view.innerHTML = `<div class="panel"><p style="color:var(--osrs-gold)">Loading data from RuneScape Database...</p></div>`;

  try {
    switch (state.route) {
      case "home": view.innerHTML = await renderHome(); break;
      case "characters": view.innerHTML = await renderCharacters(); break;
      case "profile": view.innerHTML = await renderProfile(state.params.id); break;
      case "worlds": view.innerHTML = await renderWorlds(); break;
      case "npcs": view.innerHTML = await renderNPCs(); break;
      case "npc_detail": view.innerHTML = await renderNPCDetail(state.params.id); break;
      case "quests": view.innerHTML = await renderQuests(); break;
      case "quest_detail": view.innerHTML = await renderQuestDetail(state.params.id); break;
      case "loot": view.innerHTML = await renderLoot(); break;
      case "user": view.innerHTML = await renderUserProfile(state.params.id); break;
      case "admin": view.innerHTML = await renderAdmin(); break;
      default: view.innerHTML = await renderHome();
    }
  } catch (err) {
    view.innerHTML = `<div class="panel"><p style="color:var(--osrs-red); font-weight:bold">Could not load data from Backend (${API_BASE}): ${escapeHTML(err.message)}</p></div>`;
  }
}

document.querySelectorAll("#main-nav button").forEach(btn => {
  btn.addEventListener("click", () => navigate(btn.dataset.route));
});

document.getElementById("modal-backdrop").addEventListener("click", e => {
  if (e.target.id === "modal-backdrop") closeModal();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});

renderAuthBar();
render();