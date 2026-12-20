// Heads-up display: altitude / speed / heading chips that are always
// readable, a small objective banner that never covers the target, a
// minimap with plots, strips and the rival, warnings, tutorial prompts
// and the divert-or-push decision card (kept under 40% of the screen).

import { clamp, TAU, pad3, fmtInt } from "./rng.js";
import { VIEW } from "./render.js";
import { roundRect } from "./cockpit.js";
import { VOLCANO, STRIPS, PLOTS, VILLAGES, ROAD, riverX, terrainHeight } from "./world.js";
import { damageTotal } from "./physics.js";

function chip(ctx, x, y, w, label, value, accent) {
  ctx.fillStyle = "rgba(16,20,18,0.78)";
  roundRect(ctx, x, y, w, 52, 9); ctx.fill();
  ctx.strokeStyle = accent || "rgba(255,214,92,0.55)";
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "rgba(240,230,205,0.72)";
  ctx.font = "bold 11px Trebuchet MS, sans-serif";
  ctx.fillText(label, x + 11, y + 19);
  ctx.fillStyle = "#fff3d6";
  ctx.font = "bold 23px Trebuchet MS, sans-serif";
  ctx.fillText(value, x + 11, y + 44);
}

export function drawHud(ctx, state, t) {
  const p = state.plane;
  const W = VIEW.w;
  const hdgDeg = ((p.hdg * 180 / Math.PI) % 360 + 360) % 360;
  const agl = Math.max(0, p.z - terrainHeight(p.x, p.y));
  chip(ctx, 18, 16, 128, "ALTITUDE m", fmtInt(p.z));
  chip(ctx, 156, 16, 128, "AIRSPEED kt", String(Math.round(p.speed * 1.944)));
  chip(ctx, 294, 16, 118, "HEADING", pad3(hdgDeg) + "°");
  chip(ctx, 422, 16, 118, "HEIGHT AGL", fmtInt(agl) + " m",
    agl < 45 && !p.onGround ? "rgba(255,90,60,0.9)" : undefined);

  // Objective banner: one slim line, top centre, below the compass strip.
  if (state.objectiveText) {
    ctx.font = "bold 16px Trebuchet MS, sans-serif";
    const tw = ctx.measureText(state.objectiveText).width;
    const bw = Math.min(tw + 44, 640);
    ctx.fillStyle = "rgba(16,20,18,0.72)";
    roundRect(ctx, W / 2 - bw / 2, 140, bw, 34, 17); ctx.fill();
    ctx.strokeStyle = "rgba(255,214,92,0.5)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#ffe9bb";
    ctx.textAlign = "center";
    ctx.fillText(state.objectiveText, W / 2, 162);
    ctx.textAlign = "left";
  }

  drawMinimap(ctx, state, t);

  // Bottom-left status stack (chase view) — cockpit has real gauges.
  if (state.view === "chase") {
    const fuelFrac = p.fuel / Math.max(p.fuelCap, 1);
    const rows = [
      ["FUEL", fuelFrac, fuelFrac < 0.18 ? "#ff5a3c" : "#8fd0a8",
        Math.round(fuelFrac * 100) + "%"],
      ["SEED", p.cargo / Math.max(p.cargoCap, 1), "#d9b96a",
        Math.round(p.cargo) + " kg"],
      ["AIRFRAME", 1 - damageTotal(p), damageTotal(p) > 0.45 ? "#ff5a3c" : "#a8c8e0",
        Math.round((1 - damageTotal(p)) * 100) + "%"],
      ["THROTTLE", p.throttle, "#ffb84e", Math.round(p.throttle * 100) + "%"],
    ];
    rows.forEach(([label, frac, col, val], i) => {
      const y = VIEW.h - 148 + i * 34;
      ctx.fillStyle = "rgba(16,20,18,0.72)";
      roundRect(ctx, 18, y, 248, 27, 7); ctx.fill();
      ctx.fillStyle = "rgba(240,230,205,0.85)";
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.fillText(label, 28, y + 18);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      roundRect(ctx, 104, y + 7, 104, 13, 4); ctx.fill();
      ctx.fillStyle = col;
      if (frac > 0.01) { roundRect(ctx, 104, y + 7, 104 * clamp(frac, 0, 1), 13, 4); ctx.fill(); }
      ctx.fillStyle = "#fff3d6";
      ctx.font = "bold 12px Trebuchet MS, sans-serif";
      ctx.fillText(val, 214, y + 18);
    });
  }

  // Warnings, stacked centre-left, never over the middle of the view.
  const warns = [];
  if (p.buffet > 0.5 && !p.onGround) warns.push(["STALL — nose down, add power", "#ff5a3c"]);
  if (p.fuel / p.fuelCap < 0.18) warns.push(["FUEL BINGO — plan the landing now", "#ffb84e"]);
  if (p.engineRough > 0.5) warns.push(["ENGINE CHOKING ON ASH", "#ff5a3c"]);
  if (p.fogNow > 0.55) warns.push(["ASH FOG — visibility collapsing", "#e8dcc0"]);
  if (agl < 40 && !p.onGround && p.vspeed < -3.4) warns.push(["SINK RATE", "#ff5a3c"]);
  warns.slice(0, 3).forEach(([text, col], i) => {
    const y = 150 + i * 38;
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(30,16,12,0.82)";
    roundRect(ctx, 18, y, tw + 34, 31, 8); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillText(text, 35, y + 21);
  });

  // Target direction arrow at the screen edge when the goal is off-view.
  if (state.target && !state.targetOnScreen) {
    const dx = state.target.x - p.x, dy = state.target.y - p.y;
    let rel = Math.atan2(dx, dy) - p.hdg;
    while (rel > Math.PI) rel -= TAU;
    while (rel < -Math.PI) rel += TAU;
    const ax = W / 2 + Math.sin(rel) * 300;
    const ay = 210 + (1 - Math.cos(rel)) * 60;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(12, 10); ctx.lineTo(0, 4); ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,214,92,0.95)";
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#ffe9bb";
    ctx.font = "bold 13px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fmtInt(Math.hypot(dx, dy)) + " m", ax, ay + 34);
    ctx.textAlign = "left";
  }

  // Floating score popups.
  for (const pop of state.popups) {
    const a = clamp(1 - pop.age / 1.8, 0, 1);
    ctx.font = "bold 21px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = `rgba(20,16,10,${a * 0.65})`;
    ctx.fillText(pop.text, pop.x + 2, pop.y - pop.age * 42 + 2);
    ctx.fillStyle = pop.col.replace("A", String(a));
    ctx.fillText(pop.text, pop.x, pop.y - pop.age * 42);
    ctx.textAlign = "left";
  }

  // Tutorial prompt (first sortie / first 30 seconds).
  if (state.tutorialText) {
    ctx.font = "bold 17px Trebuchet MS, sans-serif";
    const tw = ctx.measureText(state.tutorialText).width;
    const bw = tw + 52;
    const y = state.view === "cockpit" ? VIEW.h * 0.60 : VIEW.h - 86;
    ctx.fillStyle = "rgba(16,24,20,0.85)";
    roundRect(ctx, W / 2 - bw / 2, y, bw, 42, 21); ctx.fill();
    ctx.strokeStyle = "rgba(143,208,168,0.8)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "#dff2e2";
    ctx.textAlign = "center";
    ctx.fillText(state.tutorialText, W / 2, y + 27);
    ctx.textAlign = "left";
  }

  // Controls reminder, bottom-right, small.
  ctx.fillStyle = "rgba(240,230,205,0.66)";
  ctx.font = "12px Trebuchet MS, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Mouse/arrows steer · W/S throttle · Space sow · F flaps · C view · P pause · R restart",
    W - 16, VIEW.h - 14);
  ctx.textAlign = "left";
}

function drawMinimap(ctx, state, t) {
  const p = state.plane;
  const mx = VIEW.w - 196, my = 16, mw = 178, mh = 178;
  ctx.fillStyle = "rgba(22,34,26,0.86)";
  roundRect(ctx, mx, my, mw, mh + 24, 10); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,92,0.45)"; ctx.lineWidth = 1.4; ctx.stroke();
  const scale = mw / 8400;
  const toMap = (x, y) => [mx + mw / 2 + x * scale, my + mh / 2 - (y - 700) * scale];
  // Filled terrain: green lowlands rising to the ash cone, clipped to card.
  ctx.save();
  roundRect(ctx, mx + 3, my + 3, mw - 6, mh - 6, 8); ctx.clip();
  const land = ctx.createLinearGradient(mx, my + mh, mx, my);
  land.addColorStop(0, "#4d7a44");
  land.addColorStop(0.55, "#5d8a4c");
  land.addColorStop(1, "#7d8a68");
  ctx.fillStyle = land;
  ctx.fillRect(mx, my, mw, mh);
  // Terrace patchwork speckle south of the cone.
  for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 10; gx++) {
    const tones = ["rgba(143,206,78,0.5)", "rgba(224,184,78,0.45)",
      "rgba(191,227,232,0.55)", "rgba(47,125,46,0.5)"];
    ctx.fillStyle = tones[(gx * 7 + gy * 13) % 4];
    ctx.fillRect(mx + 6 + gx * 17 + (gy % 2) * 6, my + mh - 14 - gy * 13, 14, 9);
  }
  // River and terrace road.
  ctx.beginPath();
  for (let y = -3200; y <= 2500; y += 220) {
    const [x, yy] = toMap(riverX(y), y);
    if (y === -3200) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
  }
  ctx.strokeStyle = "rgba(150,205,220,0.95)"; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath();
  ROAD.forEach(([wx, wy], i) => {
    const [x, y] = toMap(wx, wy);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "rgba(230,205,160,0.85)"; ctx.lineWidth = 1.8; ctx.stroke();
  // Volcano cone and crater.
  const [vx, vy] = toMap(VOLCANO.x, VOLCANO.y);
  const cone = ctx.createRadialGradient(vx, vy, 2, vx, vy, 2700 * scale);
  cone.addColorStop(0, "rgba(244,160,90,0.98)");
  cone.addColorStop(0.28, "rgba(176,152,130,0.95)");
  cone.addColorStop(0.7, "rgba(120,138,96,0.75)");
  cone.addColorStop(1, "rgba(96,128,84,0.1)");
  ctx.beginPath(); ctx.arc(vx, vy, 2700 * scale, 0, TAU);
  ctx.fillStyle = cone; ctx.fill();
  ctx.beginPath(); ctx.arc(vx, vy, 5, 0, TAU);
  ctx.fillStyle = "#ff9a52"; ctx.fill();
  // Terrace arcs south of the cone.
  ctx.strokeStyle = "rgba(180,230,140,0.65)";
  for (let r = 1200; r <= 2600; r += 350) {
    ctx.beginPath();
    ctx.arc(vx, vy, r * scale, Math.PI * 0.12, Math.PI * 0.88);
    ctx.lineWidth = 2.4; ctx.stroke();
  }
  // Villages: warm rooftop clusters with tiny labels.
  ctx.font = "bold 8.5px Trebuchet MS, sans-serif";
  for (const v of VILLAGES) {
    const [x, y] = toMap(v.x, v.y);
    ctx.beginPath(); ctx.arc(x, y, Math.max(4, v.r * scale), 0, TAU);
    ctx.fillStyle = "rgba(232,196,140,0.55)"; ctx.fill();
    ctx.fillStyle = "#ffe9bb";
    const label = v.name.toUpperCase();
    if (x + 8 + ctx.measureText(label).width > mx + mw - 4) {
      ctx.textAlign = "right";
      ctx.fillText(label, x - 6, y + 3);
      ctx.textAlign = "left";
    } else {
      ctx.fillText(label, x + 6, y + 3);
    }
  }
  // Plots and strips; active plot pulses.
  for (const plot of PLOTS) {
    const [x, y] = toMap(plot.x, plot.y);
    const active = state.activePlotId === plot.id;
    ctx.fillStyle = active ? "#ffd65c" : "rgba(255,240,200,0.85)";
    ctx.fillRect(x - 4, y - 3, 8, 6);
    if (active) {
      ctx.beginPath();
      ctx.arc(x, y, 8 + 3 * Math.sin(t * 4), 0, TAU);
      ctx.strokeStyle = "rgba(255,214,92,0.9)"; ctx.lineWidth = 1.8; ctx.stroke();
    }
  }
  // Current target ring marker.
  if (state.target) {
    const [x, y] = toMap(state.target.x, state.target.y);
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, TAU);
    ctx.strokeStyle = "#ffb84e"; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU);
    ctx.fillStyle = "#fff3d6"; ctx.fill();
  }
  ctx.restore();
  for (const s of STRIPS) {
    const [x, y] = toMap(s.x, s.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-s.hdg);
    ctx.fillStyle = "#e8f2d8";
    ctx.fillRect(-2, -9, 4, 18);
    ctx.restore();
  }
  // Rival courier.
  if (state.rivalPos) {
    const [x, y] = toMap(state.rivalPos.x, state.rivalPos.y);
    ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU);
    ctx.fillStyle = "#ff7a5c"; ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#ffd9cc";
    ctx.font = "bold 10px Trebuchet MS, sans-serif";
    ctx.fillText("SARI", x + 8, y + 3);
  }
  // Player arrow.
  const [px, py] = toMap(p.x, p.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.hdg);
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = "#ffd65c"; ctx.fill();
  ctx.strokeStyle = "#241b10"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  // North mark and caption.
  ctx.fillStyle = "#ffe9bb";
  ctx.font = "bold 12px Trebuchet MS, sans-serif";
  ctx.fillText("N", mx + mw - 18, my + 18);
  ctx.font = "bold 11px Trebuchet MS, sans-serif";
  ctx.fillStyle = "rgba(240,230,205,0.8)";
  ctx.fillText("MT KELABU SOWING CHART", mx + 12, my + mh + 17);
}

// The divert-or-push card: right side, world still visible around it.
export function drawDivertCard(ctx, state, t) {
  const W = VIEW.w;
  const cw = 402, ch = 252;
  const x = W - cw - 34, y = 238;
  ctx.fillStyle = "rgba(20,17,13,0.93)";
  roundRect(ctx, x, y, cw, ch, 14); ctx.fill();
  ctx.strokeStyle = "#e8a13c"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = "#ffb84e";
  ctx.font = "bold 21px Trebuchet MS, sans-serif";
  ctx.fillText("ASH FOG AHEAD — DECIDE", x + 22, y + 38);
  ctx.fillStyle = "#f0e6cd";
  ctx.font = "15px Trebuchet MS, sans-serif";
  const lines = [
    "The bank is swallowing the eastern fields.",
    "Visibility inside: under 300 m. Ash will choke",
    "an unfiltered engine and hide the benches.",
    "",
    `Fuel ${Math.round(state.plane.fuel / state.plane.fuelCap * 100)}% · Watu Strip is clear to the south-east.`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 22, y + 68 + i * 21));
  // Two choice buttons.
  const btn = (bx, key, title, sub, col) => {
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    roundRect(ctx, bx, y + ch - 66, 172, 50, 10); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = "bold 16px Trebuchet MS, sans-serif";
    ctx.fillText(`[${key}] ${title}`, bx + 14, y + ch - 40);
    ctx.fillStyle = "rgba(240,230,205,0.8)";
    ctx.font = "12px Trebuchet MS, sans-serif";
    ctx.fillText(sub, bx + 14, y + ch - 22);
  };
  btn(x + 20, "1", "DIVERT", "land at Watu, keep the medal", "#8fd0a8");
  btn(x + cw - 192, "2", "PUSH ON", "sow through it, risk the engine", "#ff8a5c");
}
