// Pseudo-3D renderer: a real perspective projection of a shaded triangle
// terrain mesh (volcano cone, snapped terrace benches, ash fields), with
// distance fog, cloud and aircraft shadows on the ground, layered ridge
// silhouettes, billboard clouds, an ash plume and seeded trees and houses.
// Everything is procedural canvas work; no images, no network.

import { clamp, lerp, mixColor, shadeColor, cssColor, hexRgb, fbm, valueNoise, makeRng, TAU } from "./rng.js";
import { terrainHeight, groundColor, VOLCANO, STRIPS, PLOTS, VILLAGES, ROAD, riverX, stripPoint } from "./world.js";

export const VIEW = { w: 1280, h: 720 };

// Sun and sky palette by hour of day.
export function skyPalette(hour) {
  const stops = [
    { h: 5.5, top: "#2c3a5e", mid: "#8a6a72", hor: "#f09a5a", sun: "#ffab63", fog: "#d8a37e", amb: 0.56 },
    { h: 7.5, top: "#4674ae", mid: "#a8b8c4", hor: "#f6c98a", sun: "#ffcf8a", fog: "#e3c39a", amb: 0.84 },
    { h: 12, top: "#2f6fb4", mid: "#7fb2d9", hor: "#e8e4c8", sun: "#fff3d6", fog: "#d8dfc4", amb: 1.0 },
    { h: 16.5, top: "#3a6ea8", mid: "#9ab0bc", hor: "#f4c88a", sun: "#ffcf8a", fog: "#e0c49a", amb: 0.9 },
    { h: 18.6, top: "#3c4470", mid: "#9a6a72", hor: "#f0965a", sun: "#ff9a52", fog: "#c99a7c", amb: 0.6 },
    { h: 20, top: "#10182e", mid: "#24304e", hor: "#4a4258", sun: "#dfe8ff", fog: "#2c3247", amb: 0.34 },
    { h: 23, top: "#0a1020", mid: "#16203a", hor: "#2c2c40", sun: "#dfe8ff", fog: "#1e2436", amb: 0.3 },
  ];
  let a = stops[0], b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++)
    if (hour >= stops[i].h && hour <= stops[i + 1].h) { a = stops[i]; b = stops[i + 1]; break; }
  const t = clamp((hour - a.h) / Math.max(b.h - a.h, 0.01), 0, 1);
  const mix = (ka, kb) => mixColor(hexRgb(ka), hexRgb(kb), t);
  const sunAng = ((hour - 6) / 12) * Math.PI; // east -> west
  return {
    top: mix(a.top, b.top), mid: mix(a.mid, b.mid), hor: mix(a.hor, b.hor),
    sun: mix(a.sun, b.sun), fog: mix(a.fog, b.fog),
    amb: lerp(a.amb, b.amb, t),
    sunDir: { x: Math.cos(sunAng) * 0.8, y: -0.35, z: Math.max(Math.sin(sunAng), 0.06) },
    night: clamp((hour - 18.9) / 0.8, 0, 1),
  };
}

// Camera basis from heading/pitch/roll; project() returns screen + depth.
export function makeCamera(pos, hdg, pitch, roll) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = { x: Math.sin(hdg) * cp, y: Math.cos(hdg) * cp, z: sp };
  let right = { x: Math.cos(hdg), y: -Math.sin(hdg), z: 0 };
  let up = {
    x: right.y * fwd.z - right.z * fwd.y,
    y: right.z * fwd.x - right.x * fwd.z,
    z: right.x * fwd.y - right.y * fwd.x,
  };
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = { x: right.x * cr + up.x * sr, y: right.y * cr + up.y * sr, z: right.z * cr + up.z * sr };
  const u2 = { x: up.x * cr - right.x * sr, y: up.y * cr - right.y * sr, z: up.z * cr - right.z * sr };
  right = r2; up = u2;
  const focal = VIEW.h * 0.98;
  return {
    pos, hdg, pitch, roll, fwd, right, up, focal,
    project(x, y, z) {
      const dx = x - pos.x, dy = y - pos.y, dz = z - pos.z;
      const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
      if (cz < 2.5) return null;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * up.x + dy * up.y + dz * up.z;
      return { x: VIEW.w / 2 + (cx / cz) * focal, y: VIEW.h / 2 - (cy / cz) * focal, d: cz, s: focal / cz };
    },
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, cam, pal, hour, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h * 0.72);
  g.addColorStop(0, cssColor(pal.top));
  g.addColorStop(0.55, cssColor(pal.mid));
  g.addColorStop(1, cssColor(pal.hor));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Stars at night, fixed by heading so they wheel as you turn.
  if (pal.night > 0.05) {
    const rng = makeRng(777);
    ctx.fillStyle = `rgba(235,242,255,${0.85 * pal.night})`;
    for (let i = 0; i < 150; i++) {
      const az = rng() * TAU, el = 0.08 + rng() * 0.75;
      let rel = az - cam.hdg;
      while (rel > Math.PI) rel -= TAU;
      while (rel < -Math.PI) rel += TAU;
      if (Math.abs(rel) > 1.1) continue;
      const sx = VIEW.w / 2 + Math.tan(rel) * cam.focal;
      const sy = VIEW.h / 2 - Math.tan(el - cam.pitch) * cam.focal;
      if (sy < 0 || sy > VIEW.h * 0.62) continue;
      ctx.fillRect(sx, sy, rng() > 0.85 ? 2 : 1.2, rng() > 0.85 ? 2 : 1.2);
    }
  }
  // Sun (or moon) disc with a soft halo, placed by hour and heading.
  const sunAz = Math.atan2(pal.sunDir.x, -pal.sunDir.y) + Math.PI;
  let rel = sunAz - cam.hdg;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  const sunEl = Math.asin(clamp(pal.sunDir.z, 0, 1)) * 0.62;
  if (Math.abs(rel) < 1.25) {
    const sx = VIEW.w / 2 + Math.tan(rel) * cam.focal;
    const sy = VIEW.h / 2 - Math.tan(sunEl - cam.pitch) * cam.focal;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    halo.addColorStop(0, cssColor(pal.sun, 0.85));
    halo.addColorStop(0.18, cssColor(pal.sun, 0.32));
    halo.addColorStop(1, cssColor(pal.sun, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.beginPath();
    ctx.arc(sx, sy, pal.night > 0.5 ? 17 : 26, 0, TAU);
    ctx.fillStyle = cssColor(pal.sun, 0.96);
    ctx.fill();
  }
  // Two parallax ridge silhouettes beyond the mesh.
  for (const layer of [
    { base: 0.545, amp: 58, col: mixColor(pal.mid, pal.fog, 0.45), seed: 11, par: 0.35 },
    { base: 0.575, amp: 42, col: mixColor(pal.fog, hexRgb("#4c5a52"), 0.4), seed: 29, par: 0.6 },
  ]) {
    ctx.beginPath();
    ctx.moveTo(0, VIEW.h);
    for (let sx = 0; sx <= VIEW.w; sx += 16) {
      const ang = cam.hdg * layer.par + (sx / VIEW.w - 0.5) * 1.7;
      const hgt = fbm(Math.cos(ang) * 2.2 + layer.seed, Math.sin(ang) * 2.2, 3);
      const sy = VIEW.h * layer.base - hgt * layer.amp + cam.pitch * 340 * layer.par;
      ctx.lineTo(sx, sy);
    }
    ctx.lineTo(VIEW.w, VIEW.h);
    ctx.closePath();
    ctx.fillStyle = cssColor(layer.col, 0.9);
    ctx.fill();
  }
}

// Vertex cache: world-grid heights and colours never change.
const vertexCache = new Map();
function vertex(ix, iy, step) {
  const key = step + ":" + ix + "," + iy;
  let v = vertexCache.get(key);
  if (!v) {
    const x = ix * step, y = iy * step;
    const z = terrainHeight(x, y);
    v = { x, y, z, c: groundColor(x, y, z) };
    if (vertexCache.size > 60000) vertexCache.clear();
    vertexCache.set(key, v);
  }
  return v;
}

export function drawTerrain(ctx, cam, pal, fogBoost) {
  const tris = [];
  const tiers = [
    { step: 210, half: 17 },   // outer apron to ~3.6 km
    { step: 33, half: 31 },    // inner detail to ~1.0 km, benches read as steps
  ];
  for (const tier of tiers) {
    const cix = Math.round(cam.pos.x / tier.step);
    const ciy = Math.round(cam.pos.y / tier.step);
    const grid = [];
    for (let j = -tier.half; j <= tier.half; j++) {
      const row = [];
      for (let i = -tier.half; i <= tier.half; i++) {
        const v = vertex(cix + i, ciy + j, tier.step);
        row.push({ v, p: cam.project(v.x, v.y, v.z) });
      }
      grid.push(row);
    }
    for (let j = 0; j < grid.length - 1; j++) {
      for (let i = 0; i < grid[j].length - 1; i++) {
        const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
        if (tier.step < 100) {
          // Inner tier owns the centre; outer triangles under it are skipped
          // by depth anyway, but culling saves fill.
        }
        pushTri(tris, cam, a, b, c, tier.step);
        pushTri(tris, cam, b, d, c, tier.step);
      }
    }
  }
  tris.sort((p, q) => q.d - p.d);
  const sun = pal.sunDir;
  const sunLen = Math.hypot(sun.x, sun.y, sun.z);
  for (const tri of tris) {
    const [a, b, c] = tri.verts;
    // Face normal from world positions for lambert shading.
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const lam = clamp((nx * sun.x + ny * sun.y + nz * sun.z) / sunLen, 0, 1);
    const base = [(a.c[0] + b.c[0] + c.c[0]) / 3, (a.c[1] + b.c[1] + c.c[1]) / 3,
                  (a.c[2] + b.c[2] + c.c[2]) / 3];
    let col = shadeColor(base, pal.amb * (0.42 + 0.72 * lam) * (nz < 0.72 ? 0.68 : 1)); // dark terrace risers
    // Warm sun wash on lit faces, cool shade in the folds: dawn depth.
    col = mixColor(col, pal.sun, lam * lam * 0.16);
    if (lam < 0.3) col = mixColor(col, hexRgb("#3c4c58"), (0.3 - lam) * 0.55);
    // Aerial perspective: distance fog toward the horizon colour.
    const fogK = clamp(1 - Math.exp(-tri.d * (0.000125 + fogBoost * 0.0005)), 0, 0.94);
    col = mixColor(col, pal.fog, fogK);
    poly(ctx, tri.pts, cssColor(col));
  }
}

function pushTri(tris, cam, a, b, c, step) {
  if (!a.p || !b.p || !c.p) return;
  const d = (a.p.d + b.p.d + c.p.d) / 3;
  if (d > 5200) return;
  // Screen-space cull.
  const minX = Math.min(a.p.x, b.p.x, c.p.x), maxX = Math.max(a.p.x, b.p.x, c.p.x);
  const minY = Math.min(a.p.y, b.p.y, c.p.y), maxY = Math.max(a.p.y, b.p.y, c.p.y);
  if (maxX < -60 || minX > VIEW.w + 60 || maxY < -60 || minY > VIEW.h + 60) return;
  if (maxX - minX > 2400 || maxY - minY > 1600) return; // near-plane shard
  tris.push({ pts: [a.p, b.p, c.p], verts: [a.v, b.v, c.v], d, step });
}

// Soft dark ellipse lying on the terrain: aircraft and cloud shadows.
export function drawGroundShadow(ctx, cam, x, y, radius, alpha) {
  const pts = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const px = x + Math.cos(a) * radius, py = y + Math.sin(a) * radius * 0.82;
    const p = cam.project(px, py, terrainHeight(px, py) + 1.2);
    if (!p) return;
    pts.push(p);
  }
  poly(ctx, pts, `rgba(18,24,20,${alpha})`);
}

// River ribbon and terrace road laid over the mesh: bright reflective
// water the eye can follow, and a pale dirt track linking the hamlets.
export function drawWaterAndRoads(ctx, cam, pal, t) {
  const ribbon = (pts, width, fill) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len * width / 2, ny = dx / len * width / 2;
      const quad = [[ax + nx, ay + ny], [ax - nx, ay - ny],
                    [bx - nx, by - ny], [bx + nx, by + ny]]
        .map(([x, y]) => cam.project(x, y, terrainHeight(x, y) + 1.6));
      if (quad.some((p) => !p)) continue;
      if (quad.every((p) => p.x < -80 || p.x > VIEW.w + 80)) continue;
      poly(ctx, quad, fill);
    }
  };
  // River: sampled along its analytic course, sun-glinting centre line.
  const river = [];
  for (let y = -3200; y <= 2500; y += 190) river.push([riverX(y), y]);
  ribbon(river, 56, cssColor(shadeColor(mixColor(hexRgb("#3d6d7d"), pal.hor, 0.3), pal.amb + 0.14), 0.92));
  ribbon(river, 18, cssColor(mixColor(hexRgb("#bfe0e4"), pal.sun, 0.42), 0.75));
  // Road: smoothed through its waypoints, warm packed earth.
  const road = [];
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, ay] = ROAD[i], [bx, by] = ROAD[i + 1];
    const steps = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 170));
    for (let s = 0; s < steps; s++) {
      const k = s / steps;
      road.push([lerp(ax, bx, k) + Math.sin(k * 9 + i * 3) * 26,
                 lerp(ay, by, k) + Math.cos(k * 7 + i * 2) * 26]);
    }
  }
  road.push(ROAD[ROAD.length - 1]);
  ribbon(road, 17, cssColor(shadeColor(hexRgb("#c8a878"), pal.amb + 0.1), 0.92));
  ribbon(road, 5, cssColor(shadeColor(hexRgb("#e6d2a4"), pal.amb + 0.16), 0.85));
}

// Seeded clouds ringing the volcano and drifting over the fields.
export const CLOUDS = (() => {
  const rng = makeRng(4242);
  const list = [];
  for (let i = 0; i < 34; i++) {
    const ang = rng() * TAU, dist = 1400 + rng() * 4600;
    list.push({
      x: VOLCANO.x + Math.cos(ang) * dist,
      y: VOLCANO.y + Math.sin(ang) * dist * 0.9 - 1500,
      z: 1950 + rng() * 800, r: 170 + rng() * 280, seed: rng() * 100,
    });
  }
  return list;
})();

export function drawClouds(ctx, cam, pal, t, shadowsOnly) {
  const sorted = CLOUDS
    .map((c) => ({ c, d: Math.hypot(c.x - cam.pos.x, c.y - cam.pos.y) }))
    .sort((a, b) => b.d - a.d);
  for (const { c, d } of sorted) {
    const driftX = ((t * 6 + c.seed * 40) % 900) - 450;
    if (shadowsOnly) {
      if (d < 3400) drawGroundShadow(ctx, cam, c.x + driftX - 260, c.y + 120, c.r * 0.85, 0.13);
      continue;
    }
    const p = cam.project(c.x + driftX, c.y, c.z);
    if (!p || p.x < -420 || p.x > VIEW.w + 420) continue;
    const r = c.r * p.s;
    if (r < 6) continue;
    const rng = makeRng(1000 + (c.seed * 10 | 0));
    const lit = mixColor(hexRgb("#ffffff"), pal.hor, 0.35);
    const shade = mixColor(hexRgb("#8fa3b8"), pal.fog, 0.4);
    // Puff cluster: soft radial gradients, shaded belly, lit crowns.
    const puff = (ox, oy, pr, col, alpha) => {
      const g = ctx.createRadialGradient(p.x + ox, p.y + oy, pr * 0.08,
        p.x + ox, p.y + oy, pr);
      g.addColorStop(0, cssColor(col, alpha));
      g.addColorStop(0.72, cssColor(col, alpha * 0.55));
      g.addColorStop(1, cssColor(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, pr, pr * 0.58, 0, 0, TAU);
      ctx.fill();
    };
    for (let i = 0; i < 7; i++) {
      const ox = (rng() - 0.5) * r * 1.5, oy = (rng() - 0.5) * r * 0.3;
      puff(ox, oy + r * 0.1, r * (0.36 + rng() * 0.3), shadeColor(shade, pal.amb), 0.66);
    }
    for (let i = 0; i < 7; i++) {
      const ox = (rng() - 0.5) * r * 1.4, oy = (rng() - 0.5) * r * 0.28;
      puff(ox - r * 0.05, oy - r * 0.07, r * (0.32 + rng() * 0.28),
        shadeColor(lit, 0.55 + pal.amb * 0.5), 0.78);
    }
  }
}

// Ash plume: a column of grey puffs leaning east off the crater.
export function drawPlume(ctx, cam, pal, t) {
  const baseZ = terrainHeight(VOLCANO.x, VOLCANO.y);
  const puffs = [];
  for (let i = 0; i < 26; i++) {
    const k = i / 26;
    const rise = ((t * 0.014 + k) % 1);
    const x = VOLCANO.x + rise * rise * 1500 + Math.sin(t * 0.2 + i) * 60;
    const y = VOLCANO.y + rise * 260;
    const z = baseZ + 120 + rise * 980;
    const p = cam.project(x, y, z);
    if (p) puffs.push({ p, r: (90 + rise * 330) * p.s, a: 0.34 * (1 - rise * 0.75) });
  }
  puffs.sort((a, b) => b.p.d - a.p.d);
  for (const puff of puffs) {
    const g = ctx.createRadialGradient(puff.p.x, puff.p.y, 2, puff.p.x, puff.p.y, Math.max(puff.r, 3));
    const col = shadeColor(hexRgb("#7d766c"), pal.amb + 0.15);
    g.addColorStop(0, cssColor(col, puff.a));
    g.addColorStop(1, cssColor(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(puff.p.x, puff.p.y, Math.max(puff.r, 3), 0, TAU);
    ctx.fill();
  }
}

// Trees and village houses near the camera, seeded per world cell.
export function drawVegetation(ctx, cam, pal) {
  const cell = 92, half = 15;
  const cix = Math.round(cam.pos.x / cell), ciy = Math.round(cam.pos.y / cell);
  const items = [];
  for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) {
    const gx = cix + i, gy = ciy + j;
    const rng = makeRng((gx * 73856093) ^ (gy * 19349663));
    // Grove noise: dense clusters and clearings, not an even sprinkle.
    const grove = valueNoise(gx * 0.16 + 40, gy * 0.16 - 17);
    const count = grove > 0.62 ? 4 : grove > 0.4 ? 3 : grove > 0.24 ? 1 : 0;
    for (let k = 0; k < count; k++) {
      const x = gx * cell + rng() * cell, y = gy * cell + rng() * cell;
      const z = terrainHeight(x, y);
      if (z > 880) continue; // bare above the tree line
      const d = Math.hypot(x - cam.pos.x, y - cam.pos.y);
      if (d > 1850 || d < 24) continue;
      items.push({ x, y, z, d, s: 0.9 + rng() * 1.05, palm: rng() > 0.68 });
    }
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items.slice(0, 520)) {
    const base = cam.project(it.x, it.y, it.z);
    const top = cam.project(it.x, it.y, it.z + (it.palm ? 19 : 25) * it.s);
    if (!base || !top) continue;
    const wdt = Math.max(2.6, 10.5 * it.s * base.s);
    // Long dawn shadow pooled at the trunk.
    ctx.beginPath();
    ctx.ellipse(base.x + wdt * 0.9, base.y + wdt * 0.16, wdt * 1.25, wdt * 0.34, 0.25, 0, TAU);
    ctx.fillStyle = "rgba(20,32,22,0.30)";
    ctx.fill();
    ctx.strokeStyle = cssColor(shadeColor(hexRgb("#5a4630"), pal.amb), 0.9);
    ctx.lineWidth = Math.max(1, wdt * 0.16);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    if (it.palm) {
      ctx.strokeStyle = cssColor(shadeColor(hexRgb("#3d7a3a"), pal.amb), 0.95);
      ctx.lineWidth = Math.max(1, wdt * 0.13);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * TAU + it.x * 0.01;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.quadraticCurveTo(top.x + Math.cos(a) * wdt * 1.15, top.y - wdt * 0.55,
          top.x + Math.cos(a) * wdt * 1.7, top.y + wdt * 0.35);
        ctx.stroke();
      }
    } else {
      const green = shadeColor(mixColor(hexRgb("#27502e"), hexRgb("#5d8f3e"), valueNoise(it.x * 0.01, it.y * 0.01)), pal.amb);
      // Three overlapping crowns: shaded belly, body, sunlit top.
      ctx.beginPath();
      ctx.ellipse(top.x + wdt * 0.18, top.y - wdt * 0.22, wdt * 1.02, wdt * 0.72, 0, 0, TAU);
      ctx.fillStyle = cssColor(shadeColor(green, 0.72), 0.97);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(top.x, top.y - wdt * 0.48, wdt, wdt * 0.8, 0, 0, TAU);
      ctx.fillStyle = cssColor(green, 0.97);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(top.x - wdt * 0.34, top.y - wdt * 0.86, wdt * 0.6, wdt * 0.46, 0, 0, TAU);
      ctx.fillStyle = cssColor(mixColor(shadeColor(green, 1.28), pal.sun, 0.18), 0.96);
      ctx.fill();
    }
  }
  // Houses: little boxes with tile roofs in each village.
  for (const v of VILLAGES) {
    const rng = makeRng(v.x * 3 + v.y);
    const houses = [];
    for (let i = 0; i < 46; i++) {
      const a = rng() * TAU, r = Math.sqrt(rng()) * v.r * 0.88;
      const x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r;
      houses.push({ x, y, z: terrainHeight(x, y), rot: rng() * TAU,
        s: 11 + rng() * 8, lit: rng(), roofTone: rng() });
    }
    houses.sort((a, b) => Math.hypot(b.x - cam.pos.x, b.y - cam.pos.y)
      - Math.hypot(a.x - cam.pos.x, a.y - cam.pos.y));
    for (const hse of houses) {
      const d = Math.hypot(hse.x - cam.pos.x, hse.y - cam.pos.y);
      if (d > 2600) continue;
      drawHouse(ctx, cam, pal, hse);
    }
  }
}

function drawHouse(ctx, cam, pal, hse) {
  const cs = Math.cos(hse.rot), sn = Math.sin(hse.rot);
  const corner = (u, v, dz) => cam.project(
    hse.x + u * cs - v * sn, hse.y + u * sn + v * cs, hse.z + dz);
  const s = hse.s, wallH = s * 0.62;
  const c = [corner(-s, -s * 0.7, 0), corner(s, -s * 0.7, 0),
             corner(s, s * 0.7, 0), corner(-s, s * 0.7, 0)];
  const e = [corner(-s, -s * 0.7, wallH), corner(s, -s * 0.7, wallH),
             corner(s, s * 0.7, wallH), corner(-s, s * 0.7, wallH)];
  if (c.some((p) => !p) || e.some((p) => !p)) return;
  const wall = shadeColor(hexRgb("#e6d9bd"), pal.amb);
  const wallDark = shadeColor(hexRgb("#b8a37e"), pal.amb);
  poly(ctx, [c[0], c[1], e[1], e[0]], cssColor(wall));
  poly(ctx, [c[1], c[2], e[2], e[1]], cssColor(wallDark));
  const ridgeA = corner(-s * 1.12, 0, wallH + s * 0.55);
  const ridgeB = corner(s * 1.12, 0, wallH + s * 0.55);
  if (!ridgeA || !ridgeB) return;
  const roofBase = hse.roofTone > 0.72 ? "#6d7d84" : hse.roofTone > 0.4 ? "#9c4f38" : "#b06a3c";
  const roof = shadeColor(mixColor(hexRgb(roofBase), pal.sun, 0.14), pal.amb);
  const roofDark = shadeColor(hexRgb(roofBase), pal.amb * 0.78);
  poly(ctx, [e[0], e[1], ridgeB, ridgeA], cssColor(roof));
  poly(ctx, [e[1], e[2], ridgeB], cssColor(roofDark));
  poly(ctx, [e[2], e[3], ridgeA, ridgeB], cssColor(roofDark));
  // Lit windows on the two visible walls: warm dots that say "village"
  // from a kilometre out, brightest at dawn and dusk.
  const glow = 0.35 + (1 - pal.amb) * 0.9 + (pal.night || 0) * 0.6;
  for (const face of [0, 1]) {
    const a = c[face], b = c[face + 1], bT = e[face + 1], aT = e[face];
    for (let wI = 0; wI < 3; wI++) {
      if ((hse.lit * 7 + wI * 0.37 + face * 0.53) % 1 > 0.72) continue;
      const u = 0.22 + wI * 0.28, v0 = 0.34, v1 = 0.66;
      const at = (uu, vv) => ({
        x: lerp(lerp(a.x, b.x, uu), lerp(aT.x, bT.x, uu), vv),
        y: lerp(lerp(a.y, b.y, uu), lerp(aT.y, bT.y, uu), vv),
      });
      const wdt = Math.max(1.4, s * 0.13 * (a.s || 1));
      const p = at(u, (v0 + v1) / 2);
      ctx.fillStyle = `rgba(255,196,96,${Math.min(glow, 1)})`;
      ctx.fillRect(p.x - wdt / 2, p.y - wdt * 0.7, wdt, wdt * 1.4);
      ctx.fillStyle = `rgba(255,180,90,${Math.min(glow, 1) * 0.22})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, wdt * 2.1, 0, TAU); ctx.fill();
    }
  }
}

// Grass strips with mown stripes, threshold bars, lanterns, PAPI, windsock.
export function drawStrips(ctx, cam, pal, wind, night) {
  for (const s of STRIPS) {
    const d = Math.hypot(s.x - cam.pos.x, s.y - cam.pos.y);
    if (d > 4200) continue;
    const seg = 10;
    for (let i = 0; i < seg; i++) {
      const a0 = -s.len / 2 + (i / seg) * s.len;
      const a1 = -s.len / 2 + ((i + 1) / seg) * s.len;
      const pts = [stripPoint(s, a0, -s.wid / 2), stripPoint(s, a0, s.wid / 2),
                   stripPoint(s, a1, s.wid / 2), stripPoint(s, a1, -s.wid / 2)]
        .map((p) => cam.project(p.x, p.y, p.z + 0.7));
      if (pts.some((p) => !p)) continue;
      const mown = i % 2 === 0 ? hexRgb("#7d9c4e") : hexRgb("#6b8c42");
      poly(ctx, pts, cssColor(shadeColor(mown, pal.amb + 0.12)));
    }
    // Threshold bars and centreline dashes.
    ctx.fillStyle = cssColor(shadeColor(hexRgb("#f4eedd"), pal.amb + 0.15), 0.92);
    for (const endSign of [-1, 1]) {
      for (let bar = -2; bar <= 2; bar++) {
        const p0 = stripPoint(s, endSign * (s.len / 2 - 16), bar * s.wid * 0.17);
        const p1 = stripPoint(s, endSign * (s.len / 2 - 44), bar * s.wid * 0.17);
        const q0 = cam.project(p0.x, p0.y, p0.z + 0.9);
        const q1 = cam.project(p1.x, p1.y, p1.z + 0.9);
        if (!q0 || !q1) continue;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = Math.max(1, 2.6 * q0.s);
        ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
      }
    }
    // Edge lanterns (lit at night) and PAPI row at the landing end.
    for (let i = 0; i <= 8; i++) {
      const along = -s.len / 2 + (i / 8) * s.len;
      for (const side of [-1, 1]) {
        const p = stripPoint(s, along, side * (s.wid / 2 + 3));
        const q = cam.project(p.x, p.y, p.z + 2.2);
        if (!q) continue;
        const r = clamp(1.9 * q.s, 1.1, 5);
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU);
        ctx.fillStyle = night > 0.25 ? "rgba(255,196,96,0.98)" : "rgba(240,230,205,0.9)";
        ctx.fill();
        if (night > 0.25) {
          ctx.beginPath(); ctx.arc(q.x, q.y, r * 2.6, 0, TAU);
          ctx.fillStyle = "rgba(255,180,80,0.16)"; ctx.fill();
        }
      }
    }
    // Windsock at mid-field.
    const wp = stripPoint(s, 0, s.wid / 2 + 26);
    const base = cam.project(wp.x, wp.y, wp.z);
    const top = cam.project(wp.x, wp.y, wp.z + 11);
    if (base && top) {
      ctx.strokeStyle = "rgba(230,225,210,0.9)";
      ctx.lineWidth = Math.max(1, 0.5 * base.s);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      const sockEnd = cam.project(wp.x + wind.x * 1.7, wp.y + wind.y * 1.7, wp.z + 10.2);
      if (sockEnd) {
        ctx.strokeStyle = "#e8641e";
        ctx.lineWidth = Math.max(1.4, 1.5 * base.s);
        ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(sockEnd.x, sockEnd.y); ctx.stroke();
      }
    }
  }
}

// Seed plots: glowing outline on the benches, white corner cloths, and a
// light column over the active target.
export function drawPlots(ctx, cam, pal, activePlotId, t, doneIds) {
  for (const plot of PLOTS) {
    const d = Math.hypot(plot.x - cam.pos.x, plot.y - cam.pos.y);
    if (d > 4600) continue;
    const active = plot.id === activePlotId;
    const done = doneIds && doneIds.has(plot.id);
    const cs = Math.cos(plot.rot), sn = Math.sin(plot.rot);
    const cornerAt = (u, v, lift = 1.4) => {
      const x = plot.x + u * cs - v * sn, y = plot.y + u * sn + v * cs;
      return cam.project(x, y, terrainHeight(x, y) + lift);
    };
    // Fill following the terrain in strips.
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const v0 = -plot.d / 2 + (r / rows) * plot.d;
      const v1 = -plot.d / 2 + ((r + 1) / rows) * plot.d;
      const pts = [cornerAt(-plot.w / 2, v0), cornerAt(plot.w / 2, v0),
                   cornerAt(plot.w / 2, v1), cornerAt(-plot.w / 2, v1)];
      if (pts.some((p) => !p)) continue;
      const col = done ? "rgba(120,220,140,0.30)"
        : active ? `rgba(255,196,64,${0.17 + 0.05 * Math.sin(t * 3)})`
        : "rgba(255,240,200,0.10)";
      poly(ctx, pts, col);
    }
    // Outline.
    const edge = [cornerAt(-plot.w / 2, -plot.d / 2), cornerAt(plot.w / 2, -plot.d / 2),
                  cornerAt(plot.w / 2, plot.d / 2), cornerAt(-plot.w / 2, plot.d / 2)];
    if (edge.every((p) => p)) {
      ctx.beginPath();
      ctx.moveTo(edge[0].x, edge[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(edge[i].x, edge[i].y);
      ctx.closePath();
      ctx.strokeStyle = done ? "rgba(140,235,160,0.95)"
        : active ? "rgba(255,214,92,0.98)" : "rgba(255,244,214,0.45)";
      ctx.lineWidth = active ? 3 : 1.6;
      ctx.stroke();
    }
    // Corner cloths on poles.
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = plot.x + (u * plot.w / 2) * cs - (v * plot.d / 2) * sn;
      const y = plot.y + (u * plot.w / 2) * sn + (v * plot.d / 2) * cs;
      const gz = terrainHeight(x, y);
      const b = cam.project(x, y, gz), tp = cam.project(x, y, gz + 9);
      if (!b || !tp) continue;
      ctx.strokeStyle = "rgba(60,45,30,0.9)";
      ctx.lineWidth = Math.max(1, 0.4 * b.s);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      const fw = clamp(7 * b.s, 2, 22);
      ctx.beginPath();
      ctx.moveTo(tp.x, tp.y);
      ctx.lineTo(tp.x + fw, tp.y + fw * 0.22 + Math.sin(t * 5 + x) * 1.5);
      ctx.lineTo(tp.x, tp.y + fw * 0.45);
      ctx.closePath();
      ctx.fillStyle = active ? "#ffd65c" : "#f6efdc";
      ctx.fill();
    }
    if (active) {
      const gz = terrainHeight(plot.x, plot.y);
      const b = cam.project(plot.x, plot.y, gz);
      const tp = cam.project(plot.x, plot.y, gz + 340);
      if (b && tp) {
        const grad = ctx.createLinearGradient(b.x, b.y, tp.x, tp.y);
        grad.addColorStop(0, "rgba(255,214,92,0.13)");
        grad.addColorStop(1, "rgba(255,214,92,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = clamp(8 * b.s, 2, 10);
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      }
    }
  }
}

// Target rings: a shaded torus look from two arcs, chevrons pointing in.
export function drawRing(ctx, cam, ring, t, active) {
  const R = ring.r || 44;
  const n = ring.normal || { x: 0, y: 1, z: 0 };
  // Ring plane basis perpendicular to its normal.
  let u = { x: -n.y, y: n.x, z: 0 };
  const ul = Math.hypot(u.x, u.y) || 1;
  u = { x: u.x / ul, y: u.y / ul, z: 0 };
  const v = { x: n.y * u.z - n.z * u.y, y: n.z * u.x - n.x * u.z, z: n.x * u.y - n.y * u.x };
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const x = ring.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * R;
    const y = ring.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * R;
    const z = ring.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * R;
    pts.push(cam.project(x, y, z));
  }
  if (pts.some((p) => !p)) return;
  const width = clamp(4.6 * pts[0].s, 3.5, 34);
  const cols = active ? ["#ffd65c", "#e8641e"] : ["rgba(220,225,230,0.75)", "rgba(150,160,170,0.75)"];
  // Halo pass first so the gate reads against bright terraces.
  if (active) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= 40; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = `rgba(255,190,70,${0.34 + 0.14 * Math.sin(t * 4)})`;
    ctx.lineWidth = width * 2.7;
    ctx.stroke();
  }
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.strokeStyle = cols[(i >> 2) % 2];
    ctx.lineWidth = width;
    ctx.stroke();
  }
  // Inner glow, chevrons pointing in, pulsing centre for the active ring.
  if (active) {
    const c = cam.project(ring.x, ring.y, ring.z);
    if (c) {
      for (const k of [0, 10, 20, 30]) {
        const p = pts[k];
        const dx = c.x - p.x, dy = c.y - p.y, len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len, sz = clamp(7 * c.s, 5, 26);
        ctx.beginPath();
        ctx.moveTo(p.x + ux * sz * 0.4 - uy * sz * 0.55, p.y + uy * sz * 0.4 + ux * sz * 0.55);
        ctx.lineTo(p.x + ux * sz * 1.25, p.y + uy * sz * 1.25);
        ctx.lineTo(p.x + ux * sz * 0.4 + uy * sz * 0.55, p.y + uy * sz * 0.4 - ux * sz * 0.55);
        ctx.strokeStyle = "rgba(255,240,190,0.95)";
        ctx.lineWidth = clamp(1.8 * c.s, 2, 7);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(c.x, c.y, clamp(2.6 * c.s, 2.5, 11) * (1 + 0.25 * Math.sin(t * 4)), 0, TAU);
      ctx.fillStyle = "rgba(255,240,190,0.95)";
      ctx.fill();
    }
  }
}

// Falling seed sacks and the sown dust where they burst.
export function drawDrops(ctx, cam, drops, bursts) {
  for (const d of drops) {
    const p = cam.project(d.x, d.y, d.z);
    if (!p) continue;
    const r = clamp(3.1 * p.s, 4.5, 17);
    // Seed trail: a wide pale cone of grain streaming behind the sack,
    // with individual grains sparkling inside it.
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - d.vx * 0.11 * p.s - r * 1.9, p.y - r * 7.5);
    ctx.lineTo(p.x - d.vx * 0.05 * p.s + r * 2.3, p.y - r * 6.4);
    ctx.closePath();
    const cone = ctx.createLinearGradient(p.x, p.y, p.x, p.y - r * 7.5);
    cone.addColorStop(0, "rgba(246,228,160,0.85)");
    cone.addColorStop(1, "rgba(246,228,160,0)");
    ctx.fillStyle = cone;
    ctx.fill();
    const grainRng = makeRng(Math.round(d.x * 3 + d.y * 7));
    for (let gi = 0; gi < 26; gi++) {
      const k = grainRng();
      const gx = p.x + (grainRng() - 0.5) * r * (0.6 + k * 3.6) - d.vx * 0.08 * p.s * k;
      const gy = p.y - k * r * 7;
      ctx.beginPath();
      ctx.arc(gx, gy, clamp(0.32 * p.s, 0.8, 3) * (1 - k * 0.5), 0, TAU);
      ctx.fillStyle = `rgba(255,240,190,${0.9 - k * 0.65})`;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.8, 0.4, 0, TAU);
    ctx.fillStyle = "#a9803e";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.3, p.y - r * 0.3, r * 0.45, r * 0.32, 0.4, 0, TAU);
    ctx.fillStyle = "#d9b96a";
    ctx.fill();
  }
  for (const b of bursts) {
    const p = cam.project(b.x, b.y, b.z + 4);
    if (!p) continue;
    const r = clamp((10 + b.age * 46) * p.s, 3, 130);
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    const col = b.good ? "214,232,150" : "196,178,140";
    g.addColorStop(0, `rgba(${col},${0.5 * (1 - b.age)})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.42, 0, 0, TAU);
    ctx.fill();
  }
}

// Ash-fog wall: layered translucent grey billows around the fog centre.
export function drawAshFog(ctx, cam, pal, t, strength) {
  if (strength <= 0.02) return;
  const cx = 1650 + Math.sin(t * 0.011) * 600;
  const cy = 1150 + Math.cos(t * 0.008) * 700;
  const rng = makeRng(909);
  const puffs = [];
  for (let i = 0; i < 42; i++) {
    const a = rng() * TAU, rr = Math.sqrt(rng()) * 1900;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    const z = terrainHeight(x, y) + 90 + rng() * 320;
    const p = cam.project(x, y, z);
    if (p) puffs.push({ p, r: (260 + rng() * 380) * p.s });
  }
  puffs.sort((a, b) => b.p.d - a.p.d);
  for (const puff of puffs) {
    const g = ctx.createRadialGradient(puff.p.x, puff.p.y, 2, puff.p.x, puff.p.y, Math.max(puff.r, 4));
    const col = shadeColor(hexRgb("#8d857a"), pal.amb + 0.1);
    g.addColorStop(0, cssColor(col, 0.5 * strength));
    g.addColorStop(1, cssColor(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(puff.p.x, puff.p.y, Math.max(puff.r, 4), 0, TAU);
    ctx.fill();
  }
  // Inside the bank the whole view greys out.
  const inside = clamp(1 - Math.hypot(cam.pos.x - cx, cam.pos.y - cy) / 1900, 0, 1) * strength;
  if (inside > 0.03) {
    ctx.fillStyle = `rgba(138,130,118,${inside * 0.42})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}
