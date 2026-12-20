// Brawlback Clicker. Opened by clicking the homepage logo 5 times (see the loader in
// index.html). Progress is saved in localStorage.
(() => {
  const shine = document.querySelector(".brand-full-logo");
  if (!shine) return;

  const KEY = "brawlback-clicker";
  const VERSION = 2;
  const {
    UPGRADES,
    TECH,
    TECH_BASE,
    STAGES,
    STAGE_BASE,
    STAGE_COOLDOWN,
    STAGE_UNLOCK,
    BUFFS,
    WELCOME,
    SMASH,
    SMASH_BALL,
    SHINE,
    MILESTONES,
    BADGE_CPS,
    MAX_CLICKS_PER_SEC,
    BOARD,
    BOARD_BASE,
    MEDALS,
    medalRank,
    medalMult,
    boardRate,
    boost,
    rateOf,
    clickShare,
    shineRate,
    shineLife,
    buffTime,
    unlocked,
    dumpAmount,
    cost: costOf,
  } = window.BRAWLBACK_CLICKER;

  // startedAt, clicks, log, events and millionAt are what claim codes are checked against.
  // log: [upgrade index, tenths of a second since start] per purchase.
  // events: [buff, stage or board id, tenths of a second since start, frames given].
  const fresh = () => ({
    v: VERSION,
    name: "",
    cheese: 0, // frames banked (old name, kept for old saves)
    owned: {},
    savedAt: Date.now(),
    startedAt: null,
    clicks: 0,
    log: [],
    events: [],
    millionAt: null,
    buffs: {}, // buff id → end time (ms)
    nextShine: SHINE.FIRST, // seconds of play until the next small shine
    lastWelcome: 0,
    total: 0,
    played: 0,
    caught: 0,
    missed: 0,
    days: 0,
    lastDay: "",
    flags: {},
    trophies: {},
    buyAmount: 1,
    shopSeen: -1, // furthest shop item shown so far; shown items stay listed
    tech: [],
    stage: 0,
    lastStage: -1, // previous stage (Dave's Stupid Rule)
    stageAt: 0,
    clears: 0, // Break the Targets boards cleared and failed
    fails: 0,
    best: 0, // fastest clear (ms), 0 for none yet
    nextBoard: BOARD.FIRST, // seconds of play after boards unlock until the next one
    feed: [], // event log, newest first: { t: title, x: text, k: kind, at, key/n for merged buys }
    names: 2, // building-name version (see SWAPPED)
  });
  // Renamed buildings (saves store counts by name)
  const RENAMED = { "Rollback Server": "The Brawl Revival", "Online Ranked Grind": "Coney's Fanbase" };
  // Buildings that traded names (stats stayed put). Saves from before the swap (names < 2) store
  // counts under the old names, so trade their counts too. Runs after RENAMED, which maps older
  // names to the pre-swap ones.
  const SWAPPED = [["The Brawl Revival", "Coney's Fanbase"]]; // 1B update
  function migrateNames(save) {
    const owned = renamed(save.owned || {});
    if (save.names >= 2) return { ...save, owned };
    for (const [a, b] of SWAPPED) {
      const [x, y] = [owned[a], owned[b]];
      delete owned[a];
      delete owned[b];
      if (y) owned[a] = y;
      if (x) owned[b] = x;
    }
    return { ...save, owned, names: 2 };
  }
  function renamed(ownedByName) {
    const out = { ...ownedByName };
    for (const [from, to] of Object.entries(RENAMED)) {
      if (from in out) {
        out[to] = (out[to] || 0) + out[from];
        delete out[from];
      }
    }
    return out;
  }
  let state = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    // Pre-v2 saves are test saves; start over.
    if (saved?.v === VERSION) state = { ...state, ...migrateNames(saved) };
  } catch {}
  const save = () => {
    state.savedAt = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
  };

  const owned = (u) => state.owned[u.name] || 0;
  const counts = () => UPGRADES.map(owned);
  // Retired upgrades and tech stay in the data for old saves, but can't be bought any more.
  const LIVE_UPGRADES = UPGRADES.filter((u) => !u.retired);
  const LIVE_TECH = TECH.filter((t) => !t.retired);
  const liveTechOwned = () => LIVE_TECH.filter((t) => state.tech.includes(t.id)).length;
  // Cached until the next purchase. Clear with ratesChanged().
  let hasCache = null;
  const has = () => hasCache || (hasCache = TECH.map((t) => state.tech.includes(t.id)));
  let rateCache = -1;
  const cps = () => (rateCache >= 0 ? rateCache : (rateCache = rateOf(counts(), has())));
  const ratesChanged = () => {
    rateCache = -1;
    hasCache = null;
  };
  // The badge moved from 26M to 100M to 200M to 1B FPS. A badge time recorded below the current threshold is
  // stale (its claim code would fail the checker), so drop it and let the player earn it again.
  const clearStaleBadge = () => {
    if (state.millionAt && cps() < BADGE_CPS) {
      state.millionAt = null;
      state.badgeSeen = false;
    }
  };
  clearStaleBadge();
  const stage = () => STAGES[state.stage] || STAGES[0];
  const active = (b) => (state.buffs[b.id] || 0) > Date.now();
  const buffBoost = () => BUFFS.reduce((sum, b) => sum + (b.prod && active(b) ? b.prod : 0), 0);
  const prodMult = () => stage().prod * (1 + buffBoost()) * medalMult(state.clears);
  const boardsOpen = () => cps() >= BOARD.UNLOCK || state.clears + state.fails > 0;
  const clickMult = () => (1 + BUFFS.reduce((sum, b) => sum + (b.click && active(b) ? b.click : 0), 0)) * stage().click;
  const clickValue = () => (1 + clickShare(has()) * cps()) * clickMult();
  const stamp = () => Math.round((Date.now() - state.startedAt) / 100);

  // Reused formatters (toLocaleString makes a new one each call)
  const NUM = [0, 1].map((digits) => new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }));
  const fmt = (n) => NUM[0].format(Math.floor(n));
  const rate = (n) => NUM[n < 10 ? 1 : 0].format(n);
  const MULT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  // Only write to the DOM when the value changes.
  const setText = (el, text) => {
    if (el._text !== text) el.textContent = el._text = text;
  };
  const setFill = (el, fraction) => {
    const f = Math.round(Math.min(Math.max(fraction, 0), 1) * 500) / 500;
    if (el._fill !== f) el.style.transform = `scaleX(${(el._fill = f)})`;
  };
  const setFlag = (el, prop, value) => {
    if (el[prop] !== value) el[prop] = value;
  };
  const UNITS = [
    [1e12, "T", "trillion"],
    [1e9, "B", "billion"],
    [1e6, "M", "million"],
  ];
  // short: 1.25M, big: 1.250 billion
  const short = (n) => {
    const unit = UNITS.find(([at]) => n >= at);
    return unit ? `${(n / unit[0]).toFixed(2)}${unit[1]}` : fmt(n);
  };
  const big = (n) => {
    const unit = n >= 1e9 && UNITS.find(([at]) => n >= at);
    return unit ? `${(n / unit[0]).toFixed(3)} ${unit[2]}` : fmt(n);
  };

  // Visual tiers by base FPS. Shift + U I O P (held together) cycles them for testing.
  // fx: glow %, shadow px, pulse/beat, spin s, rings s, rays s, shake px, and on/off flags.
  const TIERS = [
    { at: 0, fx: { glow: 0, shadow: 28 } },
    // Back-loaded: the early and middle tiers build gently and the heavy effects (rings, rays,
    // vignette, shake) switch on later, so most of the game isn't spent at full intensity.
    // From 100M up is unchanged.
    { at: 2, name: "Warming up", rain: 0.5, fx: { glow: 3, shadow: 34, pulse: 1.015, beat: 2.6 } },
    { at: 20, name: "On fire", rain: 1, fx: { glow: 5, shadow: 38, pulse: 1.025, beat: 2.2 } },
    { at: 200, name: "Unstoppable", rain: 2, fx: { glow: 7, shadow: 42, pulse: 1.035, beat: 1.9 } },
    { at: 2000, name: "Top tier", rain: 4, fx: { glow: 9, shadow: 46, pulse: 1.04, beat: 1.7, spin: 18 } },
    { at: 15000, name: "Meta Knight levels of broken", rain: 6, fx: { glow: 11, shadow: 50, pulse: 1.05, beat: 1.5, spin: 14 } },
    { at: 50000, name: "Banned at most locals", rain: 9, fx: { glow: 13, shadow: 55, pulse: 1.06, beat: 1.3, spin: 11, hot: 1 } },
    { at: 150000, name: "Tournament legal? Debatable", rain: 12, fx: { glow: 16, shadow: 60, pulse: 1.07, beat: 1.15, spin: 8, hot: 1, rings: 3.5 } },
    { at: 500000, name: "Patch notes material", rain: 16, fx: { glow: 19, shadow: 66, pulse: 1.08, beat: 1, spin: 6, hot: 1, rings: 2.6, rays: 22 } },
    { at: 3000000, name: "Grand finals energy", rain: 22, fx: { glow: 23, shadow: 74, pulse: 1.09, beat: 0.85, spin: 4.5, hot: 1, rings: 1.9, rays: 15 } },
    { at: 10000000, name: "Eight-figure framerate", rain: 30, fx: { glow: 28, shadow: 84, pulse: 1.1, beat: 0.7, spin: 3.2, hot: 1, rings: 1.35, rays: 10, vignette: 1, hue: 1 } },
    { at: 20000000, name: "Touch grass", rain: 42, fx: { glow: 34, shadow: 98, pulse: 1.115, beat: 0.55, spin: 2.2, hot: 1, rings: 0.9, rays: 7, vignette: 1, shake: 1, hue: 1 } },
    { at: 50000000, name: "Brawl was a perfect game", rain: 58, fx: { glow: 41, shadow: 115, pulse: 1.13, beat: 0.42, spin: 1.4, hot: 1, rings: 0.6, rays: 5.2, vignette: 1, shake: 2.2, hue: 1 } },
    { at: 100000000, name: "Nine-figure framerate", rain: 74, fx: { glow: 48, shadow: 132, pulse: 1.15, beat: 0.32, spin: 0.92, hot: 1, rings: 0.42, rays: 4, vignette: 1, shake: 3.5, hue: 1 } },
    // Late tiers (added with the 1B badge). Each steps the fx from 100M toward the badge. The
    // gold peaks at 100M and fades as the rainbow takes over: rainbow is the seconds per cycle,
    // spread how far it reaches (1 the shine, 2 the tier and backdrop, 3 the numbers and
    // falling tiles, 4 the claim button; the UI stays out of it, see clicker.css).
    { at: 300000000, name: "Netplay ready", rain: 75, fx: { glow: 49, shadow: 134, pulse: 1.152, beat: 0.315, spin: 0.89, hot: 1, rings: 0.4, rays: 3.75, vignette: 1, shake: 3.6, hue: 1, rainbow: 9, spread: 1 } },
    { at: 500000000, name: "Halfway to the Hall", rain: 77, fx: { glow: 50, shadow: 136, pulse: 1.155, beat: 0.31, spin: 0.86, hot: 1, rings: 0.385, rays: 3.5, vignette: 1, shake: 3.75, hue: 1, rainbow: 6.5, spread: 2 } },
    { at: 750000000, name: "Tripping on rainbows", rain: 78, fx: { glow: 51, shadow: 138, pulse: 1.158, beat: 0.305, spin: 0.83, hot: 1, rings: 0.37, rays: 3.25, vignette: 1, shake: 3.9, hue: 1, rainbow: 4.5, spread: 3 } },
    // Badge tier. Keep this the biggest visual step (the final flag).
    { at: BADGE_CPS, name: "Hall of Frame", rain: 80, fx: { glow: 52, shadow: 140, pulse: 1.16, beat: 0.3, spin: 0.8, hot: 1, rings: 0.35, rays: 3, vignette: 1, shake: 4, hue: 1, rainbow: 3, spread: 4, final: 1 } },
  ];
  const FINAL = TIERS.length - 1;
  // Look level for tier-indexed effects (orbit dots, gold, lattice, reach, sparks). Tiers up to
  // 100M keep their index; the late tiers share the step from there to the badge, so the badge
  // looks the same as before they were added.
  const LATE = TIERS.findIndex((t) => t.at === 100000000);
  const look = (n) => (n <= LATE ? n : LATE + (n - LATE) / (FINAL - LATE));
  // The look level on a curve (0 to 14, slow at first), for the effects that scale with it.
  const LOOK_TOP = LATE + 1;
  const lookCurve = (n) => LOOK_TOP * (look(n) / LOOK_TOP) ** 1.6;
  const tierFor = (r) => TIERS.findLastIndex((t) => r >= t.at);

  // Trophies (cosmetic, not checked by the claim checker)
  const maxOwned = () => Math.max(0, ...counts());
  const TROPHIES = [
    ["first", "First pick", "Buy your first upgrade.", () => maxOwned() > 0],
    ["roster", "Full roster", "Own at least one of every upgrade.", () => LIVE_UPGRADES.every((u) => owned(u) > 0)],
    ["main", "Main material", `Own ${MILESTONES[0]} of one upgrade.`, () => maxOwned() >= MILESTONES[0]],
    ["hundred", "Hundred-hour main", "Own 100 of one upgrade.", () => maxOwned() >= 100],
    ["clicks1", "Warm hands", "Click the shine 1,000 times.", () => state.clicks >= 1000],
    ["clicks2", "Carpal tunnel any%", "Click the shine 10,000 times.", () => state.clicks >= 10000],
    ["clicks3", "Held together with tape", "Click the shine 50,000 times.", () => state.clicks >= 50000],
    ["shine1", "Shiny", "Catch a small shine.", () => state.caught >= 1],
    ["shine2", "Shine hunter", "Catch 25 small shines.", () => state.caught >= 25],
    ["shine3", "Hard reads", "Catch 100 small shines.", () => state.caught >= 100],
    ["whiff", "Whiffed", "Let 10 small shines get away.", () => state.missed >= 10],
    ["trip", "Tripping is a feature", "Trip over a small shine.", () => state.flags.tripped],
    ["stack", "Double dipping", "Have Final Smash and Welcome back running at the same time.", () => active(BUFFS[0]) && active(WELCOME)],
    ["counterpick", "Counterpick", "Pick a stage other than Battlefield.", () => state.stage !== 0],
    ["dsr", "Dave's Stupid Rule", "Try to go back to the stage you just left.", () => state.flags.dsr],
    ["teched", "Fully teched", "Own every piece of tech.", () => liveTechOwned() >= LIVE_TECH.length],
    ["late", "Last game, I swear", "Play between 3 and 5 AM.", () => [3, 4].includes(new Date().getHours())],
    ["week", "Weekly regular", "Play on 7 different days.", () => state.days >= 7],
    ["month", "Local legend", "Play on 30 different days.", () => state.days >= 30],
    ["billion", "Director's cut", "Make 1 billion frames in total.", () => state.total >= 1e9],
    ["badge", "Hall of Frame", `Reach ${fmt(BADGE_CPS)} FPS.`, () => cps() >= BADGE_CPS],
    ["smash", "Final Smash", "Break a Smash Ball.", () => state.flags.smashBall],
    ["targets1", "Board cleared", "Clear a Break the Targets board.", () => state.clears >= 1],
    ["fast", "Speedrunner", "Clear a board in under 4 seconds.", () => state.best > 0 && state.best < 4000],
    ["gold", "Gold medal", "Earn the Gold medal in Break the Targets.", () => medalRank(state.clears) >= MEDALS.findIndex((m) => m.name === "Gold")],
    ["legend", "Target Smash legend", "Earn the top Break the Targets medal.", () => medalRank(state.clears) === MEDALS.length - 1],
  ].map(([id, name, desc, test]) => ({ id, name, desc, test }));

  // Testing (Shift + U I O P): buy what a player would own at a tier. Marks the save as a test save.
  function jumpToTier(n) {
    const count = UPGRADES.map(() => 0);
    const got = TECH.map(() => false);
    let r = 0;
    while (r < TIERS[n].at) {
      let best = null;
      let bestValue = Infinity;
      UPGRADES.forEach((u, i) => {
        if (u.retired) return;
        count[i]++;
        const value = costOf(u, count[i] - 1) / (rateOf(count, got) - r);
        count[i]--;
        if (value < bestValue) [best, bestValue] = [() => count[i]++, value];
      });
      for (const t of LIVE_TECH) {
        if (got[t.id] || !unlocked(t, count, r)) continue;
        got[t.id] = true;
        const gain = rateOf(count, got) - r;
        got[t.id] = false;
        const value = gain > 0 ? t.cost / gain : 0;
        if (value < bestValue) [best, bestValue] = [() => (got[t.id] = true), value];
      }
      best();
      r = rateOf(count, got);
    }
    state.owned = {};
    UPGRADES.forEach((u, i) => count[i] && (state.owned[u.name] = count[i]));
    state.tech = TECH.filter((t) => got[t.id]).map((t) => t.id);
    ratesChanged();
    state.debug = true;
  }

  // Called by the loader in index.html after 5 clicks.
  window.brawlbackClickerOpen = () => overlay || open();

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hexPath = shine.querySelector("g > :first-child");
  const hexSvg = () => `<svg viewBox="0 149.6 411 475" aria-hidden="true"><path fill="currentColor" d="${hexPath.getAttribute("d")}"/></svg>`;
  let overlay = null;
  let timer = 0;
  let askReset = null; // Shift + [ reset panel

  function wipeSave() {
    clearInterval(timer);
    overlay = null; // stops pagehide from saving
    try {
      localStorage.removeItem(KEY);
    } catch {}
    location.reload();
  }

  function open() {
    if (!state.startedAt && !Object.keys(state.owned).length) state.startedAt = Date.now();

    document.body.classList.add("clicker-open");
    overlay = document.createElement("div");
    overlay.className = "clicker";
    // Low power: 4 or fewer cores or under 4 GB of memory drops the heaviest effects (clicker.css).
    if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) < 4) overlay.classList.add("is-lite");
    overlay.innerHTML = `
      <div class="clicker-lattice" aria-hidden="true"><canvas class="clicker-lattice-glow"></canvas></div>
      <canvas class="clicker-rain" aria-hidden="true"></canvas>
      <canvas class="clicker-rings" aria-hidden="true"></canvas>
      <div class="clicker-fx" aria-hidden="true"><canvas class="clicker-sparks"></canvas></div>
      <header class="clicker-bar">
        <p class="clicker-title">Brawlback Clicker <span class="clicker-player"></span></p>
        <nav class="clicker-nav" aria-label="Game">
          <button type="button" data-tool="trophies"><svg class="clicker-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3h6v3a3 3 0 0 1-6 0zM5 4H3v1a2 2 0 0 0 2 2M11 4h2v1a2 2 0 0 1-2 2M8 9v3M5.5 13h5"/></svg>Trophies <span class="clicker-trophy-count"></span></button>
          <button type="button" data-tool="stats"><svg class="clicker-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13V8M8 13V3M13 13V6"/></svg>Stats</button>
          <button type="button" data-tool="save"><svg class="clicker-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h8l2 2v8H3zM5.5 3v3h4V3M5 13V9.5h6V13"/></svg>Save</button>
          <button type="button" data-tool="help"><svg class="clicker-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 6a2 2 0 1 1 2.8 1.8C8.3 8 8 8.5 8 9v.5M8 12h.01"/><circle cx="8" cy="8" r="6"/></svg>Help</button>
          <button type="button" class="clicker-close" aria-label="Close the game">×</button>
        </nav>
      </header>
      <section class="clicker-feed" aria-label="Event log">
        <h2 class="clicker-feed-head">Log</h2>
        <ol aria-live="polite"></ol>
      </section>
      <div class="clicker-main">
        <div class="clicker-techanchor">
          <div class="clicker-techrow">
            <p class="clicker-techrow-label">Tech <span class="clicker-tech-count"></span></p>
            <div class="clicker-tech" role="group" aria-label="Tech">
              <ul class="clicker-tech-buildings"></ul>
              <ul class="clicker-tech-general"></ul>
            </div>
          </div>
        </div>
        <div class="clicker-info">
          <p class="clicker-count"><span></span> <span class="clicker-unit">frames</span></p>
          <p class="clicker-cps"></p>
          <ul class="clicker-buffs" aria-label="Active buffs"></ul>
          <div class="clicker-chips">
            <button type="button" class="clicker-stage" data-tool="stages" hidden><span class="clicker-stage-label">Stage</span> <strong></strong></button>
            <button type="button" class="clicker-stage clicker-rank" data-tool="ranking" hidden><span class="clicker-stage-label"></span> <strong></strong><span class="clicker-rank-bar"></span></button>
          </div>
        </div>
        <button class="clicker-shine" type="button" aria-label="Click the shine"><span class="clicker-rays" aria-hidden="true"><canvas></canvas></span><span class="clicker-glow" aria-hidden="true"></span><span class="clicker-orbit" aria-hidden="true"></span><svg class="clicker-boosts" viewBox="0 0 100 100" aria-hidden="true"></svg>${hexSvg()}</button>
        <div class="clicker-after">
          <p class="clicker-tier" aria-live="polite"></p>
          <div class="clicker-progress">
            <div class="clicker-meter"><span></span></div>
            <p class="clicker-next"></p>
          </div>
          <div class="clicker-claimanchor"><div class="clicker-under">
            <div class="clicker-share" hidden>
              <div class="clicker-share-bar" role="img"></div>
              <ul class="clicker-share-key"></ul>
            </div>
            <button type="button" class="clicker-claim-button" data-tool="badge" hidden>Claim your badge</button>
          </div></div>
        </div>
      </div>
      <section class="clicker-store" aria-label="Shop">
        <header class="clicker-store-head">
          <h2>Shop</h2>
          <div class="clicker-amount" role="group" aria-label="How many to buy">
            <button type="button" data-amount="1">×1</button>
            <button type="button" data-amount="10">×10</button>
            <button type="button" data-amount="0">Max</button>
          </div>
        </header>
        <div class="clicker-shop">
          <ul class="clicker-buildings"></ul>
        </div>
      </section>
      <div class="clicker-alert" aria-hidden="true"></div>
      <div class="clicker-toasts" aria-live="polite"></div>
      <div class="clicker-tip" role="tooltip"></div>
      <form class="clicker-name">
        <label for="clicker-name-input">Who's clicking?</label>
        <p>Enter your Brawlback launcher username. It's how we'll find you if you earn something.</p>
        <input id="clicker-name-input" maxlength="32" autocomplete="username" required placeholder="Launcher username" />
        <button type="submit">Start</button>
        <p><button type="button" class="clicker-link" data-tool="import">Have a save code? Import it</button> · <button type="button" class="clicker-link" data-tool="help">What is this?</button></p>
      </form>
      <div class="clicker-panel" hidden>
        <div class="clicker-panel-box" role="dialog" aria-modal="true" aria-labelledby="clicker-panel-title">
          <button type="button" class="clicker-panel-x" aria-label="Close">×</button>
          <h2 id="clicker-panel-title"></h2>
          <div class="clicker-panel-body"></div>
          <p class="clicker-panel-actions"><button type="button" class="clicker-panel-close">Close</button></p>
        </div>
      </div>`;
    document.body.append(overlay);

    const $ = (sel) => overlay.querySelector(sel);
    const shineButton = $(".clicker-shine");
    const panel = $(".clicker-panel");

    // Shop: owned or affordable upgrades, plus the next one.
    const shop = $(".clicker-buildings");
    const items = UPGRADES.map((u, index) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <button type="button">
          <span class="clicker-item-head"><strong></strong><span class="clicker-owned"></span></span>
          <small class="clicker-desc"></small>
          <span class="clicker-item-foot"><span class="clicker-cost"></span><span class="clicker-make"></span></span>
          <span class="clicker-milestone"><span class="clicker-meter"><span></span></span><span class="clicker-milestone-text"></span></span>
        </button>`;
      li.querySelector("strong").textContent = u.name;
      li.querySelector(".clicker-desc").textContent = u.desc;
      li.querySelector("button").addEventListener("click", () => buy(u, index));
      shop.append(li);
      const part = (sel) => li.querySelector(sel);
      return {
        u,
        li,
        button: part("button"),
        owned: part(".clicker-owned"),
        cost: part(".clicker-cost"),
        make: part(".clicker-make"),
        meter: part(".clicker-milestone .clicker-meter span"),
        milestone: part(".clicker-milestone-text"),
      };
    });

    // Count and total cost for the ×1 / ×10 / Max setting.
    function quote(u) {
      const want = state.buyAmount || Infinity;
      let n = 0;
      let total = 0;
      while (n < want && n < 500) {
        const next = costOf(u, owned(u) + n);
        if (state.buyAmount === 0 && total + next > state.cheese) break;
        total += next;
        n++;
      }
      if (n === 0) return { n: 1, total: costOf(u, owned(u)) };
      return { n, total };
    }

    function buy(u, index) {
      if (u.retired) return;
      const { n, total } = quote(u);
      if (state.cheese < total) return;
      const rateBefore = cps();
      let milestone = false;
      for (let k = 0; k < n; k++) {
        const before = owned(u);
        state.cheese -= costOf(u, before);
        state.owned[u.name] = before + 1;
        ratesChanged();
        state.log.push(index, stamp());
        if (MILESTONES.includes(before + 1)) {
          milestone = true;
          toast(`${u.name} ×${before + 1}`, `Output doubled. Each one now makes ${rate(unitRate(index, before + 1) / (before + 1))}/sec.`, "milestone");
        }
      }
      logEvent(`Bought ${u.name}`, `Now ×${fmt(owned(u))}`, "buy", { key: index, count: n });
      const { button } = items[index];
      const box = button.getBoundingClientRect();
      replay(button, milestone ? "is-milestone" : "is-bought");
      floatText(`+${rate(cps() - rateBefore)}/sec`, box.left + box.width * 0.75, box.top + box.height / 2, milestone ? "is-gold" : "is-buff");
      if (milestone) sparks(box.left + box.width / 2, box.top + box.height / 2, 14, "is-gold");
      render(true);
    }

    function buyTech(t) {
      if (state.tech.includes(t.id) || state.cheese < t.cost || !unlocked(t, counts(), cps())) return;
      const card = techCards.get(t.id)?.button;
      const at = card?.getBoundingClientRect();
      const before = cps();
      state.cheese -= t.cost;
      state.tech.push(t.id);
      state.log.push(TECH_BASE + t.id, stamp());
      ratesChanged();
      if (at) {
        const gain = cps() - before;
        floatText(gain > 0 ? `+${rate(gain)}/sec` : t.name, at.left + at.width / 2, at.top + at.height / 2, "is-gold");
        sparks(at.left + at.width / 2, at.top + at.height / 2, 12, "is-gold");
      }
      toast(`Tech: ${t.name}`, t.desc, "milestone");
      render(true);
    }

    function replay(el, cls) {
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
    }

    overlay.querySelectorAll("[data-amount]").forEach((button) =>
      button.addEventListener("click", () => {
        state.buyAmount = Number(button.dataset.amount);
        render(true);
      })
    );

    let tier = -1;
    const hud = {
      count: $(".clicker-count span"),
      cps: $(".clicker-cps"),
      player: $(".clicker-player"),
      trophies: $(".clicker-trophy-count"),
      tier: $(".clicker-tier"),
      meter: $(".clicker-progress .clicker-meter span"),
      next: $(".clicker-next"),
      claim: $('[data-tool="badge"]'),
      unit: $(".clicker-unit"),
      stage: $(".clicker-stage"),
      stageName: $(".clicker-stage strong"),
      rank: $(".clicker-rank"),
      rankLabel: $(".clicker-rank .clicker-stage-label"),
      rankName: $(".clicker-rank strong"),
      rankBar: $(".clicker-rank-bar"),

      techCount: $(".clicker-tech-count"),
      amounts: [...overlay.querySelectorAll("[data-amount]")],
    };
    let shopDue = 0;
    let trophiesDue = 0;
    let amountShown = null;
    // force: redraw the shop and check trophies now.
    function render(force = false) {
      const base = cps();
      // Shift + U I O P tests don't count.
      if (!state.millionAt && !state.debug && base >= BADGE_CPS) {
        state.millionAt = Date.now();
        save();
      }
      const next = tierFor(base);
      if (next !== tier) {
        if (tier >= 0 && next > tier) tierUp(next);
        tier = next;
        overlay.dataset.tier = tier;
        applyFx(tier);
        setText(hud.tier, TIERS[tier].name || "");
        hud.claim.hidden = tier < FINAL;
        requestAnimationFrame(placeShine);
        // Show the badge the first time it's reached.
        if (tier === FINAL && (!state.badgeSeen || state.debug)) {
          if (!state.debug) state.badgeSeen = true;
          save();
          setTimeout(() => overlay && TOOLS.badge(), reduceMotion ? 0 : 2400);
        }
      }

      setText(hud.count, big(state.cheese));
      setText(hud.unit, Math.floor(state.cheese) === 1 ? "frame" : "frames");
      const mult = prodMult();
      setText(hud.cps, `${rate(base * mult)} FPS${mult !== 1 ? ` (×${MULT.format(mult)})` : ""} · ${fmt(clickValue())} per click`);

      const goal = TIERS[tier + 1];
      if (goal) {
        const from = TIERS[tier].at;
        setFill(hud.meter, (base - from) / (goal.at - from));
        setText(hud.next, `${tier + 1 === FINAL ? "Badge" : "Next"}: ${goal.name} at ${short(goal.at)}/sec`);
      } else {
        setFill(hud.meter, 1);
        setText(hud.next, "You made it to the top.");
      }

      renderRank();
      renderBuffs();
      const boosted = buffBoost() > 0;
      if (overlay.classList.contains("is-boosted") !== boosted) {
        overlay.classList.toggle("is-boosted", boosted);
        refreshColors();
      }

      const now = performance.now();
      if (force || now >= shopDue) {
        shopDue = now + 250;
        renderShop();
      }
      if (force || now >= trophiesDue) {
        trophiesDue = now + 1000;
        setText(hud.player, state.name ? `· ${state.name}` : "");
        checkTrophies();
        setText(hud.trophies, `${Object.keys(state.trophies).length}/${TROPHIES.length}`);
        if (!panel.hidden) panelRefresh?.();
      }
    }

    // Tech board: building ×2s on top, everything else below.
    // Tile states: owned, ready, short (can't afford) or locked.
    const TECH_CODES = ["DE", "DI", "SN", "IC", "LU", "WO", "MA", "GA", "LC", "MW", "MK", "BV", "PN", "LS", "RD", "WC", "HR", "SC", "VO", "IB", "LB", "PS", "MC", "T8", "FD", "IN", "GF", "BR", "SS", "RU", "SP", "TP", "OW", "SW", "MC", "CG"];
    const tip = $(".clicker-tip");
    const techCards = new Map();
    let tipFor = null;
    let techDrawn = false;
    // Touch has no hover, so there the first tap on a tile shows its tip and a second tap buys it.
    let touchAt = -Infinity;
    const touchedLately = () => performance.now() - touchAt < 1000;
    let tipByTouch = false;
    for (const t of TECH) {
      if (t.retired && !state.tech.includes(t.id)) continue;
      const li = document.createElement("li");
      li.innerHTML = `<button type="button" class="clicker-techtile" data-state="locked"><span></span></button>`;
      const button = li.querySelector("button");
      button.querySelector("span").textContent = TECH_CODES[t.id] || "?";
      button.addEventListener("pointerdown", (event) => event.pointerType === "touch" && (touchAt = performance.now()));
      button.addEventListener("click", () => {
        if (touchedLately() && tipFor !== t.id) return showTip(t);
        buyTech(t);
      });
      // Touch focuses the tile too (on Android), which would make the first tap buy it.
      button.addEventListener("pointerenter", (event) => event.pointerType !== "touch" && showTip(t));
      button.addEventListener("focus", () => !touchedLately() && showTip(t));
      button.addEventListener("pointerleave", (event) => event.pointerType !== "touch" && hideTip());
      button.addEventListener("blur", hideTip);
      $(t.building !== undefined ? ".clicker-tech-buildings" : ".clicker-tech-general").append(li);
      techCards.set(t.id, { t, button, state: "locked" });
    }

    const techDesc = (t) => t.desc + (t.building !== undefined ? ` ${UPGRADES[t.building].name} ×2.` : "");
    const unlockText = (t) =>
      t.unlock.own ? `Unlocks at ${t.unlock.own[1]} ${UPGRADES[t.unlock.own[0]].name}.` : `Unlocks at ${short(t.unlock.rate)} FPS.`;
    // tileState, not state: that name is the save, which "to go" reads.
    function techStatus(t, tileState) {
      if (tileState === "owned") return "Owned";
      if (tileState === "ready") return `${short(t.cost)} frames · ${tipByTouch ? "tap again" : "click"} to buy`;
      if (tileState === "short") return `${short(t.cost)} frames · ${short(Math.max(t.cost - state.cheese, 0))} to go`;
      return `${short(t.cost)} frames · ${unlockText(t)}`;
    }
    // Shared tooltip, positioned outside the board's clipping.
    function showTip(t) {
      segFor = null;
      if (tipFor !== null) techCards.get(tipFor).button.classList.remove("is-tipped");
      tipFor = t.id;
      tipByTouch = touchedLately();
      const { button, state } = techCards.get(t.id);
      tip.replaceChildren();
      const add = (tag, text, cls) => tip.appendChild(Object.assign(document.createElement(tag), { textContent: text, className: cls || "" }));
      add("strong", t.name);
      add("span", techStatus(t, state), `clicker-tip-status is-${state}`);
      add("span", techDesc(t));
      button.classList.add("is-tipped");
      const at = button.getBoundingClientRect();
      // Centered under the tile, but kept on screen (the tip is shifted left by half its width).
      const half = tip.offsetWidth / 2;
      const center = at.left + at.width / 2 - box.left;
      tip.style.left = `${Math.max(half + 8, Math.min(center, box.width - half - 8))}px`;
      tip.style.top = `${at.bottom + 8 - box.top}px`;
      tip.classList.add("is-shown");
    }
    function hideTip() {
      if (tipFor !== null) techCards.get(tipFor).button.classList.remove("is-tipped");
      tipFor = null;
      tip.classList.remove("is-shown");
    }
    // A tap anywhere else closes a tip opened by touch.
    overlay.addEventListener("pointerdown", (event) => {
      if (tipFor !== null && !event.target.closest(".clicker-techtile")) hideTip();
      if (segFor !== null && !event.target.closest(".clicker-share-bar span")) hideSegTip();
    });

    function renderTech() {
      const all = counts();
      const base = cps();
      for (const card of techCards.values()) {
        const { t, button } = card;
        const ownedIt = state.tech.includes(t.id);
        const open = ownedIt || unlocked(t, all, base);
        const next = ownedIt ? "owned" : !open ? "locked" : state.cheese >= t.cost ? "ready" : "short";
        if (next === card.state) continue;
        // Announce newly unlocked tech and pop newly affordable tiles.
        if (techDrawn && started && card.state === "locked" && next !== "owned") toast("New tech", t.name, "tier");
        if (techDrawn && next === "ready") replay(button, "is-ready");
        card.state = next;
        button.dataset.state = next;
        button.setAttribute("aria-label", `${t.name}. ${techStatus(t, next)}. ${techDesc(t)}`);
        button.setAttribute("aria-disabled", String(next !== "ready"));
      }
      techDrawn = true;
      if (tipFor !== null) {
        const { t, state: st } = techCards.get(tipFor);
        const status = tip.querySelector(".clicker-tip-status");
        if (status) {
          status.textContent = techStatus(t, st);
          status.className = `clicker-tip-status is-${st}`;
        }
      }
      setText(hud.techCount, `${liveTechOwned()}/${LIVE_TECH.length}`);
    }

    // Output of one building type with n copies. Cached until the next purchase.
    const unitCache = new Map();
    let unitFor = null;
    function unitRate(i, n) {
      if (unitFor !== has()) {
        unitFor = has();
        unitCache.clear();
      }
      const key = i * 1000 + n;
      let value = unitCache.get(key);
      if (value === undefined) unitCache.set(key, (value = rateOf(UPGRADES.map((_, j) => (j === i ? n : 0)), has())));
      return value;
    }

    // Production share: one segment per building, in shop order so they don't jump around, and
    // a key for the biggest few. Colors step round the hue wheel by the golden angle, so
    // neighbors always differ.
    const share = {
      box: $(".clicker-share"),
      bar: $(".clicker-share-bar"),
      key: $(".clicker-share-key"),
      segs: UPGRADES.map((u, i) => {
        const seg = document.createElement("span");
        seg.style.setProperty("--seg", `oklch(71% 0.095 ${(166 + i * 137.508) % 360})`);
        seg.hidden = true;
        return seg;
      }),
      shown: "",
    };
    share.bar.append(...share.segs);
    const pct = (p) => (p >= 0.1 ? `${Math.round(p * 100)}%` : p >= 0.01 ? `${(p * 100).toFixed(1)}%` : "<1%");
    // Segment tooltips share the tech board's tip element, placed above the segment.
    let segFor = null;
    function showSegTip(i) {
      if (tipFor !== null) hideTip();
      segFor = i;
      const u = UPGRADES[i];
      const n = owned(u);
      const made = n ? unitRate(i, n) : 0;
      const total = UPGRADES.reduce((sum, v, j) => sum + (owned(v) ? unitRate(j, owned(v)) : 0), 0);
      tip.replaceChildren();
      const add = (tag, text, cls) => tip.appendChild(Object.assign(document.createElement(tag), { textContent: text, className: cls || "" }));
      add("strong", u.name);
      add("span", `${total ? pct(made / total) : "0%"} of production`, "clicker-tip-status is-owned");
      add("span", `×${fmt(n)} making ${rate(made)}/sec`);
      const at = share.segs[i].getBoundingClientRect();
      const half = tip.offsetWidth / 2;
      const center = at.left + at.width / 2 - box.left;
      tip.style.left = `${Math.max(half + 8, Math.min(center, box.width - half - 8))}px`;
      tip.style.top = `${at.top - 8 - tip.offsetHeight - box.top}px`;
      tip.classList.add("is-shown");
    }
    function hideSegTip() {
      segFor = null;
      if (tipFor === null) tip.classList.remove("is-shown");
    }
    share.segs.forEach((seg, i) => {
      seg.addEventListener("pointerenter", (event) => event.pointerType !== "touch" && showSegTip(i));
      seg.addEventListener("pointerleave", (event) => event.pointerType !== "touch" && hideSegTip());
      seg.addEventListener("pointerdown", (event) => event.pointerType === "touch" && showSegTip(i));
    });
    function renderShare() {
      const parts = UPGRADES.map((u, i) => (owned(u) ? unitRate(i, owned(u)) : 0));
      const total = parts.reduce((a, b) => a + b, 0);
      setFlag(share.box, "hidden", total <= 0);
      if (total <= 0) return;
      const shares = parts.map((p) => p / total);
      // Skip the DOM when nothing moved by a tenth of a percent.
      const sig = shares.map((p) => Math.round(p * 1000)).join();
      if (sig === share.shown) return;
      share.shown = sig;
      shares.forEach((p, i) => {
        const seg = share.segs[i];
        seg.hidden = p <= 0;
        seg.style.flexGrow = p;
      });
      if (segFor !== null) share.segs[segFor].hidden ? hideSegTip() : showSegTip(segFor);
      const ranked = shares.map((p, i) => [p, i]).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0]);
      const top = ranked.slice(0, 3);
      const rest = ranked.slice(3);
      const row = (color, name, p) => {
        const li = document.createElement("li");
        li.style.setProperty("--seg", color);
        li.append(Object.assign(document.createElement("span"), { textContent: name }), Object.assign(document.createElement("b"), { textContent: pct(p) }));
        return li;
      };
      share.key.replaceChildren(
        ...top.map(([p, i]) => row(share.segs[i].style.getPropertyValue("--seg"), UPGRADES[i].name, p)),
        ...(rest.length ? [row("var(--color-rule-2)", `${rest.length} more`, rest.reduce((a, [p]) => a + p, 0))] : [])
      );
      share.bar.setAttribute("aria-label", `Production by building: ${ranked.map(([p, i]) => `${UPGRADES[i].name} ${pct(p)}`).join(", ")}`);
    }

    function renderShop() {
      renderTech();
      renderShare();
      const open = cps() >= STAGE_UNLOCK || state.stage !== 0;
      setFlag(hud.stage, "hidden", !open);
      setText(hud.stageName, stage().name);
      if (amountShown !== state.buyAmount) {
        amountShown = state.buyAmount;
        for (const button of hud.amounts) button.setAttribute("aria-pressed", String(Number(button.dataset.amount) === state.buyAmount));
      }
      // Show what you own or can afford, plus the next item as a teaser. Once shown, an item
      // stays listed, so spending frames never hides it again.
      let shownNext = false;
      items.forEach((item, index) => {
        const { u, li, button } = item;
        const have = owned(u);
        if (u.retired && !have) return setFlag(li, "hidden", true);
        const first = costOf(u, have);
        const visible = state.debug || have > 0 || state.cheese >= first || index <= state.shopSeen || !shownNext;
        if (!(have > 0 || state.cheese >= first)) shownNext = true;
        setFlag(li, "hidden", !visible);
        if (!visible) return;
        if (index > state.shopSeen) state.shopSeen = index;
        const { n, total } = quote(u);
        const ready = state.cheese >= total;
        if (ready && button.disabled && started) replay(button, "is-ready");
        setFlag(button, "disabled", !ready);
        setText(item.owned, have ? `×${have}` : "");
        setText(item.cost, `${n > 1 ? `${n} for ` : ""}${short(total)} frames`);
        // Per copy, at its current doubling. The production bar shows the totals.
        setText(item.make, `${rate(have ? unitRate(index, have) / have : unitRate(index, 1))}/sec each`);
        const target = MILESTONES.find((m) => have < m);
        const prev = MILESTONES.findLast((m) => have >= m) || 0;
        setFill(item.meter, target ? (have - prev) / (target - prev) : 1);
        setText(item.milestone, target ? `2× at ${target}` : `${boost(have)}× output`);
      });
    }

    const buffList = $(".clicker-buffs");
    let buffRows = [];
    let buffKey = "";
    // Boost countdowns: one faint gold hexagon outline per running boost, which shrinks in toward
    // the shine as the boost runs out. Full size at the start; the shine's own outline at the end.
    const boostSvg = $(".clicker-boosts");
    const HEX_POINTS = [-90, -30, 30, 90, 150, 210].map((a) => `${(50 + 48 * Math.cos((a * Math.PI) / 180)).toFixed(2)},${(50 + 48 * Math.sin((a * Math.PI) / 180)).toFixed(2)}`).join(" ");
    const HEX_END = 0.6; // scale where it meets the shine (see .clicker-boosts in clicker.css)
    let ringRows = [];
    function renderBuffs() {
      const now = Date.now();
      const running = BUFFS.filter(active);
      const key = running.map((b) => b.id).join();
      if (buffKey !== key) {
        ringRows = running.map((b) => {
          const c = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
          c.setAttribute("points", HEX_POINTS);
          c.dataset.buff = b.id;
          return { b, c };
        });
        boostSvg.replaceChildren(...ringRows.map((row) => row.c));
        buffKey = key;
        buffRows = running.map((b) => {
          const li = document.createElement("li");
          li.innerHTML = `<strong></strong> <span></span><span class="clicker-buff-bar"></span>`;
          li.querySelector("strong").textContent = b.name;
          return { b, li, time: li.querySelector("span"), bar: li.querySelector(".clicker-buff-bar") };
        });
        buffList.replaceChildren(...buffRows.map((row) => row.li));
      }
      for (const { b, time, bar } of buffRows) {
        const left = (state.buffs[b.id] - now) / 1000;
        setText(time, `${Math.ceil(left)}s`);
        setFill(bar, left / (b.secs * buffTime(has(), stage())));
      }
      for (const { b, c } of ringRows) {
        const share = Math.max(0, Math.min(1, (state.buffs[b.id] - now) / 1000 / (b.secs * buffTime(has(), stage()))));
        const scale = (HEX_END + (1 - HEX_END) * share).toFixed(4);
        if (c._scale !== scale) c.style.scale = c._scale = scale;
      }
    }

    function checkTrophies() {
      if (overlay.classList.contains("needs-name")) return;
      for (const t of TROPHIES) {
        if (state.trophies[t.id] || !t.test()) continue;
        state.trophies[t.id] = Date.now();
        toast(`Trophy: ${t.name}`, t.desc, "trophy");
      }
    }

    // Toasts
    const toasts = $(".clicker-toasts");
    // Event log beside the shine. Where there's room for it, it takes the toasts; elsewhere
    // (narrow windows, phones) they float in the corner as before.
    const feed = $(".clicker-feed");
    const feedList = $(".clicker-feed ol");
    // Kept in the save (state.feed), so it survives reloads; the oldest entries drop off past
    // FEED_MAX. Repeat buys of one building within 8 seconds merge into one entry.
    const FEED_MAX = 100;
    if (!Array.isArray(state.feed)) state.feed = [];
    // Time stamp: the time today, otherwise the date.
    const stampOf = (at) => {
      const d = new Date(at);
      return d.toDateString() === new Date().toDateString()
        ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        : d.toLocaleDateString([], { month: "short", day: "numeric" });
    };
    function feedItem(e, fresh) {
      const li = document.createElement("li");
      li.className = `${e.k || ""}${fresh ? " is-new" : ""}`;
      const time = Object.assign(document.createElement("time"), { textContent: stampOf(e.at), dateTime: new Date(e.at).toISOString() });
      li.append(Object.assign(document.createElement("strong"), { textContent: e.n > 1 ? `${e.t} ×${e.n}` : e.t }), time, Object.assign(document.createElement("span"), { textContent: e.x || "" }));
      return li;
    }
    feedList.replaceChildren(...state.feed.map((e) => feedItem(e, false)));
    function logEvent(title, text, kind = "", merge = null) {
      const top = state.feed[0];
      if (merge && top && top.key === merge.key && Date.now() - top.at < 8000) {
        top.n += merge.count;
        top.at = Date.now();
        if (text) top.x = text;
        feedList.firstElementChild?.replaceWith(feedItem(top, false));
        return;
      }
      const e = { t: title, x: text || "", k: kind, at: Date.now(), ...(merge && { key: merge.key, n: merge.count }) };
      state.feed.unshift(e);
      if (state.feed.length > FEED_MAX) state.feed.length = FEED_MAX;
      feedList.prepend(feedItem(e, true));
      while (feedList.childElementCount > FEED_MAX) feedList.lastElementChild.remove();
    }
    // The log is its own column on wide windows (clicker.css); elsewhere it's not displayed.
    const feedShown = () => getComputedStyle(feed).display !== "none";

    function toast(title, text, kind = "") {
      // Always logged, so the log has the history whenever it's showing
      logEvent(title, text, kind);
      if (feedShown()) return;
      const el = document.createElement("div");
      el.className = `clicker-toast ${kind}`;
      el.innerHTML = `<strong></strong><span></span>`;
      el.querySelector("strong").textContent = title;
      el.querySelector("span").textContent = text;
      toasts.append(el);
      while (toasts.childElementCount > 3) toasts.firstElementChild.remove();
      setTimeout(() => {
        el.classList.add("is-leaving");
        setTimeout(() => el.remove(), 400);
      }, 3500);
    }

    // Floating click number
    function floatText(text, x, y, kind = "") {
      if (reduceMotion) return;
      const gold = kind === "is-gold" || kind === "is-hot";
      const sky = kind === "is-sky";
      fxLayer.add({
        kind: "text",
        text,
        x: x - box.left,
        y: y - box.top,
        age: 0,
        life: 0.9,
        big: gold || sky,
        color: gold ? colors.gold : sky ? colors.sky : kind === "is-buff" ? colors.fx : colors.ink,
      });
    }

    // Ask for a name on first play.
    const form = $(".clicker-name");
    if (state.name) form.remove();
    else overlay.classList.add("needs-name");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      state.name = form.querySelector("input").value.trim().slice(0, 32) || "Anonymous";
      overlay.classList.remove("needs-name");
      form.remove();
      start();
      save();
      render(true);
    });

    // Daily count and the welcome-back bonus every 20 hours.
    let started = false;
    function start() {
      if (started) return;
      started = true;
      const today = new Date().toLocaleDateString("en-CA");
      if (state.lastDay !== today) {
        state.lastDay = today;
        state.days++;
      }
      // New saves only start the clock.
      if (!state.lastWelcome) state.lastWelcome = Date.now();
      else if (Date.now() - state.lastWelcome >= WELCOME.every * 1000) {
        state.lastWelcome = Date.now();
        grant(WELCOME);
      }
    }

    // Start or refresh a buff, or pay out a dump, and log it.
    function grant(b) {
      let amount = 0;
      if (b.dump) {
        amount = Math.floor(dumpAmount(b, state.cheese, cps()));
        state.cheese += amount;
        state.total += amount;
      } else {
        state.buffs[b.id] = Date.now() + b.secs * buffTime(has(), stage()) * 1000;
      }
      state.events.push(b.id, stamp(), amount);
      toast(b.name, b.dump ? `${b.text} +${short(amount)} frames.` : b.text, "buff");
      render();
      return amount;
    }

    // Clicks past 10 a second are ignored.
    let recent = [];
    shineButton.addEventListener("click", (event) => {
      const now = performance.now();
      recent = recent.filter((t) => now - t < 1000);
      if (recent.length >= MAX_CLICKS_PER_SEC) return;
      recent.push(now);
      const value = clickValue();
      state.cheese += value;
      state.total += value;
      state.clicks += 1;
      const keyboard = event.detail === 0;
      const x = keyboard ? box.left + shineAt.x : event.clientX;
      const y = keyboard ? box.top + shineAt.y - 30 : event.clientY;
      floatText(`+${short(value)}`, x, y, clickMult() > 1 ? "is-hot" : "");
      sparks(x, y, 3 + Math.floor(lookCurve(tier) / 2), clickMult() > 1 ? "is-gold" : "");
      render();
    });

    // Small shine: visible for 10 seconds, gives a random buff.
    let mini = null;
    function spawnShine() {
      if (cps() >= SMASH_BALL.UNLOCK && Math.random() < SMASH_BALL.CHANCE) return spawnSmashBall();
      mini = document.createElement("button");
      mini.type = "button";
      mini.className = "clicker-mini";
      mini.setAttribute("aria-label", "Catch the small shine");
      mini.innerHTML = hexSvg();
      mini.style.left = `${6 + Math.random() * 82}%`;
      mini.style.top = `${14 + Math.random() * 70}%`;
      const life = shineLife(has(), stage());
      mini.style.setProperty("--life", `${life}s`);
      const el = mini;
      const gone = setTimeout(() => {
        if (mini !== el) return;
        mini = null;
        state.missed++;
        el.remove();
      }, life * 1000);
      el.addEventListener("click", () => {
        clearTimeout(gone);
        if (mini !== el) return;
        mini = null;
        state.caught++;
        const b = pickBuff();
        if (b.id === 3) state.flags.tripped = true;
        const amount = grant(b);
        const at = el.getBoundingClientRect();
        const cx = at.left + at.width / 2;
        const cy = at.top + at.height / 2;
        floatText(b.dump ? `+${short(amount)}` : b.name, cx, cy, "is-sky");
        sparks(cx, cy, 16, "is-sky");
        flash("is-sky");
        if (b.dump) replay($(".clicker-count"), "is-bump");
        el.classList.add("is-caught");
        el.addEventListener("animationend", () => el.remove());
        if (reduceMotion) el.remove();
        save();
      });
      overlay.append(el);
    }
    // Smash Ball: takes the small shine's place. Drifts around and needs SMASH_BALL.HITS clicks.
    function spawnSmashBall() {
      const el = (mini = document.createElement("button"));
      el.type = "button";
      el.className = "clicker-ball";
      el.innerHTML = `<span class="clicker-ball-orb"></span>`;
      const label = (left) => el.setAttribute("aria-label", `Break the Smash Ball: ${left} ${left === 1 ? "hit" : "hits"} left`);
      label(SMASH_BALL.HITS);
      const area = overlay.getBoundingClientRect();
      const spot = () => [area.width * (0.08 + Math.random() * 0.8), area.height * (0.16 + Math.random() * 0.66)];
      const [x0, y0] = spot();
      el.style.left = `${x0}px`;
      el.style.top = `${y0}px`;
      overlay.append(el);
      // Wander through a few random points for its whole life.
      if (!reduceMotion) {
        const path = [{ translate: "0 0" }];
        for (let k = 0; k < 4; k++) {
          const [x, y] = spot();
          path.push({ translate: `${Math.round(x - x0)}px ${Math.round(y - y0)}px` });
        }
        el.animate(path, { duration: SMASH_BALL.LIFE * 1000, easing: "ease-in-out", fill: "forwards" });
      }
      let hits = 0;
      const gone = setTimeout(() => {
        if (mini !== el) return;
        mini = null;
        state.missed++;
        el.classList.add("is-gone");
        el.addEventListener("animationend", () => el.remove());
        if (reduceMotion) el.remove();
      }, SMASH_BALL.LIFE * 1000);
      const hit = (event) => {
        if (event.type === "pointerdown") event.preventDefault();
        // A press also fires a click afterwards; only count clicks from the keyboard (detail 0).
        else if (event.detail !== 0) return;
        if (mini !== el) return;
        hits++;
        const at = el.getBoundingClientRect();
        const cx = at.left + at.width / 2;
        const cy = at.top + at.height / 2;
        sparks(cx, cy, 6 + hits * 3, "is-gold");
        replay(el, "is-hit");
        label(SMASH_BALL.HITS - hits);
        if (hits < SMASH_BALL.HITS) return;
        clearTimeout(gone);
        mini = null;
        state.caught++;
        state.flags.smashBall = true;
        grant(SMASH);
        floatText("FINAL SMASH!", cx, cy, "is-gold");
        sparks(cx, cy, 40, "is-gold", 1.8);
        flash("is-gold");
        banner("Smash Ball", "Final Smash!");
        el.getAnimations().forEach((a) => a.pause());
        el.classList.add("is-broken");
        el.addEventListener("animationend", (e) => e.animationName === "clicker-ball-break" && el.remove());
        if (reduceMotion) el.remove();
        save();
      };
      // pointerdown: a tap counts the moment it lands. click: keyboard.
      el.addEventListener("pointerdown", hit);
      el.addEventListener("click", hit);
    }
    function pickBuff() {
      const pool = BUFFS.filter((b) => b.weight);
      let roll = Math.random() * pool.reduce((sum, b) => sum + b.weight, 0);
      return pool.find((b) => (roll -= b.weight) < 0) || pool[0];
    }

    // Break the Targets: the rank button offers a board; Play puts every target up at once.
    let board = null; // { phase: "invite" | "play", until, time, count, decoys, left, end, targets, timers }
    let boardPanel = false; // the invite panel is open
    const boardTime = () => Math.max(BOARD.TIME_MIN, BOARD.TIME - BOARD.STEP * medalRank(state.clears));
    const prize = () => Math.floor(cps() * BOARD.PRIZE_SECS) + 25;
    const secs = (ms) => (ms / 1000).toFixed(2);
    // "Boards: 14 targets and 2 decoys, 6.5 s."
    const boardText = (m) => {
      const n = MEDALS.indexOf(m);
      const time = Math.max(BOARD.TIME_MIN, BOARD.TIME - BOARD.STEP * n);
      return `Boards: ${m.targets} targets${m.decoys ? ` and ${m.decoys} decoys` : ""}, ${MULT.format(time)} s.`;
    };
    const clearBoard = () => {
      if (!board) return;
      board.timers.forEach(clearTimeout);
      board.targets.forEach((el) => el.remove());
      overlay.classList.remove("is-board");
      board = null;
      if (boardPanel) panel.hidden = true;
      render(true);
    };

    function offerBoard() {
      // The board is fixed when offered, from the medal at that moment.
      const { targets: count, decoys } = MEDALS[medalRank(state.clears)];
      board = { phase: "invite", until: Date.now() + BOARD.ACCEPT * 1000, time: boardTime(), count, decoys, left: count, end: 0, targets: [], timers: [] };
      board.timers.push(setTimeout(clearBoard, BOARD.ACCEPT * 1000));
      render(true);
      // Get noticed: a burst off the button (it keeps pulsing, see clicker.css) and a toast.
      const at = hud.rank.getBoundingClientRect();
      if (at.width) sparks(at.left + at.width / 2, at.top + at.height / 2, 24, "is-red", 1.4);
      toast("Break the Targets", "A board is up! Click Targets next to your stage to play.", "board");
      banner("Break the Targets", "A board is up!");
    }

    function playBoard() {
      if (!board || board.phase !== "invite") return;
      board.timers.forEach(clearTimeout);
      board.timers = [];
      board.phase = "play";
      boardPanel = false;
      panel.hidden = true;
      overlay.classList.add("is-board");
      banner("Break the Targets", "Ready… GO!");
      board.timers.push(setTimeout(putTargets, 1200));
      render(true);
    }

    // Every target and decoy at once, spread out so none overlap (where there's room).
    function putTargets() {
      if (!board || !overlay) return;
      const area = overlay.getBoundingClientRect();
      const spots = [];
      const total = board.count + board.decoys;
      const gap = total > 12 ? 64 : 72;
      for (let k = 0; k < total; k++) {
        let x, y;
        for (let tries = 0; tries < 60; tries++) {
          x = 6 + Math.random() * 88;
          y = 14 + Math.random() * 74;
          const px = (x / 100) * area.width, py = (y / 100) * area.height;
          if (spots.every(([sx, sy]) => Math.hypot(px - (sx / 100) * area.width, py - (sy / 100) * area.height) > gap)) break;
        }
        spots.push([x, y]);
      }
      const set = board;
      set.end = performance.now() + set.time * 1000;
      const started = performance.now();
      spots.forEach(([x, y], k) => {
        const decoy = k >= set.count;
        const el = document.createElement("button");
        el.type = "button";
        el.className = decoy ? "clicker-target is-decoy" : "clicker-target";
        el.setAttribute("aria-label", decoy ? "Decoy: don't break it" : "Break the target");
        el.style.left = `${x}%`;
        el.style.top = `${y}%`;
        el.style.setProperty("--life", `${set.time}s`);
        let broken = false;
        const hit = (event) => {
          if (event.type === "pointerdown") event.preventDefault();
          if (broken || board !== set) return;
          broken = true;
          if (decoy) {
            el.classList.add("is-hit");
            flash();
            return endBoard(false, 0, true);
          }
          set.left--;
          set.targets.splice(set.targets.indexOf(el), 1);
          const at = el.getBoundingClientRect();
          sparks(at.left + at.width / 2, at.top + at.height / 2, 10, "is-gold");
          el.classList.add("is-hit");
          el.addEventListener("animationend", () => el.remove());
          if (reduceMotion) el.remove();
          renderRank();
          if (!set.left) endBoard(true, performance.now() - started);
        };
        // pointerdown: a tap counts the moment it lands. click: keyboard.
        el.addEventListener("pointerdown", hit);
        el.addEventListener("click", hit);
        set.targets.push(el);
        overlay.append(el);
      });
      set.timers.push(setTimeout(() => board === set && endBoard(false), set.time * 1000));
      renderRank();
    }

    function endBoard(cleared, ms = 0, decoyHit = false) {
      const { left } = board;
      const before = medalRank(state.clears);
      clearBoard();
      if (cleared) {
        const amount = prize();
        const record = !state.best || ms < state.best;
        if (record) state.best = Math.round(ms);
        state.cheese += amount;
        state.total += amount;
        state.clears++;
        state.events.push(BOARD_BASE + 1, stamp(), amount);
        toast("Complete!", `Cleared in ${secs(ms)} s.${record ? " New record!" : ""} +${short(amount)} frames.`, "buff");
        replay($(".clicker-count"), "is-bump");
        const after = medalRank(state.clears);
        if (after > before) {
          banner("New medal", MEDALS[after].name, true);
          toast(`Medal: ${MEDALS[after].name}`, `Production ×${MULT.format(MEDALS[after].mult)}. ${boardText(MEDALS[after])}${MEDALS[after + 1] ? "" : " There's nothing above this."}`, "milestone");
          replay(hud.rank, "is-pop");
        }
      } else {
        state.fails++;
        state.events.push(BOARD_BASE, stamp(), 0);
        toast("Failure", decoyHit ? "You broke a decoy. Another board will come up soon." : `${left} ${left === 1 ? "target" : "targets"} left standing. Another board will come up soon.`);
      }
      save();
      render(true);
    }

    // Rank button: your medal, a board waiting to be played, or the board in progress.
    function renderRank() {
      const setLabel = (text) => hud.rank._label !== text && hud.rank.setAttribute("aria-label", (hud.rank._label = text));
      const mode = board ? board.phase : "rank";
      if (hud.rank.dataset.mode !== mode) {
        hud.rank.dataset.mode = mode;
        overlay.classList.toggle("is-board-up", mode === "invite");
      }
      const open = boardsOpen();
      setFlag(hud.rank, "hidden", !open);
      if (!open) return;
      const n = medalRank(state.clears);
      if (mode === "invite") {
        setText(hud.rankLabel, "Targets");
        setText(hud.rankName, "board's up");
        setFill(hud.rankBar, (board.until - Date.now()) / (BOARD.ACCEPT * 1000));
        setLabel("Break the Targets: a board is up. Open to play.");
      } else if (mode === "play") {
        const left = board.end ? Math.max(0, board.end - performance.now()) : board.time * 1000;
        setText(hud.rankLabel, "Targets");
        setText(hud.rankName, `${board.left} left · ${(left / 1000).toFixed(1)} s`);
        setFill(hud.rankBar, left / (board.time * 1000));
        setLabel(`${board.left} targets left.`);
      } else {
        setText(hud.rankLabel, "Medal");
        setText(hud.rankName, MEDALS[n].name);
        // Clears toward the next medal (full at the top one)
        const nextMedal = MEDALS[n + 1];
        setFill(hud.rankBar, nextMedal ? (state.clears - MEDALS[n].clears) / (nextMedal.clears - MEDALS[n].clears) : 1);
        setLabel(`Break the Targets medal: ${MEDALS[n].name}. Open the medals.`);
      }
    }

    $(".clicker-close").addEventListener("click", close);

    // Panels
    const showPanel = (title, html, focus = true) => {
      panelRefresh = null;
      boardPanel = false;
      $("#clicker-panel-title").textContent = title;
      $(".clicker-panel-body").innerHTML = html;
      panel.hidden = false;
      if (focus) panel.querySelector(".clicker-panel-body button:not(:disabled), textarea, .clicker-panel-close")?.focus({ preventScroll: true });
    };
    $(".clicker-panel-close").addEventListener("click", () => (panel.hidden = true));
    $(".clicker-panel-x").addEventListener("click", () => (panel.hidden = true));
    panel.addEventListener("click", (event) => {
      const act = boardPanel && event.target.closest("[data-act]")?.dataset.act;
      if (act === "play") playBoard();
      else if (act === "skip") clearBoard();
    });
    // The game's looping effects pause behind an open panel (clicker.css, "Paused").
    new MutationObserver(() => overlay?.classList.toggle("is-paused", !panel.hidden)).observe(panel, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
    panel.addEventListener("click", (event) => event.target === panel && (panel.hidden = true));

    const copyButtons = (getCode, filename, done) => {
      const status = panel.querySelector(".clicker-panel-status");
      panel.querySelector('[data-act="copy"]').addEventListener("click", async () => {
        save();
        try {
          await navigator.clipboard.writeText(await getCode());
          status.textContent = done;
        } catch {
          status.textContent = "Couldn't copy. Use Download instead.";
        }
      });
      panel.querySelector('[data-act="download"]').addEventListener("click", async () => {
        save();
        download(await getCode(), filename);
        status.textContent = "Downloaded.";
      });
    };

    let panelRefresh = null;
    const STAGE_LABEL = ["Starter", "Counterpick", "Counterpick", "Counterpick", "Counterpick"];
    function pickStage(id) {
      const wait = state.stageAt + STAGE_COOLDOWN * 1000 - Date.now();
      if (id === state.stage || wait > 0 || cps() < STAGE_UNLOCK) return;
      if (id === state.lastStage) {
        state.flags.dsr = true;
        return;
      }
      state.lastStage = state.stage;
      state.stage = id;
      state.stageAt = Date.now();
      state.events.push(STAGE_BASE + id, stamp(), 0);
      toast(`Stage: ${STAGES[id].name}`, STAGES[id].text, "tier");
      save();
      render(true);
      TOOLS.stages();
    }

    const TOOLS = {
      help: () => showPanel("What is this?", HELP),
      stages(refresh = false) {
        const wait = Math.max(0, state.stageAt + STAGE_COOLDOWN * 1000 - Date.now());
        const secs = Math.ceil(wait / 1000);
        const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
        showPanel(
          "Counterpick",
          `<p>Pick the stage that suits how you play. One at a time, with ${STAGE_COOLDOWN / 60} minutes between switches. Dave's Stupid Rule applies: you can't go straight back to the stage you just left.</p>
           ${wait > 0 ? `<p class="clicker-panel-status">Next switch in ${clock}.</p>` : ""}
           <ul class="clicker-stages">${STAGES.map((st) => {
             const current = st.id === state.stage;
             const dsr = st.id === state.lastStage;
             const label = current ? "Current stage" : dsr ? "Dave's Stupid Rule" : wait > 0 ? `Ready in ${clock}` : "Pick";
             return `<li class="${current ? "is-current" : ""}">
               <span class="clicker-stage-kind">${STAGE_LABEL[st.id]}</span>
               <strong>${escapeHtml(st.name)}</strong>
               <span>${escapeHtml(st.text)}</span>
               <button type="button" data-stage="${st.id}" ${current || wait > 0 ? "disabled" : ""}${dsr ? ' class="is-dsr"' : ""}>${label}</button>
             </li>`;
           }).join("")}</ul>`,
          !refresh
        );
        panel.querySelectorAll("[data-stage]").forEach((button) => button.addEventListener("click", () => pickStage(Number(button.dataset.stage))));
        // Keep the countdown live while open.
        panelRefresh = wait > 0 ? () => TOOLS.stages(true) : null;
      },
      ranking() {
        const best = state.best ? `${secs(state.best)} s` : "none yet";
        if (board?.phase === "invite") {
          showPanel(
            "Break the Targets",
            `<p>All ${board.count} targets go up at once. Break every one in ${MULT.format(board.time)} seconds to clear the board.${board.decoys ? ` Leave the ${board.decoys} grey decoys alone: break one and the board is over.` : ""}</p>
             <p>A clear pays ${short(prize())} frames and counts toward your next medal. A miss costs nothing. Your best time: ${best}.</p>
             <p class="clicker-panel-actions"><button type="button" data-act="play">Play</button><button type="button" data-act="skip">Not now</button></p>`
          );
          boardPanel = true; // after showPanel, which clears it
          return;
        }
        if (board?.phase === "play") return;
        const n = medalRank(state.clears);
        showPanel(
          "Break the Targets",
          `<p>A board comes up every ${BOARD.MIN / 60} to ${BOARD.MAX / 60} minutes of play. Clears earn medals, and each medal multiplies your production. Better medals mean less time on the clock, then more targets, then decoys.</p>
           <p>Boards cleared: ${fmt(state.clears)} of ${fmt(state.clears + state.fails)} · Best time: ${best}</p>
           <ul class="clicker-ranks">${MEDALS.map((m, i) => `<li class="${i === n ? "is-current" : i < n ? "is-got" : ""}"><strong>${escapeHtml(m.name)}<small>${m.targets} targets${m.decoys ? `, ${m.decoys} decoys` : ""}</small></strong><span>${m.clears} ${m.clears === 1 ? "clear" : "clears"}</span><span>×${MULT.format(m.mult)}</span></li>`).join("")}</ul>`
        );
      },
      badge() {
        showPanel(
          "Hall of Frame",
          `<p><strong>${fmt(BADGE_CPS)} frames per second.</strong> You did it. That earns you a special badge in the Brawlback launcher.</p>
           <p>To claim it, copy or download your claim code and send it to the mods on our Discord. It includes your save's timeline, and the mods check that it all adds up. They'll give the badge to the launcher username you played as${state.name ? ` (<strong>${escapeHtml(state.name)}</strong>)` : ""}.</p>
           <p class="clicker-panel-actions"><button type="button" data-act="copy">Copy claim code</button><button type="button" data-act="download">Download</button></p>
           <p class="clicker-panel-status" aria-live="polite"></p>
           <p>You can come back to this any time with <strong>Claim your badge</strong> under the shine.</p>`
        );
        copyButtons(claimCode, `brawlback-clicker-claim-${state.name || "claim"}.txt`, "Copied. Paste it to the mods (Discord turns it into a file, that's fine).");
      },
      trophies() {
        const got = TROPHIES.filter((t) => state.trophies[t.id]).length;
        showPanel(
          `Trophies · ${got} of ${TROPHIES.length}`,
          `<ul class="clicker-trophies">${TROPHIES.map((t) => {
            const when = state.trophies[t.id];
            return `<li class="${when ? "is-got" : ""}"><strong>${when ? escapeHtml(t.name) : "???"}</strong><span>${escapeHtml(t.desc)}</span></li>`;
          }).join("")}</ul>`
        );
      },
      stats() {
        const hours = state.played / 3600;
        const rows = [
          ["Frames right now", fmt(state.cheese)],
          ["Frames made in total", fmt(state.total)],
          ["FPS (base)", rate(cps())],
          ["Upgrades owned", fmt(counts().reduce((a, b) => a + b, 0))],
          ["Hand clicks", fmt(state.clicks)],
          ["Small shines caught", `${fmt(state.caught)} of ${fmt(state.caught + state.missed)}`],
          ["Time played", hours < 1 ? `${Math.floor(state.played / 60)} min` : `${hours.toFixed(1)} hours`],
          ["Days played", fmt(state.days)],
          ["Tech owned", `${liveTechOwned()} of ${LIVE_TECH.length}`],
          ["Stage", stage().name],
          ...(boardsOpen() ? [["Boards cleared", `${fmt(state.clears)} of ${fmt(state.clears + state.fails)}`], ["Best time", state.best ? `${(state.best / 1000).toFixed(2)} s` : "none yet"], ["Medal", MEDALS[medalRank(state.clears)].name]] : []),
          ["Playing since", state.startedAt ? new Date(state.startedAt).toLocaleDateString() : "today"],
        ];
        showPanel("Stats", `<dl class="clicker-stats">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join("")}</dl>`);
      },
      save() {
        showPanel(
          "Save",
          `<p>Your save lives in this browser only and saves itself every few seconds. Clearing your browser data, using a private window or switching devices starts you over.</p>
           <p>Back it up now and then with <strong>Export</strong>, and use <strong>Import</strong> to restore it or move it to another browser.</p>
           <p class="clicker-panel-actions"><button type="button" data-go="export">Export save</button><button type="button" data-go="import">Import save</button></p>`
        );
        panel.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => TOOLS[button.dataset.go]()));
      },
      async export() {
        save();
        // The event log stays out of exported codes (it's only history, and would bloat them)
        const code = await pack({ ...state, savedAt: undefined, feed: undefined }, "BBSAVE");
        showPanel(
          "Export save",
          `<p>This code is your whole save. Keep it somewhere safe. Paste it into <strong>Import save</strong> to restore it here or move it to another browser.</p>
           <textarea readonly spellcheck="false"></textarea>
           <p class="clicker-panel-actions"><button type="button" data-act="copy">Copy</button><button type="button" data-act="download">Download</button></p>
           <p class="clicker-panel-status" aria-live="polite"></p>`
        );
        panel.querySelector("textarea").value = code;
        copyButtons(() => code, `brawlback-clicker-save-${state.name || "save"}.txt`, "Copied.");
      },
      // Shift + [: start over. "Keep" is first so it gets focus.
      reset() {
        showPanel(
          "Delete your save?",
          `<p>This deletes <strong>${state.name ? `${escapeHtml(state.name)}'s` : "your"} save</strong> in this browser for good, ${big(state.cheese)} frames and all, and starts the game over. It can't be undone.</p>
           <p>Want to keep a copy? Export a backup first, and you can import it again later.</p>
           <p class="clicker-panel-actions"><button type="button" data-act="keep">Keep my save</button><button type="button" data-go="export">Export a backup</button><button type="button" class="is-danger" data-act="wipe">Delete my save</button></p>`
        );
        panel.querySelector('[data-act="keep"]').addEventListener("click", () => (panel.hidden = true));
        panel.querySelector('[data-go="export"]').addEventListener("click", () => TOOLS.export());
        panel.querySelector('[data-act="wipe"]').addEventListener("click", wipeSave);
      },
      import() {
        showPanel(
          "Import save",
          `<p>Paste a save code from <strong>Export save</strong>, or pick the file. This <strong>replaces</strong> the save in this browser.</p>
           <textarea spellcheck="false" placeholder="BBSAVE1.…"></textarea>
           <input type="file" accept=".txt,text/plain" />
           <p class="clicker-panel-actions"><button type="button" data-act="load">Replace my save</button></p>
           <p class="clicker-panel-status" aria-live="polite"></p>`
        );
        const box = panel.querySelector("textarea");
        const status = panel.querySelector(".clicker-panel-status");
        panel.querySelector('input[type="file"]').addEventListener("change", async (event) => {
          if (event.target.files[0]) box.value = (await event.target.files[0].text()).trim();
        });
        panel.querySelector('[data-act="load"]').addEventListener("click", async () => {
          try {
            const loaded = checkSave(await unpack(box.value, "BBSAVE"));
            const feedBefore = state.feed; // codes don't carry the log; keep this browser's
            state = { ...fresh(), ...migrateNames(loaded), savedAt: Date.now(), feed: feedBefore };
            logEvent("Save imported", "", "tier");
            ratesChanged();
            clearStaleBadge();
            save();
            if (state.name) {
              overlay.classList.remove("needs-name");
              overlay.querySelector(".clicker-name")?.remove();
              start();
            }
            tier = -1;
            techDrawn = false; // don't announce a new save's tech
            render(true);
            status.textContent = `Loaded ${state.name ? `${state.name}'s` : "the"} save: ${big(state.cheese)} frames.`;
          } catch (error) {
            status.textContent = `That didn't work: ${error.message}`;
          }
        });
      },
    };
    overlay.querySelectorAll("[data-tool]").forEach((button) => button.addEventListener("click", () => TOOLS[button.dataset.tool]()));
    askReset = () => TOOLS.reset();

    addEventListener("keydown", onKey);

    let last = performance.now();
    let sinceSave = 0;
    let rainDue = 0;
    let ringDue = 0;

    // One animation loop draws rain (behind) and sparks (in front) on two canvases,
    // and stops when idle.
    const DPR = Math.min(devicePixelRatio || 1, 1.5);
    let box = overlay.getBoundingClientRect();
    const shineAt = { x: 0, y: 0, r: 110 };
    const colors = { fx: "#4fe3b8", gold: "#f2c94c", sky: "#a9d3ef", ink: "#e8f0ee" };
    const probe = document.createElement("span");
    probe.className = "clicker-probe";
    overlay.append(probe);
    // Canvas needs plain colors, so read the effect color from a hidden element.
    function refreshColors() {
      const style = getComputedStyle(probe);
      colors.fx = style.color;
      colors.gold = style.backgroundColor;
      colors.sky = style.outlineColor;
      colors.ink = style.borderTopColor;
      colors.font = style.fontFamily;
      drawFrameSprites();
      drawLatticeSoon();
      drawRays();
    }
    // Redraw in the new colors when the theme changes (Shift + B, in site.js). The probe is
    // display: none, so it skips the theme cross-fade and already has the new colors.
    new MutationObserver(() => overlay && refreshColors()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    // Falling frame tiles. Pre-rendered per color change and stamped.
    const FRAME_LABELS = ["F1", "F4", "F7", "F12", "F23", "+3", "+8", "-4", "-12"];
    const frameSprites = [];
    function drawFrameSprites() {
      FRAME_LABELS.forEach((label, i) => {
        const sprite = frameSprites[i] || (frameSprites[i] = document.createElement("canvas"));
        sprite.width = sprite.height = 64;
        const c = sprite.getContext("2d");
        c.beginPath();
        c.roundRect(4, 4, 56, 56, 10);
        c.globalAlpha = 0.16;
        c.fillStyle = colors.fx;
        c.fill();
        c.globalAlpha = 1;
        c.lineWidth = 4;
        c.strokeStyle = colors.fx;
        c.stroke();
        c.fillStyle = colors.fx;
        c.font = `600 ${label.length > 2 ? 22 : 26}px ${colors.font || "monospace"}`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(label, 32, 34);
      });
    }

    // Light rays behind the shine. Drawn once per color or size change, then rotated by CSS.
    const raysCanvas = $(".clicker-rays canvas");
    function drawRays() {
      const holder = raysCanvas.parentElement;
      const w = holder.offsetWidth;
      const h = holder.offsetHeight;
      if (!w || !h) return;
      raysCanvas.width = Math.round(w * DPR);
      raysCanvas.height = Math.round(h * DPR);
      const ctx = raysCanvas.getContext("2d");
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const cx = w / 2;
      const cy = h / 2;
      const reach = Math.hypot(cx, cy);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = colors.fx;
      ctx.beginPath();
      for (let start = 0; start < 360; start += 22) {
        // clockwise from the top, like conic-gradient
        const a = ((start - 90) * Math.PI) / 180;
        const b = ((Math.min(start + 5, 360) - 90) * Math.PI) / 180;
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, reach, a, b);
        ctx.closePath();
      }
      ctx.fill();
      ctx.globalAlpha = 1;
      const fade = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
      fade.addColorStop(0.15, "#000");
      fade.addColorStop(0.68, "transparent");
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
    }

    // scale: canvas px per CSS px. 1× is enough for the soft rain.
    function makeLayer(canvas, scale) {
      return { canvas, scale, ctx: canvas.getContext("2d"), items: [], add(p) { this.items.push(p); kick(); } };
    }
    const rainLayer = makeLayer($(".clicker-rain"), 1);
    const ringLayer = makeLayer($(".clicker-rings"), DPR);
    const fxLayer = makeLayer($(".clicker-sparks"), DPR);
    const layers = [rainLayer, ringLayer, fxLayer];
    const latticeCanvas = $(".clicker-lattice-glow");
    function sizeCanvases() {
      for (const [canvas, scale] of [[rainLayer.canvas, 1], [ringLayer.canvas, DPR], [fxLayer.canvas, DPR], [latticeCanvas, DPR]]) {
        canvas.width = Math.round(box.width * scale);
        canvas.height = Math.round(box.height * scale);
      }
      latticeLines = null;
      fullLattice = null;
      drawLatticeSoon();
    }

    // Hex lattice around the shine. Redrawn only when the tier, color, size or position changes.
    let latticeLines = null;
    let fullLattice = null; // full-strength copy for the tier-up wave
    let latticeDue = 0;
    function latticePath() {
      if (latticeLines) return latticeLines;
      const W = 27.713;
      const H = 48;
      const path = new Path2D();
      for (let j = 0; j * H < box.height + H; j++) {
        for (let i = 0; i * W < box.width + W; i++) {
          const x = i * W;
          const y = j * H;
          path.moveTo(x + 13.856, y);
          path.lineTo(x + W, y + 8);
          path.lineTo(x + W, y + 24);
          path.lineTo(x + 13.856, y + 32);
          path.lineTo(x, y + 24);
          path.lineTo(x, y + 8);
          path.closePath();
          path.moveTo(x + 13.856, y + 32);
          path.lineTo(x + 13.856, y + H);
        }
      }
      return (latticeLines = path);
    }
    function strokeLattice(ctx, color, scale = DPR) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.stroke(latticePath());
    }
    function drawLatticeSoon() {
      if (!latticeDue) latticeDue = requestAnimationFrame(drawLattice);
    }
    function drawLattice() {
      latticeDue = 0;
      if (!overlay) return;
      const ctx = latticeCanvas.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, latticeCanvas.width, latticeCanvas.height);
      const boosted = overlay.classList.contains("is-boosted");
      strokeLattice(ctx, boosted ? colors.gold : colors.fx);
      const reach = ((24 + lookCurve(Math.max(tier, 0)) * 6) / 100) * Math.max(innerWidth, innerHeight);
      const fade = ctx.createRadialGradient(shineAt.x, shineAt.y, 0, shineAt.x, shineAt.y, reach);
      fade.addColorStop(0, "#000");
      fade.addColorStop(0.45, "rgb(0 0 0 / 0.35)");
      fade.addColorStop(1, "transparent");
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, box.width, box.height);
      ctx.globalCompositeOperation = "source-over";
      fullLattice = null;
    }
    function waveLattice() {
      if (fullLattice) return fullLattice;
      fullLattice = document.createElement("canvas");
      fullLattice.width = rainLayer.canvas.width;
      fullLattice.height = rainLayer.canvas.height;
      strokeLattice(fullLattice.getContext("2d"), colors.fx, 1);
      return fullLattice;
    }
    sizeCanvases();

    const HEX = new Path2D("M0 -1L0.866 -0.5L0.866 0.5L0 1L-0.866 0.5L-0.866 -0.5Z");

    let raf = 0;
    let lastFrame = 0;
    function kick() {
      if (raf || reduceMotion) return;
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function frame(t) {
      // Frame timestamps can be slightly before the loop started.
      const dt = Math.min(Math.max((t - lastFrame) / 1000, 0), 0.05);
      lastFrame = t;
      let alive = 0;
      for (const layer of layers) {
        const { ctx, items } = layer;
        // Skip clearing an already empty canvas.
        if (!items.length && !layer.drawn) continue;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        let keep = 0;
        for (const p of items) {
          p.age += dt;
          if (p.age >= p.life) continue;
          draw(ctx, p, layer.scale);
          items[keep++] = p;
        }
        items.length = keep;
        layer.drawn = keep > 0;
        alive += keep;
      }
      raf = alive ? requestAnimationFrame(frame) : 0;
    }
    const easeOut = (k) => 1 - (1 - k) ** 3;
    function draw(ctx, p, DPR) {
      const k = p.age / p.life;
      if (p.kind === "wave") {
        const r = (1 - (1 - k) ** 2.2) * Math.max(box.width, box.height) * 1.3;
        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.beginPath();
        ctx.arc(shineAt.x, shineAt.y, r, 0, Math.PI * 2);
        ctx.arc(shineAt.x, shineAt.y, Math.max(r - 120, 0), 0, Math.PI * 2, true);
        ctx.clip();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - 0.7 * k;
        ctx.drawImage(p.image, 0, 0);
        ctx.restore();
      } else if (p.kind === "frame") {
        const sprite = frameSprites[p.sprite];
        if (!sprite) return;
        const y = -p.size + (box.height + p.size * 2) * k;
        const turn = p.spin * k;
        const cos = Math.cos(turn) * DPR;
        const sin = Math.sin(turn) * DPR;
        ctx.globalAlpha = 0.55;
        ctx.setTransform(cos, sin, -sin, cos, p.x * DPR, y * DPR);
        ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.kind === "ring") {
        // Far rings (from Halfway to the Hall) run on until they're past every corner of the
        // screen, fading only a little on the way
        const corner = Math.hypot(Math.max(shineAt.x, box.width - shineAt.x), Math.max(shineAt.y, box.height - shineAt.y));
        const size = p.far ? corner / (0.866 * shineAt.r) + 0.2 : p.size;
        const e = p.far ? 1 - (1 - k) ** 2 : easeOut(k);
        const scale = shineAt.r * (0.8 + (size - 0.8) * e) * DPR;
        ctx.globalAlpha = p.far ? 0.9 * (1 - 0.6 * k) : 0.9 * (1 - k);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 / (scale / DPR);
        ctx.setTransform(scale, 0, 0, scale, shineAt.x * DPR, shineAt.y * DPR);
        ctx.stroke(HEX);
      } else if (p.kind === "spark") {
        const e = easeOut(k);
        const scale = p.size * (1 - 0.7 * e);
        const turn = e * Math.PI;
        const cos = Math.cos(turn) * scale * DPR;
        const sin = Math.sin(turn) * scale * DPR;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = p.color;
        ctx.setTransform(cos, sin, -sin, cos, (p.x + p.dx * e) * DPR, (p.y + p.dy * e) * DPR);
        ctx.fill(HEX);
      } else {
        const e = easeOut(k);
        ctx.globalAlpha = 1 - e;
        ctx.setTransform(DPR, 0, 0, DPR, p.x * DPR, (p.y - 56 * e) * DPR);
        ctx.fillStyle = p.color;
        ctx.font = `600 ${p.big ? 20 : 14}px ${colors.font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.text, 0, 0);
      }
    }

    function dropFrame() {
      if (rainLayer.items.length > 120) return;
      const life = 2.5 + Math.random() * 2.5;
      rainLayer.add({
        kind: "frame",
        sprite: Math.floor(Math.random() * FRAME_LABELS.length),
        x: Math.random() * box.width,
        size: 22 + Math.random() * 14,
        spin: (Math.random() - 0.5) * 2 * Math.PI,
        age: 0,
        life,
      });
    }

    // Tier up effects
    function tierUp(n) {
      replay($(".clicker-tier"), "is-new");
      replay($(".clicker-count"), "is-bump");
      banner(n === FINAL ? "Badge unlocked" : "Tier up", TIERS[n].name, true);
      logEvent(n === FINAL ? "Badge unlocked" : `Tier up: ${TIERS[n].name}`, `${short(TIERS[n].at)} FPS`, "tier");
      if (reduceMotion) return;
      replay(shineButton, "is-tear");
      flash();
      rainLayer.add({ kind: "wave", image: waveLattice(), age: 0, life: 1.6 });
      for (let i = 0; i < 3; i++) setTimeout(() => overlay && ring(2.6 + n * 0.18 + i * 0.6), i * 140);
      sparks(box.left + shineAt.x, box.top + shineAt.y, 18 + n * 2, n >= 9 ? "is-gold" : "", 1.8);
      for (let i = 0; i < 6 * n; i++) dropFrame();
    }

    const fxBox = $(".clicker-fx");
    // tear: the site's glitch on the name, for big moments (tier ups, medals, the badge)
    function banner(kicker, name, tear = false) {
      fxBox.querySelector(".clicker-banner")?.remove();
      const el = document.createElement("div");
      el.className = `clicker-banner${tear ? " is-tear" : ""}`;
      el.innerHTML = `<small></small><strong></strong>`;
      el.querySelector("small").textContent = kicker;
      el.querySelector("strong").textContent = name;
      el.addEventListener("animationend", (event) => event.target === el && el.remove());
      fxBox.append(el);
    }

    function flash(kind = "") {
      if (reduceMotion) return;
      const el = document.createElement("span");
      el.className = `clicker-flash ${kind}`;
      el.addEventListener("animationend", () => el.remove());
      fxBox.append(el);
    }

    function sparks(x, y, count, kind = "", reach = 1) {
      if (reduceMotion) return;
      count = Math.min(count, 120 - fxLayer.items.length);
      const color = kind === "is-gold" ? colors.gold : kind === "is-sky" ? colors.sky : kind === "is-red" ? "#e2463f" : colors.fx;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = (40 + Math.random() * 70) * reach;
        fxLayer.add({
          kind: "spark",
          x: x - box.left,
          y: y - box.top,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          size: 2 + Math.random() * 3,
          color,
          age: 0,
          life: 0.45 + Math.random() * 0.35,
        });
      }
    }

    function ring(size = 2.2, far = false) {
      if (reduceMotion) return;
      ringLayer.add({ kind: "ring", size, far, color: colors.fx, age: 0, life: far ? 2.8 : 0.9 });
    }

    // Shine position, measured only on layout changes.
    function placeShine() {
      if (!overlay) return;
      box = overlay.getBoundingClientRect();
      const room = $(".clicker-techanchor").getBoundingClientRect().top - $(".clicker-bar").getBoundingClientRect().bottom;
      overlay.style.setProperty("--tech-room", `${Math.max(Math.round(room), 0)}px`);
      const at = shineButton.getBoundingClientRect();
      const x = Math.round(at.left + at.width / 2 - box.left);
      const y = Math.round(at.top + at.height / 2 - box.top);
      shineAt.r = at.height / 2;
      if (x === shineAt.x && y === shineAt.y) return;
      shineAt.x = x;
      shineAt.y = y;
      drawLatticeSoon();
      overlay.style.setProperty("--sx", `${x}px`);
      overlay.style.setProperty("--sy", `${y}px`);
    }
    function onResize() {
      placeShine();
      sizeCanvases();
      drawRays();
    }
    addEventListener("resize", onResize);
    new ResizeObserver(() => requestAnimationFrame(placeShine)).observe($(".clicker-main"));

    // Apply a tier's fx as CSS variables and classes.
    const ORBIT = [0, 0, 0, 0, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10];
    // Gold blended into the effect color by tier, %: builds to 100M, then fades out as the
    // rainbow takes over. By tier, not look level, since it turns around at the late tiers.
    const GOLD = [0, 0, 0, 0, 0, 0, 0, 0, 0, 15, 35, 60, 82, 100, 40, 18, 7, 0];
    function applyFx(n) {
      const fx = TIERS[n].fx;
      const st = overlay.style;
      const lv = look(n);
      const at = (list) => list[Math.floor(lv)] + (list[Math.ceil(lv)] - list[Math.floor(lv)]) * (lv % 1);
      const lc = lookCurve(n);
      st.setProperty("--fx-lattice", (0.1 + lc * 0.035).toFixed(3));
      st.setProperty("--fx-reach", `${24 + lc * 6}vmax`);
      st.setProperty("--fx-gold", `${GOLD[n] ?? 0}%`);
      const g = (GOLD[n] ?? 0) / 100;
      st.setProperty("--fx-cream", `${Math.round(4 * g * (1 - g) * 45)}%`);
      const orbit = $(".clicker-orbit");
      const dots = Math.round(at(ORBIT));
      if (orbit.childElementCount !== dots) {
        orbit.replaceChildren(
          ...Array.from({ length: dots }, (_, i) => {
            const dot = document.createElement("span");
            dot.style.setProperty("--angle", `${(360 / dots) * i}deg`);
            dot.style.setProperty("--orbit-delay", `${(-i * 0.37).toFixed(2)}s`);
            return dot;
          })
        );
      }
      // Late tiers' glow is eased off past 13% so the tint doesn't wash out the UI
      const glow = fx.glow <= 13 ? fx.glow : 13 + (fx.glow - 13) * 0.6;
      st.setProperty("--clicker-glow", `${glow}%`);
      st.setProperty("--fx-shadow", `${fx.shadow}px`);
      // Capped so the glow behind the shine doesn't wash out the text over it
      st.setProperty("--fx-shadow-mix", `${Math.min(22 + glow * 1.05, 55)}%`);
      st.setProperty("--fx-pulse", fx.pulse || 1);
      st.setProperty("--fx-beat", `${fx.beat || 1}s`);
      st.setProperty("--fx-spin", `${fx.spin || 1}s`);
      st.setProperty("--fx-rays", `${fx.rays || 1}s`);
      st.setProperty("--fx-shake", `${fx.shake || 0}px`);
      st.setProperty("--fx-rainbow", `${fx.rainbow || 1}s`);
      for (const key of ["pulse", "spin", "rays", "vignette", "shake", "hue", "rainbow", "hot", "final"]) {
        overlay.classList.toggle(`fx-${key}`, Boolean(fx[key]));
      }
      for (let k = 1; k <= 4; k++) overlay.classList.toggle(`rb-${k}`, (fx.spread || 0) >= k);
      refreshColors();
      setTimeout(() => overlay && refreshColors(), 1700); // after the gold fade
    }

    timer = setInterval(() => {
      const now = performance.now();
      // Cap each step so a sleeping laptop doesn't count as play.
      const dt = Math.min((now - last) / 1000, 65);
      last = now;
      const playing = !overlay.classList.contains("needs-name");
      const fx = TIERS[tier]?.fx;
      if (!reduceMotion && !document.hidden && panel.hidden && fx?.rings && (ringDue += dt) >= fx.rings * (fx.final ? 1.65 : (fx.spread || 0) >= 2 ? 3.3 : 1)) {
        ringDue = 0;
        ring(2.2, (fx.spread || 0) >= 2);
      }
      const earned = cps() * prodMult() * dt;
      state.cheese += earned;
      state.total += earned;
      if (playing) state.played += dt;
      // The small shine timer only runs while visible with no panel open.
      if (playing && !mini && board?.phase !== "play" && panel.hidden && document.visibilityState === "visible" && (state.nextShine -= dt * shineRate(has(), stage())) <= 0) {
        state.nextShine = SHINE.MIN + Math.random() * (SHINE.MAX - SHINE.MIN);
        spawnShine();
      }
      // Boards: same rules as the small shine's timer, once boards unlock, one at a time.
      if (playing && !board && panel.hidden && document.visibilityState === "visible" && boardsOpen()) {
        if (!state.flags.boardsIntro) {
          state.flags.boardsIntro = true;
          toast("New: Break the Targets", "Every so often a board comes up next to your stage. Clear it to earn medals.", "tier");
        }
        if ((state.nextBoard -= dt * boardRate(has())) <= 0) {
          state.nextBoard = BOARD.MIN + Math.random() * (BOARD.MAX - BOARD.MIN);
          offerBoard();
        }
      }
      if ((sinceSave += dt) > 5) {
        sinceSave = 0;
        save();
      }
      // Hidden tab: keep earning, skip drawing.
      if (document.hidden) return;
      if (!reduceMotion && panel.hidden && TIERS[tier]?.rain) {
        rainDue += TIERS[tier].rain * dt;
        rainDue = Math.min(rainDue, 20);
        for (; rainDue >= 1; rainDue--) dropFrame();
      }
      render();
    }, 100);
    if (state.name) start();
    render(true);

    // Glide the hexagon from the page into the game button.
    const svg = $(".clicker-shine > svg:not(.clicker-boosts)");
    placeShine();
    glide(svg, hexPath.getBoundingClientRect(), svg.getBoundingClientRect());
    if (!state.name) form.querySelector("input").focus({ preventScroll: true });
  }

  function glide(el, from, to) {
    if (reduceMotion) return Promise.resolve();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const s = from.width / to.width;
    const frames = [{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: "none" }];
    return el.animate(frames, { duration: 700, easing: "cubic-bezier(.16,1,.3,1)" }).finished;
  }

  // Claim code: the save's timeline, for the checker to replay.
  function claimCode() {
    return pack({ v: VERSION, n: state.name, s: state.startedAt, m: state.millionAt, c: state.clicks, l: state.log, e: state.events }, "BBCLAIM");
  }

  // Format: "<PREFIX>1.…" (gzipped JSON, base64url) or "<PREFIX>0.…" (uncompressed).
  async function pack(data, prefix) {
    const json = JSON.stringify(data);
    if (!("CompressionStream" in window)) return `${prefix}0.` + btoa(unescape(encodeURIComponent(json)));
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return `${prefix}1.` + btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function unpack(code, prefix) {
    const [head, body] = code.trim().split(".");
    if (!body || !head.startsWith(prefix)) throw new Error("that isn't a save code.");
    if (head === `${prefix}0`) return JSON.parse(decodeURIComponent(escape(atob(body))));
    const bytes = Uint8Array.from(atob(body.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text());
  }

  // Only keep fields that look like a real save.
  function checkSave(d) {
    const names = new Set(UPGRADES.map((u) => u.name));
    const num = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
    if (!d || typeof d !== "object") throw new Error("the code is damaged.");
    if (d.v !== VERSION) throw new Error("that save is from an older test version of the game.");
    if (!num(d.cheese) || typeof d.owned !== "object" || !d.owned) throw new Error("the code is damaged.");
    d.owned = renamed(d.owned);
    for (const [name, n] of Object.entries(d.owned)) {
      if (!names.has(name) || !Number.isInteger(n) || n < 0) throw new Error("the code is damaged.");
    }
    const obj = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : {});
    return {
      name: typeof d.name === "string" ? d.name.slice(0, 32) : "",
      cheese: d.cheese,
      owned: d.owned,
      names: num(d.names) ? d.names : 0, // before the name swap without it (see migrateNames)
      startedAt: num(d.startedAt) ? d.startedAt : null,
      clicks: num(d.clicks) ? d.clicks : 0,
      log: Array.isArray(d.log) && d.log.every(num) ? d.log : [],
      events: Array.isArray(d.events) && d.events.every(num) ? d.events : [],
      millionAt: num(d.millionAt) ? d.millionAt : null,
      buffs: obj(d.buffs),
      nextShine: num(d.nextShine) ? d.nextShine : SHINE.FIRST,
      lastWelcome: num(d.lastWelcome) ? d.lastWelcome : 0,
      total: num(d.total) ? d.total : d.cheese,
      played: num(d.played) ? d.played : 0,
      caught: num(d.caught) ? d.caught : 0,
      missed: num(d.missed) ? d.missed : 0,
      days: num(d.days) ? d.days : 0,
      lastDay: typeof d.lastDay === "string" ? d.lastDay : "",
      flags: obj(d.flags),
      trophies: obj(d.trophies),
      buyAmount: [0, 1, 10].includes(d.buyAmount) ? d.buyAmount : 1,
      shopSeen: Number.isInteger(d.shopSeen) && d.shopSeen >= -1 && d.shopSeen < UPGRADES.length ? d.shopSeen : -1,
      tech: Array.isArray(d.tech) ? [...new Set(d.tech.filter((id) => Number.isInteger(id) && TECH[id]))] : [],
      stage: Number.isInteger(d.stage) && STAGES[d.stage] ? d.stage : 0,
      lastStage: Number.isInteger(d.lastStage) && STAGES[d.lastStage] ? d.lastStage : -1,
      stageAt: num(d.stageAt) ? d.stageAt : 0,
      clears: Number.isInteger(d.clears) && d.clears >= 0 ? d.clears : 0,
      fails: Number.isInteger(d.fails) && d.fails >= 0 ? d.fails : 0,
      best: num(d.best) ? d.best : 0,
      nextBoard: num(d.nextBoard) ? d.nextBoard : BOARD.FIRST,
      badgeSeen: Boolean(d.badgeSeen),
      debug: Boolean(d.debug),
    };
  }

  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  function download(text, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const HELP = `
    <p><strong>Brawlback Clicker</strong> is a little game hidden within the shine in our logo on the homepage. You found it. Click the shine 5 times to enter it.</p>
    <h3>How to play</h3>
    <ul>
      <li>Click the big shine to make frames.</li>
      <li>Spend frames in the <strong>Shop</strong> on upgrades that make frames for you every second. Use ×1, ×10 or Max to choose how many to buy.</li>
      <li>Make as many frames per second (FPS) as you can. The more you make, the more intense the shine gets, and each new tier shows how far you've come.</li>
      <li>The game only earns while it's open. Close it, or the tab, and everything pauses until you're back.</li>
    </ul>
    <h3>Mechanics</h3>
    <ul>
      <li>Each click is worth 1 frame plus 10% of your frames per second. Clicks past 10 a second don't count.</li>
      <li>Each copy of an upgrade costs 15% more than the last. Owning ${MILESTONES.join(", ").replace(/, (?=\d+$)/, " and ")} of an upgrade doubles its output each time.</li>
      <li>Every few minutes a <strong>small shine</strong> shows up somewhere for ${SHINE.LIFE} seconds. Catch it for a random bonus: ${BUFFS.filter((b) => b.weight).map((b) => b.name).join(", ")}.</li>
      <li><strong>Tech</strong> are upgrades you unlock as you go: one-time upgrades give you permanent buffs.</li>
      <li>Once you reach tier 2, you unlock <strong>stage counterpicks</strong>. Each one bends the rules, with pros and cons for each. You can switch every ${STAGE_COOLDOWN / 60} minutes. Dave's stupid rule applies.</li>
      <li>At ${short(BOARD.UNLOCK)} FPS, <strong>Break the Targets</strong> boards start coming up. Break every target before time runs out to win frames and earn <strong>medals</strong>, which multiply your production. Better medals mean less time on the clock, more targets, and eventually decoys you mustn't break.</li>
      <li>At ${short(SMASH_BALL.UNLOCK)} FPS, some small shines turn into a <strong>Smash Ball</strong>. It won't sit still and takes ${SMASH_BALL.HITS} hits to break, but breaking it gives ${SMASH.text.replace("You broke the Smash Ball. ", "")}</li>
      <li>Come back after a day away and you get <strong>Welcome back</strong>: ${WELCOME.text}</li>
    </ul>
    <h3>Save</h3>
    <ul>
      <li>Your save lives in this browser only and saves itself every few seconds. Clearing your browser data, using a private window or switching devices starts you over.</li>
      <li>Use <strong>Save</strong> at the top to export a backup now and then, or import one.</li>
      <li>To start over, press <strong>Shift + [</strong> while the game is open. You'll be asked to confirm first. This deletes your save in this browser for good, so export a backup if you ever want it back.</li>
    </ul>`;

  // Keys held for the tier-jump test combo (see onKey). Released keys leave the set; a lost
  // window drops them all, since their keyup never arrives.
  const CHEAT_KEYS = ["U", "I", "O", "P"];
  const cheatHeld = new Set();
  addEventListener("keyup", (event) => cheatHeld.delete(event.key.toUpperCase()));
  addEventListener("blur", () => cheatHeld.clear());

  function onKey(event) {
    const openPanel = overlay?.querySelector(".clicker-panel:not([hidden])");
    if (event.key === "Escape") {
      if (openPanel) openPanel.hidden = true;
      else close();
      return;
    }
    if (/^(INPUT|TEXTAREA)$/.test(event.target.tagName)) return;
    // Testing: Shift + U, I, O and P held together jump to the next tier and unlock the whole
    // shop. Fires once per press, on the key that completes the set.
    const key = event.key.toUpperCase();
    if (CHEAT_KEYS.includes(key)) {
      const fresh = !cheatHeld.has(key);
      cheatHeld.add(key);
      if (fresh && event.shiftKey && CHEAT_KEYS.every((k) => cheatHeld.has(k))) {
        jumpToTier((tierFor(cps()) + 1) % TIERS.length);
      }
    }
    if (event.shiftKey && event.code === "BracketLeft" && askReset) {
      event.preventDefault();
      askReset();
    }
  }

  // Closing saves and reloads the page.
  function close() {
    if (!overlay) return;
    clearInterval(timer);
    save();
    overlay = null;
    location.reload();
  }

  addEventListener("pagehide", () => overlay && save());
})();
