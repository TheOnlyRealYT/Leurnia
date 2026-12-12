"use strict";

const API_BASE = "http://localhost:8000/api";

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
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    // Extracts FastAPI / SQL Trigger exception message
    throw new Error(data?.detail || `Database/API Error (${res.status})`);
  }
  return data;
}

// ---------- ROUTER & UI STATE ----------
const state = {
  route: "home",
  params: {},
  selectedWorldId: null,
  profileTab: "abilities",
  charFilters: { search: "", world: "", race: "", minLevel: "" },
  lootFilters: { type: "", maxLevel: "" }
};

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

// POST /api/characters/{cid}/quests/{qid}/complete -> Executes SQL Transaction + Trigger Check
async function completeQuestTransaction(charId, questId) {
  try {
    await api(`/characters/${charId}/quests/${questId}/complete`, { method: "POST" });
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

// ---------- VIEW: USER PROFILE & FRIENDSHIPS (GET /api/users/{id}) ----------
async function renderUserProfile(userId) {
  const { user: u, characters = [], friends = [] } = await api(`/users/${userId}`);
  return `
    <div style="margin-bottom:10px"><button class="btn btn-sm" onclick="navigate('characters')">← Back to Adventurers</button></div>
    <div class="panel">
      <div class="section-header">
        <h2>Player Account: ${u.username}</h2>
      </div>
      <h3 style="color:var(--osrs-gold); margin-bottom:10px">Owned Characters (${characters.length})</h3>
      <div class="cards-grid" style="margin-bottom:22px">
        ${characters.map(c => `
          <div class="char-card" onclick="navigate('profile', { id: ${c.character_id} })">
            <div class="avatar-circle">${avatarSVG(c.race, c.gender, c.name)}</div>
            <div class="char-card-body">
              <div class="char-card-title"><h3>${c.name}</h3><span class="lvl-pill">Lvl ${c.level}</span></div>
              <div class="char-meta">${c.gender} ${c.race}</div>
            </div>
          </div>
        `).join("")}
      </div>

      <h3 style="color:var(--osrs-gold); margin-bottom:10px">Friends List (friendship table)</h3>
      <table>
        <thead><tr><th>Friend Username</th><th>Status</th></tr></thead>
        <tbody>
          ${friends.map(f => `<tr><td><strong>${f.username}</strong></td><td><span class="badge-type">${f.status}</span></td></tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- MODAL: CREATE / EDIT CHARACTER (POST / PUT to Backend) ----------
async function openCharacterModal(editId = null) {
  const [worlds, users, charData] = await Promise.all([
    api("/worlds"),
    api("/users"),
    editId ? api(`/characters/${editId}`) : Promise.resolve(null)
  ]);

  const c = charData ? charData.character : { name: "", gender: "Male", race: "Human", level: 1, world_id: worlds[0]?.world_id || 1, user_id: users[0]?.user_id || 1, appearance: "" };
  const box = document.getElementById("modal-box");
  box.innerHTML = `
    <div class="section-header"><h2>${editId ? "Edit Adventurer" : "Create New Adventurer"}</h2><button class="btn btn-sm" onclick="closeModal()">✕</button></div>
    <div class="form-group"><label>Name (UNIQUE)</label><input id="f-name" value="${c.name}"></div>
    <div class="form-group"><label>Owner Account (app_user)</label>
      <select id="f-user">${users.map(u => `<option value="${u.user_id}" ${u.user_id===c.user_id?"selected":""}>${u.username}</option>`).join("")}</select>
    </div>
    <div class="form-group"><label>Gender (CHECK Male/Female)</label>
      <select id="f-gender"><option ${c.gender==="Male"?"selected":""}>Male</option><option ${c.gender==="Female"?"selected":""}>Female</option></select>
    </div>
    <div class="form-group"><label>Race</label>
      <select id="f-race"><option ${c.race==="Human"?"selected":""}>Human</option><option ${c.race==="Elf"?"selected":""}>Elf</option><option ${c.race==="Orc"?"selected":""}>Orc</option><option ${c.race==="Dwarf"?"selected":""}>Dwarf</option></select>
    </div>
    <div class="form-group"><label>Combat Level (1–100)</label><input type="number" id="f-level" min="1" max="100" value="${c.level}"></div>
    <div class="form-group"><label>Current Region / World</label>
      <select id="f-world">${worlds.map(w => `<option value="${w.world_id}" ${w.world_id===c.world_id?"selected":""}>${w.name} (Requires Lvl ${w.level_req})</option>`).join("")}</select>
    </div>
    <div class="form-group"><label>Appearance</label><textarea id="f-app" rows="2">${c.appearance || ""}</textarea></div>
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
    appearance: document.getElementById("f-app").value.trim()
  };

  if (!payload.name) return showToast("Character name is required.");

  try {
    if (editId) {
      await api(`/characters/${editId}`, { method: "PUT", body: JSON.stringify(payload) });
    } else {
      await api("/characters", { method: "POST", body: JSON.stringify(payload) });
    }
    closeModal();
    showToast(`Adventurer "${payload.name}" saved to database!`, true);
    render();
  } catch (err) {
    // Catches trg_character_world_level error from SQL Server / PostgreSQL
    closeModal();
    showToast(`DATABASE TRIGGER ERROR: ${err.message}`);
  }
}

function closeModal() { document.getElementById("modal-backdrop").hidden = true; }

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
      default: view.innerHTML = await renderHome();
    }
  } catch (err) {
    view.innerHTML = `<div class="panel"><p style="color:var(--osrs-red); font-weight:bold">Could not load data from Backend (${API_BASE}): ${err.message}</p></div>`;
  }
}

document.querySelectorAll("#main-nav button").forEach(btn => {
  btn.addEventListener("click", () => navigate(btn.dataset.route));
});

render();