// Clicker data, shared by clicker.js and tools/clicker-check.html.
// Claim codes refer to entries by position or id. Only ever append upgrades, tech, buffs
// and stages; never reorder, remove, reprice or change them, or old claim codes will break.
window.BRAWLBACK_CLICKER = (() => {
  const UPGRADES = [
    ["Dedede", "Down-throws the shine, regrabs it, down-throws it again. One click per regrab.", 0.5, 25],
    ["Diddy's Bananas", "Every banana thrown lands on the shine. Nobody knows how.", 3, 400],
    ["Snake's Up-Tilt", "Clicks the shine from across the stage. Somehow counts.", 10, 2000],
    ["Ice Climbers Desync", "Two climbers clicking the shine at two different times. Twice the clicks, half the coordination.", 25, 6500],
    ["Lucas Players", "Mash the shine with zair until their hands give out. They won't stop.", 40, 12000],
    ["Wolf Shine", "Shines the shine. Every shine is a click. Shine. Shine. Shine.", 60, 20000],
    ["Marth Tipper", "Only clicks the shine with the very tip of the sword. Every click is worth it.", 100, 40000],
    ["Ganon Ledge Stomp", "Stomps the shine every time it tries to get back up. You saw it coming. It clicked anyway.", 150, 70000],
    ["Lucario's Aura", "Clicks the shine harder the worse it's doing. It's always doing badly.", 250, 130000],
    ["Mewtwo Main", "Clicks the shine without any fundamentals whatsoever. It works anyway.", 500, 300000],
    ["Planking Meta Knight", "Clicks the shine from the ledge, then runs out the clock. Every click is a timeout win.", 1000, 800000],
    ["Meta Knight Ban Discussion", "Every reply in the thread is a click on the shine. Ongoing since 2008.", 2500, 3000000],
    ["The Patch Notes Discourse", "Someone types “P+ was better in the old version.” The shine gets clicked.", 4000, 6000000],
    ["Local Scene", "A whole weekly takes turns clicking the shine for you between sets.", 6500, 10000000],
    ["The Brawl Revival", "Rollback brought the whole scene back online. Every region, every player, every set, all clicking the shine at once.", 10000, 20000000],
    // Late game (added with the 100M badge). Priced so they only pay off from about 18M FPS.
    ["Grand Finals Crowd", "Ten thousand people on their feet, chanting at the shine. It hears them. It clicks.", 25000, 15e9],
    ["Online Ranked Grind", "Queue, play, queue again. The ladder never ends, and neither do the clicks.", 120000, 90e9],
    ["The Subspace Army", "Every Primid, every R.O.B., every Roturret, marching on the shine at once.", 600000, 600e9],
    ["The Brawl Sequel Rumor", "Every year someone swears it's real. Every year the whole internet clicks the shine about it.", 3000000, 4e12],
  ].map(([name, desc, cps, base]) => ({ name, desc, cps, base }));

  // Tech: one-time upgrades. unlock: own [upgrade, count] or reach a base FPS.
  // Effects: building (×2 that upgrade), prod, click, shineRate, shineLife, buffTime.
  const own = (i) => ({ own: [i, 10] });
  const TECH = [
    ["Infinite chaingrab", "Dedede chaingrabs the shine from one side of the stage to the other.", { building: 0 }, own(0)],
    ["Banana lock", "The shine slips on a banana. Then another. Then another.", { building: 1 }, own(1)],
    ["Nade camping", "Snake sits behind a wall of grenades and up-tilts anything that gets close.", { building: 2 }, own(2)],
    ["Desync handoffs", "Two climbers, two inputs, one very long grab.", { building: 3 }, own(3)],
    ["Zair walls", "A wall of zair the shine can't get through. Or out of.", { building: 4 }, own(4)],
    ["Shine spike", "It was always going to be this one.", { building: 5 }, own(5)],
    ["Dancing Blade mixups", "Nobody knows which hit comes next, including Marth.", { building: 6 }, own(6)],
    ["Ganoncide", "Takes the shine down with him. Somehow they both come back.", { building: 7 }, own(7)],
    ["Aura at 150%", "Down three stocks to one. Exactly where Lucario wants to be.", { building: 8 }, own(8)],
    ["Teleport cancel", "Mewtwo is on the other side of the stage now. Still clicking.", { building: 9 }, own(9)],
    ["Ledge grab limit loophole", "The limit is 35. Meta Knight is on 34. Meta Knight is always on 34.", { building: 10 }, own(10)],
    ["The ban vote", "Results inconclusive. Recount scheduled. Thread reopened.", { building: 11 }, own(11)],
    ["Leaked changelog", "Nobody knows where it came from. Everyone has a take.", { building: 12 }, own(12)],
    ["Bracket runs on time", "Unprecedented. Historians are baffled.", { building: 13 }, own(13)],
    ["Zero frame delay", "Your inputs arrive before you make them.", { building: 14 }, own(14)],
    ["Wired controller", "Wireless? At a tournament? Clicks get +5% of your FPS.", { click: 0.05 }, { rate: 2 }],
    ["Hard reads", "You saw it coming. Small shines stay 5 seconds longer.", { shineLife: 5 }, { rate: 20 }],
    ["Stage control", "Hold center and everything comes to you. Small shines come 25% more often.", { shineRate: 0.25 }, { rate: 200 }],
    ["Watching VODs", "Your own, ideally. +10% production.", { prod: 0.1 }, { rate: 200 }],
    ["Input buffer", "Brawl's buffer, finally on your side. Clicks get another +5% of your FPS.", { click: 0.05 }, { rate: 2000 }],
    ["Labbing", "Three hours in training mode for one combo. +10% production.", { prod: 0.1 }, { rate: 15000 }],
    ["Perfect shield", "Brawl's best defensive option, now for buffs. Buffs last 30% longer.", { buffTime: 0.3 }, { rate: 50000 }],
    ["Matchup charts", "Every matchup is 50-50 if you believe hard enough. +15% production.", { prod: 0.15 }, { rate: 150000 }],
    ["Top 8 at a major", "You're on the stream now. +15% production.", { prod: 0.15 }, { rate: 1500000 }],
    ["Frame data memorized", "Every move, every character, both versions of the game. +20% production.", { prod: 0.2 }, { rate: 5000000 }],
    ["Invitational invite", "Flights paid, no pools, just the best. +15% production.", { prod: 0.15 }, { rate: 15000000 }],
    // Late game (added with the 100M badge)
    ["Hype train", "The crowd pops so loud the stream audio clips. Worth it.", { building: 15 }, own(15)],
    ["Placement matches", "Ten games to decide your fate. You won all ten.", { building: 16 }, own(16)],
    ["The Great Maze", "Every door, every save point, every army, all at once.", { building: 17 }, own(17)],
    ["Insider info", "A guy who knows a guy says it's real. The clicks are real, at least.", { building: 18 }, own(18)],
    ["Sponsored", "A jersey with your tag on it. +20% production.", { prod: 0.2 }, { rate: 40000000 }],
  ];
  const TECH_PRICES = { "Wired controller": 300, "Hard reads": 2000, "Stage control": 25000, "Watching VODs": 60000, "Input buffer": 1.5e6, "Labbing": 8e6, "Perfect shield": 6e7, "Matchup charts": 5e8, "Top 8 at a major": 2.5e10, "Frame data memorized": 1.2e12, "Invitational invite": 3.5e12, "Sponsored": 5e13 };

  const GROWTH = 1.15; // +15% per copy
  const MILESTONES = [25, 50, 100]; // each milestone doubles that upgrade's output
  const boost = (n) => 2 ** MILESTONES.filter((m) => n >= m).length;

  // Small shines. The timer only runs while the game is open. FIRST is a new save's first wait.
  const SHINE = { LIFE: 10, FIRST: 60, MIN: 150, MAX: 360 };

  // Buffs by id. prod/click: extra multipliers (3× = +2). dump: instant frames,
  // min(bank × frames, secs × production) + 25. Production buffs stack.
  const BUFFS = [
    { id: 0, name: "Final Smash", text: "3× production for 60 seconds.", weight: 40, prod: 2, secs: 60 },
    { id: 1, name: "Frame Dump", text: "Free frames.", weight: 35, dump: true, bank: 0.1, secs: 300 },
    { id: 2, name: "Frame Perfect", text: "Clicks are worth 10× for 15 seconds.", weight: 15, click: 9, secs: 15 },
    { id: 3, name: "Tripped", text: "You tripped and landed on 90 seconds' worth of frames.", weight: 10, dump: true, bank: Infinity, secs: 90 },
    { id: 4, name: "Welcome back", text: "2× production for 10 minutes.", weight: 0, prod: 1, secs: 600, every: 20 * 3600 },
  ];
  const WELCOME = BUFFS[4];

  const tech = TECH.map(([name, desc, effect, unlock], id) => ({
    id,
    name,
    desc,
    ...effect,
    unlock,
    cost: effect.building !== undefined ? UPGRADES[effect.building].base * 60 : TECH_PRICES[name],
  }));
  const TECH_BASE = 100;
  // has: owned tech, true/false by id.
  const sum = (has, key) => tech.reduce((total, t) => total + (has[t.id] && t[key] ? t[key] : 0), 0);

  // Stages (one at a time). Each field is a multiplier.
  const STAGES = [
    { id: 0, name: "Battlefield", text: "The starter everyone agrees on. No changes.", prod: 1, click: 1, shineRate: 1, life: 1, buffTime: 1 },
    { id: 1, name: "Final Destination", text: "No platforms, no excuses. Clicks are worth 2×, production is 25% lower.", prod: 0.75, click: 2, shineRate: 1, life: 1, buffTime: 1 },
    { id: 2, name: "Smashville", text: "The balloon drifts by on its own. Production is 15% higher, clicks are worth half.", prod: 1.15, click: 0.5, shineRate: 1, life: 1, buffTime: 1 },
    { id: 3, name: "Yoshi's Island", text: "Eyes open. Small shines come 2× as often but stay 40% shorter.", prod: 1, click: 1, shineRate: 2, life: 0.6, buffTime: 1 },
    { id: 4, name: "Pokémon Stadium 2", text: "The stage keeps transforming, and your buffs keep going. Buffs last 50% longer, production is 10% lower.", prod: 0.9, click: 1, shineRate: 1, life: 1, buffTime: 1.5 },
  ];
  const STAGE_BASE = 100;

  return {
    UPGRADES,
    TECH: tech,
    TECH_BASE,
    STAGES,
    STAGE_BASE,
    STAGE_COOLDOWN: 480, // 8 minutes
    STAGE_UNLOCK: 20, // base FPS needed for stage select
    GROWTH,
    MILESTONES,
    SHINE,
    BUFFS,
    WELCOME,
    BADGE_CPS: 100000000, // base FPS, without buffs or stages (was 26M before the late-game update)
    MAX_CLICKS_PER_SEC: 10, // extra clicks are ignored
    CLICK_SHARE: 0.1, // 1 frame + 10% of base FPS per click
    // Simulated hours to reach BADGE_CPS: ~585 idle, ~390 casual, ~260 heavy play.
    // (26M took ~135 idle before the late-game update.)
    BADGE_OPEN_HOURS: 585,
    boost,
    cost: (u, owned) => Math.ceil(u.base * GROWTH ** owned),
    // Base FPS from owned counts and tech. Excludes stages and buffs.
    rateOf: (counts, has = []) =>
      UPGRADES.reduce((total, u, i) => {
        const n = counts[i] || 0;
        const doubled = tech.some((t) => t.building === i && has[t.id]);
        return total + u.cps * n * boost(n) * (doubled ? 2 : 1);
      }, 0) *
      (1 + sum(has, "prod")),
    clickShare: (has) => 0.1 + sum(has, "click"),
    shineRate: (has, stage) => (1 + sum(has, "shineRate")) * stage.shineRate,
    shineLife: (has, stage) => (SHINE.LIFE + sum(has, "shineLife")) * stage.life,
    buffTime: (has, stage) => (1 + sum(has, "buffTime")) * stage.buffTime,
    unlocked: (t, counts, rate) => (t.unlock.own ? (counts[t.unlock.own[0]] || 0) >= t.unlock.own[1] : rate >= t.unlock.rate),
    dumpAmount: (buff, cheese, rate) => Math.min(cheese * buff.bank, rate * buff.secs) + 25,
  };
})();
