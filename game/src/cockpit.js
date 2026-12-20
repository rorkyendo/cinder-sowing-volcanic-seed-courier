// Cockpit view furniture: glareshield, windshield pillars, engine cowling
// with prop blur, a compass strip, and eight lit round gauges — airspeed,
// altimeter, heading, vertical speed, fuel, engine, airframe damage and
// wind. Needles are live; labels never clip because each gauge owns its box.

import { clamp, lerp, TAU, pad3 } from "./rng.js";
import { VIEW } from "./render.js";
import { damageTotal } from "./physics.js";

function gauge(ctx, x, y, r, label, valueText, frac, opts = {}) {
  // Bezel and glass.
  ctx.beginPath(); ctx.arc(x, y, r + 3, 0, TAU);
  ctx.fillStyle = "#17130f"; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r + 3, 0, TAU);
  ctx.strokeStyle = "rgba(255,196,110,0.5)"; ctx.lineWidth = 1.6; ctx.stroke();
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  face.addColorStop(0, "#2e2a24");
  face.addColorStop(1, "#14110d");
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = face; ctx.fill();
  // Ticks and coloured arcs.
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  if (opts.arc) {
    for (const [f0, f1, col] of opts.arc) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.86, a0 + (a1 - a0) * f0, a0 + (a1 - a0) * f1);
      ctx.strokeStyle = col; ctx.lineWidth = r * 0.13; ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgba(240,230,205,0.85)";
  for (let i = 0; i <= 10; i++) {
    const a = a0 + ((a1 - a0) * i) / 10;
    const long = i % 5 === 0;
    ctx.lineWidth = long ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * (long ? 0.72 : 0.8), y + Math.sin(a) * r * (long ? 0.72 : 0.8));
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  // Needle.
  const na = a0 + (a1 - a0) * clamp(frac, 0, 1);
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * r * 0.18, y - Math.sin(na) * r * 0.18);
  ctx.lineTo(x + Math.cos(na) * r * 0.8, y + Math.sin(na) * r * 0.8);
  ctx.strokeStyle = opts.warn ? "#ff5a3c" : "#ffb84e";
  ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.13, 0, TAU);
  ctx.fillStyle = "#e8dcc0"; ctx.fill();
  // Label and digital value inside the dial, sized to fit.
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(240,230,205,0.78)";
  ctx.font = `bold ${Math.max(9, r * 0.24)}px Trebuchet MS, sans-serif`;
  ctx.fillText(label, x, y + r * 0.52);
  ctx.fillStyle = opts.warn ? "#ff8a6a" : "#ffe2ae";
  ctx.font = `bold ${Math.max(11, r * 0.34)}px Trebuchet MS, sans-serif`;
  ctx.fillText(valueText, x, y + r * 0.86);
  ctx.textAlign = "left";
}

export function drawCockpit(ctx, p, frame, env, t) {
  const W = VIEW.w, H = VIEW.h;
  const buffetShake = p.buffet * 3.2;
  const sx = Math.sin(t * 47) * buffetShake, sy = Math.cos(t * 39) * buffetShake;
  ctx.save();
  ctx.translate(sx, sy);

  // Cowling nose and prop blur over the lower centre of the windshield.
  const noseY = H * 0.665;
  ctx.beginPath();
  ctx.ellipse(W / 2, noseY + 46, 150, 62, 0, Math.PI, TAU);
  const cowl = ctx.createLinearGradient(0, noseY - 30, 0, noseY + 60);
  cowl.addColorStop(0, frame.paint);
  cowl.addColorStop(1, frame.trim);
  ctx.fillStyle = cowl; ctx.fill();
  ctx.strokeStyle = "rgba(30,24,18,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(W / 2, noseY + 8, 196, 150, 0, 0, TAU);
  ctx.fillStyle = "rgba(40,36,32,0.10)"; ctx.fill();
  ctx.strokeStyle = "rgba(40,36,32,0.28)"; ctx.lineWidth = 2; ctx.stroke();
  const bladeA = p.propAngle;
  ctx.strokeStyle = "rgba(46,38,30,0.34)";
  ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(W / 2 - Math.cos(bladeA) * 186, noseY + 8 - Math.sin(bladeA) * 142);
  ctx.lineTo(W / 2 + Math.cos(bladeA) * 186, noseY + 8 + Math.sin(bladeA) * 142);
  ctx.stroke();

  // Windshield pillars and top rail, banked with the aircraft.
  ctx.save();
  ctx.translate(W / 2, H * 0.42);
  ctx.rotate(-p.roll * 0.55);
  ctx.fillStyle = "#211a13";
  ctx.fillRect(-W * 0.62, -H * 0.46, W * 1.24, 34);
  ctx.beginPath();
  ctx.moveTo(-W * 0.5, -H * 0.44); ctx.lineTo(-W * 0.335, H * 0.3);
  ctx.lineTo(-W * 0.285, H * 0.3); ctx.lineTo(-W * 0.43, -H * 0.44);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W * 0.5, -H * 0.44); ctx.lineTo(W * 0.335, H * 0.3);
  ctx.lineTo(W * 0.285, H * 0.3); ctx.lineTo(W * 0.43, -H * 0.44);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Compass strip along the top rail.
  const hdgDeg = ((p.hdg * 180 / Math.PI) % 360 + 360) % 360;
  ctx.fillStyle = "rgba(18,15,11,0.92)";
  roundRect(ctx, W / 2 - 190, 84, 380, 34, 8); ctx.fill();
  ctx.strokeStyle = "rgba(255,196,110,0.45)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 10) {
    const deg = ((Math.round((hdgDeg + d) / 10) * 10) % 360 + 360) % 360;
    const off = ((deg - hdgDeg + 540) % 360) - 180;
    const x = W / 2 + off * 3.1;
    if (x < W / 2 - 182 || x > W / 2 + 182) continue;
    const cardinal = { 0: "N", 90: "E", 180: "S", 270: "W" }[deg];
    ctx.fillStyle = cardinal ? "#ffd65c" : "rgba(240,230,205,0.75)";
    ctx.font = `bold ${cardinal ? 17 : 12}px Trebuchet MS, sans-serif`;
    ctx.fillText(cardinal || String(deg / 10), x, 107);
  }
  ctx.beginPath();
  ctx.moveTo(W / 2, 120); ctx.lineTo(W / 2 - 7, 132); ctx.lineTo(W / 2 + 7, 132);
  ctx.closePath(); ctx.fillStyle = "#ffb84e"; ctx.fill();
  ctx.textAlign = "left";

  // Dashboard slab with stitched leather top edge.
  const dashY = H * 0.695;
  const dash = ctx.createLinearGradient(0, dashY, 0, H);
  dash.addColorStop(0, "#3a2f22");
  dash.addColorStop(0.14, "#2a2118");
  dash.addColorStop(1, "#171209");
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, dashY + 26);
  ctx.quadraticCurveTo(W * 0.25, dashY - 12, W * 0.5, dashY - 4);
  ctx.quadraticCurveTo(W * 0.75, dashY - 12, W, dashY + 26);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = dash; ctx.fill();
  ctx.strokeStyle = "rgba(255,196,110,0.35)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(8, dashY + 34);
  ctx.quadraticCurveTo(W * 0.5, dashY + 2, W - 8, dashY + 34);
  ctx.strokeStyle = "rgba(232,201,106,0.4)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.setLineDash([]);

  // Eight gauges in two rows of four, centred, never overlapping HUD chips.
  const gy1 = dashY + 64, gy2 = dashY + 142, r = 36;
  const xs = [W / 2 - 330, W / 2 - 110, W / 2 + 110, W / 2 + 330];
  const spdKt = p.speed * 1.944;
  gauge(ctx, xs[0], gy1, r, "AIRSPEED kt", String(Math.round(spdKt)),
    spdKt / 160, { arc: [[0, 0.24, "#c63c2a"], [0.24, 0.72, "#57a85a"], [0.85, 1, "#e8a13c"]],
      warn: p.buffet > 0.45 });
  gauge(ctx, xs[1], gy1, r, "ALTITUDE m", String(Math.round(p.z)), p.z / 2600);
  gauge(ctx, xs[2], gy1, r, "HEADING", pad3(hdgDeg) + "°", hdgDeg / 360);
  gauge(ctx, xs[3], gy1, r, "VERT m/s",
    (p.vspeed >= 0 ? "+" : "") + p.vspeed.toFixed(1),
    0.5 + clamp(p.vspeed, -9, 9) / 18,
    { warn: p.vspeed < -5.5 });
  const fuelFrac = p.fuel / Math.max(p.fuelCap, 1);
  gauge(ctx, xs[0], gy2, r, "FUEL", Math.round(fuelFrac * 100) + "%", fuelFrac,
    { arc: [[0, 0.16, "#c63c2a"], [0.16, 1, "#57a85a"]], warn: fuelFrac < 0.18 });
  const rpm = 520 + p.throttle * 1980 * (1 - p.engineRough * 0.4);
  gauge(ctx, xs[1], gy2, r, "ENGINE rpm", String(Math.round(rpm)), rpm / 2700,
    { arc: [[0.82, 1, "#c63c2a"]], warn: p.engineRough > 0.5 });
  const dmg = damageTotal(p);
  gauge(ctx, xs[2], gy2, r, "AIRFRAME", Math.round((1 - dmg) * 100) + "%", 1 - dmg,
    { arc: [[0, 0.45, "#c63c2a"], [0.45, 0.75, "#e8a13c"], [0.75, 1, "#57a85a"]],
      warn: dmg > 0.45 });
  const windKt = Math.hypot(p.windNow.x, p.windNow.y) * 1.944;
  gauge(ctx, xs[3], gy2, r, "WIND kt", String(Math.round(windKt)), windKt / 36,
    { arc: [[0.62, 1, "#e8a13c"]], warn: windKt > 24 });

  // Throttle quadrant and flap lever at the dash edges.
  drawLever(ctx, 92, dashY + 48, 96, p.throttle, "THR", "#ffb84e");
  drawLever(ctx, W - 92, dashY + 48, 96, p.flaps, "FLAP", "#8fd0a8");
  // Hopper contents bar between the rows.
  const cargoFrac = p.cargo / Math.max(p.cargoCap, 1);
  ctx.fillStyle = "rgba(18,15,11,0.9)";
  roundRect(ctx, W / 2 - 150, gy1 + 40, 300, 18, 6); ctx.fill();
  ctx.fillStyle = "#d9b96a";
  roundRect(ctx, W / 2 - 146, gy1 + 44, 292 * cargoFrac, 10, 4); ctx.fill();
  ctx.fillStyle = "#241b10";
  ctx.font = "bold 12px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`SEED HOPPER ${Math.round(p.cargo)} kg`, W / 2, gy1 + 53);
  ctx.textAlign = "left";
  ctx.restore();
}

function drawLever(ctx, x, y, hgt, frac, label, col) {
  ctx.fillStyle = "rgba(18,15,11,0.92)";
  roundRect(ctx, x - 26, y - 12, 52, hgt + 44, 9); ctx.fill();
  ctx.strokeStyle = "rgba(255,196,110,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = "rgba(240,230,205,0.5)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + hgt); ctx.stroke();
  const ky = y + hgt * (1 - clamp(frac, 0, 1));
  ctx.beginPath(); ctx.arc(x, ky, 13, 0, TAU);
  ctx.fillStyle = col; ctx.fill();
  ctx.strokeStyle = "rgba(30,24,18,0.7)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "rgba(240,230,205,0.9)";
  ctx.font = "bold 12px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + hgt + 26);
  ctx.textAlign = "left";
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
