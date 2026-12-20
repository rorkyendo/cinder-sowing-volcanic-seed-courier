// CINDER SOWING — volcanic seed courier.
// Fly seed and fertiliser from a sloped grass strip over stepped rice
// terraces to the plots farmers mark with white cloth, ride the crater
// thermal, respect the evening katabatic wind and the ash-fog bank, and
// bring her home to the slope. Twelve monthly sorties, three airframes,
// eighteen refits, twenty-four medals, one rival.

import { clamp, lerp, TAU, fmtInt } from "./rng.js";
import { terrainHeight, PLOTS, STRIPS, stripPoint, insidePlot, VOLCANO } from "./world.js";
import { AIRFRAMES, REFITS, MEDALS, RANKS, SORTIES } from "./catalog.js";
import { aggregateRefits, newPlane, stepFlight, dropLanding, stripUnder, damageTotal } from "./physics.js";
import { VIEW, skyPalette, makeCamera, drawSky, drawTerrain, drawClouds,
  drawPlume, drawVegetation, drawStrips, drawPlots, drawRing, drawDrops,
  drawAshFog, drawGroundShadow, drawWaterAndRoads } from "./render.js";
import { drawPlane3D } from "./plane.js";
import { drawCockpit, roundRect } from "./cockpit.js";
import { drawHud, drawDivertCard } from "./hud.js";
import { drawHangar, drawDebrief, LAYOUT } from "./screens.js";
import { initAudio, updateAudio, sfx } from "./audio.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");

const state = {
  screen: "hangar",
  view: "cockpit",
  paused: false,
  time: 0,
  frameIdx: 0,
  sortieIdx: 0,
  career: {
    rank: 0, sacks: 130,
    refits: new Set(), medals: new Set(), grades: {},
    completed: 0, totalSown: 0,
  },
  fx: null,
  plane: null,
  sortie: null,
  tasks: [],
  taskIdx: 0,
  drops: [], bursts: [], popups: [],
  trace: [], traceTimer: 0, recEvents: [],
  objectiveText: "", tutorialText: "", tutorialStep: 0,
  activePlotId: null, target: null, targetOnScreen: true,
  rivalPos: null, rivalProgress: 0, rivalDone: false,
  divertPending: false, divertChoice: null,
  stats: null,
  debrief: null,
  mouse: { x: VIEW.w / 2, y: VIEW.h / 2, down: false, seen: false },
  keys: new Set(),
  message: "", messageUntil: 0,
};
state.fx = aggregateRefits(REFITS, state.career.refits);

function frame() { return AIRFRAMES[state.frameIdx]; }

function freshStats() {
  return {
    time: 0, dropsHit: 0, dropsTotal: 0, sownKg: 0, ringsHit: 0, ringsTotal: 0,
    landingGrade: null, landingSink: null, landingCross: null, landedStrip: null,
    thermalGain: 0, maxAlt: 0, crashed: false, diverted: false, pushed: false,
    raceWon: false, nightGrade: null, minFuelFrac: 1,
  };
}

// Expand a sortie definition into runtime tasks with ring orientations.
function buildTasks(sortie) {
  const tasks = [];
  let prev = { x: STRIPS[0].x, y: STRIPS[0].y, z: 400 };
  for (const t of sortie.tasks) {
    if (t.k === "ring") {
      const dx = t.x - prev.x, dy = t.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      tasks.push({ ...t, done: false, r: 44,
        normal: { x: dx / len, y: dy / len, z: 0 } });
      prev = t;
    } else if (t.k === "race") {
      t.gates.forEach((g, i) => {
        const from = i === 0 ? prev : { x: t.gates[i - 1][0], y: t.gates[i - 1][1] };
        const dx = g[0] - from.x, dy = g[1] - from.y;
        const len = Math.hypot(dx, dy) || 1;
        tasks.push({ k: "ring", race: true, x: g[0], y: g[1], z: g[2], r: 44,
          done: false, normal: { x: dx / len, y: dy / len, z: 0 } });
      });
      prev = { x: t.gates[t.gates.length - 1][0], y: t.gates[t.gates.length - 1][1] };
    } else if (t.k === "drop") {
      tasks.push({ ...t, done: false, got: 0 });
      const plot = PLOTS.find((p) => p.id === t.plot);
      prev = { x: plot.x, y: plot.y, z: terrainHeight(plot.x, plot.y) + 160 };
    } else {
      tasks.push({ ...t, done: false });
    }
  }
  return tasks;
}

function startSortie(idx) {
  state.sortieIdx = idx;
  state.sortie = SORTIES[idx];
  state.fx = aggregateRefits(REFITS, state.career.refits);
  const home = STRIPS[0];
  const start = stripPoint(home, -home.len / 2 + 70, 0);
  const f = frame();
  const cargoCap = f.hopper + state.fx.hopper;
  state.plane = newPlane(f, state.fx, {
    x: start.x, y: start.y, z: start.z + 1.6, hdg: home.hdg,
    speed: 0, throttle: 0, onGround: true,
    cargo: state.sortie.heavy ? cargoCap : Math.round(cargoCap * 0.85),
  });
  state.tasks = buildTasks(state.sortie);
  state.taskIdx = 0;
  state.drops = []; state.bursts = []; state.popups = [];
  state.trace = []; state.recEvents = []; state.traceTimer = 0;
  state.stats = freshStats();
  state.stats.ringsTotal = state.tasks.filter((t) => t.k === "ring").length;
  state.divertPending = false;
  state.divertChoice = null;
  state.rivalProgress = 0;
  state.rivalDone = false;
  state.view = "cockpit";
  state.paused = false;
  state.tutorialStep = 0;
  state.screen = "flying";
  updateObjective();
  say(`${state.sortie.month} — ${state.sortie.name}. Full throttle up the slope, rotate at 65 kt.`);
}

function say(text) {
  state.message = text;
  state.messageUntil = state.time + 5;
}

function currentTask() { return state.tasks[state.taskIdx] || null; }

function updateObjective() {
  const t = currentTask();
  state.activePlotId = null;
  state.target = null;
  if (!t) { state.objectiveText = "Sortie complete — bring her home"; return; }
  if (t.k === "ring") {
    state.objectiveText = t.race
      ? `Race gate ${state.stats.ringsHit + 1} — Sari is ${state.rivalDone ? "home" : "still flying"}`
      : `Thread the ring${t.rim ? " on the crater rim" : ""} over the terraces`;
    state.target = { x: t.x, y: t.y, z: t.z };
  } else if (t.k === "drop") {
    const plot = PLOTS.find((p) => p.id === t.plot);
    state.activePlotId = plot.id;
    state.objectiveText = `Sow ${plot.name} — ${t.got}/${t.count} sacks in (Space)`;
    state.target = { x: plot.x, y: plot.y, z: terrainHeight(plot.x, plot.y) + 60 };
  } else if (t.k === "climb") {
    state.objectiveText = `Ride the crater thermal to ${fmtInt(t.z)} m`;
    state.target = { x: VOLCANO.x, y: VOLCANO.y - VOLCANO.craterR, z: t.z };
  } else if (t.k === "divert") {
    state.objectiveText = "Ash fog ahead — make the call";
    state.target = { x: 1650, y: 1150, z: 700 };
  } else if (t.k === "land" || t.k === "nightland") {
    const strip = t.strip === "any"
      ? (state.divertChoice === "divert" ? STRIPS[1] : STRIPS[0])
      : STRIPS.find((s) => s.id === t.strip);
    state.objectiveText = t.k === "nightland"
      ? `Night ILS to ${strip.name} — follow the needles, PAPI two red two white`
      : `Land at ${strip.name}${strip.slope > 0.08 ? " (sloped, uphill)" : ""} and roll to a stop`;
    state.target = { x: strip.x, y: strip.y, z: terrainHeight(strip.x, strip.y) + 30 };
    state.targetStrip = strip;
  }
}

function popup(text, col = "rgba(255,233,187,A)") {
  state.popups.push({ text, col, x: VIEW.w / 2, y: VIEW.h * 0.36, age: 0 });
}

function completeTask() {
  const t = currentTask();
  if (t) t.done = true;
  state.taskIdx++;
  if (state.taskIdx >= state.tasks.length) finishSortie(false);
  else updateObjective();
}

function dropSeed() {
  const p = state.plane;
  if (!p || p.onGround || p.cargo < 40) {
    if (p && p.cargo < 40) say("Hopper empty — the co-op will refill you at the strip.");
    return;
  }
  p.cargo -= 40;
  state.stats.dropsTotal++;
  const land = dropLanding(p, state.fx);
  state.drops.push({
    x: p.x, y: p.y, z: p.z - 2,
    vx: Math.sin(p.hdg) * p.speed * 0.92,
    vy: Math.cos(p.hdg) * p.speed * 0.92,
    vz: p.vspeed, landX: land.x, landY: land.y, spread: land.spread,
  });
  sfx("drop");
}

function resolveDrop(d) {
  const t = currentTask();
  const plot = t && t.k === "drop" ? PLOTS.find((p) => p.id === t.plot) : null;
  const hit = plot && insidePlot(plot, d.landX, d.landY, d.spread * 0.4);
  state.bursts.push({ x: d.landX, y: d.landY, z: terrainHeight(d.landX, d.landY), age: 0, good: !!hit });
  state.recEvents.push({ at: state.stats.time, col: hit ? "#ffd65c" : "#a89880" });
  if (hit) {
    t.got++;
    state.stats.dropsHit++;
    state.stats.sownKg += 40;
    popup(`SOWN +40 kg (${t.got}/${t.count})`, "rgba(190,240,170,A)");
    sfx("sown");
    if (t.got >= t.count) completeTask();
    else updateObjective();
  } else {
    popup(plot ? "Missed the plot — lead the drop earlier" : "Seed scattered", "rgba(255,200,160,A)");
  }
}

function handleFlightEvents(events) {
  const p = state.plane;
  for (const ev of events) {
    if (ev === "liftoff") { say("Airborne. Climb over the benches, mind the stall horn."); }
    else if (ev === "bingo") { say("Fuel bingo. Whatever is left in the hopper, plan the landing."); sfx("warn"); }
    else if (ev === "flameout") { say("Engine quit — glide her to a strip or a flat bench."); sfx("warn"); }
    else if (ev === "engine-cough") { say("Engine coughing on ash — get out of the bank."); }
    else if (ev === "stall-drop") { /* buffet shake already tells the story */ }
    else if (ev === "crash") {
      state.stats.crashed = true;
      sfx("crash");
      finishSortie(true);
    } else if (ev.startsWith("touchdown:")) {
      const [, letter, sink, cross] = ev.split(":");
      state.stats.landingGrade = letter;
      state.stats.landingSink = parseFloat(sink);
      state.stats.landingCross = parseFloat(cross);
      const strip = stripUnder(p);
      state.stats.landedStrip = strip ? strip.id : null;
      state.recEvents.push({ at: state.stats.time, col: "#8fd0a8" });
      sfx("thud");
      popup(`Touchdown ${letter} · sink ${sink} m/s · crosswind ${cross} m/s`,
        letter === "S" || letter === "A" ? "rgba(190,240,170,A)" : "rgba(255,214,160,A)");
      const t = currentTask();
      if (t && (t.k === "land" || t.k === "nightland")) {
        if (strip && state.targetStrip && strip.id === state.targetStrip.id) {
          if (t.k === "nightland") state.stats.nightGrade = letter;
          say("On the strip — brake to a stop to finish the sortie.");
          state.landingTaskArmed = true;
        } else if (strip) {
          say(`That is ${strip.name}. Take off again and use ${state.targetStrip.name}.`);
        } else {
          say("Off-strip landing. If she still rolls, take off and try the strip.");
        }
      }
    }
  }
}

function updateFlying(dt) {
  const p = state.plane;
  const sortie = state.sortie;
  state.stats.time += dt;
  state.stats.maxAlt = Math.max(state.stats.maxAlt, p.z);
  state.stats.minFuelFrac = Math.min(state.stats.minFuelFrac, p.fuel / p.fuelCap);
  if (p.liftNow > 1.6 && p.vspeed > 0) state.stats.thermalGain += p.vspeed * dt;

  // Input: mouse offset steers, arrows override, W/S throttle.
  let rollIn = 0, pitchIn = 0;
  if (state.mouse.seen) {
    rollIn = clamp((state.mouse.x - VIEW.w / 2) / 330, -1, 1);
    pitchIn = clamp((VIEW.h * 0.46 - state.mouse.y) / 260, -1, 1);
  }
  if (state.keys.has("arrowleft") || state.keys.has("a")) rollIn = -1;
  if (state.keys.has("arrowright") || state.keys.has("d")) rollIn = 1;
  if (state.keys.has("arrowup")) pitchIn = 1;
  if (state.keys.has("arrowdown")) pitchIn = -1;
  let thrDelta = 0;
  if (state.keys.has("w")) thrDelta += 1;
  if (state.keys.has("s")) thrDelta -= 1;
  const input = {
    roll: rollIn, pitch: pitchIn, throttleDelta: thrDelta,
    brake: state.keys.has("b") || state.keys.has("shift"),
  };
  const env = {
    frame: frame(), fx: state.fx, hour: sortie.hour,
    wind: sortie.wind, fog: sortie.fog, t: state.time,
  };
  const events = stepFlight(p, input, env, dt);
  handleFlightEvents(events);
  if (state.screen !== "flying") return;

  // Falling sacks.
  for (const d of state.drops) {
    d.vz -= 9.8 * dt;
    d.vx = lerp(d.vx, p.windNow.x, dt * 0.6);
    d.vy = lerp(d.vy, p.windNow.y, dt * 0.6);
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    if (d.z <= terrainHeight(d.x, d.y) + 1) d.landed = true;
  }
  const landed = state.drops.filter((d) => d.landed);
  state.drops = state.drops.filter((d) => !d.landed);
  landed.forEach(resolveDrop);

  // Rival: on race sorties she flies the gates; otherwise a circuit.
  updateRival(dt);

  // Task checks.
  const t = currentTask();
  if (t) {
    if (t.k === "ring") {
      const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
      if (d < t.r + 6 && !p.onGround) {
        state.stats.ringsHit++;
        state.recEvents.push({ at: state.stats.time, col: "#ffd65c" });
        popup(t.race ? `Gate ${state.stats.ringsHit} — ${state.rivalDone ? "Sari is home" : "ahead of Sari"}` : "Ring threaded");
        sfx("ring");
        completeTask();
      }
    } else if (t.k === "climb") {
      if (p.z >= t.z) { popup(`${fmtInt(t.z)} m — the thermal did the work`); sfx("ring"); completeTask(); }
    } else if (t.k === "divert") {
      if (!state.divertPending && (p.fogNow > 0.3 || state.stats.time > 95)) {
        state.divertPending = true;
        sfx("warn");
      }
    } else if (t.k === "land" || t.k === "nightland") {
      if (state.landingTaskArmed && p.onGround && p.speed < 4) {
        state.landingTaskArmed = false;
        completeTask();
      }
    }
  }

  // Tutorial prompts for the first sortie.
  state.tutorialText = "";
  if (sortie.id === 1 && state.career.completed === 0) {
    if (p.onGround && p.speed < 4) state.tutorialText = "Hold W for full throttle — she rolls uphill";
    else if (p.onGround) state.tutorialText = "At 65 kt pull the mouse back gently to lift off";
    else if (state.taskIdx === 0) state.tutorialText = "Steer with the mouse, thread the golden ring";
    else if (currentTask()?.k === "drop") state.tutorialText = "Line up low over the glowing plot, press Space to sow";
    else if (currentTask()?.k === "land") state.tutorialText = "Land uphill on Laras Strip, B brakes, roll to a stop";
  }

  // Recorder sampling.
  state.traceTimer -= dt;
  if (state.traceTimer <= 0) {
    state.traceTimer = 0.5;
    state.trace.push({ z: p.z, v: p.speed });
    if (state.trace.length > 900) state.trace.shift();
  }
  for (const b of state.bursts) b.age += dt * 0.55;
  state.bursts = state.bursts.filter((b) => b.age < 1);
  for (const pop of state.popups) pop.age += dt;
  state.popups = state.popups.filter((pop) => pop.age < 1.9);
}

function updateRival(dt) {
  const t = state.tasks.find((x) => x.race);
  if (t) {
    const gates = state.tasks.filter((x) => x.race);
    const total = gates.length;
    state.rivalProgress = Math.min(total, state.rivalProgress + dt / 34);
    if (state.rivalProgress >= total && !state.rivalDone) {
      state.rivalDone = true;
      say("Sari has finished the gates. Bring yours home clean.");
    }
    const idx = Math.min(total - 1, Math.floor(state.rivalProgress));
    const frac = state.rivalProgress - idx;
    const from = idx === 0
      ? { x: STRIPS[0].x, y: STRIPS[0].y }
      : gates[idx - 1];
    const to = gates[idx];
    state.rivalPos = {
      x: lerp(from.x, to.x, frac), y: lerp(from.y, to.y, frac),
      z: lerp(420, to.z, frac),
    };
    if (state.stats.ringsHit >= total && !state.rivalDone) state.stats.raceWon = true;
  } else {
    const a = state.time * 0.021;
    state.rivalPos = {
      x: Math.cos(a) * 2100 - 200, y: Math.sin(a) * 2300 + 700,
      z: 780 + Math.sin(state.time * 0.11) * 130,
    };
  }
}

function finishSortie(crashed) {
  const s = state.stats;
  const p = state.plane;
  const dmg = damageTotal(p);
  let score = 100;
  score -= Math.max(0, s.time - 150) * 0.06;
  score -= dmg * 46;
  score -= (s.dropsTotal - s.dropsHit) * 4;
  if (s.landingGrade) score += { S: 8, A: 5, B: 1, C: -6, D: -14 }[s.landingGrade] || 0;
  if (crashed) score = Math.min(score, 24);
  if (s.raceWon) score += 6;
  const grade = score >= 92 ? "S" : score >= 80 ? "A" : score >= 64 ? "B"
    : score >= 46 ? "C" : "D";
  const earned = crashed ? 6 : Math.round(26 + score * 0.55 + s.dropsHit * 7);
  state.career.sacks += earned;
  if (!crashed) {
    state.career.completed++;
    const prev = state.career.grades[state.sortie.id];
    if (!prev || "SABCD".indexOf(grade) < "SABCD".indexOf(prev))
      state.career.grades[state.sortie.id] = grade;
    const doneCount = Object.keys(state.career.grades).length;
    state.career.rank = doneCount >= 11 ? 5 : doneCount >= 8 ? 4
      : doneCount >= 6 ? 3 : doneCount >= 4 ? 2 : doneCount >= 2 ? 1 : 0;
  }
  // Medals.
  const checks = {
    first: !crashed,
    bullseye: s.dropsHit >= 3,
    thermal: s.thermalGain >= 300,
    grease: s.landedStrip === "laras" && s.landingSink !== null && s.landingSink < 1,
    crosswind: s.landingCross !== null && s.landingCross >= 6 && !crashed,
    divert: s.diverted && !crashed,
    push: s.pushed && !crashed,
    night: s.nightGrade === "S" || s.nightGrade === "A",
    heavy: s.sownKg >= 500,
    rival: s.raceWon,
    frugal: !crashed && s.minFuelFrac < 0.08,
    crater: state.sortie.id === 12 && s.ringsHit >= 3,
    perfect: !crashed && s.dropsTotal >= 2 && s.dropsHit === s.dropsTotal,
    swift: !crashed && s.time > 0 && s.time < 150,
    high: s.maxAlt >= 1900,
    sgrade: grade === "S",
    undamaged: !crashed && dmg <= 0.001,
    watu: !crashed && s.landedStrip === "watu",
    rimbench: !crashed && s.landedStrip === "crater",
    rings: s.ringsHit >= 3,
    sown300: s.sownKg >= 300,
    thermal600: s.thermalGain >= 600,
    soft: s.landingSink !== null && s.landingSink < 0.5 && !crashed,
    season: Object.keys(state.career.grades).length >= 12,
  };
  const newMedals = [];
  for (const m of MEDALS) {
    if (checks[m.id] && !state.career.medals.has(m.id)) {
      state.career.medals.add(m.id);
      newMedals.push(m.name);
    }
  }
  const mins = Math.floor(s.time / 60), secs = Math.round(s.time % 60);
  state.debrief = {
    title: crashed ? "Brought her down hard" : `${state.sortie.month} — ${state.sortie.name} complete`,
    grade, earned,
    timeText: `${mins}:${String(secs).padStart(2, "0")}`,
    sownKg: s.sownKg, dropsHit: s.dropsHit, dropsTotal: Math.max(s.dropsTotal, s.dropsHit),
    ringsHit: s.ringsHit, ringsTotal: s.ringsTotal,
    landingText: crashed ? "terrain strike"
      : s.landingGrade ? `${s.landingGrade} · sink ${s.landingSink?.toFixed(1)} m/s at ${s.landedStrip || "off-strip"}`
      : "—",
    fuelFrac: p.fuel / p.fuelCap,
    rivalText: s.raceWon ? "beaten — gates yours"
      : state.tasks.some((t) => t.race) ? "Sari took the gates"
      : `${state.career.completed} sorties flown, she keeps pace`,
    damage: { ...p.damage },
    trace: state.trace,
    events: state.recEvents.map((e) => ({
      at: s.time > 0 ? e.at / s.time : 0, col: e.col,
    })),
    newMedals,
    verdict: crashed
      ? "The co-op will mend her. Walk the benches, check the wind, fly it again."
      : grade === "S" ? "Textbook sowing. The farmers will name a terrace after that landing."
      : grade === "A" ? "Clean work — seed in the plots, aeroplane in one piece."
      : "Seed delivered. The recorder shows where the minutes went; fly it tighter.",
  };
  state.screen = "debrief";
  if (newMedals.length) sfx("medal");
}

function chooseDivert(choice) {
  if (!state.divertPending) return;
  state.divertPending = false;
  state.divertChoice = choice;
  if (choice === "divert") {
    state.stats.diverted = true;
    say("Diverting to Watu Strip. Wise pilots keep aeroplanes.");
  } else {
    state.stats.pushed = true;
    say("Pushing through the ash. Watch the engine gauge like a hawk.");
  }
  completeTask();
}

// ---- Rendering -----------------------------------------------------------

function cameraFor() {
  const p = state.plane;
  if (state.screen === "hangar" || !p) {
    // Scenic backdrop: low over the mirror fields toward the cone.
    return makeCamera({ x: -1300, y: -2600, z: 540 }, 0.14, -0.01, 0);
  }
  if (state.view === "cockpit") {
    const eye = { x: p.x, y: p.y, z: p.z + 1.1 };
    return makeCamera(eye, p.hdg, p.pitch * 0.82, -p.roll * 0.82);
  }
  // Chase: close behind, above and offset to starboard, so the aircraft
  // fills the frame in three-quarter view instead of shrinking top-down.
  const back = 16.5, up = 4.4, side = 3.4;
  const camPos = {
    x: p.x - Math.sin(p.hdg) * back + Math.cos(p.hdg) * side,
    y: p.y - Math.cos(p.hdg) * back - Math.sin(p.hdg) * side,
    z: p.z + up,
  };
  const ground = terrainHeight(camPos.x, camPos.y);
  camPos.z = Math.max(camPos.z, ground + 6);
  return makeCamera(camPos, p.hdg - 0.1, -0.045 + p.pitch * 0.4, -p.roll * 0.45);
}

function render() {
  const sortie = state.sortie || SORTIES[state.sortieIdx];
  const hour = state.screen === "hangar" && !SHOT ? 8.4 : sortie.hour;
  const pal = skyPalette(hour);
  const cam = cameraFor();
  const fogBoost = state.plane ? state.plane.fogNow : 0;
  drawSky(ctx, cam, pal, hour, state.time);
  drawTerrain(ctx, cam, pal, fogBoost + (sortie.fog || 0) * 0.35);
  drawWaterAndRoads(ctx, cam, pal, state.time);
  drawClouds(ctx, cam, pal, state.time, true);
  drawStrips(ctx, cam, pal, state.plane ? state.plane.windNow : { x: -2, y: 3 }, pal.night);
  const donePlots = new Set();
  drawPlots(ctx, cam, pal, state.activePlotId, state.time, donePlots);
  drawVegetation(ctx, cam, pal);
  // Rings: current and upcoming.
  if (state.screen === "flying") {
    state.tasks.forEach((t, i) => {
      if (t.k === "ring" && !t.done && i >= state.taskIdx)
        drawRing(ctx, cam, t, state.time, i === state.taskIdx);
    });
  }
  drawDrops(ctx, cam, state.drops, state.bursts);
  // Rival aircraft in the distance.
  if (state.screen === "flying" && state.rivalPos) {
    const rp = state.rivalPos;
    const d = Math.hypot(rp.x - cam.pos.x, rp.y - cam.pos.y);
    if (d < 2600) {
      drawGroundShadow(ctx, cam, rp.x, rp.y, 9, 0.22);
      drawPlane3D(ctx, cam, {
        x: rp.x, y: rp.y, z: rp.z, hdg: Math.atan2(-(rp.x), 2400) + state.time * 0.021,
        pitch: 0.02, roll: 0.3, throttle: 0.7, speed: 42, propAngle: state.time * 40,
      }, AIRFRAMES[1], pal);
    }
  }
  if (state.screen === "flying" && state.plane) {
    const p = state.plane;
    const agl = p.z - terrainHeight(p.x, p.y);
    if (agl < 420) {
      drawGroundShadow(ctx, cam,
        p.x - pal.sunDir.x * agl * 0.35, p.y - pal.sunDir.y * agl * 0.35,
        10 + agl * 0.03, clamp(0.34 - agl * 0.0006, 0.05, 0.34));
    }
    if (state.view === "chase") drawPlane3D(ctx, cam, p, frame(), pal);
  }
  drawPlume(ctx, cam, pal, state.time);
  drawClouds(ctx, cam, pal, state.time, false);
  drawAshFog(ctx, cam, pal, state.time, sortie.fog || 0);

  if (state.screen === "hangar") {
    drawHangar(ctx, state, pal, state.time);
    return;
  }
  if (state.screen === "debrief") {
    if (state.view === "chase" && state.plane) drawPlane3D(ctx, cam, state.plane, frame(), pal);
    drawDebrief(ctx, state, pal, state.time);
    return;
  }
  // Flying overlays.
  const p = state.plane;
  if (state.view === "cockpit") drawCockpit(ctx, p, frame(), {}, state.time);
  // Target on-screen test for the edge arrow.
  if (state.target) {
    const q = cam.project(state.target.x, state.target.y, state.target.z);
    state.targetOnScreen = !!q && q.x > 60 && q.x < VIEW.w - 60 && q.y > 60 && q.y < VIEW.h - 120;
  }
  drawHud(ctx, state, state.time);
  if (state.divertPending) drawDivertCard(ctx, state, state.time);
  if (currentTask()?.k === "nightland") drawIlsNeedles(ctx);
  if (state.message && state.time < state.messageUntil && !state.divertPending) {
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    const tw = ctx.measureText(state.message).width;
    const y = state.view === "cockpit" ? VIEW.h * 0.565 : VIEW.h - 128;
    ctx.fillStyle = "rgba(16,20,18,0.78)";
    roundRect(ctx, VIEW.w / 2 - tw / 2 - 18, y, tw + 36, 32, 16); ctx.fill();
    ctx.fillStyle = "#ffe9bb";
    ctx.textAlign = "center";
    ctx.fillText(state.message, VIEW.w / 2, y + 21);
    ctx.textAlign = "left";
  }
  if (state.paused) {
    ctx.fillStyle = "rgba(10,12,10,0.55)";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = "#fff3d6";
    ctx.font = "bold 40px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PAUSED", VIEW.w / 2, VIEW.h / 2 - 8);
    ctx.font = "16px Trebuchet MS, sans-serif";
    ctx.fillText("P resume · R restart sortie · Esc hangar", VIEW.w / 2, VIEW.h / 2 + 30);
    ctx.textAlign = "left";
  }
}

// ILS localiser/glidepath needles for the night approach.
function drawIlsNeedles(ctx) {
  const p = state.plane;
  const strip = state.targetStrip || STRIPS[0];
  const dx = strip.x - p.x, dy = strip.y - p.y;
  let rel = Math.atan2(dx, dy) - p.hdg;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  const dist = Math.hypot(dx, dy);
  const idealZ = terrainHeight(strip.x, strip.y) + dist * Math.tan(0.052);
  const glideErr = clamp((p.z - idealZ) / 90, -1, 1);
  const x = VIEW.w - 118, y = 300, r = 52;
  ctx.fillStyle = "rgba(14,18,16,0.85)";
  roundRect(ctx, x - r - 14, y - r - 34, (r + 14) * 2, (r + 14) * 2 + 22, 12); ctx.fill();
  ctx.strokeStyle = "rgba(143,208,168,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#8fd0a8";
  ctx.font = "bold 12px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ILS · LARAS", x, y - r - 14);
  ctx.strokeStyle = "rgba(240,230,205,0.35)"; ctx.lineWidth = 1;
  for (const f of [-0.66, -0.33, 0, 0.33, 0.66]) {
    ctx.beginPath(); ctx.moveTo(x + f * r, y - r); ctx.lineTo(x + f * r, y + r); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - r, y + f * r); ctx.lineTo(x + r, y + f * r); ctx.stroke();
  }
  ctx.strokeStyle = "#ffd65c"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + clamp(rel * 2.2, -1, 1) * r, y - r);
  ctx.lineTo(x + clamp(rel * 2.2, -1, 1) * r, y + r);
  ctx.stroke();
  ctx.strokeStyle = "#8fd0a8";
  ctx.beginPath();
  ctx.moveTo(x - r, y - glideErr * r);
  ctx.lineTo(x + r, y - glideErr * r);
  ctx.stroke();
  ctx.textAlign = "left";
}

// ---- Input ---------------------------------------------------------------

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * VIEW.w,
    y: (e.clientY - rect.top) / rect.height * VIEW.h,
  };
}
canvas.addEventListener("mousemove", (e) => {
  const pt = canvasPoint(e);
  state.mouse.x = pt.x; state.mouse.y = pt.y; state.mouse.seen = true;
});
canvas.addEventListener("mousedown", (e) => {
  initAudio();
  const pt = canvasPoint(e);
  state.mouse.down = true;
  if (state.screen === "hangar") hangarClick(pt);
  else if (state.screen === "debrief") toHangar();
});
window.addEventListener("mouseup", () => { state.mouse.down = false; });

function hangarClick(pt) {
  LAYOUT.frameCards.forEach((c, i) => {
    if (pt.x >= c.x && pt.x <= c.x + c.w && pt.y >= c.y && pt.y <= c.y + c.h) {
      if (state.career.rank >= AIRFRAMES[i].unlockRank) { state.frameIdx = i; sfx("click"); }
      else say("That airframe unlocks at a higher rank.");
    }
  });
  LAYOUT.sortieRows.forEach((r, i) => {
    if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
      if (state.sortieIdx === i) startSortie(i);
      else { state.sortieIdx = i; sfx("click"); }
    }
  });
  LAYOUT.refitCells.forEach((c, i) => {
    if (pt.x >= c.x && pt.x <= c.x + c.w && pt.y >= c.y && pt.y <= c.y + c.h) {
      const r = REFITS[i];
      if (state.career.refits.has(r.id)) {
        state.career.refits.delete(r.id);
        state.career.sacks += r.cost;
      } else if (state.career.sacks >= r.cost) {
        state.career.refits.add(r.id);
        state.career.sacks -= r.cost;
      }
      state.fx = aggregateRefits(REFITS, state.career.refits);
      sfx("click");
    }
  });
}

function toHangar() {
  state.screen = "hangar";
  state.plane = null;
  state.sortie = null;
  state.objectiveText = "";
}

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
  initAudio();
  if (e.repeat) { state.keys.add(key); return; }
  state.keys.add(key);
  if (state.screen === "hangar") {
    if (key === "enter") startSortie(state.sortieIdx);
    else if (key === "arrowdown") state.sortieIdx = Math.min(SORTIES.length - 1, state.sortieIdx + 1);
    else if (key === "arrowup") state.sortieIdx = Math.max(0, state.sortieIdx - 1);
    else if (key === "a" || key === "d") {
      const dir = key === "d" ? 1 : -1;
      let next = (state.frameIdx + dir + AIRFRAMES.length) % AIRFRAMES.length;
      if (state.career.rank >= AIRFRAMES[next].unlockRank) state.frameIdx = next;
    }
    return;
  }
  if (state.screen === "debrief") {
    if (key === "enter" || key === "escape") toHangar();
    return;
  }
  // Flying.
  if (key === "c") state.view = state.view === "cockpit" ? "chase" : "cockpit";
  else if (key === "p") state.paused = !state.paused;
  else if (key === "r") startSortie(state.sortieIdx);
  else if (key === "escape") toHangar();
  else if (key === " ") dropSeed();
  else if (key === "f") {
    state.plane.flaps = state.plane.flaps >= 1 ? 0 : state.plane.flaps + 0.5;
    say(`Flaps ${Math.round(state.plane.flaps * 100)}%`);
  } else if (key === "1") chooseDivert("divert");
  else if (key === "2") chooseDivert("push");
});
window.addEventListener("keyup", (e) => state.keys.delete(e.key.toLowerCase()));

// ---- Staged screenshots --------------------------------------------------
// Deterministic scenes rendered by the game's own code: fixed state, fixed
// clock, no audio. Each shows a different promise of the game.

function stageShot(name) {
  state.time = 14.25;
  if (name === "hangar") {
    state.career.rank = 2;
    state.career.sacks = 214;
    state.career.completed = 5;
    state.career.grades = { 1: "A", 2: "S", 3: "B", 4: "A", 5: "B" };
    state.career.medals = new Set(["first", "bullseye", "thermal", "grease"]);
    state.career.refits = new Set(["engine", "spreader", "tundra", "gps", "winglets", "tank"]);
    state.fx = aggregateRefits(REFITS, state.career.refits);
    state.frameIdx = 1;
    state.sortieIdx = 6;
    state.screen = "hangar";
    state.sortie = SORTIES[6];
    return;
  }
  if (name === "cockpit") {
    startSortie(0);
    const p = state.plane;
    Object.assign(p, {
      x: -700, y: 60, z: 640, hdg: 0.1, pitch: 0.01, roll: -0.06,
      speed: 45, vspeed: 2.1, throttle: 0.82, onGround: false, propAngle: 0.7,
    });
    p.fuel = p.fuelCap * 0.86;
    p.windNow = { x: -1.4, y: 1.8 };
    state.tasks[0] = { ...state.tasks[0], x: -520, y: 620, z: 672, r: 46 };
    state.view = "cockpit";
    state.message = "";
    state.tutorialText = "";
    updateObjective();
    state.objectiveText = "Thread the ring over the mirror terraces";
    return;
  }
  if (name === "chase") {
    startSortie(1);
    const p = state.plane;
    const plot = PLOTS[1];
    Object.assign(p, {
      x: plot.x - 60, y: plot.y - 330, z: terrainHeight(plot.x, plot.y) + 150,
      hdg: 0.08, pitch: -0.03, roll: 0.14, speed: 41, vspeed: -0.6,
      throttle: 0.62, onGround: false, propAngle: 1.9,
    });
    p.cargo = 240;
    p.windNow = { x: -1.9, y: 2.3 };
    state.taskIdx = 0;
    state.tasks[0].got = 1;
    state.view = "chase";
    state.message = "";
    updateObjective();
    state.drops = [{
      x: plot.x - 44, y: plot.y - 268, z: terrainHeight(plot.x, plot.y) + 128,
      vx: 3, vy: 34, vz: -11, landX: plot.x, landY: plot.y, spread: 22,
    }, {
      x: plot.x - 20, y: plot.y - 150, z: terrainHeight(plot.x, plot.y) + 92,
      vx: 3, vy: 36, vz: -5, landX: plot.x, landY: plot.y, spread: 22,
    }, {
      x: plot.x - 4, y: plot.y - 42, z: terrainHeight(plot.x, plot.y) + 54,
      vx: 3, vy: 36, vz: -3, landX: plot.x, landY: plot.y, spread: 22,
    }];
    state.bursts = [{ x: plot.x - 70, y: plot.y + 30, z: terrainHeight(plot.x, plot.y), age: 0.35, good: true }];
    state.popups = [{ text: "SOWN +40 kg (1/3)", col: "rgba(190,240,170,A)", x: VIEW.w / 2, y: VIEW.h * 0.34, age: 0.4 }];
    return;
  }
  if (name === "divert") {
    startSortie(6);
    const p = state.plane;
    Object.assign(p, {
      x: 650, y: 180, z: 760, hdg: 0.82, pitch: 0.02, roll: 0.1,
      speed: 46, vspeed: 0.4, throttle: 0.74, onGround: false, propAngle: 2.6,
    });
    p.fuel = p.fuelCap * 0.44;
    p.windNow = { x: -3.4, y: 4.1 };
    p.fogNow = 0.38;
    state.taskIdx = 1;
    state.view = "chase";
    state.message = "";
    updateObjective();
    state.divertPending = true;
    return;
  }
}

// ---- Main loop -----------------------------------------------------------

let lastTs = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = SHOT ? 0 : Math.min((ts - lastTs) / 1000 || 0.016, 0.1);
  lastTs = ts;
  if (!SHOT) {
    state.time += dt;
    if (state.screen === "flying" && !state.paused) {
      const steps = Math.max(1, Math.ceil(dt / 0.033));
      for (let i = 0; i < steps && state.screen === "flying"; i++) updateFlying(dt / steps);
    }
    updateAudio(state.plane || { throttle: 0, speed: 0 },
      state.screen === "flying" && !state.paused, dt);
  }
  render();
}

if (SHOT) stageShot(SHOT);
window.__cinderSowing = { state, startSortie, dropSeed };
requestAnimationFrame(loop);
