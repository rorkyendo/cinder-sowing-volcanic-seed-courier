// The sowing country around Mount Kelabu: one ash-grey volcano, stepped
// rice terraces on its southern skirt, a river, two grass strips (the home
// strip is sloped, as mountain strips are) and the seed plots farmers mark
// out with white cloth. All heights are analytic and seeded, so the mesh
// the renderer builds is the same mountain every flight.

import { clamp, lerp, fbm, valueNoise, mixColor, hexRgb } from "./rng.js";

export const VOLCANO = { x: 0, y: 3600, radius: 2700, height: 1450, craterR: 460 };
export const WORLD_R = 9000;

// Home strip: grass, tilted 6 degrees uphill to the north, on a terrace
// bench west of the river. The alternate strip sits east in the ash fields.
export const STRIPS = [
  { id: "laras", name: "Laras Strip", x: -1500, y: -1550, hdg: 0.12, len: 640, wid: 46, slope: 0.085 },
  { id: "watu", name: "Watu Strip", x: 2350, y: 450, hdg: -0.5, len: 560, wid: 42, slope: 0.04 },
  { id: "crater", name: "Rim Bench", x: 850, y: 2600, hdg: 2.35, len: 420, wid: 36, slope: 0.07 },
];

// Seed plots: rectangles laid over the terraces. `crop` drives the colour
// the farmers want sown; the game scores drops that land inside.
export const PLOTS = [
  { id: "p1", name: "Ibu Ratna's lower terrace", x: -1000, y: -700, w: 420, d: 260, rot: 0.18, crop: "rice" },
  { id: "p2", name: "The flooded mirror fields", x: -350, y: 0, w: 520, d: 300, rot: -0.1, crop: "rice" },
  { id: "p3", name: "Chili benches above the river", x: 650, y: -450, w: 460, d: 280, rot: 0.32, crop: "chili" },
  { id: "p4", name: "Coffee shade rows", x: -1750, y: 700, w: 440, d: 300, rot: -0.28, crop: "coffee" },
  { id: "p5", name: "Ash-edge maize", x: 1550, y: 1400, w: 500, d: 320, rot: 0.55, crop: "maize" },
  { id: "p6", name: "High potato steps", x: -800, y: 1750, w: 420, d: 280, rot: 0.05, crop: "potato" },
  { id: "p7", name: "Temple garden terraces", x: 320, y: 2050, w: 400, d: 260, rot: -0.42, crop: "rice" },
  { id: "p8", name: "Crater-rim trial plot", x: 1050, y: 2650, w: 380, d: 240, rot: 0.9, crop: "potato" },
];

export const VILLAGES = [
  { name: "Sukalaras", x: -1350, y: -2150, r: 340 },
  { name: "Watuagung", x: 2150, y: -250, r: 300 },
  { name: "Karangabu", x: 1300, y: 1750, r: 240 },
  // Hamlets strung along the terrace road, so the sowing runs pass over
  // lit rooftops instead of empty green.
  { name: "Tegalrejo", x: -540, y: 860, r: 270 },
  { name: "Sumberagung", x: 460, y: -60, r: 250 },
  { name: "Pandanwangi", x: -1180, y: -320, r: 240 },
];

// The terrace road: a dirt track linking the hamlets and strips, drawn
// as a pale ribbon the eye can follow across the benches.
export const ROAD = [
  [-1350, -2150], [-1420, -1500], [-1180, -320], [-760, 180],
  [-540, 860], [-60, 1330], [460, 900], [460, -60], [1180, -320],
  [2150, -250], [2350, 450],
];

export function riverX(y) {
  return -300 + Math.sin(y * 0.00042) * 900 + Math.sin(y * 0.0016 + 1.7) * 220;
}

// Raw mountain height before terracing.
function rawHeight(x, y) {
  const dx = x - VOLCANO.x, dy = y - VOLCANO.y;
  const dist = Math.hypot(dx, dy);
  let h = 60 + fbm(x * 0.00016 + 7, y * 0.00016 - 3, 4) * 210;
  // The cone: steep near the crater, aprons out into the foothills.
  if (dist < VOLCANO.radius * 1.7) {
    const t = clamp(1 - dist / (VOLCANO.radius * 1.7), 0, 1);
    h += Math.pow(t, 1.65) * VOLCANO.height;
    // Gullies carved down the flanks.
    const ang = Math.atan2(dy, dx);
    const gully = Math.pow(Math.abs(Math.sin(ang * 9 + fbm(x * 0.0004, y * 0.0004, 2) * 4)), 3);
    h -= gully * 90 * t;
    // Crater bowl with a raised rim.
    if (dist < VOLCANO.craterR * 1.6) {
      const rim = Math.exp(-Math.pow((dist - VOLCANO.craterR) / 190, 2)) * 130;
      const bowl = -Math.exp(-Math.pow(dist / (VOLCANO.craterR * 0.92), 2)) * 300;
      h += rim + bowl;
    }
  }
  // Secondary ridge east, so the horizon is never a plain.
  const rd = Math.hypot(x - 4200, y - 1800);
  h += Math.exp(-Math.pow(rd / 2600, 2)) * 640;
  const wd = Math.hypot(x + 4400, y - 600);
  h += Math.exp(-Math.pow(wd / 3000, 2)) * 520;
  // River carve.
  const rx = riverX(y);
  const riverD = Math.abs(x - rx);
  if (riverD < 260 && y < 2500) {
    h = lerp(38, h, clamp(riverD / 260, 0, 1) ** 0.7);
  }
  return h;
}

// Terraces: on the cultivated southern skirt the height snaps to benches,
// which is what makes the mesh read as stepped fields from the air.
export function terrainHeight(x, y) {
  let h = rawHeight(x, y);
  const dx = x - VOLCANO.x, dy = y - VOLCANO.y;
  const dist = Math.hypot(dx, dy);
  const southness = clamp(-dy / Math.max(dist, 1), 0, 1); // 1 due south
  const benchBand = clamp((h - 90) / 120, 0, 1) * clamp((820 - h) / 220, 0, 1);
  const terraceW = southness * benchBand * clamp((3400 - dist) / 800, 0, 1);
  if (terraceW > 0.02) {
    const step = 17;
    const snapped = Math.round(h / step) * step;
    h = lerp(h, snapped, Math.min(1, terraceW * 1.6));
  }
  // Flatten benches under the strips so landings have somewhere to happen.
  for (const s of STRIPS) {
    const lx = x - s.x, ly = y - s.y;
    const along = lx * Math.sin(s.hdg) + ly * Math.cos(s.hdg);
    const across = lx * Math.cos(s.hdg) - ly * Math.sin(s.hdg);
    const fall = clamp(1 - Math.max(Math.abs(along) - s.len * 0.62, Math.abs(across) - s.wid * 2.4) / 260, 0, 1);
    if (fall > 0) {
      const bench = stripBaseHeight(s) + along * s.slope;
      h = lerp(h, bench, fall * fall * (3 - 2 * fall));
    }
  }
  return h;
}

const stripBaseCache = new Map();
export function stripBaseHeight(s) {
  if (!stripBaseCache.has(s.id)) {
    // Sample the raw mountain at the strip centre once; deterministic.
    stripBaseCache.set(s.id, Math.round(rawHeight(s.x, s.y) / 5) * 5);
  }
  return stripBaseCache.get(s.id);
}

export function stripPoint(s, along, across) {
  const x = s.x + Math.sin(s.hdg) * along + Math.cos(s.hdg) * across;
  const y = s.y + Math.cos(s.hdg) * along - Math.sin(s.hdg) * across;
  return { x, y, z: stripBaseHeight(s) + along * s.slope };
}

// Which biome paints a point: ash, terrace greens, flooded mirror, forest,
// rock, village earth. Returns an [r,g,b] triple before sun shading.
const PAL = {
  ashLight: hexRgb("#9a938a"), ashDark: hexRgb("#5d5852"), rock: hexRgb("#6e6259"),
  crater: hexRgb("#4a4038"), lava: hexRgb("#c65a2e"),
  riceYoung: hexRgb("#8fce4e"), riceDeep: hexRgb("#2f7d2e"), riceGold: hexRgb("#e0b84e"),
  flooded: hexRgb("#bfe3e8"), chili: hexRgb("#5d9c3f"), coffee: hexRgb("#2f5d3a"),
  maize: hexRgb("#a8b84e"), potato: hexRgb("#6f9a4a"),
  forest: hexRgb("#2e5a34"), forestHi: hexRgb("#47713c"),
  earth: hexRgb("#8a6f4d"), village: hexRgb("#a0815c"), river: hexRgb("#4d7d8c"),
  grass: hexRgb("#77984c"),
};

export function groundColor(x, y, h) {
  const dx = x - VOLCANO.x, dy = y - VOLCANO.y;
  const dist = Math.hypot(dx, dy);
  const n = fbm(x * 0.0011 + 31, y * 0.0011 - 8, 3);
  const n2 = valueNoise(x * 0.006, y * 0.006);

  // Crater floor and its warm throat.
  if (dist < VOLCANO.craterR * 0.95) {
    const warm = clamp(1 - dist / (VOLCANO.craterR * 0.55), 0, 1);
    return mixColor(PAL.crater, PAL.lava, warm * warm * (0.55 + 0.45 * n2));
  }
  // Ash fields: the north and east flanks wear grey, streaked by gullies.
  const ashSector = clamp((dy / Math.max(dist, 1)) * 0.75 + (dx / Math.max(dist, 1)) * 0.55, 0, 1);
  const ashW = clamp(ashSector * 1.5 - 0.25, 0, 1) * clamp((dist - 500) / 700, 0, 1)
    * clamp((3600 - dist) / 1000, 0, 1);
  // High bare rock near the summit all round.
  const rockW = clamp((h - 740) / 300, 0, 1);

  // Terrace patchwork: each bench gets a crop colour from its bench index
  // and a coarse field cell, so neighbouring steps contrast like real sawah.
  const bench = Math.round(h / 17);
  const cell = valueNoise(Math.floor(x / 165) * 3.7 + bench * 0.61, Math.floor(y / 165) * 3.7);
  let field;
  if (cell < 0.27) field = PAL.flooded;            // mirror paddies
  else if (cell < 0.47) field = PAL.riceYoung;
  else if (cell < 0.66) field = PAL.riceDeep;
  else if (cell < 0.82) field = PAL.riceGold;
  else if (cell < 0.92) field = PAL.chili;
  else field = PAL.maize;
  // Flooded benches catch the sky: warm dawn glint on the water cells.
  if (cell < 0.27) field = mixColor(field, hexRgb("#f6c98a"), 0.34 + 0.3 * n2);
  const southness = clamp(-dy / Math.max(dist, 1), 0, 1);
  const terraceW = southness * clamp((h - 90) / 120, 0, 1) * clamp((820 - h) / 220, 0, 1)
    * clamp((3400 - dist) / 800, 0, 1);

  let c = mixColor(PAL.forest, PAL.forestHi, n);
  c = mixColor(c, PAL.grass, clamp((240 - h) / 240, 0, 1) * 0.55);
  // Field patchwork on the lowlands too, so no plain is one flat green.
  const patch = valueNoise(Math.floor(x / 420) * 5.1 + 9, Math.floor(y / 420) * 5.1 - 4);
  const lowland = clamp((420 - h) / 300, 0, 1) * clamp((dist - 1500) / 900, 0, 1);
  const patchCol = patch < 0.3 ? PAL.riceYoung : patch < 0.52 ? PAL.maize
    : patch < 0.72 ? PAL.earth : patch < 0.88 ? PAL.riceGold : PAL.flooded;
  c = mixColor(c, patchCol, lowland * 0.62);
  c = mixColor(c, field, clamp(terraceW * 1.7, 0, 1));
  // Village earth and rooftops speckle.
  for (const v of VILLAGES) {
    const vd = Math.hypot(x - v.x, y - v.y);
    if (vd < v.r) {
      c = mixColor(c, PAL.village, clamp(1 - vd / v.r, 0, 1) * 0.8);
      if (n2 > 0.78) c = mixColor(c, hexRgb("#9c4f38"), 0.75); // tile roofs
    }
  }
  // River ribbon.
  const riverD = Math.abs(x - riverX(y));
  if (riverD < 70 && y < 2500) c = mixColor(c, PAL.river, clamp(1 - riverD / 70, 0, 1));
  c = mixColor(c, mixColor(PAL.ashDark, PAL.ashLight, n), ashW);
  c = mixColor(c, mixColor(PAL.rock, PAL.ashLight, n * 0.6), rockW);
  // Fine grain so big triangles never look airbrushed flat.
  const grain = 0.94 + n2 * 0.12;
  return [c[0] * grain, c[1] * grain, c[2] * grain];
}

// Point-in-plot test in the plot's own rotated frame.
export function plotLocal(plot, x, y) {
  const dx = x - plot.x, dy = y - plot.y;
  const cs = Math.cos(-plot.rot), sn = Math.sin(-plot.rot);
  return { u: dx * cs - dy * sn, v: dx * sn + dy * cs };
}
export function insidePlot(plot, x, y, margin = 0) {
  const { u, v } = plotLocal(plot, x, y);
  return Math.abs(u) <= plot.w / 2 + margin && Math.abs(v) <= plot.d / 2 + margin;
}

// Thermal lift over the crater walls and sun-baked ash; katabatic drainage
// wind slides downhill in the evening sorties. Returns {lift, windX, windY}.
export function airCurrents(x, y, z, hour) {
  const dx = x - VOLCANO.x, dy = y - VOLCANO.y;
  const dist = Math.max(Math.hypot(dx, dy), 1);
  const ground = terrainHeight(x, y);
  const agl = z - ground;
  let lift = 0;
  // Crater thermal: strongest in a ring over the rim, fading with height.
  const rimBand = Math.exp(-Math.pow((dist - VOLCANO.craterR * 1.25) / 620, 2));
  lift += rimBand * 4.6 * clamp(1 - agl / 1400, 0, 1);
  // Slope lift on the sunlit southern benches around midday.
  const midday = clamp(1 - Math.abs(hour - 13) / 5, 0, 1);
  lift += midday * clamp(-dy / dist, 0, 1) * clamp(1 - agl / 700, 0, 1) * 1.5
    * (0.6 + 0.4 * valueNoise(x * 0.001, y * 0.001));
  // Katabatic flow after 16:30 — cold air pouring off the cone.
  let windX = 0, windY = 0;
  const evening = clamp((hour - 16.4) / 1.2, 0, 1);
  if (evening > 0 && dist < 3800) {
    const k = evening * 7.5 * clamp(1 - agl / 650, 0, 1);
    windX += (dx / dist) * k;
    windY += (dy / dist) * k;
  }
  return { lift, windX, windY };
}

// Ash-fog bank that drifts across the eastern fields on the bad days.
export function ashFogAt(x, y, t, strength) {
  if (strength <= 0) return 0;
  const cx = 1650 + Math.sin(t * 0.011) * 600;
  const cy = 1150 + Math.cos(t * 0.008) * 700;
  const d = Math.hypot(x - cx, y - cy);
  return clamp(1 - d / 1900, 0, 1) * strength;
}
