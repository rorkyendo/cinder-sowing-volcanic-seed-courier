// The aircraft as a small shaded 3D model: tapered fuselage sections,
// high wing with struts, tail feathers, fixed gear, seed hopper belly and
// a blurred prop disc. Drawn through the same camera as the terrain, so
// chase view banks, pitches and shrinks with distance honestly. Also the
// hangar side profiles for the three airframes.

import { clamp, mixColor, shadeColor, cssColor, hexRgb, TAU } from "./rng.js";

// Local frame: x right, y forward, z up. Metres.
function fuselageSections(frame) {
  const big = frame.id === "banteng" ? 1.22 : frame.id === "walet" ? 0.92 : 1;
  return [
    { y: 3.6, w: 0.34 * big, h: 0.42 * big, z: 0.1 },   // spinner backplate
    { y: 2.9, w: 0.62 * big, h: 0.72 * big, z: 0.12 },  // cowling
    { y: 1.6, w: 0.78 * big, h: 0.95 * big, z: 0.22 },  // cabin front
    { y: 0.2, w: 0.82 * big, h: 1.0 * big, z: 0.24 },   // cabin / hopper
    { y: -1.6, w: 0.58 * big, h: 0.72 * big, z: 0.34 },
    { y: -3.4, w: 0.3 * big, h: 0.44 * big, z: 0.52 },
    { y: -4.6, w: 0.1, h: 0.2, z: 0.66 },               // tail post
  ];
}

function sectionRing(sec) {
  // Eight points around a rounded-rectangle section.
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    pts.push({
      x: Math.cos(a) * sec.w,
      y: sec.y,
      z: sec.z + Math.sin(a) * sec.h,
    });
  }
  return pts;
}

// Rotate a local point by roll, pitch, heading into world space.
export function planeToWorld(p, local) {
  const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  const ch = Math.cos(p.hdg), sh = Math.sin(p.hdg);
  let { x, y, z } = local;
  // roll about forward axis
  let x1 = x * cr - z * sr, z1 = x * sr + z * cr, y1 = y;
  // pitch about right axis
  let y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp, x2 = x1;
  // heading about up axis (x right, y forward)
  return {
    x: p.x + x2 * ch + y2 * sh,
    y: p.y - x2 * sh + y2 * ch,
    z: p.z + z2,
  };
}

export function drawPlane3D(ctx, cam, p, frame, pal, opts = {}) {
  const paint = hexRgb(frame.paint), trim = hexRgb(frame.trim), wingC = hexRgb(frame.wing);
  const faces = [];
  const addFace = (locals, color, alpha = 1) => {
    const world = locals.map((l) => planeToWorld(p, l));
    const pts = world.map((w) => cam.project(w.x, w.y, w.z));
    if (pts.some((q) => !q)) return;
    const d = pts.reduce((s, q) => s + q.d, 0) / pts.length;
    // Face normal for lambert shading.
    const [a, b, c] = world;
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const sun = pal.sunDir, sl = Math.hypot(sun.x, sun.y, sun.z);
    const lam = Math.abs((nx * sun.x + ny * sun.y + nz * sun.z) / sl);
    faces.push({ pts, d, col: shadeColor(color, pal.amb * (0.38 + 0.78 * lam)), alpha });
  };
  const quad = (a, b, c, d, color, alpha) => addFace([a, b, c, d], color, alpha);

  // Fuselage skin between sections; cheatline stripe along the side.
  const sections = fuselageSections(frame).map(sectionRing);
  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const side = i === 0 || i === 3 || i === 4 || i === 7;
      const col = side && s >= 1 && s <= 3 ? mixColor(paint, trim, 0.55)
        : i >= 2 && i <= 5 ? shadeColor(paint, 0.82) : paint;
      quad(sections[s][i], sections[s][j], sections[s + 1][j], sections[s + 1][i], col);
    }
  }
  // Cabin glazing: a dark band over the front seats.
  const glass = hexRgb("#1d2c38");
  quad({ x: -0.62, y: 1.85, z: 0.78 }, { x: 0.62, y: 1.85, z: 0.78 },
       { x: 0.7, y: 0.75, z: 1.08 }, { x: -0.7, y: 0.75, z: 1.08 }, glass);
  quad({ x: -0.78, y: 1.5, z: 0.42 }, { x: -0.66, y: 1.9, z: 0.8 },
       { x: -0.72, y: 0.7, z: 1.06 }, { x: -0.82, y: 0.3, z: 0.5 }, glass);
  quad({ x: 0.66, y: 1.9, z: 0.8 }, { x: 0.78, y: 1.5, z: 0.42 },
       { x: 0.82, y: 0.3, z: 0.5 }, { x: 0.72, y: 0.7, z: 1.06 }, glass);
  // Seed hopper belly with spreader vanes.
  quad({ x: -0.55, y: 0.9, z: -0.72 }, { x: 0.55, y: 0.9, z: -0.72 },
       { x: 0.42, y: -0.9, z: -0.78 }, { x: -0.42, y: -0.9, z: -0.78 }, shadeColor(trim, 0.9));
  quad({ x: -0.55, y: 0.9, z: -0.72 }, { x: -0.42, y: -0.9, z: -0.78 },
       { x: -0.42, y: -0.9, z: -0.3 }, { x: -0.55, y: 0.9, z: -0.3 }, shadeColor(trim, 0.75));
  quad({ x: 0.42, y: -0.9, z: -0.78 }, { x: 0.55, y: 0.9, z: -0.72 },
       { x: 0.55, y: 0.9, z: -0.3 }, { x: 0.42, y: -0.9, z: -0.3 }, shadeColor(trim, 0.75));

  // High wing: two panels with dihedral, aileron shading, tip stripes.
  const span = frame.id === "banteng" ? 7.4 : frame.id === "walet" ? 5.9 : 6.4;
  for (const side of [-1, 1]) {
    const root = { x: side * 0.4, y: 1.05, z: 1.18 };
    const tip = { x: side * span, y: 0.62, z: 1.18 + span * 0.055 };
    const rootT = { x: side * 0.4, y: -0.95, z: 1.14 };
    const tipT = { x: side * span, y: -0.95, z: 1.14 + span * 0.055 };
    quad(root, tip, tipT, rootT, wingC);
    const tipStripe = { x: side * (span - 0.9), y: 0.5, z: 1.2 + (span - 0.9) * 0.055 };
    const tipStripeT = { x: side * (span - 0.9), y: -0.84, z: 1.16 + (span - 0.9) * 0.055 };
    quad(tipStripe, tip, tipT, tipStripeT, paint);
    // Aileron hinge line as a darker trailing band.
    const ail = { x: side * 2.6, y: -0.55, z: 1.17 + 2.2 * 0.055 };
    const ailTip = { x: side * (span - 0.4), y: -0.68, z: 1.17 + (span - 0.8) * 0.055 };
    quad(ail, ailTip, tipT, rootT, shadeColor(wingC, 0.88));
    // Rib tapes and a spanwise cheatline so the wing reads as structure.
    for (const ribX of [1.6, 2.8, 4.0, 5.2]) {
      if (ribX > span - 0.6) continue;
      const rz = 1.19 + ribX * 0.055;
      quad({ x: side * ribX, y: 0.95, z: rz }, { x: side * (ribX + 0.09), y: 0.95, z: rz },
           { x: side * (ribX + 0.09), y: -0.9, z: rz - 0.03 },
           { x: side * ribX, y: -0.9, z: rz - 0.03 }, shadeColor(wingC, 0.8));
    }
    quad({ x: side * 0.5, y: 0.28, z: 1.2 }, { x: side * (span - 0.15), y: 0.1, z: 1.2 + (span - 0.65) * 0.055 },
         { x: side * (span - 0.15), y: -0.14, z: 1.19 + (span - 0.65) * 0.055 },
         { x: side * 0.5, y: 0.02, z: 1.19 }, paint);
    // Lift struts.
    addFace([{ x: side * 0.55, y: 0.7, z: -0.35 }, { x: side * 0.62, y: 0.62, z: -0.35 },
             { x: side * 3.1, y: 0.55, z: 1.28 }, { x: side * 3.05, y: 0.68, z: 1.28 }],
            shadeColor(paint, 0.8));
  }
  // Tail: fin, rudder stripe, stabiliser with elevators.
  quad({ x: 0, y: -3.1, z: 0.72 }, { x: 0, y: -4.55, z: 0.78 },
       { x: 0, y: -4.6, z: 2.05 }, { x: 0, y: -3.9, z: 2.0 }, paint);
  quad({ x: 0.02, y: -4.2, z: 0.8 }, { x: 0.02, y: -4.58, z: 0.82 },
       { x: 0.02, y: -4.6, z: 2.03 }, { x: 0.02, y: -4.25, z: 1.98 }, trim);
  for (const side of [-1, 1]) {
    quad({ x: side * 0.12, y: -3.7, z: 0.78 }, { x: side * 2.3, y: -3.95, z: 0.86 },
         { x: side * 2.3, y: -4.75, z: 0.84 }, { x: side * 0.12, y: -4.7, z: 0.76 }, wingC);
  }
  // Fixed gear: legs, fairings, wheels; tailwheel.
  for (const side of [-1, 1]) {
    addFace([{ x: side * 0.5, y: 0.95, z: -0.55 }, { x: side * 0.62, y: 0.8, z: -0.55 },
             { x: side * 1.25, y: 0.72, z: -1.72 }, { x: side * 1.12, y: 0.88, z: -1.72 }],
            shadeColor(paint, 0.75));
    const wheel = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      wheel.push({ x: side * 1.18, y: 0.8 + Math.cos(a) * 0.42, z: -1.95 + Math.sin(a) * 0.42 });
    }
    addFace(wheel, hexRgb("#22201e"));
    const hub = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      hub.push({ x: side * 1.2, y: 0.8 + Math.cos(a) * 0.18, z: -1.95 + Math.sin(a) * 0.18 });
    }
    addFace(hub, hexRgb("#c9c2b2"));
  }
  addFace([{ x: -0.05, y: -4.45, z: 0.55 }, { x: 0.05, y: -4.45, z: 0.55 },
           { x: 0.05, y: -4.5, z: 0.05 }, { x: -0.05, y: -4.5, z: 0.05 }], hexRgb("#33302c"));

  faces.sort((a, b) => b.d - a.d);
  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(f.pts[0].x, f.pts[0].y);
    for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = cssColor(f.col, f.alpha);
    ctx.fill();
    ctx.strokeStyle = "rgba(30,24,18,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Propeller: blurred disc plus two blade ghosts, spinner cone.
  const hubW = planeToWorld(p, { x: 0, y: 3.75, z: 0.1 });
  const hub = cam.project(hubW.x, hubW.y, hubW.z);
  if (hub) {
    const discR = clamp(1.55 * hub.s, 2, 220);
    const spinning = p.throttle > 0.04 || p.speed > 12;
    if (spinning) {
      ctx.beginPath();
      ctx.ellipse(hub.x, hub.y, discR, discR * 0.96, p.roll, 0, TAU);
      ctx.fillStyle = "rgba(40,36,32,0.22)";
      ctx.fill();
      ctx.strokeStyle = "rgba(40,36,32,0.5)";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // Pale tip arc swept by the blade tips.
      ctx.beginPath();
      ctx.ellipse(hub.x, hub.y, discR * 0.97, discR * 0.93, p.roll, 0, TAU);
      ctx.strokeStyle = "rgba(246,228,180,0.4)";
      ctx.lineWidth = clamp(0.1 * hub.s, 1, 5);
      ctx.stroke();
    }
    for (const k of [0, Math.PI]) {
      const a = p.propAngle + k;
      const tipW = planeToWorld(p, { x: Math.cos(a) * 1.5, y: 3.72, z: 0.1 + Math.sin(a) * 1.5 });
      const tip = cam.project(tipW.x, tipW.y, tipW.z);
      if (!tip) continue;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = spinning ? "rgba(46,38,30,0.4)" : "rgba(46,38,30,0.92)";
      ctx.lineWidth = clamp(0.16 * hub.s, 1.4, 9);
      ctx.lineCap = "round";
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, clamp(0.3 * hub.s, 1.6, 16), 0, TAU);
    ctx.fillStyle = cssColor(shadeColor(trim, pal.amb + 0.1));
    ctx.fill();
  }
  // Nav lights always on: red/green wingtips read at any hour.
  if (true || pal.night > 0.2 || opts.lights) {
    for (const [side, col] of [[-1, "#ff4a3c"], [1, "#3cff7a"]]) {
      const w = planeToWorld(p, { x: side * span, y: 0.45, z: 1.2 + span * 0.055 });
      const q = cam.project(w.x, w.y, w.z);
      if (!q) continue;
      ctx.beginPath(); ctx.arc(q.x, q.y, 3.4, 0, TAU);
      ctx.fillStyle = col; ctx.fill();
      ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, TAU);
      ctx.fillStyle = col + "33"; ctx.fill();
    }
  }
}

// Hangar side profile, drawn large with panel lines and registration.
export function drawPlaneProfile(ctx, frame, x, y, scale, pal) {
  const paint = frame.paint, trim = frame.trim, wing = frame.wing;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Ground shadow.
  ctx.beginPath();
  ctx.ellipse(0, 62, 190, 15, 0, 0, TAU);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fill();
  // Tail fin and rudder.
  ctx.beginPath();
  ctx.moveTo(-168, -6); ctx.lineTo(-196, -74); ctx.lineTo(-158, -78); ctx.lineTo(-128, -14);
  ctx.closePath();
  ctx.fillStyle = paint; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-182, -72); ctx.lineTo(-158, -78); ctx.lineTo(-136, -18); ctx.lineTo(-158, -14);
  ctx.closePath();
  ctx.fillStyle = trim; ctx.fill();
  // Stabiliser.
  ctx.beginPath();
  ctx.moveTo(-196, 2); ctx.lineTo(-128, -4); ctx.lineTo(-118, 6); ctx.lineTo(-188, 12);
  ctx.closePath();
  ctx.fillStyle = wing; ctx.fill();
  // Fuselage body with a tapered tail and rounded cowling.
  const body = ctx.createLinearGradient(0, -46, 0, 34);
  body.addColorStop(0, wing);
  body.addColorStop(0.45, paint);
  body.addColorStop(1, trim);
  ctx.beginPath();
  ctx.moveTo(-196, -8);
  ctx.quadraticCurveTo(-120, -30, -30, -36);
  ctx.quadraticCurveTo(70, -40, 138, -30);
  ctx.quadraticCurveTo(188, -22, 196, -2);
  ctx.quadraticCurveTo(198, 18, 168, 26);
  ctx.quadraticCurveTo(80, 38, -10, 34);
  ctx.quadraticCurveTo(-120, 28, -196, 6);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = "rgba(40,28,18,0.45)"; ctx.lineWidth = 1.6; ctx.stroke();
  // Cheatline and registration.
  ctx.beginPath();
  ctx.moveTo(-188, 8); ctx.quadraticCurveTo(0, 20, 178, 8);
  ctx.strokeStyle = trim; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = "rgba(30,24,18,0.85)";
  ctx.font = "bold 17px Trebuchet MS, sans-serif";
  ctx.fillText(frame.id === "pipit" ? "PK-LAR" : frame.id === "walet" ? "PK-WLT" : "PK-BTG", -118, 2);
  // Cabin glazing with frames and a pilot silhouette.
  ctx.beginPath();
  ctx.moveTo(18, -34); ctx.quadraticCurveTo(74, -38, 108, -26);
  ctx.lineTo(96, -6); ctx.lineTo(26, -8); ctx.closePath();
  const glassG = ctx.createLinearGradient(0, -38, 0, -4);
  glassG.addColorStop(0, "#bfe0ea"); glassG.addColorStop(1, "#2c4453");
  ctx.fillStyle = glassG; ctx.fill();
  ctx.strokeStyle = "rgba(30,24,18,0.6)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(62, -18, 8, 0, TAU);
  ctx.fillStyle = "rgba(24,20,18,0.8)"; ctx.fill();
  ctx.beginPath(); ctx.moveTo(54, -10); ctx.quadraticCurveTo(62, -2, 72, -10);
  ctx.lineTo(72, -6); ctx.lineTo(54, -6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(58, -34); ctx.lineTo(56, -7);
  ctx.strokeStyle = "rgba(30,24,18,0.55)"; ctx.lineWidth = 2.4; ctx.stroke();
  // High wing over the cabin, strut, aileron line.
  ctx.beginPath();
  ctx.moveTo(-16, -44); ctx.lineTo(96, -48); ctx.lineTo(112, -36); ctx.lineTo(2, -32);
  ctx.closePath();
  ctx.fillStyle = wing; ctx.fill();
  ctx.strokeStyle = "rgba(40,28,18,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(88, -47); ctx.lineTo(102, -37);
  ctx.strokeStyle = paint; ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(46, 26); ctx.lineTo(74, -34);
  ctx.strokeStyle = "rgba(60,44,28,0.85)"; ctx.lineWidth = 3.4; ctx.stroke();
  // Hopper belly and spreader.
  ctx.beginPath();
  ctx.moveTo(-6, 32); ctx.lineTo(66, 34); ctx.lineTo(52, 52); ctx.lineTo(8, 52);
  ctx.closePath();
  ctx.fillStyle = trim; ctx.fill();
  ctx.strokeStyle = "rgba(40,28,18,0.5)"; ctx.lineWidth = 1.4; ctx.stroke();
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(14 + i * 9, 52); ctx.lineTo(8 + i * 11, 60);
    ctx.strokeStyle = "rgba(90,70,44,0.8)"; ctx.lineWidth = 2; ctx.stroke();
  }
  // Cowling vents, exhaust, spinner and prop.
  ctx.fillStyle = "rgba(30,24,18,0.55)";
  for (let i = 0; i < 4; i++) ctx.fillRect(142 + i * 9, -12, 4.5, 16);
  ctx.beginPath(); ctx.moveTo(150, 24); ctx.quadraticCurveTo(132, 34, 118, 33);
  ctx.strokeStyle = "#4a3b2c"; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(196, -14); ctx.quadraticCurveTo(222, -4, 196, 8); ctx.closePath();
  ctx.fillStyle = trim; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(206, -3, 7, 74, 0, 0, TAU);
  ctx.fillStyle = "rgba(44,36,30,0.20)"; ctx.fill();
  ctx.beginPath(); ctx.moveTo(206, -76); ctx.lineTo(206, 70);
  ctx.strokeStyle = "rgba(44,36,30,0.55)"; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.stroke();
  // Gear legs and wheels.
  for (const [gx, gy, r] of [[58, 58, 17], [-168, 34, 8]]) {
    ctx.beginPath(); ctx.moveTo(gx - 6, 26); ctx.lineTo(gx, gy - r + 4);
    ctx.strokeStyle = "rgba(60,44,28,0.9)"; ctx.lineWidth = 4.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, TAU);
    ctx.fillStyle = "#22201e"; ctx.fill();
    ctx.beginPath(); ctx.arc(gx, gy, r * 0.46, 0, TAU);
    ctx.fillStyle = "#c9c2b2"; ctx.fill();
    ctx.beginPath(); ctx.arc(gx, gy, r * 0.2, 0, TAU);
    ctx.fillStyle = "#6a5a44"; ctx.fill();
  }
  ctx.restore();
}
