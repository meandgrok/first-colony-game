/* First Colony · game.js (elle.fco)
   Mars farm + TerraFab chip fab. Plain JS on a canvas, no build step. No lookbehind regex. */
(function () {
  "use strict";
  var A = window.FCArt;
  var ADVISOR = "Grok"; // player-facing name; one edit changes it everywhere. Internal ids stay grok.
  var SAVE_VER = 2;
  // Three colony slots. Letter codes, never numbers. Edit labels here; a player can also name a slot.
  // Slot A is the original firstColony.v1 key, so an existing save loads exactly as it is.
  var SLOTS = [
    { id: "A", key: "firstColony.v1",   label: "Slot A" },
    { id: "B", key: "firstColony.v1.B", label: "Slot B" },
    { id: "C", key: "firstColony.v1.C", label: "Slot C" }
  ];
  var SLOT_CUR_KEY = "firstColony.slot";
  var SLOT_NAMES_KEY = "firstColony.slotNames";
  var slotId = "A";
  var Q = (function () { var o = {}; (location.search || "").replace(/^\?/, "").split("&").forEach(function (kv) { if (!kv) return; var p = kv.split("="); o[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ""); }); return o; })();
  var SPEED = Math.max(1, Math.min(50, +Q.speed || 1)); // test-only time multiplier

  // ---------- data ----------
  var CROPS = {
    potato: { name: "Space Potato", long: "space_potato", grow: 25000, food: 3, yield: 3, cost: 2, lvl: 1, xp: 3, blurb: "Fast and filling." },
    algae: { name: "Algae Bloom", long: "algae_bloom", grow: 20000, food: 2, yield: 2, cost: 3, lvl: 1, xp: 3, o2: 12, blurb: "Breathes out O₂ when picked." },
    tomato: { name: "Crater Tomato", long: "crater_tomato", grow: 40000, food: 5, yield: 2, cost: 4, lvl: 2, xp: 5, blurb: "Juicy. Earth loves them." },
    pumpkin: { name: "Glow Pumpkin", long: "glow_pumpkin", grow: 70000, food: 10, yield: 1, cost: 8, lvl: 3, xp: 9, blurb: "Slow, huge, glows at night." }
  };
  var CROP_ORDER = ["potato", "algae", "tomato", "pumpkin"];
  var WITHER_AFTER = 90000;
  var WAFER = { si: 2, etch: 20000, chips: 5 };
  var LEVELS = [0, 40, 110, 220, 380, 600, 900, 1300, 1800];
  var GRID = 8;
  var CREW = {
    juno: { name: "Juno Park", short: "Juno", role: "Botanist", fav: "pumpkin", likes: "humming to the domes", quirk: "names every potato",
      fed: ["Mmm. I named that one Gerald.", "Tastes like dirt and victory.", "Okay, I can feel my toes again."],
      fav_line: ["GLOW PUMPKIN. You remembered!", "This is the best day on Mars."],
      idle: ["The domes like it when I hum.", "That potato is called Doreen.", "Did the soil just sigh?"],
      hungry: ["Boss, my stomach is filing a complaint.", "I'm eyeing the seed packets..."] },
    priya: { name: "Priya Vance", short: "Priya", role: "Chip-fab tech", fav: "tomato", likes: "clean wafers", quirk: "talks to the etch laser",
      fed: ["Fuel in. Lucy and I are ready.", "Thanks, boss. Back to the wafers.", "Good food, good chips."],
      fav_line: ["Crater tomatoes! The laser's jealous.", "Okay, now I'll etch you a masterpiece."],
      idle: ["Easy, Lucy. Easy on the blue wafer.", "Gold wafers are my love language.", "Who touched my tweezers?"],
      hungry: ["My hands shake. Bad for etching.", "Can't etch on an empty tank."] },
    otis: { name: "Otis Ruiz", short: "Otis", role: "Engineer", fav: "algae", likes: "humming machines", quirk: "polishes the solar panels",
      fed: ["Calories logged. Thank you.", "O₂ is up, morale is up.", "Nice. I'll check the scrubbers."],
      fav_line: ["Algae! It makes air AND lunch.", "My favorite green goo. Thank you."],
      idle: ["The scrubbers are singing today.", "Polished panel three. It sparkles.", "Air quality: delicious."],
      hungry: ["Low fuel. Low patience.", "I'd trade a wrench for a snack."] },
    bo: { name: "Bo Achebe", short: "Bo", role: "Rover pilot", fav: "potato", likes: "loud engines", quirk: "kicks the tires for luck",
      fed: ["Rover-grade breakfast. Nice.", "That'll keep me driving.", "Thanks! Back to the dunes."],
      fav_line: ["Potatoes! The most reliable vegetable.", "Space potato, my old friend."],
      idle: ["Kicked the tires. All six. Lucky.", "Rover's purring like a dust cat.", "Who parked on my wrench?"],
      hungry: ["Running on fumes over here.", "Even the rover eats better than me."] }
  };
  var CREW_IDS = ["juno", "priya", "otis", "bo"];
  var BUILD = {
    habitat: { name: "Base Habitat", key: "fc_building_habitat_small", icon: "fc_ui_icon_habitat", w: 2, h: 2, cost: 0, screen: "farm", blurb: "Home for 2 colonists." },
    solar: { name: "Solar Array", key: "fc_building_solar_array", icon: "fc_ui_icon_power", w: 2, h: 2, cost: 35, firstFree: true, screen: "farm", max: 4, blurb: "+12 power. A fourth array helps when dust storms hit." },
    plot: { name: "Farm Plot", key: "fc_plot_farm", icon: "fc_ui_tool_farm", w: 1, h: 1, cost: 8, firstFree: true, screen: "farm", max: 12, blurb: "Plow a plot for crops." },
    wafer: { name: "Wafer Pad", key: "fc_wafer_empty", icon: "fc_ui_tool_wafer", w: 2, h: 2, cost: 18, firstFree: true, screen: "fab", max: 6, blurb: "Holds one wafer to etch.", spot: [2, 1] },
    upgrade: { name: "Habitat Upgrade", key: "fc_building_habitat_large", icon: "fc_ui_icon_habitat", cost: 140, screen: "farm", blurb: "Room for 4. Hire Otis and Bo: two more workers fly in." },
    // the Launch Pad is the one starting piece: the player places it first in a NEW colony (S.setup)
    pad: { name: "Launch Pad", key: "fc_rocket_pad_empty", w: 2, h: 2, screen: "farm", setup: true, spot: [6, 0] },
    // TerraFab machines are bought with coins, one at a time, as each one unlocks (see unlockWhy)
    litho: { name: "Lithography Rig", key: "fc_machine_litho_h2o", icon: "fc_machine_litho_h2o", w: 2, h: 2, cost: 35, screen: "fab", max: 1, blurb: "Rinses wafers with recycled H₂O.", spot: [6, 4] },
    etch: { name: "Etch Laser", key: "fc_machine_etch_laser", icon: "fc_ui_tool_etch", w: 2, h: 2, cost: 50, screen: "fab", max: 1, blurb: "Etches a loaded wafer into chips.", spot: [0, 6] },
    rover: { name: "Rover Bay", key: "fc_rover_idle", icon: "fc_ui_tool_rover", w: 2, h: 2, cost: 40, screen: "fab", max: 1, blurb: "Digs silicon for more wafers.", spot: [3, 6] },
    conveyor: { name: "Conveyor", key: "fc_machine_conveyor_straight", icon: "fc_machine_conveyor_straight", w: 2, h: 2, cost: 25, screen: "fab", max: 1, blurb: "Carries finished chips to the launch pad.", spot: [6, 2] }
  };
  var SETUP_ORDER = ["pad"];
  var FAB_KINDS = ["litho", "wafer", "etch", "rover", "conveyor"];
  var SETUP_ID = { pad: "pad", litho: "litho", etch: "etch", rover: "rover", conveyor: "cv1" };
  var MOVE_NAME = { pad: "Launch Pad", habitat: "Base Habitat", solar: "Solar Array", plot: "Farm Plot", wafer: "Wafer Pad", etch: "Etch Laser", litho: "Lithography Rig", rover: "Rover Bay", conveyor: "Conveyor" };
  var ORDERS = [
    { id: "first", title: "Earth's first chips", flavor: "Ground Control here. Earth needs <b>5 TerraFab chips</b> and <b>2 Space Potatoes</b> for the school robotics fair. Can you deliver?", need: { chips: 5, potato: 2 }, reward: { coins: 90, xp: 35, rare: "fert" }, lvl: 1 },
    { id: "lab", title: "Lab bench restock", flavor: "Research labs in Nairobi are out of chips. <b>10 chips</b> would save the semester.", need: { chips: 10 }, reward: { coins: 80, xp: 35 }, lvl: 1 },
    { id: "salad", title: "Salad Week", flavor: "The orbital station is doing Salad Week. They want <b>3 Crater Tomatoes</b> and <b>5 chips</b> for the blender bots.", need: { tomato: 3, chips: 5 }, reward: { coins: 95, xp: 40 }, lvl: 2 },
    { id: "air", title: "Air research", flavor: "Scientists want to taste Martian air. Send <b>3 Algae Bloom</b> and <b>5 chips</b>.", need: { algae: 3, chips: 5 }, reward: { coins: 85, xp: 35, rare: "fert" }, lvl: 1 },
    { id: "festival", title: "Harvest Festival", flavor: "Earth needs <b>2 Glow Pumpkins</b> and <b>10 chips</b> for the Harvest Festival lanterns!", need: { pumpkin: 2, chips: 10 }, reward: { coins: 150, xp: 60, rare: "fert" }, lvl: 3 },
    { id: "chipdrive", title: "Chip drive", flavor: "Big one, boss. <b>20 chips</b> for the new weather satellites.", need: { chips: 20 }, reward: { coins: 160, xp: 70 }, lvl: 3 },
    { id: "combo", title: "Station resupply", flavor: "Orbital kitchen is running on fumes. Send <b>8 chips</b>, <b>2 Space Potatoes</b> and <b>2 Algae Bloom</b>.", need: { chips: 8, potato: 2, algae: 2 }, reward: { coins: 150, xp: 60 }, lvl: 3 },
    { id: "feast", title: "Embassy dinner", flavor: "There's a dinner on the lunar embassy. They want <b>4 Crater Tomatoes</b>, <b>1 Glow Pumpkin</b> and <b>8 chips</b>.", need: { tomato: 4, pumpkin: 1, chips: 8 }, reward: { coins: 200, xp: 80, rare: "fert" }, lvl: 4 },
    { id: "bulk", title: "Bulk chip run", flavor: "Weather satellites again, and a breath of Martian air. <b>28 chips</b> and <b>4 Algae Bloom</b>.", need: { chips: 28, algae: 4 }, reward: { coins: 240, xp: 90 }, lvl: 5 }
  ];
  // food-only orders: they pay the coins that buy the TerraFab machines, so they come first (until the Etch Laser and a wafer pad exist)
  var FOOD_ORDERS = [
    { id: "farmfirst", title: "Earth's first lunch order", flavor: "Ground Control here. Earth is hungry for Mars-grown food: <b>4 Space Potatoes</b> for a school lunch program. Ship them on the rocket and we'll pay in coins.", need: { potato: 4 }, reward: { coins: 75, xp: 30, rare: "fert" }, lvl: 1 },
    { id: "lunch", title: "Orbital station lunch", flavor: "The orbital station crew is tired of freeze-dried meals. Send <b>3 Space Potatoes</b> and <b>2 Algae Bloom</b>.", need: { potato: 3, algae: 2 }, reward: { coins: 65, xp: 30 }, lvl: 1 },
    { id: "greens", title: "Greens for the lab", flavor: "Research labs want fresh greens. <b>4 Algae Bloom</b>, please!", need: { algae: 4 }, reward: { coins: 60, xp: 25, rare: "fert" }, lvl: 1 }
  ];
  var ORDER_TIME = 300000;
  var ITEM = {
    chips: { name: "TerraFab chips", icon: "fc_ui_icon_chips" },
    potato: { name: "Space Potato", icon: "fc_ui_icon_space_potato" },
    algae: { name: "Algae Bloom", icon: "fc_ui_icon_algae_bloom" },
    tomato: { name: "Crater Tomato", icon: "fc_ui_icon_crater_tomato" },
    pumpkin: { name: "Glow Pumpkin", icon: "fc_ui_icon_glow_pumpkin" }
  };

  // ---------- state ----------
  var S = null;
  // the classic pre-placed layout: only the title-screen backdrop uses it now
  function classicLayout(d) {
    d.farm = [{ id: "pad", type: "pad", c: 6, r: 0, w: 2, h: 2, fixed: true }];
    d.fab = [
      { id: "pad2", type: "pad", c: 6, r: 0, w: 2, h: 2, fixed: true },
      { id: "litho", type: "litho", c: 6, r: 4, w: 2, h: 2, fixed: true },
      { id: "etch", type: "etch", c: 0, r: 6, w: 2, h: 2, fixed: true },
      { id: "rover", type: "rover", c: 3, r: 6, w: 2, h: 2, fixed: true },
      { id: "cv1", type: "conveyor", c: 6, r: 2, w: 2, h: 2, fixed: true, dir: "r" }
    ];
    d.setup = [];
    return d;
  }
  function fresh(diff) {
    return {
      v: SAVE_VER, diff: diff || "colony", t: 0, savedAt: Date.now(), started: true, failed: false,
      coins: 30, si: 20, chips: 0, o2: 80, xp: 0, level: 1, cap: 0, habitatLevel: 0,
      pantry: { potato: 0, algae: 0, tomato: 0, pumpkin: 0 }, rare: { fert: 0 }, fertOn: false,
      seed: "potato", built: {}, tut: 0, tutShown: -1, grace: true, flow: 2, chipOrders: 0, foodOrders: 0,
      crew: CREW_IDS.map(function (id, i) { return { id: id, here: i < 2, full: 45, morale: 60, lastLine: 0, arrived: i < 2 ? 0 : -1 }; }),
      farm: [], fab: [], setup: SETUP_ORDER.slice(), // new colony: the player places the starting pieces first

      rocket: { state: "landing", t: 0 }, rover: { state: "home", t: 0 },
      order: null, nextOrderAt: -1, orderIx: 0,
      stats: { harvested: 0, fed: 0, etched: 0, collected: 0, launched: 0, planted: 0, chipShips: 0 },
      warnAt: {}, nid: 1, screen: "farm", event: null, nextStormAt: -1
    };
  }
  function slotDef(id) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].id === id) return SLOTS[i]; return SLOTS[0]; }
  function knownSlot(id) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].id === id) return true; return false; }
  function readSlotRaw(id) { try { return localStorage.getItem(slotDef(id).key); } catch (e) { return null; } }
  function writeSlotRaw(id, raw) {
    try { if (raw == null) localStorage.removeItem(slotDef(id).key); else localStorage.setItem(slotDef(id).key, raw); } catch (e) {}
  }
  function rememberedSlot() {
    try { var id = localStorage.getItem(SLOT_CUR_KEY); if (knownSlot(id)) return id; } catch (e) {}
    return "A";
  }
  function rememberSlot(id) { if (!knownSlot(id)) id = "A"; slotId = id; try { localStorage.setItem(SLOT_CUR_KEY, id); } catch (e) {} }
  function slotNames() { try { return JSON.parse(localStorage.getItem(SLOT_NAMES_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function slotName(id) { var n = slotNames()[id]; return (n && String(n).replace(/^\s+|\s+$/g, "")) || slotDef(id).label; }
  function setSlotName(id, name) {
    var o = slotNames();
    name = String(name || "").replace(/^\s+|\s+$/g, "").slice(0, 20);
    if (name) o[id] = name; else delete o[id];
    try { localStorage.setItem(SLOT_NAMES_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function loadSlot(id) { try { return migrate(JSON.parse(readSlotRaw(id) || "null")); } catch (e) {} return null; }
  function save() {
    if (!S || !S.started) return;
    S.savedAt = Date.now();
    writeSlotRaw(slotId, JSON.stringify(S)); // only the active slot; never a neighbour
  }
  function wipeSlot(id) { writeSlotRaw(id, null); }
  function migrate(s) {
    if (!s || !s.started) return null;
    var v = +s.v || 1;
    if (v > SAVE_VER) return null;
    if (v < 2) {
      s.v = 2;
      if (!s.event) s.event = null;
      if (s.nextStormAt == null) s.nextStormAt = -1;
    }
    if (!s.warnAt) s.warnAt = {};
    if (!s.stats) s.stats = { harvested: 0, fed: 0, etched: 0, collected: 0, launched: 0, planted: 0 };
    if (!s.pantry) s.pantry = { potato: 0, algae: 0, tomato: 0, pumpkin: 0 };
    if (!s.rare) s.rare = { fert: 0 };
    if (!Array.isArray(s.setup)) s.setup = []; // saves from before guided setup already have their pieces placed
    // v-flow 2 (farm-first unlocks): additive. Pieces already placed stay and count as unlocked (unlocks are read from the layout).
    if (s.stats.chipShips == null) s.stats.chipShips = +s.stats.launched || 0; // every order before this was a chip order
    if (s.chipOrders == null) s.chipOrders = +s.orderIx || 0;
    if (s.foodOrders == null) s.foodOrders = 0;
    if (s.flow !== 2) {
      s.flow = 2; s.tut = 0; s.tutShown = -1; // the new goal chain re-reads the colony and skips what is already done
      s.setup = s.setup.filter(function (k) { return k === "pad"; }); // machines that were still waiting to be placed are now bought in the Build menu
    }
    s.v = SAVE_VER;
    return s;
  }
  function load() { return loadSlot(slotId); }
  if (Q.reset === "all") {
    SLOTS.forEach(function (sl) { writeSlotRaw(sl.id, null); });
    try { localStorage.removeItem(SLOT_CUR_KEY); localStorage.removeItem(SLOT_NAMES_KEY); } catch (e) {}
  } else if (Q.reset === "1") { wipeSlot(rememberedSlot()); }
  slotId = rememberedSlot();

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function objs(screen) { return S[screen || S.screen]; }
  function count(type, screen) { return objs(screen).filter(function (o) { return o.type === type; }).length; }
  function find(type, screen) { return objs(screen).filter(function (o) { return o.type === type; })[0] || null; }
  // ---------- TerraFab unlocks ----------
  // Read straight from the layout, so any save that already has a machine placed counts it as unlocked.
  function fabHas(k) { return count(k, "fab") > 0; }
  function fabOpen() { return S.stats.launched > 0 || S.fab.some(function (o) { return o.type !== "pad"; }); }
  function chipsOk() { return fabHas("etch") && fabHas("wafer"); }
  function unlockWhy(kind) {
    if (kind === "litho") return fabOpen() ? null : "Unlocks after your first shipment to Earth.";
    if (kind === "wafer") return fabHas("litho") ? null : "Needs the Lithography Rig first.";
    if (kind === "etch") return !fabHas("litho") ? "Needs the Lithography Rig first." : !fabHas("wafer") ? "Build a Wafer Pad first." : null;
    if (kind === "rover") return !fabHas("etch") ? "Needs the Etch Laser first." : S.stats.collected < 1 ? "Unlocks after your first chips." : null;
    if (kind === "conveyor") return fabHas("rover") ? null : "Needs the Rover Bay first.";
    if (kind === "upgrade") return S.stats.chipShips > 0 ? null : "Unlocks after your first chip shipment.";
    return null;
  }
  function cozy() { return S.diff === "cozy"; }
  function easy() { return cozy() || (S && S.grace); }
  function lvlMul() { return 1 + 0.16 * Math.max(0, (S.level || 1) - 1); } // L1=1, L6=1.8
  function growTime(k) { var g = CROPS[k].grow; return easy() ? g : Math.round(g * (1.2 * lvlMul())); }
  function etchTime() { return easy() ? WAFER.etch : Math.round(WAFER.etch * (1.3 * lvlMul())); }
  function witherAfter() { return easy() ? 1e12 : Math.max(28000, 60000 - 5000 * Math.max(0, (S.level || 1) - 1)); }
  function hungerRate() { return easy() ? 0.4 : 0.55 + 0.04 * Math.max(0, (S.level || 1) - 1); }
  function isStorm() { return !!(S && S.event && S.event.type === "storm" && S.t < S.event.until); }
  function crewHere() { return S.crew.filter(function (c) { return c.here; }); }
  function foodTotal() { var f = 0; for (var k in S.pantry) f += S.pantry[k] * CROPS[k].food; return f; }
  function fmtT(ms) { ms = Math.max(0, ms); var s = Math.ceil(ms / 1000); var m = Math.floor(s / 60); s = s % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function cropKey(p) {
    if (p.withered) {
      var wk = "fc_crop_" + CROPS[p.crop].long + "_withered";
      return A.get(wk) ? wk : "fc_crop_withered";
    }
    var c = CROPS[p.crop]; var k = (S.t - p.planted) / p.grow;
    return "fc_crop_" + c.long + "_" + (k >= 1 ? 3 : k >= 0.4 ? 2 : 1);
  }
  // Crop art (the 128x64 recut) is placed 1:1: the soil patch IS the engine cell and the plant rises from its top point.
  // The sprite's own anchor (manifest) is the soil's bottom vertex, so it goes on the cell's bottom vertex with no scale or lift.
  function plotReady(p) { return p.crop && !p.withered && S.t - p.planted >= p.grow; }
  function icon(key) { return '<i data-ic="' + key + '" style="background-image:url(' + A.url(key) + ')"></i>'; }
  function paintIcons(root) { (root || document).querySelectorAll("i[data-ic]").forEach(function (el) { if (!el.style.backgroundImage) el.style.backgroundImage = "url(" + A.url(el.getAttribute("data-ic")) + ")"; }); }

  // power & crew work
  function power() {
    var storm = isStorm(), hard = !easy();
    var sup = count("solar", "farm") * 12 * (storm ? 0.2 : 1), dem = 0;
    if (S.habitatLevel) dem += S.habitatLevel === 2 ? (hard ? 7 : 5) : (hard ? 4 : 3);
    S.farm.forEach(function (o) { if (o.type === "plot" && o.crop && !o.withered) dem += hard ? 2 : 1; });
    S.fab.forEach(function (o) { if (o.type === "wafer" && o.state === "blue") dem += hard ? 3 : 2; });
    if (S.built.wafer) dem += hard ? 3 : 2; // litho runs once the fab is live
    if (hard && S.habitatLevel) dem += crewHere().length;
    if (S.grace && dem && !count("solar", "farm")) return { sup: 0, dem: dem, ratio: 1, pct: 100 }; // landing battery carries the first domes until the first Solar Array
    return { sup: Math.round(sup * 10) / 10, dem: dem, ratio: dem ? Math.min(1, sup / dem) : (sup ? 1 : 0), pct: dem ? Math.round(Math.min(1, sup / dem) * 100) : (sup ? 100 : 0) };
  }
  function crewFactor() {
    var f = 0; crewHere().forEach(function (c) { if (c.full > 5) f += 0.55 + c.morale / 220; });
    return Math.min(2.2, f);
  }

  // ---------- gains ----------
  var pops = [];
  function pop(text, wx, wy, color) { pops.push({ text: text, x: wx, y: wy, color: color || "#ffe08a", t0: perfNow(), screen: S.screen }); }
  function bump(id) { var el = $(id); if (!el) return; el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
  function gainXP(n, wx, wy) {
    S.xp += n; if (wx != null) pop("+" + n + " XP", wx, wy - 40, "#ffd25e");
    while (S.level < LEVELS.length && S.xp >= LEVELS[S.level]) {
      S.level++; S.coins += 20; bump("r-xp");
      var unlock = CROP_ORDER.filter(function (k) { return CROPS[k].lvl === S.level; }).map(function (k) { return CROPS[k].name; });
      grok("happy", "Level " + S.level + "!", "Colony's growing up, boss. Here's <b>20 coins</b> from the Mars Fund." + (unlock.length ? " New seeds unlocked: <b>" + unlock.join(", ") + "</b>." : ""), { quick: true });
    }
  }
  function gainCoins(n, wx, wy) { S.coins += n; bump("r-coins"); if (wx != null) pop("+" + n + " coins", wx, wy - 70, "#ffc54a"); }

  // ---------- world geometry ----------
  var TW = 128, TH = 64;
  function tileTop(c, r) { return { x: (c - r) * TW / 2, y: (c + r) * TH / 2 }; }
  // bottom vertex of footprint = bottom vertex of the front tile (c+w-1, r+h-1)
  function anchorOf(o) { var c = o.c + o.w - 1, r = o.r + o.h - 1; return { x: (c - r) * TW / 2, y: (c + r) * TH / 2 + TH }; }
  function occupied(screen, c, r, ignore) {
    var list = objs(screen);
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (o === ignore) continue; if (c >= o.c && c < o.c + o.w && r >= o.r && r < o.r + o.h) return o; }
    return null;
  }
  function fits(screen, c, r, w, h, ignore) {
    if (c < 0 || r < 0 || c + w > GRID || r + h > GRID) return false;
    for (var i = 0; i < w; i++) for (var j = 0; j < h; j++) if (occupied(screen, c + i, r + j, ignore)) return false;
    return true;
  }

  // ---------- canvas / camera ----------
  var cv = $("world"), ctx = cv.getContext("2d");
  var cam = { s: 1, x: 0, y: 0, dpr: 1, W: 0, H: 0 };
  var groundPat = null;
  function viewSize() {
    return { W: cv.clientWidth || window.innerWidth, H: cv.clientHeight || window.innerHeight };
  }
  function ptr(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  // The fit view (z = 1) is what every screen got before. A touch user can pinch past it and drag around;
  // everything draws and hit-tests through cam, so taps stay exact at any zoom.
  var view = { z: 1, px: 0, py: 0 }, fit = { s: 1, x: 0, y: 0, cx: 0, cy: 0, areaW: 0, areaH: 0, zmax: 2, top: 64, bot: 104 };
  function isPhone() { return !!(window.matchMedia && window.matchMedia("(max-height: 520px), (max-width: 600px)").matches); }
  function snapDev(s) { return Math.max(0.25, Math.round(s * cam.dpr * 4) / 4) / cam.dpr; } // keep sprite pixels whole
  function applyView(snap) {
    var z = Math.max(1, Math.min(fit.zmax, view.z));
    if (snap) z = Math.max(1, Math.min(fit.zmax, snapDev(fit.s * z) / fit.s));
    view.z = z;
    cam.s = fit.s * z;
    // the grid always keeps a good part of itself on screen
    var gw = GRID * TW / 2 * cam.s, gt = -150 * cam.s, gb = (GRID * TH + 20) * cam.s;
    var x = fit.cx + (fit.x - fit.cx) * z + view.px, y = fit.cy + (fit.y - fit.cy) * z + view.py;
    if (z <= 1.001) { view.px = 0; view.py = 0; x = fit.x; y = fit.y; }
    else {
      var nx = Math.max(60 - gw, Math.min(cam.W - 60 + gw, x)), ny = Math.max(fit.top + 60 - gb, Math.min(cam.H - fit.bot - 60 - gt, y));
      view.px += nx - x; view.py += ny - y; x = nx; y = ny;
    }
    cam.x = x; cam.y = y;
    var fb = $("b-fit"); if (fb) fb.hidden = z <= 1.001;
  }
  function resize() {
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    var box = viewSize();
    cam.dpr = dpr; cam.W = box.W; cam.H = box.H;
    cv.width = Math.round(cam.W * dpr); cv.height = Math.round(cam.H * dpr);
    var tb = $("topbar"), tl = $("toolbar");
    var top = (tb && tb.offsetHeight) || 64, bot = (tl && tl.offsetHeight) || 104; // measured, so phone chrome and safe areas count
    var areaW = cam.W - 20, areaH = cam.H - top - bot - 10;
    var worldW = GRID * TW, worldTop = -150, worldBot = GRID * TH + 20;
    var s = Math.min(areaW / worldW, areaH / (worldBot - worldTop));
    var dev = Math.max(0.25, Math.floor(s * dpr * 4) / 4); // snap so placeholder pixels stay whole
    fit.s = dev / dpr; fit.top = top; fit.bot = bot; fit.areaW = areaW; fit.areaH = areaH;
    fit.x = cam.W / 2;
    fit.y = top + 5 + (areaH - (worldBot - worldTop) * fit.s) / 2 - worldTop * fit.s;
    fit.cx = cam.W / 2; fit.cy = top + 5 + areaH / 2;
    fit.zmax = Math.max(1.5, Math.min(6, 1.6 / fit.s));
    view.z = 1; view.px = 0; view.py = 0; // a new window size or turn starts from the fit view
    applyView(false);
  }
  window.addEventListener("resize", resize);
  function toWorld(sx, sy) { return { x: (sx - cam.x) / cam.s, y: (sy - cam.y) / cam.s }; }
  function toScreen(wx, wy) { return { x: wx * cam.s + cam.x, y: wy * cam.s + cam.y }; }
  function tileAt(wx, wy) { var a = wx / (TW / 2), b = wy / (TH / 2); return { c: Math.floor((a + b) / 2), r: Math.floor((b - a) / 2) }; }

  function makeGroundPattern() {
    var c = document.createElement("canvas"); c.width = 64; c.height = 64; var g = c.getContext("2d");
    g.fillStyle = "#b9592b"; g.fillRect(0, 0, 64, 64);
    var seed = 11; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var cols = ["#a94f25", "#c76532", "#9a4522", "#cf7038", "#b35428"];
    for (var i = 0; i < 380; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect((r() * 64) | 0, (r() * 64) | 0, 1, 1); }
    for (i = 0; i < 6; i++) { var x = (r() * 60) | 0, y = (r() * 60) | 0; g.fillStyle = "#7a3419"; g.fillRect(x, y, 2, 1); g.fillStyle = "#e3925a"; g.fillRect(x, y - 1, 1, 1); }
    return c;
  }

  // ---------- drawing ----------
  var perfNow = function () { return performance.now(); };
  // Ready plants bob, but only above the soil. The soil face is the engine's 128x64 diamond and stays locked to it.
  function cropBob(o, now) { return plotReady(o) ? Math.round(Math.sin(now / 300 + o.c) * 1.5) : 0; }
  function cropTopY(o) { var s = A.get(cropKey(o)); return anchorOf(o).y - (s ? s.ay : 80); }
  function cropOverY(o) { return cropTopY(o) - 12 - 4 / cam.s; } // just above the leaves: bar height plus a little air
  function sprCrop(o, now) {
    var key = cropKey(o), s = A.get(key); if (!s) return;
    var a = anchorOf(o), bob = cropBob(o, now);
    var p = toScreen(a.x, a.y);
    var x = Math.round((p.x - s.ax * cam.s) * cam.dpr) / cam.dpr, y = Math.round((p.y - s.ay * cam.s) * cam.dpr) / cam.dpr;
    var dw = s.w * cam.s, sc = cam.s, faceTop = Math.max(0, Math.round(s.ay - TH));
    if (!bob) { ctx.drawImage(s.img, x, y, dw, s.h * sc); return; }
    var soilH = s.h - faceTop;
    if (soilH > 0) ctx.drawImage(s.img, 0, faceTop, s.w, soilH, x, y + faceTop * sc, dw, soilH * sc);
    var plantH = Math.min(s.h, faceTop + 2); // 2px of soil into the plant strip covers the seam when it bobs up
    if (plantH > 0) {
      var yb = Math.round((p.y - s.ay * cam.s - bob * cam.s) * cam.dpr) / cam.dpr;
      ctx.drawImage(s.img, 0, 0, s.w, plantH, x, yb, dw, plantH * sc);
    }
  }
  function spr(key, wx, wy, alpha, flip, frame, k) {
    var s = A.get(key); if (!s) return;
    k = k || 1; // optional extra scale (nothing uses it now; crops draw 1:1)
    if (s.frames > 1) {
      var f = frame != null ? frame % s.frames : Math.floor(perfNow() * s.fps / 1000) % s.frames;
      var p0 = toScreen(wx, wy), dx = Math.round((p0.x - s.ax * cam.s) * cam.dpr) / cam.dpr, dy0 = Math.round((p0.y - s.ay * cam.s) * cam.dpr) / cam.dpr;
      if (alpha != null) ctx.globalAlpha = alpha;
      if (flip) { ctx.save(); ctx.translate(Math.round(p0.x * cam.dpr) / cam.dpr, 0); ctx.scale(-1, 1); ctx.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, -(s.w - s.ax) * cam.s, dy0, s.w * cam.s, s.h * cam.s); ctx.restore(); }
      else ctx.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, dx, dy0, s.w * cam.s, s.h * cam.s);
      if (alpha != null) ctx.globalAlpha = 1;
      return;
    }
    var p = toScreen(wx, wy);
    var dw = s.w * cam.s * k, dh = s.h * cam.s * k;
    var x = Math.round((p.x - s.ax * cam.s * k) * cam.dpr) / cam.dpr, y = Math.round((p.y - s.ay * cam.s * k) * cam.dpr) / cam.dpr;
    if (alpha != null) ctx.globalAlpha = alpha;
    if (flip) { ctx.save(); ctx.translate(Math.round(p.x * cam.dpr) / cam.dpr, 0); ctx.scale(-1, 1); ctx.drawImage(s.img, -(s.w - s.ax) * cam.s * k, y, dw, dh); ctx.restore(); }
    else ctx.drawImage(s.img, x, y, dw, dh);
    if (alpha != null) ctx.globalAlpha = 1;
  }
  function diamondPath(c, r, w, h) {
    w = w || 1; h = h || 1;
    var t = tileTop(c, r), a = toScreen(t.x, t.y);
    var R = toScreen(t.x + w * TW / 2, t.y + w * TH / 2), B = toScreen(t.x + (w - h) * TW / 2, t.y + (w + h) * TH / 2), L = toScreen(t.x - h * TW / 2, t.y + h * TH / 2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(R.x, R.y); ctx.lineTo(B.x, B.y); ctx.lineTo(L.x, L.y); ctx.closePath();
  }

  function drawBackdrop(now) {
    ctx.imageSmoothingEnabled = false;
    if (!groundPat) groundPat = ctx.createPattern(makeGroundPattern(), "repeat");
    ctx.save();
    var k = 4 * cam.s; ctx.translate(cam.x % (64 * k), cam.y % (64 * k)); ctx.scale(k, k);
    ctx.fillStyle = groundPat; ctx.fillRect(-64, -64, cam.W / k + 128, cam.H / k + 128); ctx.restore();
    // sky band + hills + moons
    var skyH = Math.max(124, cam.y - 90 * cam.s);
    var gr = ctx.createLinearGradient(0, 0, 0, skyH);
    gr.addColorStop(0, "#e48a62"); gr.addColorStop(1, "#f7c48e");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, cam.W, skyH);
    var u = Math.max(2, Math.round(4 * cam.s));
    ctx.fillStyle = "#d9845a"; for (var x = 0; x < cam.W; x += u) { var hgt = 7 + 6 * Math.sin(x * 0.004) + 4 * Math.sin(x * 0.013 + 2); ctx.fillRect(x, skyH - Math.round(hgt) * u / 2, u, Math.round(hgt) * u / 2 + 1); }
    ctx.fillStyle = "#b9592b"; for (x = 0; x < cam.W; x += u) { var h2 = 4 + 4 * Math.sin(x * 0.007 + 1) + 2 * Math.sin(x * 0.021); ctx.fillRect(x, skyH - Math.round(h2) * u / 2, u, Math.round(h2) * u / 2 + 2); }
    var mx = Math.round(cam.W * 0.1), my = 78;
    ctx.fillStyle = "#c98a6a"; ctx.fillRect(mx, my, 8 * u, 6 * u); ctx.fillRect(mx + u, my - u, 6 * u, 8 * u);
    ctx.fillStyle = "#a96a4f"; ctx.fillRect(mx + 2 * u, my + u, 2 * u, 2 * u); ctx.fillRect(mx + 5 * u, my + 4 * u, u, u);
    ctx.fillStyle = "#d8a084"; ctx.fillRect(Math.round(cam.W * 0.46), 84, 3 * u, 3 * u);
    if (titleOpen()) return; // opening: sky and ground only, no colony
    if (isStorm()) {
      var sky2 = ctx.createLinearGradient(0, 0, 0, skyH);
      sky2.addColorStop(0, "rgba(90,40,18,0.45)"); sky2.addColorStop(1, "rgba(140,70,30,0.18)");
      ctx.fillStyle = sky2; ctx.fillRect(0, 0, cam.W, skyH);
    }
    // the colony grid
    for (var c = 0; c < GRID; c++) for (var r = 0; r < GRID; r++) { var t = tileTop(c, r); var gk = (c * 7 + r * 3) % 11 === 0 ? "fc_tile_mars_ground_2" : "fc_tile_mars_ground", gs = A.get(gk); spr(gk, t.x, t.y + (gs ? gs.ay : TH)); }
    ctx.strokeStyle = ui.tool || ui.place ? "rgba(60,20,8,0.28)" : "rgba(60,20,8,0.14)"; ctx.lineWidth = 1;
    for (c = 0; c < GRID; c++) for (r = 0; r < GRID; r++) { diamondPath(c, r); ctx.stroke(); }
    diamondPath(0, 0, GRID, GRID); ctx.strokeStyle = "rgba(255,214,160,0.35)"; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    if (isStorm()) {
      ctx.fillStyle = "rgba(90,40,18,0.22)"; ctx.fillRect(0, 0, cam.W, cam.H);
      ctx.fillStyle = "rgba(220,160,110,0.32)";
      for (var i = 0; i < 20; i++) {
        var sx = (i * 149 + now * 0.22) % (cam.W + 90) - 40, sy = (i * 83 + now * 0.04) % cam.H;
        ctx.fillRect(sx, sy, 16 + (i % 5) * 7, Math.max(1, Math.round(cam.s)));
      }
    }
  }

  // Split rocket: pad_empty stays put; body/flight move. Flight is top-aligned
  // with body_idle (anchor at row 425); flame below that is clipped so it never
  // draws under the pad.
  var ROCKET_BODY_H = 425;
  function sprRocketFlight(wx, wy, clipBelow) {
    var s = A.get("fc_rocket_flight"); if (!s) return;
    var p = toScreen(wx, wy);
    var ax = s.w / 2, ay = ROCKET_BODY_H;
    var x = Math.round((p.x - ax * cam.s) * cam.dpr) / cam.dpr, y = Math.round((p.y - ay * cam.s) * cam.dpr) / cam.dpr;
    var srcH = clipBelow != null ? Math.min(s.h, ROCKET_BODY_H + Math.max(0, clipBelow)) : s.h;
    if (srcH <= 0) return;
    ctx.drawImage(s.img, 0, 0, s.w, srcH, x, y, s.w * cam.s, srcH * cam.s);
  }
  function rocketDraw(o, now) {
    var a = anchorOf(o), R = S.rocket, el = S.t - R.t;
    var dy = 0, fly = false, loading = false;
    if (R.state === "landing") {
      var k = Math.min(1, el / 3000);
      dy = -900 * Math.pow(1 - k, 2);
      fly = k < 0.97;
    } else if (R.state === "launching") {
      var k2 = Math.min(1, el / 3200);
      dy = k2 < 0.25 ? 0 : -1300 * Math.pow((k2 - 0.25) / 0.75, 2.2);
      if (k2 < 0.3) dy += Math.round(Math.sin(now / 30) * 2);
      fly = true;
    } else if (R.state === "idle" && (ui.card === "cargo" || (S.order && cargoCount() > 0))) loading = true;
    spr(A.get("fc_rocket_pad_empty") ? "fc_rocket_pad_empty" : "fc_rocket_pad", a.x, a.y);
    if (R.state === "away") return;
    if ((R.state === "launching" || R.state === "landing") && A.get("fc_rocket_smoke")) {
      var lift = Math.max(0, -dy);
      var fade = R.state === "launching" ? Math.max(0, 1 - lift / 280) : Math.max(0, 1 - lift / 220);
      if (fade > 0.02) spr("fc_rocket_smoke", a.x, a.y, fade);
    }
    if (A.get("fc_rocket_body_idle") || A.get("fc_rocket_flight")) {
      if (fly && A.get("fc_rocket_flight")) sprRocketFlight(a.x, a.y + dy, Math.max(0, -dy));
      else spr(loading && A.get("fc_rocket_body_loading") ? "fc_rocket_body_loading" : (A.get("fc_rocket_body_idle") ? "fc_rocket_body_idle" : "fc_rocket_idle"), a.x, a.y + dy);
      return;
    }
    var key = fly ? "fc_rocket_launching" : (loading ? "fc_rocket_loading" : "fc_rocket_idle");
    var rs = A.get(key), herRocket = rs && rs.lilah;
    spr(key, a.x, a.y + (herRocket ? 0 : -16) + dy);
  }

  var walkers = {}; // runtime only
  var WALK_FOOT = 8; // shared baseline, world px below the tile center
  var CREW_FILE = { juno: "juno_park", priya: "priya_vance", otis: "otis_ruiz", bo: "bo_achebe" };
  var DIR_MIRROR = { se: "sw", sw: "se", ne: "nw", nw: "ne" };
  function walkable(screen, c, r) {
    if (c < 0 || r < 0 || c >= GRID || r >= GRID) return false;
    var o = occupied(screen, c, r);
    return !o || o.type === "plot" || o.type === "conveyor";
  }
  function around(o) {
    var spots = [];
    for (var c = o.c - 1; c <= o.c + o.w; c++) for (var r = o.r - 1; r <= o.r + o.h; r++) {
      var edge = c < o.c || c >= o.c + o.w || r < o.r || r >= o.r + o.h;
      if (edge && walkable(S.screen, c, r)) spots.push({ c: c, r: r });
    }
    return spots;
  }
  function dirOf(dx, dy) {
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "se" : "nw";
    return dy >= 0 ? "sw" : "ne";
  }
  function findPath(sc, sr, tc, tr) {
    sc = Math.max(0, Math.min(GRID - 1, sc)); sr = Math.max(0, Math.min(GRID - 1, sr));
    if (sc === tc && sr === tr) return [];
    var q = [[sc, sr]], prev = {}, seen = {}, key0 = sc + "," + sr;
    seen[key0] = 1;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (q.length) {
      var p = q.shift();
      if (p[0] === tc && p[1] === tr) {
        var out = [], x = tc, y = tr;
        while (x !== sc || y !== sr) { out.push({ c: x, r: y }); var pr = prev[x + "," + y]; x = pr[0]; y = pr[1]; }
        out.reverse();
        return out;
      }
      for (var i = 0; i < 4; i++) {
        var nc = p[0] + dirs[i][0], nr = p[1] + dirs[i][1], k = nc + "," + nr;
        if (seen[k]) continue;
        if (!(nc === tc && nr === tr) && !walkable(S.screen, nc, nr)) continue;
        seen[k] = 1; prev[k] = p; q.push([nc, nr]);
      }
    }
    return null;
  }
  function walkerSprite(w) {
    var pose = (w.pose === "carry" || w.pose === "water") ? w.pose : "walk";
    var dir = w.dir || "se";
    var left = (dir === "sw" || dir === "nw");
    var names = [w.id, CREW_FILE[w.id]];
    function hit(k) { return A.get(k) ? k : null; }
    var i, k;
    // Lilah's SW and NE walks are already mirrored files: use them as-is, never flip a directional strip.
    for (i = 0; i < names.length; i++) { k = hit("fc_colonist_" + names[i] + "_" + pose + "_" + dir); if (k) return { key: k, flip: false }; }
    k = hit("fc_colonist_" + pose + "_" + dir); if (k) return { key: k, flip: false };
    var mir = DIR_MIRROR[dir];
    if (mir) {
      for (i = 0; i < names.length; i++) { k = hit("fc_colonist_" + names[i] + "_" + pose + "_" + mir); if (k) return { key: k, flip: true }; }
      k = hit("fc_colonist_" + pose + "_" + mir); if (k) return { key: k, flip: true };
    }
    for (i = 0; i < names.length; i++) { k = hit("fc_colonist_" + names[i] + "_" + pose); if (k) return { key: k, flip: left }; }
    k = hit("fc_colonist_" + pose); if (k) return { key: k, flip: left };
    return { key: "fc_colonist_" + w.id + "_walk", flip: left };
  }
  function walkerFrame(w, s) {
    if (!s || !(s.frames > 1)) return 0;
    if (w.moving) return Math.floor((w.stride || 0) * s.frames) % s.frames;
    if (w.pose === "water" || w.pose === "carry") return Math.floor(perfNow() * (s.fps || 8) / 1000) % s.frames;
    return 0;
  }
  function walkerDraw(w, p) {
    var sp = walkerSprite(w), s = A.get(sp.key);
    var bob = w.moving ? Math.round(Math.abs(Math.sin((w.stride || 0) * Math.PI * 2)) * 2) : 0;
    spr(sp.key, p.x, p.y + WALK_FOOT + bob, null, sp.flip, walkerFrame(w, s));
  }
  function freeSpawn(x, y) {
    if (walkable(S.screen, Math.floor(x), Math.floor(y))) return { x: x, y: y };
    for (var d = 1; d < 8; d++) for (var dc = -d; dc <= d; dc++) for (var dr = -d; dr <= d; dr++) {
      if (Math.max(Math.abs(dc), Math.abs(dr)) !== d) continue;
      var c = Math.floor(x) + dc, r = Math.floor(y) + dr;
      if (walkable(S.screen, c, r)) return { x: c + 0.5, y: r + 0.5 };
    }
    return { x: x, y: y };
  }
  // after something moves: drop every walker's trip (paths were planned around the old layout) and nudge anyone now inside a piece
  function refreshWalkers() {
    Object.keys(walkers).forEach(function (id) {
      var w = walkers[id]; w.path = []; w.job = null; w.haul = false; w.moving = false; w.pose = "idle"; w.stride = 0; w.bubble = null; w.wait = 300 + Math.random() * 600;
      var sp = freeSpawn(w.x, w.y); w.x = sp.x; w.y = sp.y;
    });
  }
  function syncWalkers() {
    crewHere().forEach(function (c) {
      if (walkers[c.id]) return;
      var h = find("habitat", "farm");
      var sx = h ? h.c + 0.5 : 4, sy = h ? h.r + 2.4 : 4;
      if (S.screen === "fab") { sx = 2.5; sy = 5.5; }
      var sp = freeSpawn(sx, sy); sx = sp.x; sy = sp.y;
      walkers[c.id] = { id: c.id, x: sx + Math.random() * 0.4, y: sy, path: [], dir: "se", pose: "idle", moving: false, stride: 0, job: null, haul: false, wait: 400 + Math.random() * 900, bubble: null };
    });
    Object.keys(walkers).forEach(function (id) { var c = S.crew.filter(function (q) { return q.id === id; })[0]; if (!c || !c.here) delete walkers[id]; });
  }
  function pickDest(w) {
    var taken = {};
    Object.keys(walkers).forEach(function (id) {
      var o = walkers[id]; if (o === w) return;
      if (o.path && o.path.length) { var end = o.path[o.path.length - 1]; taken[end.c + "," + end.r] = 1; }
      else taken[Math.floor(o.x) + "," + Math.floor(o.y)] = 1;
    });
    var list = [];
    objs().forEach(function (o) {
      if (o.type === "conveyor") return;
      var job = "idle";
      if (o.type === "plot" && o.crop && !o.withered) job = "water";
      else if (o.type === "wafer" || o.type === "pad" || o.type === "etch") job = "haul";
      else if (o.type === "habitat" || o.type === "solar" || o.type === "litho" || o.type === "rover" || o.type === "plot") job = "idle";
      else return;
      around(o).forEach(function (s) {
        if (taken[s.c + "," + s.r]) return;
        var d = Math.abs(s.c + 0.5 - w.x) + Math.abs(s.r + 0.5 - w.y);
        if (d < 0.8) return;
        list.push({ c: s.c, r: s.r, job: job, d: d });
      });
    });
    if (!list.length) return null;
    var prefer = list.filter(function (s) { return s.job !== "idle"; });
    var pool = (prefer.length && Math.random() < 0.65) ? prefer : list;
    return pool[(Math.random() * pool.length) | 0];
  }
  function arriveWalker(w) {
    w.moving = false; w.path = []; w.stride = 0;
    if (w.job === "water") { w.pose = "water"; w.wait = 1600 + Math.random() * 1400; }
    else if (w.job === "haul") { w.pose = "carry"; w.wait = 1200 + Math.random() * 1400; }
    else { w.pose = "idle"; w.wait = 1800 + Math.random() * 2400; }
    w.job = null; w.haul = false;
  }
  function startTrip(w) {
    var dest = pickDest(w);
    if (!dest) { w.wait = 1400; w.pose = "idle"; return; }
    var path = findPath(Math.floor(w.x), Math.floor(w.y), dest.c, dest.r);
    if (!path || !path.length) { w.wait = 1200; return; }
    w.path = path; w.job = dest.job; w.haul = dest.job === "haul"; w.wait = 0; w.stride = 0;
  }
  function stepWalkers(dt) {
    if (!S || !S.habitatLevel) return;
    syncWalkers();
    Object.keys(walkers).forEach(function (id) {
      var w = walkers[id];
      if (w.path && w.path.length) {
        var step = w.path[0], tx = step.c + 0.5, ty = step.r + 0.5;
        var dx = tx - w.x, dy = ty - w.y, dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.02) {
          w.x = tx; w.y = ty; w.path.shift();
          if (!w.path.length) { arriveWalker(w); return; }
          step = w.path[0]; tx = step.c + 0.5; ty = step.r + 0.5; dx = tx - w.x; dy = ty - w.y; dist = Math.sqrt(dx * dx + dy * dy);
        }
        w.dir = dirOf(dx, dy);
        w.moving = true;
        w.pose = w.haul ? "carry" : "walk";
        var s = A.get(walkerSprite(w).key);
        var sp = (((s && s.fps) || 8) / ((s && s.frames) || 4)) * 0.001; // 1 tile per walk cycle
        var stepLen = Math.min(sp * dt, dist);
        w.x += (dx / dist) * stepLen; w.y += (dy / dist) * stepLen;
        w.stride = (w.stride || 0) + stepLen;
        return;
      }
      w.moving = false;
      w.wait -= dt;
      if (w.wait <= 0) startTrip(w);
    });
  }

  function drawWorld(now) {
    var items = [];
    objs().forEach(function (o) { var flat = o.type === "plot" || o.type === "wafer" || o.type === "conveyor"; items.push({ d: o.c + o.w - 1 + o.r + o.h - 1 + (flat ? -0.5 : 0) + (o.type === "pad" ? -0.4 : 0), o: o }); });
    if (S.habitatLevel) Object.keys(walkers).forEach(function (id) { var w = walkers[id]; items.push({ d: w.x + w.y - 1 + 0.2, w: w }); });
    items.sort(function (a, b) { return a.d - b.d; });
    var pw = power();
    items.forEach(function (it) {
      if (it.w) { var w = it.w; var p = { x: (w.x - w.y) * TW / 2, y: (w.x + w.y) * TH / 2 }; walkerDraw(w, p); it.p = p; return; }
      var o = it.o, a = anchorOf(o), lifted = ui.moving && ui.moving.o === o;
      if (lifted) ctx.globalAlpha = 0.3;
      if (o.type === "pad") rocketDraw(o, now);
      else if (o.type === "habitat") spr(S.habitatLevel === 2 ? "fc_building_habitat_large" : "fc_building_habitat_small", a.x, a.y);
      else if (o.type === "solar") spr("fc_building_solar_array", a.x, a.y);
      else if (o.type === "plot") {
        spr("fc_plot_farm", a.x, a.y);
        if (o.crop) sprCrop(o, now);
        var dk = "fc_plot_dome_" + (o.crop && !o.withered ? (plotReady(o) ? "ready" : "growing") : "empty"), ds = A.get(dk);
        if (!(ds && ds.lilah)) spr(dk, a.x, a.y, 0.95); // Lilah's crops carry their own soil; her domes are the Farm icon
        if (o.crop && !o.withered && !plotReady(o)) progress(a.x, cropOverY(o), (S.t - o.planted) / o.grow, "#8fe36a");
        if (plotReady(o) && Math.floor(now / 400) % 2) sparkle(a.x + 24, cropTopY(o) - 8 - cropBob(o, now));
      } else if (o.type === "wafer") {
        var wk = "fc_wafer_" + o.state, pad = A.get("fc_wafer_empty") || A.get("fc_wafer_pad_empty");
        var ghost = o.state === "empty" && !(pad && pad.lilah) && A.get("fc_wafer_grey") && A.get("fc_wafer_grey").lilah;
        if (ghost) wk = "fc_wafer_grey";
        spr(wk, a.x, a.y - (A.get(wk) && A.get(wk).lilah ? 16 : 0), ghost ? 0.45 : null);
        if (o.state === "blue") progress(a.x, a.y - 150, o.prog || 0, "#7ff7ff");
        if (o.state === "gold" && Math.floor(now / 350) % 2) sparkle(a.x + 40, a.y - 110);
      } else if (o.type === "etch") spr("fc_machine_etch_laser", a.x, a.y);
      else if (o.type === "litho") spr("fc_machine_litho_h2o", a.x, a.y);
      else if (o.type === "conveyor") spr("fc_machine_conveyor_straight", a.x, a.y, null, (o.dir === "r") !== !!A.get("fc_machine_conveyor_straight").lilah);
      else if (o.type === "rover") roverDraw(o, a, now);
      if (lifted) ctx.globalAlpha = 1;
    });
    // etch beams from the laser to every blue wafer
    if (S.screen === "fab" && crewFactor() > 0 && pw.ratio > 0 && find("etch", "fab")) {
      var L = find("etch", "fab"), la = anchorOf(L);
      var src = A.get("fc_machine_etch_laser").lilah ? toScreen(la.x + 94, la.y - 66) : toScreen(la.x + 100, la.y - 128);
      S.fab.forEach(function (o) {
        if (o.type !== "wafer" || o.state !== "blue") return;
        var b = anchorOf(o), dst = toScreen(b.x, b.y - 80);
        ctx.strokeStyle = Math.floor(now / 90) % 2 ? "rgba(127,247,255,0.9)" : "rgba(220,255,255,0.6)";
        ctx.lineWidth = Math.max(2, 3 * cam.s); ctx.beginPath(); ctx.moveTo(src.x, src.y); ctx.lineTo(dst.x, dst.y); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.fillRect(dst.x - 3, dst.y - 3, 6, 6);
      });
    }
    items.forEach(function (it) { if (it.w && it.w.bubble && it.w.bubble.until > now) bubble(it.p.x, it.p.y - 110, it.w.bubble.text); });
  }
  function roverDraw(o, a, now) {
    var R = S.rover, el = S.t - R.t, off = 0;
    if (R.state === "out") { var k = Math.min(1, el / 20000); off = k < 0.15 ? k / 0.15 : k > 0.85 ? (1 - k) / 0.15 : 1; }
    if (off >= 1) return;
    var x = a.x - off * 500, y = a.y + off * 250;
    spr(R.state === "out" ? "fc_rover_driving" : "fc_rover_idle", x, y + (R.state === "out" ? Math.round(Math.sin(now / 60)) : 0));
    if (R.state === "back") badge(x, y - 170, "+8 Si · tap", "#c9b2ff");
  }
  function progress(wx, wy, k, col) {
    var p = toScreen(wx, wy), w = Math.round(60 * cam.s), h = Math.max(6, Math.round(9 * cam.s));
    var x = Math.round(p.x - w / 2), y = Math.round(p.y);
    ctx.fillStyle = "#1a0d08"; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = "#3d2418"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, k))), h);
  }
  function sparkle(wx, wy) { var p = toScreen(wx, wy), u = Math.max(2, Math.round(4 * cam.s)); ctx.fillStyle = "#fff6c0"; ctx.fillRect(p.x - u / 2, p.y - u * 1.5, u, u * 3); ctx.fillRect(p.x - u * 1.5, p.y - u / 2, u * 3, u); }
  var FONT = '"Trebuchet MS", "Avenir Next", "Segoe UI", system-ui, sans-serif';
  function badge(wx, wy, text, col) {
    var p = toScreen(wx, wy); ctx.font = "900 16px " + FONT;
    var w = Math.round(ctx.measureText(text).width + 20), h = 28, x = Math.round(p.x - w / 2), y = Math.round(p.y - h / 2);
    ctx.fillStyle = "#160b07"; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = "#160b07"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, p.x, p.y + 2);
  }
  function bubble(wx, wy, text) {
    var p = toScreen(wx, wy); ctx.font = "700 14px " + FONT;
    var w = Math.round(Math.min(280, ctx.measureText(text).width + 22)), h = 28;
    var x = Math.round(Math.max(8, Math.min(cam.W - w - 8, p.x - w / 2))), y = Math.round(p.y - h);
    ctx.fillStyle = "#160b07"; ctx.fillRect(x - 3, y - 3, w + 6, h + 6); ctx.fillRect(Math.round(p.x) - 5, y + h, 10, 8);
    ctx.fillStyle = "#fff1dc"; ctx.fillRect(x, y, w, h); ctx.fillRect(Math.round(p.x) - 2, y + h, 4, 5);
    ctx.fillStyle = "#2c1912"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x + w / 2, y + h / 2 + 1, w - 12);
  }
  function drawPops(now) {
    pops = pops.filter(function (p) { return now - p.t0 < 1700; });
    pops.forEach(function (p) {
      if (p.screen !== S.screen) return;
      var k = (now - p.t0) / 1700, y = p.y - k * 60;
      ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1; badge(p.x, y, p.text, p.color); ctx.globalAlpha = 1;
    });
  }
  function ghostKey(o) {
    if (o.type === "pad") return A.get("fc_rocket_pad_empty") ? "fc_rocket_pad_empty" : "fc_rocket_pad";
    if (o.type === "habitat") return S.habitatLevel === 2 ? "fc_building_habitat_large" : "fc_building_habitat_small";
    if (o.type === "solar") return "fc_building_solar_array";
    if (o.type === "plot") return "fc_plot_farm";
    if (o.type === "wafer") return "fc_wafer_empty";
    if (o.type === "etch") return "fc_machine_etch_laser";
    if (o.type === "litho") return "fc_machine_litho_h2o";
    if (o.type === "conveyor") return "fc_machine_conveyor_straight";
    return "fc_rover_idle";
  }
  function drawMovePreview(now) {
    var m = ui.moving, o = m.o, blink = Math.floor(now / 450) % 2, c, r;
    for (c = 0; c < GRID; c++) for (r = 0; r < GRID; r++) {
      if (!fitsMove(o, c, r)) continue;
      diamondPath(c, r, 1, 1); ctx.fillStyle = blink ? "rgba(127,247,255,0.14)" : "rgba(127,247,255,0.07)"; ctx.fill();
    }
    diamondPath(o.c, o.r, o.w, o.h); ctx.setLineDash([6, 6]); ctx.strokeStyle = "rgba(255,197,74,0.9)"; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    var spot = ui.ptype === "mouse" && ui.hover ? moveSpot(o, ui.hover) : ui.moveTo, bad = null;
    if (!spot && ui.ptype === "mouse" && ui.hover) bad = ui.hover;
    if (spot) {
      var g = { c: spot.c, r: spot.r, w: o.w, h: o.h }, a = anchorOf(g);
      diamondPath(g.c, g.r, g.w, g.h); ctx.fillStyle = "rgba(127,247,255,0.28)"; ctx.fill(); ctx.strokeStyle = blink ? "#7ff7ff" : "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
      spr(ghostKey(o), a.x, a.y, 0.6);
    } else if (bad) {
      diamondPath(bad.c, bad.r, o.w, o.h); ctx.fillStyle = "rgba(255,80,60,0.30)"; ctx.fill(); ctx.strokeStyle = "#ff6a4a"; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  // A 2x2 piece (the Launch Pad, and later the habitat and machines) covers four tiles. placeSpot finds an origin
  // that covers the tapped tile, same offsets as moveSpot. The glow fills every tile those origins cover, not just the origin.
  function placeSpot(b, t) {
    var tries = b.w === 2 ? [[0, 0], [-1, 0], [0, -1], [-1, -1]] : [[0, 0]];
    for (var i = 0; i < tries.length; i++) if (fits(S.screen, t.c + tries[i][0], t.r + tries[i][1], b.w, b.h)) return { c: t.c + tries[i][0], r: t.r + tries[i][1] };
    return null;
  }
  function drawPlacement(now) {
    if (ui.moving) { drawMovePreview(now); return; }
    if (!ui.place) return;
    var b = BUILD[ui.place], blink = Math.floor(now / 450) % 2, c, r, dc, dr, glow = [];
    for (c = 0; c < GRID; c++) for (r = 0; r < GRID; r++) {
      if (!fits(S.screen, c, r, b.w, b.h)) continue;
      for (dc = 0; dc < b.w; dc++) for (dr = 0; dr < b.h; dr++) glow[(c + dc) + (r + dr) * GRID] = 1;
    }
    for (c = 0; c < GRID; c++) for (r = 0; r < GRID; r++) if (glow[c + r * GRID]) {
      diamondPath(c, r, 1, 1); ctx.fillStyle = blink ? "rgba(127,247,255,0.14)" : "rgba(127,247,255,0.07)"; ctx.fill();
    }
    var sug = suggestSpot(ui.place);
    if (ui.hover) { var cov = placeSpot(b, ui.hover); if (cov) sug = cov; }
    if (sug) {
      var o = { c: sug.c, r: sug.r, w: b.w, h: b.h }, a = anchorOf(o);
      diamondPath(o.c, o.r, b.w, b.h); ctx.fillStyle = "rgba(127,247,255,0.28)"; ctx.fill(); ctx.strokeStyle = blink ? "#7ff7ff" : "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
      spr(b.key, a.x, a.y, 0.6);
    }
  }
  function drawToolHints(now) {
    var t = ui.tool, blink = Math.floor(now / 500) % 2; if (!t || ui.place) return;
    if (t === "move") {
      if (!ui.moving) objs().forEach(function (o) { diamondPath(o.c, o.r, o.w, o.h); ctx.fillStyle = blink ? "rgba(255,197,74,0.20)" : "rgba(255,197,74,0.08)"; ctx.fill(); ctx.strokeStyle = "rgba(255,197,74,0.7)"; ctx.lineWidth = 2; ctx.stroke(); });
      return;
    }
    objs().forEach(function (o) {
      var ok = (t === "seed" && o.type === "plot" && (!o.crop || o.withered)) || (t === "harvest" && o.type === "plot" && (plotReady(o) || o.withered)) ||
        (t === "wafer" && o.type === "wafer" && o.state === "empty") || (t === "etch" && o.type === "wafer" && o.state === "grey") || (t === "collect" && o.type === "wafer" && o.state === "gold");
      if (!ok) return;
      diamondPath(o.c, o.r, 1, 1); ctx.fillStyle = blink ? "rgba(127,247,255,0.25)" : "rgba(127,247,255,0.10)"; ctx.fill(); ctx.strokeStyle = blink ? "rgba(127,247,255,0.95)" : "rgba(255,255,255,0.6)"; ctx.lineWidth = 3; ctx.stroke();
    });
    if (t === "plow") for (var c = 0; c < GRID; c++) for (var r = 0; r < GRID; r++) if (!occupied(S.screen, c, r)) { diamondPath(c, r); ctx.fillStyle = blink ? "rgba(127,247,255,0.12)" : "rgba(127,247,255,0.05)"; ctx.fill(); }
  }

  // ---------- ui state ----------
  var ui = { tool: null, place: null, card: null, hover: null, calls: [], toastUntil: 0, typing: null, faceAnim: null, paused: false };
  var TOOLS = {
    farm: [["plow", "Plow", "fc_ui_tool_plow", ""], ["seed", "Seed", "fc_ui_tool_seed", "c-green"], ["harvest", "Harvest", "fc_ui_tool_harvest", ""], ["feed", "Feed", "fc_ui_tool_feed", "c-gold"], ["ship", "Ship", "fc_ui_tool_ship", "c-blue"], ["move", "Move", "fc_ui_tool_move", ""]],
    fab: [["wafer", "Wafer", "fc_ui_tool_wafer", ""], ["etch", "Etch", "fc_ui_tool_etch", "c-green"], ["collect", "Collect", "fc_ui_tool_collect", "c-gold"], ["rover", "Rover", "fc_ui_tool_rover", ""], ["ship", "Ship", "fc_ui_tool_ship", "c-blue"], ["move", "Move", "fc_ui_tool_move", ""]]
  };
  function toolShown(t) {
    if (t === "ship") return S.stats.launched > 0 || S.orderIx > 0 || !!S.order;
    if (t === "wafer") return fabHas("wafer");
    if (t === "etch" || t === "collect") return fabHas("etch");
    if (t === "rover") return fabHas("rover");
    return true;
  }
  function visibleTools() { return TOOLS[S.screen].filter(function (t) { return toolShown(t[0]); }); }
  function renderTools() {
    ui.toolSig = S.screen + "|" + visibleTools().map(function (t) { return t[0]; }).join();
    $("tools").innerHTML = visibleTools().map(function (t) { return '<button type="button" class="tool ' + t[3] + '" data-tool="' + t[0] + '" aria-label="' + t[1] + '" title="' + t[1] + '">' + icon(t[2]) + "<span>" + t[1] + "</span></button>"; }).join("");
    $("screen-name").textContent = S.screen === "farm" ? "FARM" : "TERRAFAB";
    $("b-swap").innerHTML = icon(S.screen === "farm" ? "fc_ui_tool_terrafab" : "fc_ui_tool_farm") + "<span>" + (S.screen === "farm" ? "TerraFab" : "Farm") + "</span>";
    $("tools").querySelectorAll(".tool").forEach(function (b) { b.addEventListener("click", function () { if (!cardBlocksPlay()) pickTool(b.getAttribute("data-tool")); }); });
    syncToolState();
  }
  function syncToolState() {
    if (!S || !S.started) return;
    if (ui.toolSig !== S.screen + "|" + visibleTools().map(function (t) { return t[0]; }).join()) { renderTools(); return; } // a tool just unlocked
    $("b-swap").hidden = !fabOpen();
    syncMoveBar();
    $("tools").querySelectorAll(".tool").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-tool") === ui.tool); });
    $("b-build").classList.toggle("on", !!ui.place);
    var h = hintFor();
    document.querySelectorAll(".tool.hint").forEach(function (b) { b.classList.remove("hint"); });
    if (h && !cardBlocksPlay()) {
      if (h.screen && h.screen !== S.screen) $("b-swap").classList.add("hint");
      else if (h.tool === "build") { if (!ui.place) $("b-build").classList.add("hint"); }
      else if (h.tool && h.tool !== ui.tool) { var el = $("tools").querySelector('[data-tool="' + h.tool + '"]'); if (el) el.classList.add("hint"); }
    }
  }
  function pickTool(t) {
    if (setupActive()) { toast(setupGoal()); return; }
    if (t !== "move" && ui.moving) cancelMove();
    if (t === "move") { ui.place = null; ui.tool = ui.tool === "move" ? null : "move"; if (ui.tool !== "move") cancelMove(); syncToolState(); return; }
    if (t === "feed") { ui.tool = null; ui.place = null; feedAll(); syncToolState(); return; }
    if (t === "ship") { ui.place = null; openCargo(); return; }
    if (t === "rover") { roverTap(); return; }
    ui.place = null;
    ui.tool = ui.tool === t ? null : t;
    if (ui.tool === "seed") openSeeds();
    syncToolState();
  }
  function toast(html, ms) { var el = $("toast"); el.innerHTML = html; el.hidden = false; ui.toastUntil = perfNow() + (ms || 2400); }

  // ---------- guided setup (new colony only) ----------
  // S.setup lists the starting pieces the player still has to put down. Saves made before this
  // existed have no list (migrate gives them []), so their pieces stay exactly where they are.
  function setupActive() { return !!(S && S.started && S.setup && S.setup.length); }
  function setupGoal() {
    var k = S.setup[0], b = BUILD[k];
    if (b.screen !== S.screen) return "Head to <b>" + (b.screen === "fab" ? "TerraFab" : "the Farm") + "</b> (bottom right) to place its machines.";
    return "Set down the <b>" + b.name + "</b>. Tap the glowing tiles.";
  }
  function setupSync() {
    if (!setupActive() || ui.place || cardBlocksPlay()) return;
    var k = S.setup[0]; if (BUILD[k].screen !== S.screen) return;
    ui.place = k; ui.tool = null; syncToolState();
  }
  function placeSetup(kind, c, r) {
    var b = BUILD[kind];
    if (!fits(S.screen, c, r, b.w, b.h)) { toast("That spot's taken. Pick a glowing tile."); return; }
    var o = { id: SETUP_ID[kind], type: kind, c: c, r: r, w: b.w, h: b.h, fixed: true };
    if (kind === "conveyor") o.dir = "r";
    objs().push(o);
    if (kind === "pad") { S.fab.push({ id: "pad2", type: "pad", c: c, r: r, w: b.w, h: b.h, fixed: true }); S.rocket = { state: "landing", t: S.t }; } // the rocket lands where you put the pad
    S.setup.shift(); walkers = {}; ui.place = null;
    var a = anchorOf(o); pop("Placed!", a.x, a.y - 70, "#fff1dc");
    if (S.setup.length && BUILD[S.setup[0]].screen !== S.screen) toast(setupGoal(), 4200);
    syncToolState(); save();
  }
  function startSetup() {
    grok("talking", "Where should it all go?", "Before the rocket lands, you pick the spot. Set down the <b>Launch Pad</b> on the glowing tiles. The rest of the base you'll build as you earn it. You can <b>Move</b> anything later.", { quick: true, setup: true });
  }

  // ---------- move mode ----------
  // Move tool: tap a piece to lift it, tap a glowing tile (or press Drop) to set it down, Cancel/Esc to put it back.
  // The piece is only written to when it drops, so cancelling can never lose it.
  function pairOf(o) {
    if (o.type !== "pad") return null;
    var other = S.screen === "farm" ? S.fab : S.farm, i;
    for (i = 0; i < other.length; i++) if (other[i].type === "pad") return other[i];
    return null;
  }
  function canMove(o) {
    var R = S.rocket.state;
    if (o.type === "pad" && (R === "landing" || R === "launching")) return "The rocket's mid-flight. Wait until it settles.";
    if (o.type === "rover" && S.rover.state !== "home") return "The rover's out on a dig. Wait for it to come home.";
    if (o.type === "wafer" && o.state === "blue") return "That wafer's being etched. Wait for it to finish.";
    if (o.type === "etch" && S.fab.some(function (q) { return q.type === "wafer" && q.state === "blue"; })) return "The laser's busy etching.";
    return null;
  }
  // a pad is one piece on two screens, so both must have room
  function fitsMove(o, c, r) {
    if (!fits(S.screen, c, r, o.w, o.h, o)) return false;
    var p = pairOf(o); if (!p) return true;
    return fits(S.screen === "farm" ? "fab" : "farm", c, r, p.w, p.h, p);
  }
  function moveSpot(o, t) {
    var tries = o.w === 2 ? [[0, 0], [-1, 0], [0, -1], [-1, -1]] : [[0, 0]];
    for (var i = 0; i < tries.length; i++) if (fitsMove(o, t.c + tries[i][0], t.r + tries[i][1])) return { c: t.c + tries[i][0], r: t.r + tries[i][1] };
    return null;
  }
  function liftPiece(o) {
    var why = canMove(o); if (why) { toast(why); return; }
    ui.moving = { o: o }; ui.moveTo = null; syncToolState();
  }
  function cancelMove() { if (!ui.moving) return; ui.moving = null; ui.moveTo = null; syncToolState(); }
  function dropMove(spot) {
    var m = ui.moving; if (!m || !spot) return;
    var o = m.o, why = canMove(o); if (why) { toast(why); cancelMove(); return; }
    if (!fitsMove(o, spot.c, spot.r)) { toast("It won't fit there. Pick a glowing tile."); ui.moveTo = null; return; }
    var p = pairOf(o), moved = o.c !== spot.c || o.r !== spot.r;
    o.c = spot.c; o.r = spot.r;
    if (p) { p.c = spot.c; p.r = spot.r; }
    ui.moving = null; ui.moveTo = null;
    if (moved) { refreshWalkers(); var a = anchorOf(o); pop("Moved!", a.x, a.y - 70, "#fff1dc"); save(); }
    syncToolState();
  }
  function moveTap(pk) {
    if (!ui.moving) {
      var o = pk.o; if (!o) { toast("Tap a building or plot to pick it up."); return; }
      liftPiece(o); return;
    }
    if (!pk.inGrid) { toast("Pick a glowing tile."); return; }
    var spot = moveSpot(ui.moving.o, pk.t);
    if (!spot) { ui.moveTo = null; toast("It won't fit there. Pick a glowing tile."); syncToolState(); return; }
    // a mouse click drops right away; a finger previews first, then a second tap on the same spot (or Drop) sets it down
    if (ui.ptype === "mouse" || (ui.moveTo && ui.moveTo.c === spot.c && ui.moveTo.r === spot.r)) { dropMove(spot); return; }
    ui.moveTo = spot; syncToolState();
  }
  function syncMoveBar() {
    var bar = $("movebar"); if (!bar) return;
    var on = !!(S && S.started && ui.tool === "move" && !setupActive());
    if (bar.hidden === on) bar.hidden = !on;
    if (!on) return;
    var m = ui.moving, txt = m ? "Moving <b>" + MOVE_NAME[m.o.type] + "</b>. " + (ui.ptype === "mouse" ? "Click a glowing tile." : "Tap a glowing tile, then Drop.") : "Tap a building or plot to pick it up.";
    if (bar.getAttribute("data-t") !== txt) { bar.setAttribute("data-t", txt); $("mv-text").innerHTML = txt; }
    var dr = $("mv-drop"); dr.hidden = !m; dr.disabled = !(m && ui.moveTo);
    var cl = m ? "Cancel" : "Done"; if ($("mv-cancel").textContent !== cl) $("mv-cancel").textContent = cl;
    bar.classList.toggle("narrow", ui.card === "call");
  }

  // ---------- actions ----------
  function place(kind, c, r) {
    var b = BUILD[kind];
    if (b.setup) return placeSetup(kind, c, r);
    var locked = unlockWhy(kind); if (locked) { ui.place = null; syncToolState(); toast(locked); return; }
    if (!fits(S.screen, c, r, b.w, b.h)) { toast("That spot's taken. Pick a glowing tile."); return; }
    if (b.max && count(kind, S.screen) >= b.max) { toast("That's the most " + b.name + "s for now."); return; }
    var free = kind === "habitat" || (b.firstFree && !S.built[kind]), cost = free ? 0 : b.cost;
    if (S.coins < cost) { toast("Need <b>" + cost + " coins</b> for a " + b.name + "."); return; }
    S.coins -= cost; S.built[kind] = (S.built[kind] || 0) + 1;
    var o = { id: "o" + (S.nid++), type: kind, c: c, r: r, w: b.w, h: b.h };
    if (kind === "plot") o.crop = null;
    if (kind === "wafer") o.state = "empty";
    if (b.screen === "fab" && kind !== "wafer") { o.id = SETUP_ID[kind]; o.fixed = true; if (kind === "conveyor") o.dir = "r"; }
    objs().push(o);
    if (kind === "habitat") { S.habitatLevel = 1; S.cap = 2; walkers = {}; }
    var a = anchorOf(o);
    pop(cost ? "-" + cost + " coins" : "Placed!", a.x, a.y - 70, "#fff1dc");
    gainXP(kind === "plot" ? 1 : 4, a.x, a.y - 20);
    if (kind === "habitat" || kind === "solar" || b.screen === "fab") ui.place = null;
    if (b.screen === "fab") {
      refreshWalkers();
      if (kind === "conveyor" && fabHas("litho") && fabHas("etch") && fabHas("rover")) grok("happy", "TerraFab is wired", "That's the whole base laid out, boss. You can <b>Move</b> any of it later.", { quick: true });
      else if (kind !== "wafer") toast("<b>" + b.name + "</b> is online.");
    }
    syncToolState(); save();
  }
  function plow(c, r) { if (occupied(S.screen, c, r)) { toast("Plow needs open ground."); return; } place("plot", c, r); }
  function plant(o) {
    if (o.withered) { o.crop = null; o.withered = false; }
    if (o.crop) { toast(plotReady(o) ? "Ready! Use <b>Harvest</b>." : "Already growing."); return; }
    var c = CROPS[S.seed];
    if (S.level < c.lvl) { toast(c.name + " unlocks at level " + c.lvl + "."); return; }
    if (S.coins < c.cost) { toast("Need <b>" + c.cost + " coins</b> for " + c.name + " seeds."); return; }
    S.coins -= c.cost; o.crop = S.seed; o.planted = S.t; o.grow = growTime(S.seed); o.withered = false;
    var a = anchorOf(o);
    if (S.fertOn && S.rare.fert > 0) { S.rare.fert--; o.planted = S.t - c.grow; if (!S.rare.fert) S.fertOn = false; pop("Golden Fertilizer!", a.x, a.y - 110, "#ffe08a"); }
    S.stats.planted++; pop("-" + c.cost + " coins", a.x, a.y - 40, "#fff1dc"); gainXP(1, a.x, a.y); save();
  }
  function harvest(o) {
    var a = anchorOf(o);
    if (o.withered) { o.crop = null; o.withered = false; toast("Cleared the withered plot."); return; }
    if (!o.crop) { toast("Nothing growing. Try <b>Seed</b>."); return; }
    if (!plotReady(o)) { toast("Not ready yet: " + fmtT(o.grow - (S.t - o.planted)) + " left."); return; }
    var c = CROPS[o.crop]; S.pantry[o.crop] += c.yield; S.stats.harvested++;
    pop("+" + c.yield + " " + c.name, a.x, a.y - 50, "#bdf28a");
    if (c.o2) { S.o2 = Math.min(100, S.o2 + c.o2); pop("+" + c.o2 + " O₂", a.x, a.y - 110, "#9fe0ff"); }
    gainXP(c.xp, a.x, a.y); bump("r-food");
    o.crop = null; save();
  }
  function pickFood(c) {
    if (S.pantry[CREW[c.id].fav] > 0) return CREW[c.id].fav;
    var best = null; CROP_ORDER.forEach(function (k) { if (S.pantry[k] > 0 && (!best || CROPS[k].food < CROPS[best].food)) best = k; });
    return best;
  }
  function feedAll() {
    var here = crewHere();
    if (!S.habitatLevel) { toast("Place the habitat first."); return; }
    if (!here.length) { toast("Nobody home to feed."); return; }
    var fed = 0, line = null;
    here.slice().sort(function (a, b) { return a.full - b.full; }).forEach(function (c) {
      if (c.full > 85) return;
      var k = pickFood(c); if (!k) return;
      S.pantry[k]--; c.full = Math.min(100, c.full + CROPS[k].food * (easy() ? 14 : 12) + (easy() ? 10 : 8));
      var fav = k === CREW[c.id].fav; c.morale = Math.min(100, c.morale + (fav ? 18 : 8)); fed++;
      say(c.id, oneOf(fav ? CREW[c.id].fav_line : CREW[c.id].fed));
      if (!line) line = "<b>" + CREW[c.id].short + "</b>" + (fav ? " got their favorite!" : " ate a " + CROPS[k].name + ".");
    });
    if (!fed) { toast(foodTotal() ? "Everyone's full." : "Pantry's empty. <b>Harvest</b> something first."); return; }
    S.stats.fed += fed; var h = find("habitat", "farm"), a = h ? anchorOf(h) : { x: 0, y: 200 };
    if (S.screen === "farm") pop("Fed " + fed + "!", a.x, a.y - 170, "#bdf28a");
    gainXP(2 * fed, a.x, a.y - 60); toast(line + (fed > 1 ? " +" + (fed - 1) + " more fed." : ""));
    bump("r-crew"); save();
  }
  function loadWafer(o) {
    if (o.state !== "empty") { toast(o.state === "grey" ? "Wafer loaded. Use <b>Etch</b>." : o.state === "gold" ? "Gold! Use <b>Collect</b>." : "Etching..."); return; }
    if (S.si < WAFER.si) { toast("Need <b>" + WAFER.si + " Si</b>. Send the <b>Rover</b> to dig some."); return; }
    S.si -= WAFER.si; o.state = "grey"; var a = anchorOf(o); pop("-" + WAFER.si + " Si", a.x, a.y - 40, "#c9b2ff"); gainXP(1, a.x, a.y); bump("r-si"); save();
  }
  function etch(o) {
    if (o.state !== "grey") { toast(o.state === "empty" ? "Load a <b>Wafer</b> first." : o.state === "gold" ? "Gold! Use <b>Collect</b>." : "Already etching."); return; }
    if (!fabHas("etch")) { toast("Buy the <b>Etch Laser</b> first (Build on TerraFab)."); return; }
    if (crewFactor() <= 0) { toast(S.habitatLevel ? "The crew is too hungry to work. <b>Feed</b> them." : "No crew on shift yet. Place the habitat."); return; }
    if (power().ratio <= 0) { toast("No power. Build a <b>Solar Array</b>."); return; }
    o.state = "blue"; o.start = S.t; o.dur = etchTime(); o.prog = 0; S.stats.etched++; var a = anchorOf(o); gainXP(2, a.x, a.y); save();
  }
  function collect(o) {
    if (o.state !== "gold") { toast(o.state === "blue" ? "Still etching." : "Nothing to collect."); return; }
    var bonus = avgMorale() > 75 ? 1 : 0, n = WAFER.chips + bonus;
    S.chips += n; o.state = "empty"; S.stats.collected++; var a = anchorOf(o);
    pop("+" + n + " chips", a.x, a.y - 60, "#7ff7ff"); gainXP(4, a.x, a.y); bump("r-chips"); save();
  }
  function avgMorale() { var h = crewHere(); if (!h.length) return 0; return h.reduce(function (s, c) { return s + c.morale; }, 0) / h.length; }
  function roverTap() {
    var R = S.rover;
    if (!fabHas("rover")) { toast("Buy the <b>Rover Bay</b> first (Build on TerraFab)."); return; }
    if (S.screen !== "fab") { S.screen = "fab"; walkers = {}; renderTools(); }
    if (R.state === "home") { R.state = "out"; R.t = S.t; toast("Rover's off to the dunes to dig silicon."); save(); }
    else if (R.state === "back") { S.si += 8; R.state = "home"; var rv = find("rover", "fab"), a = rv ? anchorOf(rv) : { x: 0, y: 200 }; pop("+8 Si", a.x, a.y - 90, "#c9b2ff"); gainXP(2, a.x, a.y); bump("r-si"); save(); }
    else toast("Rover's out digging: back in " + fmtT(20000 - (S.t - R.t)) + ".");
  }
  function say(id, text) { var w = walkers[id]; if (w) w.bubble = { text: text, until: perfNow() + 3400 }; }
  function oneOf(a) { return a[(Math.random() * a.length) | 0]; }

  // A docked advisor call does not block the colony; other cards do.
  function cardBlocksPlay() { return !!(ui.card && ui.card !== "call"); }

  // ---------- tap routing ----------
  // ---------- picking: what is under the finger ----------
  // Tiles are the unit for farm tools (the diamond under the finger). A standing object
  // (pad, habitat, rover, solar, litho, etch) takes the tap only on its footprint, or on
  // an opaque pixel of its own sprite on a tile BEHIND it that nothing nearer is drawn on.
  // Open tiles in front of or beside a building always belong to the tile.
  var TALL = { pad: 1, habitat: 1, rover: 1, solar: 1, litho: 1, etch: 1 };
  var masks = {};
  function maskOf(key) {
    var s = A.get(key); if (!s || !s.img) return null;
    var m = masks[key]; if (m && m.img === s.img) return m;
    var iw = s.frames > 1 ? s.fw : (s.img.naturalWidth || s.img.width), ih = s.frames > 1 ? s.fh : (s.img.naturalHeight || s.img.height), d = null;
    try { var c = document.createElement("canvas"); c.width = iw; c.height = ih; var g = c.getContext("2d"); g.drawImage(s.img, 0, 0, iw, ih, 0, 0, iw, ih); d = g.getImageData(0, 0, iw, ih).data; } catch (e) { d = null; }
    return (masks[key] = { img: s.img, s: s, iw: iw, ih: ih, d: d });
  }
  function solidAt(key, a, wx, wy) {
    var m = maskOf(key); if (!m || !m.d) return false;
    var s = m.s, lx = (wx - a.x + s.ax) / s.w * m.iw, ly = (wy - a.y + s.ay) / s.h * m.ih;
    if (lx < 0 || ly < 0 || lx >= m.iw || ly >= m.ih) return false;
    return m.d[((ly | 0) * m.iw + (lx | 0)) * 4 + 3] > 90;
  }
  function bodyKeys(o) {
    if (o.type === "pad") {
      var ks = [A.get("fc_rocket_pad_empty") ? "fc_rocket_pad_empty" : "fc_rocket_pad"];
      if (S.rocket.state === "idle") ks.push(A.get("fc_rocket_body_idle") ? "fc_rocket_body_idle" : "fc_rocket_idle");
      return ks;
    }
    if (o.type === "habitat") return [S.habitatLevel === 2 ? "fc_building_habitat_large" : "fc_building_habitat_small"];
    if (o.type === "solar") return ["fc_building_solar_array"];
    if (o.type === "litho") return ["fc_machine_litho_h2o"];
    if (o.type === "etch") return ["fc_machine_etch_laser"];
    if (o.type === "rover") return S.rover.state === "out" ? [] : ["fc_rover_idle"];
    return [];
  }
  function depthOf(o) { var flat = o.type === "plot" || o.type === "wafer" || o.type === "conveyor"; return o.c + o.w - 1 + o.r + o.h - 1 + (flat ? -0.5 : 0) + (o.type === "pad" ? -0.4 : 0); }
  // returns { t: tile under the point, inGrid, fp: object on that tile, o: object that takes the tap, via: "footprint" | "body" | null }
  function pick(sx, sy) {
    var w = toWorld(sx, sy), t = tileAt(w.x, w.y), inGrid = t.c >= 0 && t.r >= 0 && t.c < GRID && t.r < GRID;
    var fp = inGrid ? occupied(S.screen, t.c, t.r) : null, fd = fp ? depthOf(fp) : -1e9;
    var tall = objs().filter(function (o) { return TALL[o.type]; }).sort(function (x, y) { return depthOf(y) - depthOf(x); });
    for (var i = 0; i < tall.length; i++) {
      var o = tall[i];
      if (o === fp) return { t: t, inGrid: inGrid, fp: fp, o: o, via: "footprint", w: w };
      if (depthOf(o) <= fd) continue;
      if (t.c > o.c + o.w - 1 || t.r > o.r + o.h - 1) continue; // beside or in front: that is the tile's, not the body's
      var a = anchorOf(o), ks = bodyKeys(o);
      for (var k = 0; k < ks.length; k++) if (solidAt(ks[k], a, w.x, w.y)) return { t: t, inGrid: inGrid, fp: fp, o: o, via: "body", w: w };
    }
    return { t: t, inGrid: inGrid, fp: fp, o: fp, via: fp ? "footprint" : null, w: w };
  }
  function activate(hit, tool) {
    if (hit.type === "plot") {
      if (plotReady(hit) && tool !== "plow") return harvest(hit);
      if (tool === "harvest" || hit.withered) return harvest(hit);
      if (tool === "seed" || (!hit.crop && tool !== "plow")) return plant(hit);
      if (hit.crop) return toast(CROPS[hit.crop].name + ": " + fmtT(hit.grow - (S.t - hit.planted)) + " to go.");
      return toast("That's a dome. Try <b>Seed</b>.");
    }
    if (hit.type === "wafer") {
      if (hit.state === "gold") return collect(hit);
      if (hit.state === "empty") return loadWafer(hit);
      if (hit.state === "grey") return etch(hit);
      return toast("Etching: " + Math.round((hit.prog || 0) * 100) + "% done.");
    }
    if (hit.type === "pad") return openCargo();
    if (hit.type === "habitat") return tool === "feed" ? feedAll() : openCrew();
    if (hit.type === "rover") return roverTap();
    if (hit.type === "solar") { var p = power(); return toast("Solar: making <b>" + p.sup + "</b> power, using <b>" + p.dem + "</b>."); }
    if (hit.type === "litho") return toast("Lithography rig: rinses wafers with recycled H₂O.");
    if (hit.type === "etch") return toast("The etch laser. Priya calls her Lucy.");
    if (hit.type === "conveyor") return toast("Conveyor to the launch pad.");
  }
  function tap(sx, sy) {
    if (cardBlocksPlay() || !S || !S.started || S.failed || titleOpen()) return;
    var pk = pick(sx, sy), t = pk.t, tool = ui.tool;
    if (tool === "move" && !ui.place) return moveTap(pk);
    if (!ui.place && pk.via === "body") return activate(pk.o, tool);
    if (!pk.inGrid) return;
    if (ui.place) {
      var b = BUILD[ui.place], spot = placeSpot(b, t);
      if (!spot) { toast("That spot's taken. Pick a glowing tile."); return; }
      place(ui.place, spot.c, spot.r); return;
    }
    var hit = pk.fp;
    if (!hit) {
      if (tool === "plow" && S.screen === "farm") plow(t.c, t.r);
      else if (S.screen === "farm") toast("Pick <b>Plow</b> to turn this into a farm dome.");
      else toast("Use <b>Build</b> to add a wafer pad here.");
      return;
    }
    activate(hit, tool);
  }

  // pointer input (touch + mouse); a tap is a press that barely moved
  var down = null, pts = {}, gest = null, panning = false;
  function npts() { var n = 0; for (var k in pts) n++; return n; }
  function twoPts() { var ks = [], k; for (k in pts) ks.push(k); if (ks.length < 2) return null; var a = pts[ks[0]], b = pts[ks[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) }; }
  function endGesture() { if (gest) { gest = null; applyView(true); } }
  cv.addEventListener("pointerdown", function (e) {
    if (ui.paused) return;
    var p = ptr(e), touch = e.pointerType !== "mouse";
    if (touch) pts[e.pointerId] = { x: p.x, y: p.y };
    if (touch && npts() >= 2) { // a second finger turns the touch into a pinch
      down = null; panning = false;
      var m = twoPts(); gest = { d: m.d, z: view.z, w: toWorld(m.x, m.y) }; return;
    }
    down = { x: p.x, y: p.y, id: e.pointerId, lx: p.x, ly: p.y };
  });
  cv.addEventListener("pointermove", function (e) {
    if (ui.paused) { ui.hover = null; return; }
    var p = ptr(e);
    if (pts[e.pointerId]) { pts[e.pointerId].x = p.x; pts[e.pointerId].y = p.y; }
    if (gest) {
      var m = twoPts(); if (!m) return;
      view.z = Math.max(1, Math.min(fit.zmax * 1.15, gest.z * m.d / gest.d));
      var z = Math.min(fit.zmax, view.z), s = fit.s * z;
      view.px = (m.x - gest.w.x * s) - (fit.cx + (fit.x - fit.cx) * z); // keep the map point under the fingers
      view.py = (m.y - gest.w.y * s) - (fit.cy + (fit.y - fit.cy) * z);
      applyView(false); return;
    }
    if (down && down.id === e.pointerId && e.pointerType !== "mouse" && view.z > 1.02) { // one finger drags a zoomed map
      var ddx = p.x - down.x, ddy = p.y - down.y;
      if (panning || ddx * ddx + ddy * ddy > 100) { panning = true; view.px += p.x - down.lx; view.py += p.y - down.ly; applyView(false); }
      if (panning) { down.lx = p.x; down.ly = p.y; }
      return;
    }
    if (e.pointerType === "mouse") { ui.ptype = "mouse"; var w = toWorld(p.x, p.y); ui.hover = tileAt(w.x, w.y); }
  });
  function liftPointer(e) { delete pts[e.pointerId]; if (gest && npts() < 2) { endGesture(); down = null; } }
  cv.addEventListener("pointerup", function (e) {
    liftPointer(e);
    if (!down || down.id !== e.pointerId) return;
    var p = ptr(e); var dx = p.x - down.x, dy = p.y - down.y; down = null;
    var wasPan = panning; panning = false;
    if (ui.paused || wasPan) return;
    ui.ptype = e.pointerType;
    if (dx * dx + dy * dy < 24 * 24) tap(p.x, p.y);
  });
  cv.addEventListener("pointercancel", function (e) { liftPointer(e); down = null; panning = false; });
  cv.addEventListener("pointerleave", function () { ui.hover = null; });
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
  document.addEventListener("dblclick", function (e) { e.preventDefault(); });

  // ---------- cards ----------
  function openCard(kind, html, cls) {
    stopFace(); ui.typing = null;
    ui.card = kind; var c = $("card"); c.className = cls || ""; c.innerHTML = html; c.hidden = false; c.onclick = null;
    $("veil").hidden = (kind === "call"); // the advisor's docked call leaves the colony visible
    $("toast").classList.toggle("nudge", kind === "call");
    paintIcons(c); syncToolState(); return c;
  }
  function closeCardQuiet() { ui.card = null; $("card").hidden = true; $("veil").hidden = true; $("toast").classList.remove("nudge"); stopFace(); ui.typing = null; syncToolState(); }
  function closeCard() { closeCardQuiet(); if (S && S.started && !titleOpen()) save(); }
  $("veil").addEventListener("click", function () { if (ui.card && ui.card !== "call" && ui.card !== "earth" && ui.card !== "fail") closeCard(); });

  function faceCanvas(c) { return c.querySelector("canvas.face"); }
  function drawFace(canvas, key, open) {
    var g = canvas.getContext("2d"); g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height);
    var hasOpen = !!A.get(key + "_open") && !(A.get(key) && A.get(key).lilah && !A.get(key + "_open").lilah);
    var s = open && hasOpen ? A.get(key + "_open") : A.get(key); if (!s) return;
    var bob = open && !hasOpen ? 4 : 0;
    g.drawImage(s.img, 0, bob, canvas.width, canvas.height);
  }
  function startFace(canvas, key) {
    stopFace(); var on = false; drawFace(canvas, key, false);
    ui.faceAnim = setInterval(function () { on = ui.typing ? !on : false; drawFace(canvas, key, on); }, 130);
  }
  function stopFace() { if (ui.faceAnim) clearInterval(ui.faceAnim); ui.faceAnim = null; }
  function typeInto(el, html, done) {
    var parts = [], re = /(<[^>]+>)|([^<])/g, m;
    while ((m = re.exec(html))) parts.push(m[1] || m[2]);
    var i = 0; ui.typing = true;
    function step() {
      if (ui.typing === false) { el.innerHTML = html; ui.typing = null; if (done) done(); return; }
      if (ui.typing === null) return;
      i = Math.min(parts.length, i + 2); el.innerHTML = parts.slice(0, i).join("");
      if (i < parts.length) setTimeout(step, 22); else { ui.typing = null; if (done) done(); }
    }
    el.onclick = function () { if (ui.typing) ui.typing = false; };
    step();
  }
  function titleOpen() { return !$("title").hidden; }

  // Advisor calls (queued). Player-facing name is ADVISOR; ids stay grok.
  function grok(mood, title, text, opts) {
    opts = opts || {};
    if (opts.warn && ui.calls.some(function (c) { return c.warn; })) return;
    ui.calls.push({ who: "grok", mood: mood, title: title, text: text, quick: opts.quick, tut: opts.tut, warn: opts.warn, setup: opts.setup, step: opts.tut ? S.tut : null });
  }
  function advisorKicker(call) { return call.warn ? ADVISOR + " · heads up" : ADVISOR + " · colony advisor"; }
  function nextCall() {
    if (ui.card || !ui.calls.length || !S.started || titleOpen()) return;
    if (S.rocket.state === "landing" && S.t < 3200 && !ui.calls[0].setup) return;
    var call = ui.calls.shift();
    if (call.who === "earth") return showEarth(call.order);
    if (call.tut && (call.step !== S.tut || tutStep().done() || (S.tut === tutIdx("launch") && S.stats.launched > 0))) return; // that step is already done
    var key = "fc_portrait_grok_" + (call.mood === "happy" ? "happy" : call.mood === "worried" ? "worried" : "talking");
    var cls = "dock" + (call.warn ? " warn" : "");
    function answer() {
      var c = openCard("call", '<button type="button" class="mini-x" id="c-x" aria-label="Dismiss">&times;</button><div class="head"><canvas class="face" width="256" height="256"></canvas><div><div class="kicker">' + advisorKicker(call) + "</div><h2>" + call.title + '</h2><div class="who">Colony channel · tap to skip</div></div></div><div class="msg"></div><div class="row end"><button type="button" class="btn ok" id="c-ok">' + (call.tut ? "On it" : "Got it") + "</button></div>", cls);
      startFace(faceCanvas(c), key);
      typeInto(c.querySelector(".msg"), call.text);
      $("c-ok").addEventListener("click", function () { if (ui.typing) { ui.typing = false; return; } closeCard(); });
      $("c-x").addEventListener("click", function (e) { e.stopPropagation(); closeCard(); });
      if (isPhone() && call.quick) { // automatic calls arrive as a small chip; tap it to read
        c.classList.add("mini");
        c.onclick = function (e) { if (c.classList.contains("mini") && !(e.target.closest && e.target.closest("button"))) c.classList.remove("mini"); };
      }
    }
    if (call.quick) return answer();
    var c = openCard("call", '<div class="head"><canvas class="face ring" width="256" height="256"></canvas><div><div class="kicker">Incoming call</div><h2>' + ADVISOR + ' is calling…</h2><div class="who">' + call.title + '</div></div></div><div class="row"><button type="button" class="btn no" id="c-no">Decline</button><button type="button" class="btn ok" id="c-yes">Answer</button></div>', cls);
    var f = faceCanvas(c); drawFace(f, key, false);
    var ringT = setInterval(function () { if (!f.isConnected) return clearInterval(ringT); drawFace(f, key, Math.floor(perfNow() / 260) % 2 === 0); }, 130);
    $("c-yes").addEventListener("click", function () { clearInterval(ringT); answer(); });
    $("c-no").addEventListener("click", function () { clearInterval(ringT); closeCard(); toast("Call declined. Tap the <b>Goal</b> chip to hear " + ADVISOR + " again."); });
  }

  // Earth transmission (Ground Control)
  function needRows(order, mode) {
    return Object.keys(order.need).map(function (k) {
      var need = order.need[k], have = k === "chips" ? S.chips : S.pantry[k], loaded = order.loaded[k] || 0, done = loaded >= need;
      var right = mode === "cargo" ? '<button type="button" class="btn small ' + (done ? "no" : "blue") + '" data-load="' + k + '"' + (done || !have ? " disabled" : "") + ">" + (done ? "Loaded" : "Load") + "</button>" : "<span></span>";
      return '<div class="item' + (done ? " done" : "") + '">' + icon(ITEM[k].icon) + '<div class="nm">' + ITEM[k].name + "<small>" + (mode === "cargo" ? "On hand: " + have : "You have " + have) + "</small></div>" + '<div class="ct">' + (mode === "cargo" ? loaded + "/" + need : "×" + need) + "</div>" + right + "</div>";
    }).join("");
  }
  function rewardRow(r) {
    return '<div class="reward"><span>' + icon("fc_ui_icon_coins") + r.coins + " coins</span><span>" + icon("fc_ui_icon_xp") + r.xp + " XP</span>" + (r.rare ? "<span>" + icon("fc_ui_icon_rare") + "Rare: Golden Fertilizer</span>" : "") + "</div>";
  }
  function showEarth(order) {
    if (!order || order !== S.order) return;
    var left = order.deadline ? order.deadline - S.t : null, urgent = left != null && left < 60000;
    var key = "fc_portrait_ground_control_" + (urgent ? "urgent" : "talking");
    var art = A.cards.fc_ui_card_earth_transmission, c;
    if (art) c = openCard("earth", '<div class="art-card earth" style="background-image:url(' + art + ')"><div class="art-title"><div class="kicker">Incoming transmission · Earth</div><h2>' + order.title + '</h2><div class="who">Ground Control · <span class="timer" id="e-timer">' + (left != null ? fmtT(left) + " to deliver" : "No rush on Cozy") + '</span></div></div><canvas class="face art-face" width="256" height="256"></canvas><div class="art-text"><div class="msg"></div></div></div>' +
      '<div class="tray"><div class="items">' + needRows(order) + "</div>" + rewardRow(order.reward) + '<div class="row"><button type="button" class="btn no" id="e-later">Later</button><button type="button" class="btn blue" id="e-load">Open cargo bay</button></div></div>', "art earth");
    else c = openCard("earth", '<div class="head"><canvas class="face" width="256" height="256"></canvas><div><div class="kicker">Incoming transmission · Earth</div><h2>' + order.title + '</h2><div class="who">Ground Control · <span class="timer" id="e-timer">' + (left != null ? fmtT(left) + " to deliver" : "No rush on Cozy") + '</span></div></div></div><div class="msg"></div><div class="items">' + needRows(order) + "</div>" + rewardRow(order.reward) + '<div class="row"><button type="button" class="btn no" id="e-later">Later</button><button type="button" class="btn blue" id="e-load">Open cargo bay</button></div>', "earth wide");
    startFace(faceCanvas(c), key);
    typeInto(c.querySelector(".msg"), order.flavor);
    order.seen = true;
    $("e-later").addEventListener("click", closeCard);
    $("e-load").addEventListener("click", function () { ui.typing = false; closeCard(); openCargo(); });
  }
  function newOrder() {
    var o;
    if (!chipsOk()) { o = S.foodOrders ? FOOD_ORDERS[1 + (S.foodOrders - 1) % (FOOD_ORDERS.length - 1)] : FOOD_ORDERS[0]; S.foodOrders++; } // no chips yet: farm orders pay for the machines
    else if (!S.chipOrders) { o = ORDERS[0]; S.chipOrders++; }
    else { var pool = ORDERS.slice(1).filter(function (x) { return x.lvl <= S.level; }); o = pool[(S.chipOrders - 1) % pool.length]; S.chipOrders++; }
    S.orderIx++;
    var need = JSON.parse(JSON.stringify(o.need)), reward = { coins: o.reward.coins, xp: o.reward.xp, rare: o.reward.rare }, flavor = o.flavor, deadline = cozy() ? null : S.t + ORDER_TIME;
    if (!cozy() && S.orderIx > 1 && o !== ORDERS[0] && FOOD_ORDERS.indexOf(o) < 0) { // the starter orders stay as written
      var q = 1 + 0.18 * Math.max(0, S.level - 1);
      Object.keys(need).forEach(function (k) { need[k] = Math.max(need[k], Math.round(need[k] * q)); });
      reward.coins = Math.round(reward.coins * (0.95 + 0.12 * Math.max(0, S.level - 1)));
      reward.xp = Math.round(reward.xp * (0.95 + 0.1 * Math.max(0, S.level - 1)));
      deadline = S.t + Math.max(150000, Math.round(ORDER_TIME * (1 - 0.08 * Math.max(0, S.level - 1))));
      var bits = Object.keys(need).map(function (k) { return "<b>" + need[k] + " " + ITEM[k].name + "</b>"; });
      if (q > 1.02) flavor = flavor + " This run: " + bits.join(" and ") + ".";
    }
    S.order = { id: o.id, title: o.title, flavor: flavor, need: need, reward: reward, loaded: {}, seen: false, deadline: deadline };
    ui.calls.push({ who: "earth", order: S.order }); save();
  }
  function cargoCount() { if (!S.order) return 0; var n = 0; for (var k in S.order.loaded) n += S.order.loaded[k]; return n; }
  function cargoNeed() { if (!S.order) return 0; var n = 0; for (var k in S.order.need) n += S.order.need[k]; return n; }
  function orderReady() { if (!S.order) return false; for (var k in S.order.need) if ((S.order.loaded[k] || 0) < S.order.need[k]) return false; return true; }

  // rocket cargo panel
  function openCargo() {
    var R = S.rocket;
    if (R.state !== "idle") { toast(R.state === "away" ? "Rocket's on the Earth run: back in " + fmtT(20000 - (S.t - R.t)) + "." : "Rocket's busy."); return; }
    if (!S.order) { toast("No Earth order yet. Ground Control will call."); return; }
    var o = S.order, slots = 6, need = Math.max(1, cargoNeed());
    var slotKeys = []; Object.keys(o.need).forEach(function (k) { var n = Math.round(slots * (o.loaded[k] || 0) / need); for (var i = 0; i < n; i++) slotKeys.push(ITEM[k].icon); });
    var bay = "", bayArt = A.cards.fc_ui_panel_cargo;
    for (var i = 0; i < slots; i++) bay += '<div class="slot' + (slotKeys[i] ? " full" : "") + '"' + (bayArt ? ' style="left:' + ((12 + i * 66) / 5.12) + '%"' : "") + ">" + (slotKeys[i] ? icon(slotKeys[i]) : "") + "</div>";
    var left = o.deadline ? o.deadline - S.t : null, ready = orderReady();
    var c = openCard("cargo", '<div class="head"><canvas class="face rocket" width="256" height="256"></canvas><div><div class="kicker">Cargo bay · launch pad</div><h2>' + o.title + '</h2><div class="who">' + cargoCount() + " of " + cargoNeed() + ' loaded · <span class="timer">' + (left != null ? fmtT(left) + " left" : "No rush on Cozy") + "</span></div></div></div>" +
      '<div class="items">' + needRows(o, "cargo") + "</div>" + rewardRow(o.reward) +
      (bayArt ? '<div class="art-bay" style="background-image:url(' + bayArt + ')">' + bay + '<button type="button" class="art-launch' + (ready ? " ready" : "") + '" id="g-launch" aria-label="Launch"' + (ready ? "" : " disabled") + '></button></div><div class="bay-hint">' + (ready ? "Cargo's in. Tap the rocket button to <b>LAUNCH</b>." : "Load the bay, then tap the rocket button to launch.") + "</div>" : '<div class="bay">' + bay + "</div>") +
      '<div class="row"><button type="button" class="btn no" id="g-close">Close</button><button type="button" class="btn blue" id="g-all"' + (ready ? " disabled" : "") + '>Load all</button>' + (bayArt ? "" : '<button type="button" class="btn go" id="g-launch"' + (ready ? "" : " disabled") + ">LAUNCH</button>") + "</div>", "wide");
    var f = faceCanvas(c), g = f.getContext("2d"); g.imageSmoothingEnabled = false;
    var sky = g.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, "#e48a62"); sky.addColorStop(1, "#f7c48e"); g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#b9592b"; g.fillRect(0, 220, 256, 36);
    var loadingBay = cargoCount() > 0;
    var rk = A.get(loadingBay ? "fc_rocket_body_loading" : "fc_rocket_body_idle") || A.get(loadingBay ? "fc_rocket_loading" : "fc_rocket_idle");
    var rpad = A.get("fc_rocket_pad_empty");
    if (rk) {
      var stackH = Math.max(rk.h, rpad ? rpad.h : 0), sc = 230 / stackH, mid = 128, base = 246;
      if (rpad) g.drawImage(rpad.img, mid - rpad.w * sc / 2, base - rpad.h * sc, rpad.w * sc, rpad.h * sc);
      g.drawImage(rk.img, mid - rk.w * sc / 2, base - rk.h * sc, rk.w * sc, rk.h * sc);
    }
    c.querySelectorAll("[data-load]").forEach(function (b) { b.addEventListener("click", function () { loadItem(b.getAttribute("data-load")); openCargo(); }); });
    $("g-all").addEventListener("click", function () { Object.keys(o.need).forEach(loadItem); openCargo(); });
    $("g-close").addEventListener("click", closeCard);
    $("g-launch").addEventListener("click", function () { if (orderReady()) launch(); });
  }
  function loadItem(k) {
    var o = S.order; if (!o) return; var need = o.need[k] - (o.loaded[k] || 0); if (need <= 0) return;
    var have = k === "chips" ? S.chips : S.pantry[k], n = Math.min(need, have); if (n <= 0) return;
    if (k === "chips") S.chips -= n; else S.pantry[k] -= n;
    o.loaded[k] = (o.loaded[k] || 0) + n; save();
  }
  function unloadAll() { var o = S.order; if (!o) return; for (var k in o.loaded) { if (k === "chips") S.chips += o.loaded[k]; else S.pantry[k] += o.loaded[k]; } o.loaded = {}; }
  function launch() {
    closeCard(); var o = S.order;
    S.rocket = { state: "launching", t: S.t }; S.stats.launched++; if (o.need.chips) S.stats.chipShips++;
    S.pendingReward = o.reward; S.order = null;
    toast("3… 2… 1… <b>LAUNCH!</b>", 2600); save();
  }

  // menus
  function openSeeds() {
    var html = '<div class="kicker">Seed packets</div><h2>What should we grow?</h2><div class="grid">' + CROP_ORDER.map(function (k) {
      var c = CROPS[k], locked = S.level < c.lvl;
      return '<button type="button" class="pick' + (S.seed === k ? " on" : "") + '" data-seed="' + k + '"' + (locked ? " disabled" : "") + ">" + icon("fc_ui_icon_" + c.long) + "<span><b>" + c.name + "</b><small>" + (locked ? "Unlocks at level " + c.lvl : '<span class="cost">' + c.cost + " coins</span> · " + Math.round(growTime(k) / 1000) + "s · " + c.food + " food") + "</small><small>" + c.blurb + "</small></span></button>";
    }).join("") + "</div>" + (S.rare.fert > 0 ? '<div class="row"><button type="button" class="btn ' + (S.fertOn ? "go" : "no") + '" id="s-fert">Golden Fertilizer ×' + S.rare.fert + (S.fertOn ? " · ON (next seed grows instantly)" : " · tap to use") + "</button></div>" : "");
    var c = openCard("seeds", html, "wide");
    c.querySelectorAll("[data-seed]").forEach(function (b) { b.addEventListener("click", function () { S.seed = b.getAttribute("data-seed"); ui.tool = "seed"; closeCard(); toast("Seeding <b>" + CROPS[S.seed].name + "</b>. Tap a dome."); }); });
    if ($("s-fert")) $("s-fert").addEventListener("click", function () { S.fertOn = !S.fertOn; openSeeds(); });
  }
  function openBuild() {
    if (ui.place) { ui.place = null; syncToolState(); return; }
    var kinds = S.screen === "farm" ? (S.habitatLevel ? ["solar", "plot", "upgrade"] : ["habitat", "solar", "plot"]) : FAB_KINDS.slice();
    var html = '<div class="kicker">Build · ' + (S.screen === "farm" ? "Farm" : "TerraFab") + '</div><h2>Build something</h2><div class="grid">' + kinds.map(function (k) {
      var b = BUILD[k], free = (k === "habitat") || (b.firstFree && !S.built[k]), cost = free ? 0 : b.cost;
      var why = unlockWhy(k), built = b.max && count(k, S.screen) >= b.max;
      var dis = !!why || (k === "upgrade" && S.habitatLevel !== 1) || built;
      var note = why ? '<span class="lock">Locked</span> · ' + why : built && b.max === 1 ? "Built" : k === "upgrade" && S.habitatLevel === 2 ? "Done!" : (cost ? '<span class="cost">' + cost + " coins</span>" + (S.coins < cost ? " · need " + (cost - S.coins) + " more" : "") : '<span class="cost">Free</span>');
      return '<button type="button" class="pick" data-build="' + k + '"' + (dis ? " disabled" : "") + ">" + icon(b.icon) + "<span><b>" + b.name + "</b><small>" + note + "</small><small>" + b.blurb + "</small></span></button>";
    }).join("") + "</div>" + (S.screen === "fab" ? '<p class="who" style="margin:12px 2px 0">Machines unlock in order as TerraFab grows. Earn coins by shipping orders to Earth.</p>' : "") + (S.screen === "farm" ? '<p class="who" style="margin:12px 2px 0">Tip: the <b>Plow</b> tool makes farm domes too.</p>' : "") + '<div class="row end"><button type="button" class="btn no" id="b-close">Close</button></div>';
    var c = openCard("build", html, "wide");
    c.querySelectorAll("[data-build]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-build"); closeCard(); if (k === "upgrade") return buyUpgrade(); ui.place = k; ui.tool = null; syncToolState(); toast("Tap a glowing spot to place the <b>" + BUILD[k].name + "</b>."); }); });
    $("b-close").addEventListener("click", closeCard);
  }
  function buyUpgrade() {
    if (S.habitatLevel !== 1) return;
    var lk = unlockWhy("upgrade"); if (lk) { toast(lk); return; }
    if (S.coins < BUILD.upgrade.cost) { toast("Habitat Upgrade costs <b>" + BUILD.upgrade.cost + " coins</b>. Ship more orders!"); return; }
    S.coins -= BUILD.upgrade.cost; S.habitatLevel = 2; S.cap = 4;
    var h = find("habitat", "farm"), a = anchorOf(h); if (S.screen === "farm") pop("Habitat Upgrade!", a.x, a.y - 230, "#ffc54a"); gainXP(20, a.x, a.y - 100);
    S.crew.forEach(function (c) { if (!c.here && c.arrived < 0) { c.here = true; c.arrived = S.t; c.full = 70; c.morale = 70; } });
    grok("happy", "New neighbors!", "Otis and Bo just stepped off the pad. <b>Otis</b> keeps the air and power running and loves Algae Bloom. <b>Bo</b> drives the rover and loves Space Potatoes. More crew means faster etching, but more mouths, so keep the domes busy.", { quick: true });
    save();
  }
  function openCrew() {
    if (!S.habitatLevel) { toast("Place the habitat first."); return; }
    var list = S.crew.filter(function (c) { return c.here || c.left; });
    var html = '<div class="kicker">Habitat · crew ' + crewHere().length + "/" + S.cap + '</div><h2>The crew</h2><div class="crew">' + list.map(function (c) {
      var d = CREW[c.id], low = c.full < 25, mood = !c.here || low ? "_sad" : "";
      var line = !c.here ? "Caught the rocket home. Might come back if there's food." : low ? oneOf(d.hungry) : c.morale > 75 ? oneOf(d.fav_line.concat(d.idle)) : oneOf(d.idle);
      return '<div class="mate' + (c.here ? "" : " away") + '"><img alt="" src="' + A.url("fc_portrait_" + c.id + mood) + '"><div><b>' + d.name + '</b> <span class="role">' + d.role + "</span><q>“" + line + '”</q><div class="bars"><span>FOOD</span><div class="bar' + (low ? " low" : "") + '"><s style="width:' + Math.round(c.full) + '%"></s></div><span>MOOD</span><div class="bar' + (c.morale < 30 ? " low" : "") + '"><s style="width:' + Math.round(c.morale) + '%"></s></div></div><small class="who">Loves ' + CROPS[d.fav].name + " · " + d.quirk + "</small></div></div>";
    }).join("") + "</div>" + '<div class="row"><button type="button" class="btn no" id="w-close">Close</button><button type="button" class="btn ok" id="w-feed">Feed the crew · ' + foodTotal() + " food</button></div>";
    openCard("crew", html, "wide");
    $("w-close").addEventListener("click", closeCard);
    $("w-feed").addEventListener("click", function () { closeCard(); feedAll(); });
  }
  function openMenu() {
    openCard("menu", '<div class="kicker">First Colony</div><h2>Colony menu</h2><div class="msg">You are in <b>' + esc(slotName(slotId)) + "</b> (" + slotId + "). Difficulty: <b>" + (cozy() ? "Cozy" : "Colony") + "</b>. Level " + S.level + ", " + S.stats.launched + " rockets launched. Three colonies can live on this device. The sim pauses when you leave, and stays paused until you resume (P).</div>" +
      '<div class="row"><button type="button" class="btn blue" id="m-slots">Switch slot</button><button type="button" class="btn ok" id="m-back">Back to Mars</button></div>' +
      '<div class="row"><button type="button" class="btn no" id="m-new">New colony</button></div>');
    $("m-back").addEventListener("click", closeCard);
    $("m-slots").addEventListener("click", function () { openFromGame("load"); });
    $("m-new").addEventListener("click", function () { openFromGame("pick"); });
  }
  function fail(why) {
    S.failed = true; save();
    var c = openCard("fail", '<div class="head"><canvas class="face" width="256" height="256"></canvas><div><div class="kicker">Colony lost</div><h2>The dome went quiet</h2></div></div><div class="msg">' + why + " You reached level " + S.level + " and launched " + S.stats.launched + " rockets.</div>" +
      '<div class="row"><button type="button" class="btn no" id="f-new">New colony</button><button type="button" class="btn ok" id="f-cozy">Keep going on Cozy</button></div><div class="row"><button type="button" class="btn blue" id="f-slots">Switch slot</button></div>', "warn");
    startFace(faceCanvas(c), "fc_portrait_grok_worried");
    $("f-new").addEventListener("click", function () { openFromGame("pick"); });
    $("f-slots") && $("f-slots").addEventListener("click", function () { openFromGame("load"); });
    $("f-cozy").addEventListener("click", function () { S.diff = "cozy"; S.failed = false; S.o2 = Math.max(S.o2, 50); S.crew.forEach(function (q) { if (q.left) { q.here = true; q.left = false; q.full = Math.max(q.full, 50); q.morale = Math.max(q.morale, 50); } }); if (S.order) S.order.deadline = null; closeCard(); });
  }

  // ---------- tutorial (the opening sequence) ----------
  var TUT = [
    { id: "habitat", goal: "Place the base habitat. Tap <b>Build</b>.", hint: { tool: "build", screen: "farm" }, done: function () { return S.habitatLevel > 0; },
      title: "Hey boss, welcome to Mars.", text: "Hey boss, welcome to Mars! I'm " + ADVISOR + ", your colony advisor. That cargo rocket brought <b>Juno</b> and <b>Priya</b>, and they'd love a roof. Tap <b>Build</b>, then a glowing spot, to set down the <b>base habitat</b>." },
    { id: "plot", goal: "Make a farm dome. Pick <b>Plow</b>, tap open ground.", hint: { tool: "plow", screen: "farm" }, done: function () { return count("plot", "farm") > 0; },
      title: "Let's grow lunch", text: "Nice digs. Now a <b>farm dome</b>: pick <b>Plow</b> and tap open ground. The first dome is on the house." },
    { id: "seed", goal: "Plant a <b>Space Potato</b>. Pick <b>Seed</b>, tap the dome.", hint: { tool: "seed", screen: "farm" }, done: function () { return S.stats.planted > 0; },
      title: "Seeds in", text: "Pick <b>Seed</b>, choose <b>Space Potato</b>, and tap your dome. Potatoes are quick and filling. The landing battery runs the domes for now." },
    { id: "harvest", goal: "<b>Harvest</b> when the dome lights go green.", hint: { tool: "harvest", screen: "farm" }, done: function () { return S.stats.harvested > 0; },
      title: "Wait for green", text: "When the dome lights go green and it sparkles, use <b>Harvest</b>. Plow a few more domes whenever you like." },
    { id: "feed", goal: "Feed Juno and Priya. Tap <b>Feed</b>.", hint: { tool: "feed", screen: "farm" }, done: function () { return S.stats.fed > 0; },
      title: "Dinner time", text: "First harvest! Juno and Priya are starving after the trip. Tap <b>Feed</b>, or tap the habitat. Everyone has a favorite crop, and favorites lift morale more." },
    { id: "solar", goal: "Build a <b>Solar Array</b> for power.", hint: { tool: "build", screen: "farm" }, done: function () { return count("solar", "farm") > 0; },
      title: "Lights on", text: "The landing battery won't last. Tap <b>Build</b> and set down a <b>Solar Array</b>. This one's free. After that, things cost coins." },
    { id: "order", goal: "Earth is calling. Read the transmission.", hint: null, done: function () { return (S.order && S.order.seen) || S.stats.launched > 0; }, start: function () { if (!S.order && S.stats.launched === 0) newOrder(); }, title: null },
    { id: "launch", goal: "Gather the cargo, tap <b>Ship</b>, and press <b>LAUNCH</b>.", hint: { tool: "ship" }, done: function () { return S.stats.launched > 0 && S.rocket.state !== "launching"; },
      title: "Your first shipment", text: "Earth wants food! Grow what they asked for (keep planting), tap <b>Ship</b> (or the rocket), load the cargo bay, and hit <b>LAUNCH</b>. Shipping is how we earn coins." },
    { id: "litho", goal: "TerraFab is open. Hop over, <b>Build</b> the Lithography Rig (" + BUILD.litho.cost + " coins).", hint: { tool: "build", screen: "fab" }, done: function () { return fabHas("litho"); },
      title: "TerraFab is open", text: "Coins landed! Ground Control just sent the <b>TerraFab</b> plans. Hop over (bottom right), tap <b>Build</b>, and buy the <b>Lithography Rig</b> for " + BUILD.litho.cost + " coins. One machine at a time, as we earn it." },
    { id: "wafer", goal: "Build a <b>Wafer Pad</b> (free), then load a <b>Wafer</b>.", hint: { tool: "build", screen: "fab" }, done: function () { return S.fab.some(function (o) { return o.type === "wafer" && o.state !== "empty"; }) || S.stats.etched > 0; },
      title: "Wafers next", text: "The rig's humming. <b>Build</b> a wafer pad (the first is free), then use <b>Wafer</b> to load a grey wafer. Silicon in, chips out." },
    { id: "etchbuy", goal: "Buy the <b>Etch Laser</b> (" + BUILD.etch.cost + " coins). Short? Ship more food.", hint: { tool: "build", screen: "fab" }, done: function () { return fabHas("etch"); },
      title: "The Etch Laser", text: "A grey wafer needs a laser. <b>Build</b> the <b>Etch Laser</b> for " + BUILD.etch.cost + " coins. If you're short, Earth keeps ordering food: ship another." },
    { id: "etch", goal: "On TerraFab, <b>Etch</b> the grey wafer.", hint: { tool: "etch", screen: "fab" }, done: function () { return S.stats.etched > 0; },
      title: "Fed crew, working crew", text: "Now the crew can work. Pick <b>Etch</b> and tap the grey wafer. It glows <b>blue</b> while the laser works. A hungry crew can't etch, so keep them fed." },
    { id: "collect", goal: "When it turns gold, <b>Collect</b> the chips.", hint: { tool: "collect", screen: "fab" }, done: function () { return S.stats.collected > 0; },
      title: "Gold means go", text: "Etched wafers turn <b>gold</b> when ready, so tap to <b>Collect</b>. Real TerraFab chips!" },
    { id: "chipship", goal: "Earth wants chips. Load them, tap <b>Ship</b>, <b>LAUNCH</b>.", hint: { tool: "ship" }, done: function () { return S.stats.chipShips > 0 && S.rocket.state !== "launching"; },
      start: function () {
        if (S.stats.chipShips > 0) return;
        if (S.order && !S.order.need.chips && cargoCount() === 0) S.order = null; // swap a food order for the chip order
        if (!S.order && S.rocket.state === "idle") newOrder(); else if (!S.order) S.nextOrderAt = S.t + 3000;
      },
      title: "Chips for Earth", text: "Ground Control has an order for our first chips. Load them in the cargo bay and <b>LAUNCH</b>. Chip orders pay better than lunch." },
    { id: "rover", goal: "Buy the <b>Rover Bay</b> (" + BUILD.rover.cost + " coins) to dig silicon.", hint: { tool: "build", screen: "fab" }, done: function () { return fabHas("rover"); },
      title: "More silicon", text: "Every wafer eats silicon. <b>Build</b> the <b>Rover Bay</b> for " + BUILD.rover.cost + " coins, then tap the rover to send it digging." },
    { id: "conveyor", goal: "Buy the <b>Conveyor</b> (" + BUILD.conveyor.cost + " coins): the last TerraFab piece.", hint: { tool: "build", screen: "fab" }, done: function () { return fabHas("conveyor"); },
      title: "The last piece", text: "One more: the <b>Conveyor</b> carries chips to the launch pad. <b>Build</b> it for " + BUILD.conveyor.cost + " coins." },
    { id: "upgrade", goal: "Save <b>" + BUILD.upgrade.cost + " coins</b> for a Habitat Upgrade (<b>Build</b>).", hint: { tool: "build", screen: "farm" }, done: function () { return S.habitatLevel >= 2; }, start: function () { S.grace = false; },
      title: "More hands", text: "TerraFab is up and Earth keeps paying. Save <b>" + BUILD.upgrade.cost + " coins</b> for a <b>Habitat Upgrade</b> under <b>Build</b> so two more colonists can come: more workers etch faster. From here on it's for real: keep the crew fed and the air up." },
    { id: "free", goal: null, hint: null, done: function () { return false; },
      title: "Colony's breathing", text: "Four colonists, a fab, and a rocket that pays the bills. You're running the place now, boss. Bigger orders unlock as you level up." }
  ];
  function tutIdx(id) { for (var i = 0; i < TUT.length; i++) if (TUT[i].id === id) return i; return TUT.length - 1; }
  function tutStep() { return TUT[Math.min(S.tut, TUT.length - 1)]; }
  function hintFor() {
    if (setupActive()) return BUILD[S.setup[0]].screen !== S.screen ? { screen: BUILD[S.setup[0]].screen } : null;
    if (!S || S.tut >= TUT.length - 1) return null; var h = tutStep().hint; if (!h) return null;
    var id = tutStep().id;
    if (id === "wafer" && S.screen === "fab" && count("wafer", "fab") > 0) return { tool: "wafer", screen: "fab" };
    if (BUILD[id === "etchbuy" ? "etch" : id] && BUILD[id === "etchbuy" ? "etch" : id].cost && h.tool === "build" && !BUILD[id === "etchbuy" ? "etch" : id].firstFree && S.coins < BUILD[id === "etchbuy" ? "etch" : id].cost) return null; // can't afford it yet: no nudge
    return h;
  }
  function suggestSpot(kind) {
    var bs = BUILD[kind];
    if (bs && bs.spot) {
      for (var d = 0; d < 8; d++) for (var dc = -d; dc <= d; dc++) for (var dr = -d; dr <= d; dr++) if (fits(S.screen, bs.spot[0] + dc, bs.spot[1] + dr, bs.w, bs.h)) return { c: bs.spot[0] + dc, r: bs.spot[1] + dr };
      return null;
    }
    var want = { habitat: [1, 1], solar: [1, 4] }[kind]; if (!want || S.tut > tutIdx("solar")) return null;
    var b = BUILD[kind];
    for (var d = 0; d < 6; d++) for (var dc = -d; dc <= d; dc++) for (var dr = -d; dr <= d; dr++) if (fits(S.screen, want[0] + dc, want[1] + dr, b.w, b.h)) return { c: want[0] + dc, r: want[1] + dr };
    return null;
  }
  function tickTutorial() {
    if (setupActive()) return; // the tutorial starts once the launch pad is down
    if (S.rocket.state === "landing" && S.tut === 0) return;
    var moved = false;
    for (var guard = 0; guard < 24; guard++) { // steps the colony has already done are skipped silently
      var st = tutStep();
      if (S.tutShown !== S.tut) {
        S.tutShown = S.tut;
        if (st.start) st.start();
        if (st.title && !st.done()) grok(st.id === "free" || st.id === "upgrade" || st.id === "litho" ? "happy" : "talking", st.title, st.text, { tut: true, quick: st.id !== "habitat" && st.id !== "litho" && st.id !== "upgrade" });
      }
      if (S.tut < TUT.length - 1 && st.done()) { S.tut++; moved = true; } else break;
    }
    if (moved) save();
  }
  function replayGoal() { if (setupActive()) { toast(setupGoal()); return; } var st = tutStep(); if (st && st.title) grok("talking", st.title, st.text, { quick: true, tut: true }); else if (S.order) ui.calls.push({ who: "earth", order: S.order }); }

  // ---------- simulation ----------
  function sim(dt, offline) {
    S.t += dt;
    var sec = dt / 1000, pw = power(), here = crewHere();
    S.farm.forEach(function (o) {
      if (o.type !== "plot" || !o.crop || o.withered) return;
      if (pw.ratio < 1 && !plotReady(o)) o.planted += dt * (1 - (0.35 + 0.65 * pw.ratio)); // low power slows growth
      if (!cozy() && !S.grace && S.t - o.planted > o.grow + witherAfter()) { o.withered = true; if (!offline) grok("worried", "A crop withered", "A " + CROPS[o.crop].name + " sat too long and withered. <b>Harvest</b> clears the plot.", { warn: true, quick: true }); }
    });
    var cf = crewFactor();
    S.fab.forEach(function (o) {
      if (o.type !== "wafer" || o.state !== "blue") return;
      o.prog = (o.prog || 0) + dt * Math.min(1.6, cf) * pw.ratio / o.dur;
      if (o.prog >= 1) { o.state = "gold"; o.prog = 0; }
    });
    if (S.rover.state === "out" && S.t - S.rover.t >= 20000) S.rover.state = "back";
    var R = S.rocket, el = S.t - R.t;
    if (R.state === "landing" && el >= 3000) {
      S.rocket = { state: "idle", t: S.t };
      S.crew.forEach(function (c) { if (c.left && !c.here && foodTotal() >= 6 && crewHere().length < S.cap) { c.here = true; c.left = false; c.full = 60; c.morale = 50; if (!offline) toast("<b>" + CREW[c.id].short + "</b> came back on the rocket!"); } });
    }
    if (R.state === "launching" && el >= 3200) {
      S.rocket = { state: "away", t: S.t };
      var rw = S.pendingReward; S.pendingReward = null;
      if (rw) { var pd = find("pad", S.screen) || find("pad", "farm"), pad = pd ? anchorOf(pd) : { x: 0, y: 200 }; gainCoins(rw.coins, pad.x, pad.y - 220); gainXP(rw.xp, pad.x, pad.y - 170); if (rw.rare) { S.rare.fert++; pop("Rare: Golden Fertilizer", pad.x, pad.y - 300, "#ffe08a"); } }
      S.nextOrderAt = S.t + 12000;
    }
    if (R.state === "away" && el >= 20000) S.rocket = { state: "landing", t: S.t };
    if (!S.order && S.nextOrderAt >= 0 && S.t >= S.nextOrderAt && S.rocket.state === "idle" && S.tut >= tutIdx("launch")) { S.nextOrderAt = -1; newOrder(); }
    if (S.order && S.order.deadline && S.t > S.order.deadline) {
      unloadAll(); S.order = null; S.nextOrderAt = S.t + 20000;
      here.forEach(function (c) { c.morale = Math.max(0, c.morale - 6); });
      if (!offline) grok("worried", "Order expired", "Earth's order timed out, boss. The cargo went back on the shelves. Ground Control will send another soon.", { warn: true, quick: true });
    }
    var floorFull = S.grace || cozy() ? 8 : 0, floorMor = S.grace ? 30 : cozy() ? 20 : 0;
    if (offline) { floorFull = Math.max(floorFull, 10); floorMor = Math.max(floorMor, 25); }
    var eat = hungerRate();
    if (S.habitatLevel) here.forEach(function (c) {
      c.full = Math.max(floorFull, c.full - eat * sec);
      if (c.full > 50) c.morale = Math.min(100, c.morale + 0.05 * sec);
      else if (c.full < 20) c.morale = Math.max(floorMor, c.morale - (easy() ? (c.full <= 0 ? 0.6 : 0.25) : (c.full <= 0 ? 0.85 : 0.4)) * sec);
      else if (!easy() && c.full <= 50) c.morale = Math.max(floorMor, c.morale - 0.08 * sec);
      if (!S.grace && !cozy() && c.morale <= 0 && !offline) { c.here = false; c.left = true; grok("worried", CREW[c.id].short + " left", "<b>" + CREW[c.id].name + "</b> was too hungry and unhappy, and caught the next rocket home. Keep food coming and they might come back.", { warn: true, quick: true }); }
    });
    var grow = S.farm.filter(function (o) { return o.type === "plot" && o.crop && !o.withered; });
    var o2 = grow.reduce(function (s, o) { return s + (o.crop === "algae" ? 0.1 : (cozy() ? 0.035 : 0.03)); }, 0);
    if (S.habitatLevel) o2 += (S.habitatLevel === 2 ? (cozy() ? 0.1 : 0.09) : (cozy() ? 0.06 : 0.05)) * (1 + Math.min(1, pw.ratio * 1.25));
    o2 -= (easy() ? 0.06 : 0.09) * (S.habitatLevel ? here.length : 0);
    if (!easy() && S.habitatLevel) {
      o2 -= 0.01 * S.farm.filter(function (o) { return o.type === "plot"; }).length;
      o2 -= 0.025 * count("wafer", "fab");
      if (isStorm()) o2 -= 0.04;
    }
    var o2floor = S.grace ? 30 : cozy() ? 15 : offline ? 10 : 0;
    S.o2 = Math.max(Math.min(o2floor, S.o2), Math.min(100, S.o2 + o2 * sec));
    if (!offline && !S.grace && !cozy() && !S.failed) {
      if (S.o2 <= 0) fail("The O₂ ran out. Algae Bloom and growing domes keep the air up, and the scrubbers need power.");
      else if (S.habitatLevel && crewHere().length === 0 && S.crew.some(function (c) { return c.left; })) fail("Everyone left on the rocket home. Hungry crews don't stay.");
    }
    tickStorm(offline);
  }
  function tickStorm(offline) {
    if (cozy() || S.grace || S.tut < tutIdx("free") || S.failed) return;
    if (S.nextStormAt == null || S.nextStormAt < 0) S.nextStormAt = S.t + 50000 + Math.random() * 40000;
    if (S.event && S.event.type === "storm" && S.t >= S.event.until) {
      S.event = null; S.nextStormAt = S.t + 70000 + Math.random() * 50000; S.stormWarned = false;
      if (!offline) toast("The dust is settling. Solar's back.");
    }
    if (offline) return; // don't start a storm during offline catch-up
    if (!S.event && S.t >= S.nextStormAt - 8000 && S.t < S.nextStormAt && !S.stormWarned) {
      S.stormWarned = true; toast("Dust storm incoming…");
    }
    if (!S.event && S.t >= S.nextStormAt) {
      S.event = { type: "storm", until: S.t + 18000 + Math.random() * 10000 };
      S.stormWarned = false;
      if (!S.warnAt.stormIntro) {
        S.warnAt.stormIntro = S.t;
        grok("worried", "Dust storm", "A dust storm's rolling in. Solar arrays will barely sip power for a little while. Pause a long etch if you need to, and watch the air.", { warn: true, quick: true });
      } else toast("Dust storm! Solar's down to a trickle.");
    }
  }
  function warnings() {
    if (S.grace && S.tut < tutIdx("feed")) return;
    function once(k, ms, fn) { if (S.t - (S.warnAt[k] == null ? -1e12 : S.warnAt[k]) > ms) { S.warnAt[k] = S.t; fn(); } }
    var pw = power();
    if (pw.ratio < 0.7 && pw.dem > 0) once("pwr", 90000, function () { grok("worried", "Power's low", "We're making <b>" + pw.sup + "</b> power and using <b>" + pw.dem + "</b>, so everything slows down. <b>Build</b> another Solar Array.", { warn: true }); });
    if (S.o2 < 30 && !cozy() && !S.grace) once("o2", 60000, function () { grok("worried", "O₂ dropping", "Air's at <b>" + Math.round(S.o2) + "%</b>. Plant <b>Algae Bloom</b> and keep the domes growing. Picking algae gives a big O₂ boost.", { warn: true }); });
    var hungry = crewHere().filter(function (c) { return c.full < 15; });
    if (hungry.length && S.habitatLevel && S.tut > tutIdx("feed")) once("food", 70000, function () { grok("worried", "Hungry crew", "<b>" + hungry.map(function (c) { return CREW[c.id].short; }).join(" and ") + "</b> " + (hungry.length > 1 ? "are" : "is") + " running on fumes. Harvest and tap <b>Feed</b>." + (cozy() ? "" : " Hungry crew lose morale and can leave."), { warn: true }); });
    if (S.si < WAFER.si && S.rover.state === "home" && S.built.wafer) once("si", 80000, function () { grok("talking", "Out of silicon", "No silicon left for wafers. Tap the <b>Rover</b> on TerraFab to dig more.", { warn: true }); });
    if (!cozy() && !S.grace) {
      var ripe = S.farm.filter(function (o) { return o.type === "plot" && o.crop && !o.withered && plotReady(o) && (o.grow + witherAfter() - (S.t - o.planted)) < 12000; })[0];
      if (ripe) once("wither", 25000, function () { grok("worried", "Crops won't wait", "A " + CROPS[ripe.crop].name + " is about to wither. <b>Harvest</b> it before the dome goes brown.", { warn: true, quick: true }); });
    }
  }
  function chatter(now) {
    if (!S.habitatLevel || cardBlocksPlay()) return;
    if (!chatter.next) chatter.next = now + 6000;
    if (now > chatter.next) {
      chatter.next = now + 10000 + Math.random() * 9000;
      var here = crewHere().filter(function (c) { return walkers[c.id]; }); if (!here.length) return; var c = oneOf(here), d = CREW[c.id];
      say(c.id, c.full < 25 ? oneOf(d.hungry) : oneOf(d.idle));
    }
  }

  // ---------- HUD ----------
  var hudT = 0;
  function hud(now) {
    if (now - hudT < 200) return; hudT = now;
    var pw = power();
    $("r-coins").querySelector("b").textContent = S.coins;
    $("r-food").querySelector("b").textContent = foodTotal();
    var o2 = $("r-o2"); o2.querySelector("em b").textContent = Math.round(S.o2) + "%"; o2.querySelector("s").style.width = Math.round(S.o2) + "%"; o2.classList.toggle("low", S.o2 < 40); o2.classList.toggle("warn", S.o2 < 25 && !cozy());
    var pe = $("r-pwr"); pe.querySelector("b").textContent = (pw.dem || pw.sup ? pw.pct : 0) + "%"; pe.classList.toggle("warn", pw.dem > 0 && pw.ratio < 0.7);
    var fo = fabOpen(); $("r-si").hidden = !fo; $("r-chips").hidden = !fo;
    $("r-si").querySelector("b").textContent = S.si;
    $("r-chips").querySelector("b").textContent = S.chips;
    var crew = $("r-crew"); crew.querySelector("b").textContent = (S.habitatLevel ? crewHere().length : 0) + "/" + S.cap; var hungryCrew = S.habitatLevel > 0 && crewHere().some(function (c) { return c.full < 15; }); crew.classList.toggle("warn", hungryCrew); $("b-more").classList.toggle("warn", hungryCrew);
    var lo = LEVELS[S.level - 1] || 0, hi = LEVELS[S.level] || (lo + 500);
    var xp = $("r-xp"); xp.querySelector("em b").textContent = S.level + " · " + S.xp + "/" + hi + " XP"; xp.querySelector("s").style.width = Math.round(100 * (S.xp - lo) / (hi - lo)) + "%";
    var st = tutStep(), g = $("goal"), gtxt = setupActive() ? setupGoal() : (st && st.goal && S.tut < TUT.length - 1 ? st.goal : null);
    if (gtxt) { g.hidden = false; var sp = g.querySelector("span"); if (sp.innerHTML !== gtxt) sp.innerHTML = gtxt; } else g.hidden = true;
    var ob = $("b-order");
    if (S.order) { ob.hidden = false; ob.querySelector("b").textContent = S.order.deadline ? fmtT(S.order.deadline - S.t) : "Cozy"; ob.classList.toggle("ping", orderReady() || !S.order.seen); ob.querySelector("span").textContent = orderReady() ? "Ready to launch!" : S.order.title; }
    else if (S.rocket.state === "away" || S.rocket.state === "launching") { ob.hidden = false; ob.classList.remove("ping"); ob.querySelector("span").textContent = "Rocket to Earth"; ob.querySelector("b").textContent = S.rocket.state === "away" ? fmtT(20000 - (S.t - S.rocket.t)) : "liftoff"; }
    else ob.hidden = true;
    if (ui.toastUntil && now > ui.toastUntil) { $("toast").hidden = true; ui.toastUntil = 0; }
    var tm = $("e-timer"); if (tm && S.order && S.order.deadline) tm.textContent = fmtT(S.order.deadline - S.t) + " to deliver";
    syncToolState();
  }

  // ---------- loop ----------
  var last = 0, saveT = 0;
  function frame(now) {
    var dt = last ? Math.min(250, now - last) : 16; last = now;
    if (S && S.started && !titleOpen() && !S.failed) {
      var cardHold = cardBlocksPlay();
      var padFirst = setupActive() && S.setup[0] === "pad"; // nothing runs before the pad is placed
      if (!ui.paused && !cardHold && !padFirst) { var gdt = dt * SPEED; while (gdt > 0) { var step = Math.min(gdt, 250); sim(step, false); gdt -= step; } }
      if (!ui.paused) {
        setupSync(); tickTutorial(); warnings(); nextCall(); chatter(now);
        if (now - saveT > 3000) { saveT = now; save(); }
      }
    }
    if (S) {
      var cardHoldWalk = cardBlocksPlay() || titleOpen();
      if (!ui.paused && !cardHoldWalk) stepWalkers(dt);
      ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0); ctx.imageSmoothingEnabled = false;
      drawBackdrop(now);
      if (!titleOpen()) { drawToolHints(now); drawWorld(now); drawPlacement(now); drawPops(now); } // the opening shows the horizon only
      if (S.started) hud(now);
    }
    requestAnimationFrame(frame);
  }

  // ---------- boot ----------
  $("b-build").addEventListener("click", function () { if (setupActive()) { toast(setupGoal()); return; } if (!cardBlocksPlay() && S.started) { cancelMove(); ui.tool = ui.tool === "move" ? null : ui.tool; openBuild(); } });
  $("b-swap").addEventListener("click", function () { if (cardBlocksPlay()) return; S.screen = S.screen === "farm" ? "fab" : "farm"; ui.tool = null; ui.place = null; cancelMove(); walkers = {}; if (setupActive()) { $("toast").hidden = true; ui.toastUntil = 0; } renderTools(); save(); });
  $("mv-drop").addEventListener("click", function () { if (ui.moving && ui.moveTo) dropMove(ui.moveTo); });
  $("mv-cancel").addEventListener("click", function () { if (ui.moving) cancelMove(); else { ui.tool = null; syncToolState(); } });
  $("b-menu").addEventListener("click", function () { if (!cardBlocksPlay() && S.started) openMenu(); });
  $("r-crew").addEventListener("click", function () { if (!cardBlocksPlay() && S.started) openCrew(); });
  $("goal").addEventListener("click", function (e) {
    if (cardBlocksPlay()) return;
    if (isPhone() && !(e.target.closest && e.target.closest("i"))) { $("goal").classList.toggle("open"); return; } // phones: tap opens the full goal, the icon calls the advisor
    replayGoal();
  });
  $("b-more").addEventListener("click", function () { var on = !$("topbar").classList.contains("more"); $("topbar").classList.toggle("more", on); $("b-more").setAttribute("aria-expanded", on ? "true" : "false"); });
  $("b-fit").addEventListener("click", function () { view.z = 1; view.px = 0; view.py = 0; applyView(false); });
  $("b-order").addEventListener("click", function () { if (cardBlocksPlay()) return; if (S.order) { if (orderReady() || S.order.seen) openCargo(); else showEarth(S.order); } });
  function simHeld() {
    return !!(ui.paused || cardBlocksPlay());
  }
  function syncPauseUI() {
    var started = !!(S && S.started && !titleOpen());
    var ov = $("paused");
    if (ov) ov.hidden = !(ui.paused && started && !S.failed && !cardBlocksPlay() && !titleOpen());
    var btn = $("b-pause");
    if (btn) {
      btn.hidden = !started;
      btn.classList.toggle("is-paused", !!ui.paused);
      btn.setAttribute("aria-pressed", ui.paused ? "true" : "false");
      btn.setAttribute("aria-label", ui.paused ? "Resume" : "Pause");
      btn.title = ui.paused ? "Resume (P)" : "Pause (P)";
      var play = btn.querySelector(".play-icon"), pause = btn.querySelector(".pause-icon");
      if (play) play.toggleAttribute("hidden", !ui.paused);
      if (pause) pause.toggleAttribute("hidden", !!ui.paused);
    }
  }
  function setPaused(on) {
    on = !!on;
    if (!S || !S.started || titleOpen() || S.failed) return;
    ui.paused = on;
    S.paused = on;
    last = 0;
    save();
    syncPauseUI();
  }
  function togglePause() {
    if (!S || !S.started || titleOpen() || S.failed) return;
    setPaused(!ui.paused);
  }
  function autoPause() {
    if (!S || !S.started || titleOpen() || S.failed) { if (S && S.started && !titleOpen()) save(); return; }
    setPaused(true);
  }
  $("b-pause").addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); togglePause(); });
  $("b-resume").addEventListener("click", function (e) { e.preventDefault(); setPaused(false); });
  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    var t = e.target, tag = (t && t.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || (t && t.isContentEditable)) return;
    var k = e.key;
    if (titleOpen()) { openingKey(e, k); return; }
    if (k === "Escape" && ui.moving) { e.preventDefault(); cancelMove(); return; }
    if (k === "p" || k === "P") { e.preventDefault(); togglePause(); return; }
    if (k === " " || k === "Spacebar") {
      if (tag === "BUTTON" || tag === "A" || (t && t.getAttribute && t.getAttribute("role") === "button")) return;
      e.preventDefault();
      togglePause();
    }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) autoPause(); });
  window.addEventListener("blur", function () { autoPause(); });
  window.addEventListener("pagehide", autoPause);


  // ---------- slot picker ----------
  function crewCount(s) { return (s.crew || []).filter(function (c) { return c.here; }).length; }
  function fmtPlayed(ms) {
    if (!ms) return "Never";
    var d = new Date(ms), now = new Date();
    var h = d.getHours(), m = d.getMinutes(), ap = h >= 12 ? "p" : "a";
    h = h % 12 || 12;
    var t = h + ":" + (m < 10 ? "0" : "") + m + ap;
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) return "Today, " + t;
    var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return days[d.getDay()] + ", " + months[d.getMonth()] + " " + d.getDate() + ", " + t;
  }
  function slotSummary(id) {
    var raw = readSlotRaw(id), live = id === slotId && !!(S && S.started), s = live ? S : loadSlot(id);
    var unreadable = false;
    if (!s && raw) { var o = null; try { o = JSON.parse(raw); } catch (e) {} if (!(o && !o.started)) unreadable = true; } // garbage or newer-version files are never offered as open
    var empty = !s && !unreadable;
    var out = { id: id, key: slotDef(id).key, label: slotDef(id).label, name: slotName(id), empty: empty, unreadable: unreadable, failed: !!(s && s.failed), paused: !!(s && s.paused), raw: raw, state: s };
    if (empty) { out.line = "Empty: new game"; out.played = ""; return out; }
    if (unreadable) { out.line = "Can't open this file"; out.played = ""; return out; }
    var bits = [(s.diff === "cozy" ? "Cozy" : "Colony"), "Lvl " + (s.level || 1), (s.coins || 0) + " coins", crewCount(s) + "/" + (s.cap || 0) + " crew"];
    if (s.failed) bits.unshift("Colony lost");
    else if (s.setup && s.setup.length) bits.push("placing the base");
    else if (s.paused) bits.push("paused");
    out.line = bits.join(" · ");
    out.played = "Last played " + fmtPlayed(s.savedAt);
    out.level = s.level || 1; out.coins = s.coins || 0; out.crew = crewCount(s); out.cap = s.cap || 0;
    return out;
  }
  function backdrop() { var d = classicLayout(fresh("colony")); d.started = false; d.rocket = { state: "idle", t: 0 }; return d; }
  function resetRuntime() {
    walkers = {};
    ui.calls = []; ui.place = null; ui.tool = null; ui.moving = null; ui.moveTo = null; ui.hover = null; ui.typing = null;
    last = 0; closeCardQuiet();
  }
  function parkCurrent() { closeCardQuiet(); if (S && S.started) save(); }
  function enterColony(s) {
    hideTitle();
    resetRuntime();
    S = s;
    renderTools();
    ui.paused = !!S.paused; last = 0; syncPauseUI();
    if (S.failed) fail("The dome went quiet.");
    else if (setupActive()) toast(setupGoal(), 4200);
  }
  function continueSlot(id) {
    var s = loadSlot(id);
    if (!s || !s.started) return startNewIn(id, "colony");
    if (slotId !== id) parkCurrent();
    rememberSlot(id);
    enterColony(s);
  }
  function startNewIn(id, diff) {
    if (!slotSummary(id).empty) return showOpening("pick"); // New only ever fills an open file
    if (slotId !== id) parkCurrent();
    else closeCardQuiet();
    rememberSlot(id);
    hideTitle();
    resetRuntime();
    S = fresh(diff || "colony");
    ui.paused = false; S.paused = false;
    renderTools(); startSetup(); save(); syncPauseUI();
  }
  function deleteSlot(id) {
    var cur = slotId === id && S && S.started;
    wipeSlot(id);
    if (cur) { resetRuntime(); S = backdrop(); rememberSlot(id); }
  }
  // ---------- opening: click to start, then Load or New (full screen) ----------
  // Steps: start -> choice -> load | pick -> diff. ui.op.from is "boot" or "game" (hamburger, lost colony).
  // Nothing here loads a colony behind the screen, and nothing writes a save: only Continue, New and Delete act.
  var OP_DIFF = [
    { id: "cozy", name: "Cozy", text: "No losing. Crops never wither and the air never runs out." },
    { id: "colony", name: "Colony", text: "The real thing. Crops wither, O₂ and power can run out, hungry crew can leave, and dust storms cut the solar." }
  ];
  function nOf(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function opSums() { return SLOTS.map(function (sl) { return slotSummary(sl.id); }); }
  function opBrand() { return '<div class="op-brand"><span class="op-mark"><img src="icon-192.png" alt="" width="44" height="44"></span><b>First Colony</b></div>'; }
  function opTop(title, chip) { return '<div class="op-top"><button type="button" class="op-back" data-op="back" aria-label="Back">&#8249; Back</button><h2>' + title + "</h2>" + (chip ? '<span class="op-chip">' + chip + "</span>" : "<span></span>") + "</div>"; }
  function opFileRow(sum, act) {
    var live = sum.id === slotId && !!(S && S.started) && ui.op.from === "game";
    var letter = '<em class="op-letter">' + sum.id + "</em>", nm = esc(sum.name), at = ' data-slot="' + sum.id + '"';
    var cls = "op-file" + (sum.empty ? " empty" : " filled") + (live ? " live" : "");
    if (act && act.id === sum.id && act.kind === "name") {
      var named = sum.name !== sum.label;
      return '<div class="' + cls + ' editing"' + at + ">" + letter + '<label class="op-edit"><span>Name this file</span><input id="op-name-in" class="op-in" maxlength="20" autocomplete="off" value="' + esc(named ? sum.name : "") + '" placeholder="' + esc(sum.label) + '"></label>' +
        '<div class="op-acts"><button type="button" class="op-btn dim" data-op="cancel"' + at + '>Cancel</button><button type="button" class="op-btn grn" data-op="name-save"' + at + ">Save</button></div></div>";
    }
    if (act && act.id === sum.id && act.kind === "wipe") {
      return '<div class="' + cls + ' confirm"' + at + ">" + letter + '<div class="op-fbody"><b>Delete ' + nm + "?</b><span>" + esc(sum.line) + ". This cannot be undone.</span></div>" +
        '<div class="op-acts"><button type="button" class="op-btn grn" data-op="cancel"' + at + '>Keep it</button><button type="button" class="op-btn amb" data-op="wipe-yes"' + at + ">Delete it</button></div></div>";
    }
    var body = '<div class="op-fbody"><b>' + nm + (live ? ' <span class="op-tag">Playing now</span>' : "") + "</b>" + (sum.empty ? "<span>Empty</span>" : "<span>" + esc(sum.line) + "</span>" + (sum.played ? '<span class="when">' + esc(sum.played) + "</span>" : "")) + "</div>";
    var acts = '<div class="op-acts">' + (sum.empty || sum.unreadable ? "" : '<button type="button" class="op-btn pri" data-op="continue"' + at + ">" + (live ? "Resume" : "Continue") + "</button>") +
      '<button type="button" class="op-link" data-op="name"' + at + ">Name</button>" + (sum.empty ? "" : '<button type="button" class="op-link warn" data-op="wipe"' + at + ">Delete</button>") + "</div>";
    return '<div class="' + cls + '"' + at + ">" + letter + body + acts + "</div>";
  }
  function paintOpening() {
    var op = ui.op, body = $("op-body");
    $("title").setAttribute("data-step", op.step);
    $("op-start").hidden = op.step !== "start";
    body.hidden = op.step === "start";
    if (op.step === "start") { body.innerHTML = ""; return; }
    var sums = opSums(), saved = sums.filter(function (x) { return !x.empty; }), open = sums.filter(function (x) { return x.empty; }), html = "";
    if (op.step === "choice") {
      var any = saved.length > 0, latest = 0;
      saved.forEach(function (x) { if (x.state && x.state.savedAt > latest) latest = x.state.savedAt; });
      html = '<div class="op-col op-choice">' + opBrand() + '<div class="op-pair">' +
        '<button type="button" class="op-big' + (any ? " pri" : "") + '" data-op="load"><span class="op-big-k">Load</span><span class="op-big-d">Pick up a saved colony.</span><small>' + (any ? nOf(saved.length, "saved colony", "saved colonies") + (latest ? " · last played " + fmtPlayed(latest) : "") : "No saved colonies yet") + "</small></button>" +
        '<button type="button" class="op-big' + (any ? "" : " pri") + '" data-op="new"><span class="op-big-k">New</span><span class="op-big-d">Start a fresh colony.</span><small>' + (open.length ? nOf(open.length, "open file", "open files") : "All three files are in use") + "</small></button></div></div>";
    } else if (op.step === "load") {
      html = '<div class="op-col">' + opTop("Load") + '<div class="op-files">' + sums.map(function (x) { return opFileRow(x, op.action); }).join("") + "</div></div>";
    } else if (op.step === "pick") {
      html = '<div class="op-col">' + opTop("New game") + (open.length
        ? '<p class="op-lede">Pick an open file.</p><div class="op-opens">' + open.map(function (x) { return '<button type="button" class="op-open" data-op="pick" data-slot="' + x.id + '"><em class="op-letter">' + x.id + "</em><span><b>" + esc(x.name) + "</b><small>Empty file</small></span></button>"; }).join("") + "</div>"
        : '<div class="op-full"><h3>All three files are full</h3><p>A new colony needs an open file. Open Load to continue one, or delete a file there to free it up.</p><button type="button" class="op-btn pri" data-op="load">Open Load</button></div>') + "</div>";
    } else if (op.step === "diff") {
      var sl = slotSummary(op.slot);
      html = '<div class="op-col">' + opTop("New game", "File " + op.slot) + '<div class="op-diff" id="op-diff">' + OP_DIFF.map(function (d) { return '<button type="button" class="op-d' + (d.id === op.diff ? " on" : "") + '" data-op="diff" data-diff="' + d.id + '" aria-pressed="' + (d.id === op.diff ? "true" : "false") + '"><b>' + d.name + "</b><span>" + d.text + "</span></button>"; }).join("") + "</div>" +
        '<p class="op-note">You place the Launch Pad first, then build up from the farm.</p><button type="button" class="op-btn pri op-cta" id="b-start" data-op="start">Land on Mars</button></div>';
    }
    body.innerHTML = html;
    var inn = $("op-name-in");
    if (inn) {
      inn.focus(); inn.select && inn.select();
      inn.onkeydown = function (e) {
        if (e.key === "Enter") { e.preventDefault(); setSlotName(op.action.id, inn.value); op.action = null; paintOpening(); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); op.action = null; paintOpening(); }
      };
    } else {
      var pri = body.querySelector(".pri"); if (pri && pri.focus) pri.focus({ preventScroll: true });
    }
  }
  function showOpening(step, o) {
    o = o || {};
    var op = ui.op || (ui.op = { step: "start", from: "boot", entry: "choice", slot: null, diff: "colony", action: null });
    op.step = step; op.action = null;
    if (o.from) op.from = o.from;
    if (o.entry) op.entry = o.entry;
    if (o.slot !== undefined) op.slot = o.slot;
    if (o.diff) op.diff = o.diff;
    $("title").hidden = false; document.body.classList.add("opening");
    closeCardQuiet(); syncPauseUI(); paintOpening();
  }
  function hideTitle() { $("title").hidden = true; document.body.classList.remove("opening"); $("op-body").innerHTML = ""; }
  function closeOpening() { hideTitle(); last = 0; syncPauseUI(); } // back to the game as it was: pause, tool and colony untouched
  function openFromGame(entry) { // hamburger Switch slot / New colony, and the lost-colony card
    closeCardQuiet(); if (S && S.started) save();
    showOpening(entry, { from: "game", entry: entry, slot: null, diff: "colony" });
  }
  function opBack() {
    var op = ui.op;
    if (op.action) { op.action = null; return paintOpening(); }
    if (op.step === "diff") return showOpening("pick");
    if (op.step === "load" || op.step === "pick") {
      if (op.from === "game" && op.entry === op.step) { if (S && S.started) return closeOpening(); return showOpening("choice", { from: "boot", entry: "choice" }); }
      return showOpening("choice");
    }
    if (op.step === "choice") return showOpening("start");
  }
  function openingKey(e, k) {
    var op = ui.op; if (!op) return;
    if (op.step === "start") { if (k === "Enter" || k === " " || k === "Spacebar") { e.preventDefault(); showOpening("choice"); } return; }
    if (k === "Escape") { e.preventDefault(); opBack(); }
  }
  $("title").addEventListener("click", function (e) {
    var op = ui.op; if (!op) return;
    if (op.step === "start") { showOpening("choice"); return; }
    var t = e.target;
    while (t && t !== e.currentTarget && !(t.getAttribute && t.getAttribute("data-op"))) t = t.parentNode;
    if (!t || !t.getAttribute) return;
    var act = t.getAttribute("data-op"), id = t.getAttribute("data-slot");
    if (!act) return;
    e.preventDefault();
    if (act === "back") return opBack();
    if (act === "load") return showOpening("load");
    if (act === "new") return showOpening("pick");
    if (act === "pick") return showOpening("diff", { slot: id, diff: "colony" });
    if (act === "diff") { op.diff = t.getAttribute("data-diff"); $("op-diff").querySelectorAll("[data-diff]").forEach(function (b) { var on = b === t; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }); return; }
    if (act === "start") return startNewIn(op.slot, op.diff);
    if (act === "continue") { if (op.from === "game" && id === slotId && S && S.started) return closeOpening(); return continueSlot(id); }
    if (act === "name") { op.action = { kind: "name", id: id }; return paintOpening(); }
    if (act === "name-save") { var inn = $("op-name-in"); setSlotName(id, inn ? inn.value : ""); op.action = null; return paintOpening(); }
    if (act === "cancel") { op.action = null; return paintOpening(); }
    if (act === "wipe") { op.action = { kind: "wipe", id: id }; return paintOpening(); }
    if (act === "wipe-yes") { deleteSlot(id); op.action = null; return paintOpening(); }
  });


  A.load("assets/").then(function () {
    paintIcons(document);
    resize();
    slotId = rememberedSlot();
    // Pause-when-away is the model: no offline catch-up. The opening loads no colony and writes no save;
    // a colony is read only when Continue is pressed on a file.
    S = backdrop();
    renderTools(); showOpening("start", { from: "boot", entry: "choice" });
    requestAnimationFrame(frame);
    window.FC = {
      get S() { return S; }, ui: ui, art: A,
      setupActive: setupActive, canMove: canMove, fitsMove: fitsMove, walkable: function (c, r) { return walkable(S.screen, c, r); }, fit: { scale: 1, lift: 0, maxH: 0, k: function () { return 1; } }, cropKey: cropKey, pause: function (on) { if (on == null) togglePause(); else setPaused(!!on); },
      get paused() { return !!ui.paused; },
      get walkers() { return walkers; },
      tutIdx: tutIdx, unlockWhy: unlockWhy, fabOpen: fabOpen, get tutId() { return tutStep().id; },
      slots: SLOTS, get slot() { return slotId; },
      slotSummary: slotSummary, loadSlot: loadSlot, continueSlot: continueSlot, startNewIn: startNewIn,
      wipeSlot: wipeSlot, rememberSlot: rememberSlot, setSlotName: setSlotName, readSlotRaw: readSlotRaw,
      ADVISOR: ADVISOR,
      get cam() { return cam; }, pick: pick, tap: tap,
      tile: function (c, r, w, h) { var a = anchorOf({ c: c, r: r, w: w || 1, h: h || 1 }); return toScreen(a.x, a.y - TH * (w || 1) / 2); },
      at: function (o, dy) { var a = anchorOf(o); return toScreen(a.x, a.y - (dy || 0)); }
    };
  });
})();
