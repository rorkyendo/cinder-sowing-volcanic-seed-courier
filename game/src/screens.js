// Hangar and debrief screens, drawn over the live mountain backdrop:
// three airframes with stat bars, the twelve-month sowing calendar,
// eighteen refits, twenty-four medals, career rank — and after a sortie, the
// flight-recorder debrief with trace graph, grade, rival comparison and
// per-part damage report.

import { clamp, TAU, fmtInt } from "./rng.js";
import { VIEW } from "./render.js";
import { roundRect } from "./cockpit.js";
import { AIRFRAMES, REFITS, MEDALS, RANKS, SORTIES, RIVAL } from "./catalog.js";
import { drawPlaneProfile } from "./plane.js";

export const LAYOUT = {
  frameCards: AIRFRAMES.map((_, i) => ({ x: 36 + i * 142, y: 356, w: 134, h: 86 })),
  sortieRows: SORTIES.map((_, i) => ({ x: 486, y: 128 + i * 40, w: 348, h: 36 })),
  refitCells: REFITS.map((_, i) => ({
    x: 862 + (i % 2) * 196, y: 128 + Math.floor(i / 2) * 47, w: 188, h: 43,
  })),
};

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = "rgba(18,20,17,0.88)";
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,92,0.4)"; ctx.lineWidth = 1.6; ctx.stroke();
  if (title) {
    ctx.fillStyle = "#ffd65c";
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    ctx.fillText(title, x + 16, y + 27);
  }
}

function statBar(ctx, x, y, w, label, frac, val) {
  ctx.fillStyle = "rgba(240,230,205,0.85)";
  ctx.font = "bold 11px Trebuchet MS, sans-serif";
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  roundRect(ctx, x + 74, y - 6, w - 128, 11, 4); ctx.fill();
  ctx.fillStyle = "#8fd0a8";
  roundRect(ctx, x + 74, y - 6, (w - 128) * clamp(frac, 0, 1), 11, 4); ctx.fill();
  ctx.fillStyle = "#fff3d6";
  ctx.font = "bold 11px Trebuchet MS, sans-serif";
  ctx.fillText(val, x + w - 48, y + 4);
}

export function drawHangar(ctx, state, pal, t) {
  const W = VIEW.w, H = VIEW.h;
  // Warm vignette over the backdrop so panels read.
  const vg = ctx.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, "rgba(24,18,12,0.42)");
  vg.addColorStop(0.5, "rgba(24,18,12,0.18)");
  vg.addColorStop(1, "rgba(24,18,12,0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // Title block.
  ctx.fillStyle = "#fff3d6";
  ctx.font = "bold 44px Trebuchet MS, sans-serif";
  ctx.fillText("CINDER SOWING", 30, 56);
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 16px Trebuchet MS, sans-serif";
  ctx.fillText("Volcanic seed courier of Mount Kelabu — 12 sorties · 3 airframes · 18 refits · 24 medals", 32, 82);
  // Career chip top-right.
  const rank = RANKS[state.career.rank];
  ctx.fillStyle = "rgba(18,20,17,0.88)";
  roundRect(ctx, W - 430, 22, 402, 58, 12); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,92,0.5)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 17px Trebuchet MS, sans-serif";
  ctx.fillText(`${rank} · ${state.career.sacks} seed sacks`, W - 408, 48);
  ctx.fillStyle = "rgba(240,230,205,0.85)";
  ctx.font = "13px Trebuchet MS, sans-serif";
  ctx.fillText(`Rival ${RIVAL.name} of ${RIVAL.home} flies the same calendar · medals ${state.career.medals.size}/24`,
    W - 408, 69);

  // Left: chosen airframe, big profile, selector cards, stat bars.
  panel(ctx, 24, 100, 446, 512, "AIRFRAME — click or A/D");
  const frame = AIRFRAMES[state.frameIdx];
  // Hangar floor glow behind the profile.
  const glow = ctx.createRadialGradient(247, 268, 20, 247, 268, 230);
  glow.addColorStop(0, "rgba(255,196,110,0.20)");
  glow.addColorStop(1, "rgba(255,196,110,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(24, 120, 446, 240);
  drawPlaneProfile(ctx, frame, 247, 252, 0.98, pal);
  ctx.fillStyle = "#fff3d6";
  ctx.font = "bold 21px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${frame.name} — ${frame.role}`, 247, 346);
  ctx.textAlign = "left";
  AIRFRAMES.forEach((f, i) => {
    const c = LAYOUT.frameCards[i];
    const locked = state.career.rank < f.unlockRank;
    const sel = i === state.frameIdx;
    ctx.fillStyle = sel ? "rgba(255,214,92,0.20)" : "rgba(255,255,255,0.05)";
    roundRect(ctx, c.x, c.y, c.w, c.h, 10); ctx.fill();
    ctx.strokeStyle = sel ? "#ffd65c" : "rgba(240,230,205,0.3)";
    ctx.lineWidth = sel ? 2.4 : 1.3; ctx.stroke();
    drawPlaneProfile(ctx, f, c.x + c.w / 2, c.y + 34, 0.27, pal);
    ctx.fillStyle = locked ? "rgba(240,230,205,0.45)" : "#fff3d6";
    ctx.font = "bold 13px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(locked ? `${f.name} · rank ${f.unlockRank + 1}` : f.name, c.x + c.w / 2, c.y + 72);
    ctx.textAlign = "left";
  });
  const fx = state.fx;
  statBar(ctx, 44, 468, 406, "CRUISE", (frame.cruise + fx.cruise) / 62, Math.round((frame.cruise + fx.cruise) * 1.944) + " kt");
  statBar(ctx, 44, 492, 406, "CLIMB", (frame.climb + fx.climb) / 8, (frame.climb + fx.climb).toFixed(1) + " m/s");
  statBar(ctx, 44, 516, 406, "HOPPER", (frame.hopper + fx.hopper) / 800, (frame.hopper + fx.hopper) + " kg");
  statBar(ctx, 44, 540, 406, "FUEL", (frame.tank + fx.tank) / 380, (frame.tank + fx.tank) + " L");
  ctx.fillStyle = "rgba(240,230,205,0.82)";
  ctx.font = "13px Trebuchet MS, sans-serif";
  wrapText(ctx, frame.blurb, 44, 572, 408, 17, 2);

  // Middle: twelve-month calendar.
  panel(ctx, 486, 100, 348, 512, "SOWING CALENDAR — click / arrows");
  SORTIES.forEach((s, i) => {
    const r = LAYOUT.sortieRows[i];
    const sel = i === state.sortieIdx;
    const done = state.career.grades[s.id];
    ctx.fillStyle = sel ? "rgba(255,214,92,0.20)" : "rgba(255,255,255,0.04)";
    roundRect(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
    if (sel) { ctx.strokeStyle = "#ffd65c"; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = "#8fd0a8";
    ctx.font = "bold 13px Trebuchet MS, sans-serif";
    ctx.fillText(s.month.toUpperCase(), r.x + 12, r.y + 23);
    ctx.fillStyle = "#fff3d6";
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    ctx.fillText(`${s.id}. ${s.name}`, r.x + 58, r.y + 23);
    const nameW = ctx.measureText(`${s.id}. ${s.name}`).width;
    ctx.fillStyle = "rgba(240,230,205,0.7)";
    ctx.font = "12px Trebuchet MS, sans-serif";
    const tags = [s.night ? "night" : "", s.heavy ? "heavy" : "",
      s.fog > 0.5 ? "ash fog" : "", s.wind >= 6 ? "katabatic" : ""].filter(Boolean).join(" · ");
    if (tags) ctx.fillText(tags, r.x + 70 + nameW, r.y + 23);
    if (done) {
      ctx.fillStyle = done === "S" ? "#ffd65c" : "#8fd0a8";
      ctx.font = "bold 16px Trebuchet MS, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(done, r.x + r.w - 12, r.y + 24);
      ctx.textAlign = "left";
    }
  });

  // Right: eighteen refits.
  panel(ctx, 850, 100, 406, 512, "REFITS — click to fit / remove");
  REFITS.forEach((r, i) => {
    const c = LAYOUT.refitCells[i];
    const owned = state.career.refits.has(r.id);
    const afford = state.career.sacks >= r.cost;
    ctx.fillStyle = owned ? "rgba(143,208,168,0.18)" : "rgba(255,255,255,0.04)";
    roundRect(ctx, c.x, c.y, c.w, c.h, 8); ctx.fill();
    ctx.strokeStyle = owned ? "#8fd0a8" : "rgba(240,230,205,0.25)";
    ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = owned ? "#dff2e2" : afford ? "#fff3d6" : "rgba(240,230,205,0.5)";
    ctx.font = "bold 12.5px Trebuchet MS, sans-serif";
    ctx.fillText(r.name, c.x + 9, c.y + 18);
    ctx.fillStyle = "rgba(240,230,205,0.72)";
    ctx.font = "11px Trebuchet MS, sans-serif";
    ctx.fillText(owned ? `fitted · ${r.note}` : `${r.cost} sacks · ${r.note}`, c.x + 9, c.y + 35);
  });
  // Medal shelf: all twenty-four, two rows of twelve.
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 13px Trebuchet MS, sans-serif";
  ctx.fillText("MEDALS 24", 866, 568);
  MEDALS.forEach((m, i) => {
    const x = 948 + (i % 12) * 25.5, y = 562 + Math.floor(i / 12) * 25;
    const earned = state.career.medals.has(m.id);
    ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU);
    ctx.fillStyle = earned ? "#e8b84e" : "rgba(255,255,255,0.10)";
    ctx.fill();
    ctx.strokeStyle = earned ? "#fff0bc" : "rgba(240,230,205,0.35)";
    ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = earned ? "#4a3410" : "rgba(240,230,205,0.4)";
    ctx.font = "bold 10px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(m.name[0], x, y + 3.5);
    ctx.textAlign = "left";
  });

  // Bottom brief bar.
  const sortie = SORTIES[state.sortieIdx];
  ctx.fillStyle = "rgba(18,20,17,0.92)";
  roundRect(ctx, 24, 626, W - 48, 74, 12); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,92,0.5)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 17px Trebuchet MS, sans-serif";
  ctx.fillText(`${sortie.month} — ${sortie.name}`, 44, 654);
  ctx.fillStyle = "#f0e6cd";
  ctx.font = "14.5px Trebuchet MS, sans-serif";
  wrapText(ctx, sortie.brief, 44, 678, 880, 18, 1);
  ctx.fillStyle = "#8fd0a8";
  ctx.font = "bold 19px Trebuchet MS, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("ENTER — FLY ▸", W - 44, 664);
  ctx.textAlign = "left";
}

export function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

// Flight-recorder debrief after a sortie.
export function drawDebrief(ctx, state, pal, t) {
  const W = VIEW.w, H = VIEW.h;
  ctx.fillStyle = "rgba(14,16,14,0.55)";
  ctx.fillRect(0, 0, W, H);
  const d = state.debrief;
  panel(ctx, 190, 56, 900, 608, null);
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 15px Trebuchet MS, sans-serif";
  ctx.fillText("FLIGHT RECORDER DEBRIEF", 226, 94);
  ctx.fillStyle = "#fff3d6";
  ctx.font = "bold 34px Trebuchet MS, sans-serif";
  ctx.fillText(d.title, 226, 132);
  // Grade medallion.
  const gx = 986, gy = 128;
  ctx.beginPath(); ctx.arc(gx, gy, 52, 0, TAU);
  const gg = ctx.createRadialGradient(gx - 16, gy - 18, 6, gx, gy, 54);
  gg.addColorStop(0, d.grade === "S" ? "#ffe9a8" : "#cfe4d2");
  gg.addColorStop(1, d.grade === "S" ? "#d99a2e" : "#5d8a68");
  ctx.fillStyle = gg; ctx.fill();
  ctx.strokeStyle = "rgba(255,240,200,0.8)"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = "#2c2110";
  ctx.font = "bold 52px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(d.grade, gx, gy + 19);
  ctx.font = "bold 12px Trebuchet MS, sans-serif";
  ctx.fillText("GRADE", gx, gy + 74);
  ctx.textAlign = "left";

  // Recorder trace: altitude and speed over the sortie.
  const tx = 226, ty = 168, tw = 560, th = 190;
  ctx.fillStyle = "rgba(10,14,12,0.9)";
  roundRect(ctx, tx, ty, tw, th, 10); ctx.fill();
  ctx.strokeStyle = "rgba(143,208,168,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = "rgba(240,230,205,0.14)"; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(tx + 8, ty + (th / 4) * i);
    ctx.lineTo(tx + tw - 8, ty + (th / 4) * i); ctx.stroke();
  }
  const trace = d.trace;
  if (trace.length > 1) {
    const maxZ = Math.max(...trace.map((s) => s.z), 400);
    const maxV = Math.max(...trace.map((s) => s.v), 40);
    const plotLine = (get, max, col) => {
      ctx.beginPath();
      trace.forEach((s, i) => {
        const x = tx + 10 + (i / (trace.length - 1)) * (tw - 20);
        const y = ty + th - 12 - (get(s) / max) * (th - 34);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke();
    };
    plotLine((s) => s.z, maxZ, "#ffd65c");
    plotLine((s) => s.v, maxV, "#8fd0a8");
    // Event ticks along the bottom.
    for (const ev of d.events) {
      const x = tx + 10 + clamp(ev.at, 0, 1) * (tw - 20);
      ctx.strokeStyle = ev.col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, ty + th - 22); ctx.lineTo(x, ty + th - 8); ctx.stroke();
    }
  }
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 12px Trebuchet MS, sans-serif";
  ctx.fillText("— ALTITUDE", tx + 14, ty + 20);
  ctx.fillStyle = "#8fd0a8";
  ctx.fillText("— AIRSPEED", tx + 116, ty + 20);
  ctx.fillStyle = "rgba(240,230,205,0.75)";
  ctx.fillText("recorder ticks: rings · drops · touchdown", tx + 220, ty + 20);

  // Right column: the numbers.
  const rx = 820;
  const rows = [
    ["Sortie time", d.timeText],
    ["Seed sown", `${fmtInt(d.sownKg)} kg in ${d.dropsHit}/${d.dropsTotal} plots`],
    ["Rings threaded", `${d.ringsHit}/${d.ringsTotal}`],
    ["Landing", d.landingText],
    ["Fuel remaining", `${Math.round(d.fuelFrac * 100)}%`],
    ["Earned", `${d.earned} seed sacks`],
    ["Rival Sari", d.rivalText],
  ];
  rows.forEach(([k, v], i) => {
    const y = 196 + i * 34;
    ctx.fillStyle = "rgba(240,230,205,0.72)";
    ctx.font = "bold 12px Trebuchet MS, sans-serif";
    ctx.fillText(k.toUpperCase(), rx, y);
    ctx.fillStyle = "#fff3d6";
    ctx.font = "bold 16.5px Trebuchet MS, sans-serif";
    ctx.fillText(v, rx, y + 20);
  });

  // Per-part damage report.
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 14px Trebuchet MS, sans-serif";
  ctx.fillText("AIRFRAME REPORT", tx, 404);
  const parts = Object.entries(d.damage);
  parts.forEach(([part, dmg], i) => {
    const x = tx + (i % 3) * 192, y = 420 + Math.floor(i / 3) * 52;
    ctx.fillStyle = "rgba(240,230,205,0.85)";
    ctx.font = "bold 12px Trebuchet MS, sans-serif";
    ctx.fillText(part.toUpperCase(), x, y);
    ctx.fillStyle = "rgba(255,255,255,0.13)";
    roundRect(ctx, x, y + 7, 168, 12, 4); ctx.fill();
    const ok = 1 - dmg;
    ctx.fillStyle = ok > 0.8 ? "#8fd0a8" : ok > 0.55 ? "#e8a13c" : "#ff5a3c";
    roundRect(ctx, x, y + 7, 168 * clamp(ok, 0, 1), 12, 4); ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.fillText(Math.round(ok * 100) + "%", x + 132, y + 17);
  });

  // Medals earned this sortie and the verdict line.
  ctx.fillStyle = "#ffd65c";
  ctx.font = "bold 14px Trebuchet MS, sans-serif";
  ctx.fillText(d.newMedals.length ? "NEW MEDALS" : "VERDICT", tx, 546);
  ctx.fillStyle = "#f0e6cd";
  ctx.font = "15px Trebuchet MS, sans-serif";
  const verdict = d.newMedals.length
    ? d.newMedals.map((m) => `★ ${m}`).join("   ")
    : d.verdict;
  wrapText(ctx, verdict, tx, 572, 820, 20, 2);
  ctx.fillStyle = "#8fd0a8";
  ctx.font = "bold 18px Trebuchet MS, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("ENTER — BACK TO HANGAR", W - 226, 626);
  ctx.textAlign = "left";
}
