// Flight model: energy, stall buffet, ground effect, slope landings,
// per-part damage, fuel against cargo weight, thermal and katabatic air.
// Deliberately readable numbers, tuned so throttle and turn discipline pay.

import { clamp, lerp, wrapAngle, DEG, valueNoise } from "./rng.js";
import { terrainHeight, airCurrents, ashFogAt, STRIPS, stripBaseHeight } from "./world.js";

export function aggregateRefits(refits, owned) {
  const fx = { climb: 0, cruise: 0, stall: 0, drag: 0, hopper: 0, tank: 0,
    spread: 0, tough: 0, rough: 0, stable: 0, ashProof: 0, gps: 0,
    radalt: 0, ils: 0, scanner: 0, brake: 0 };
  for (const r of refits) if (owned.has(r.id))
    for (const k in r.fx) fx[k] = (fx[k] || 0) + r.fx[k];
  return fx;
}

export function newPlane(frame, fx, start) {
  return {
    x: start.x, y: start.y, z: start.z,
    hdg: start.hdg, pitch: 0, roll: 0,
    speed: start.speed ?? 0, vspeed: 0, throttle: start.throttle ?? 0,
    fuel: frame.tank + fx.tank, fuelCap: frame.tank + fx.tank,
    cargo: Math.min(frame.hopper + fx.hopper, start.cargo ?? frame.hopper),
    cargoCap: frame.hopper + fx.hopper,
    onGround: !!start.onGround, gearDown: true, flaps: 0,
    damage: { engine: 0, wingL: 0, wingR: 0, tail: 0, gear: 0, hopper: 0 },
    buffet: 0, gLoad: 1, liftNow: 0, windNow: { x: 0, y: 0 }, fogNow: 0,
    bingoWarned: false, engineRough: 0, propAngle: 0, airTime: 0,
  };
}

export function damageTotal(p) {
  const d = p.damage;
  return clamp((d.engine + d.wingL + d.wingR + d.tail + d.gear + d.hopper) / 6, 0, 1);
}

// One physics step. `input` = {roll, pitch, throttleDelta, brake} in -1..1.
// `env` = {frame, fx, hour, wind, fog, t}. Returns event strings.
export function stepFlight(p, input, env, dt) {
  const events = [];
  const { frame, fx } = env;
  const ground = terrainHeight(p.x, p.y);
  const agl = p.z - ground;
  const currents = airCurrents(p.x, p.y, p.z, env.hour);
  p.liftNow = currents.lift;

  // Ambient wind: steady trade wind from the south-east plus gusts, plus
  // the evening katabatic drainage computed by the world.
  const gust = (valueNoise(env.t * 0.35, 4.2) - 0.5) * 2 * (2.2 + env.wind * 0.55)
    * (1 - fx.stable * 0.6);
  const windX = -env.wind * 0.62 + gust * 0.7 + currents.windX;
  const windY = env.wind * 0.78 + gust * 0.4 + currents.windY;
  p.windNow = { x: windX, y: windY };
  p.fogNow = ashFogAt(p.x, p.y, env.t, env.fog);

  // Ash ingestion chokes an unfiltered engine.
  if (p.fogNow > 0.45 && !fx.ashProof && !p.onGround) {
    p.engineRough = clamp(p.engineRough + dt * 0.05, 0, 1);
    if (p.engineRough > 0.55 && Math.random() < dt * 0.02) events.push("engine-cough");
  } else {
    p.engineRough = clamp(p.engineRough - dt * 0.02, 0, 1);
  }

  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.85, 0, 1);
  const weightK = 1 + (p.cargo / Math.max(p.cargoCap, 1)) * 0.34
    + (p.fuel / Math.max(p.fuelCap, 1)) * 0.1;
  const stallSpeed = (frame.stall + fx.stall) * Math.sqrt(weightK)
    * (1 - p.flaps * 0.16) * (1 + Math.abs(p.roll) * 0.35);
  p.stallSpeed = stallSpeed;

  if (p.onGround) {
    // Ground roll: throttle accelerates uphill or down, brakes and grass
    // drag slow her, steering fades in with speed.
    const slopeHere = groundSlope(p);
    const accel = p.throttle * 9.8 * (1 - p.engineRough * 0.6) / weightK
      - 0.0016 * p.speed * Math.abs(p.speed)
      - slopeHere * 9.8 - (input.brake ? (fx.brake ? 4.6 : 2.6) : 0)
      - (p.speed > 0.5 ? 0.55 : 0);
    p.speed = Math.max(0, p.speed + accel * dt);
    p.hdg += input.roll * dt * clamp(p.speed / 16, 0, 1) * 0.5;
    p.roll = lerp(p.roll, 0, dt * 4);
    p.pitch = lerp(p.pitch, Math.atan(slopeHere), dt * 3);
    p.vspeed = 0;
    p.z = ground + 1.6;
    p.x += Math.sin(p.hdg) * p.speed * dt;
    p.y += Math.cos(p.hdg) * p.speed * dt;
    if (p.speed > stallSpeed * 1.04 && input.pitch > 0.14) {
      p.onGround = false;
      p.pitch = 0.3;
      p.vspeed = 2.2;
      events.push("liftoff");
    }
    burnFuel(p, dt, 0.55);
    p.propAngle += dt * (4 + p.throttle * 46);
    return events;
  }

  p.airTime += dt;
  // Attitude: roll chases the stick, pitch is trimmed by speed.
  const rollAuthority = clamp(p.speed / 26, 0.35, 1.15) * (1 - damageTotal(p) * 0.35);
  p.roll = lerp(p.roll, input.roll * 0.95, dt * 2.6 * rollAuthority);
  const pitchTarget = input.pitch * 0.42 + 0.06 - (p.damage.tail * 0.12); // trimmed for a gentle climb
  p.pitch = lerp(p.pitch, pitchTarget, dt * 2.7);

  // Turn rate from bank; a damaged wing pulls toward itself.
  const turnRate = Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.8 / Math.max(p.speed, 14)
    * frame.turn;
  p.hdg = wrapAngle(p.hdg + turnRate * dt
    + (p.damage.wingL - p.damage.wingR) * 0.05 * dt);
  p.gLoad = 1 / Math.max(Math.cos(p.roll), 0.45);

  // Energy: engine thrust against drag and gravity along the flight path.
  const thrust = p.throttle * (frame.climb + fx.climb) * 2.55
    * (1 - p.engineRough * 0.55) * (1 - p.damage.engine * 0.7)
    * clamp(1.25 - p.z / 4200, 0.45, 1.1);
  const dragK = (frame.drag + fx.drag) * (0.011 + p.flaps * 0.006
    + Math.abs(p.roll) * 0.004 + damageTotal(p) * 0.006);
  const accel = thrust / weightK - dragK * p.speed
    - Math.sin(p.pitch) * 9.8 * 0.62;
  p.speed = clamp(p.speed + accel * dt, 6, 92);

  // Vertical speed: pitch component, sink polar, thermal, ground effect.
  const sink = 0.85 + Math.pow(Math.max(0, stallSpeed * 1.25 - p.speed), 2) * 0.012
    + Math.abs(p.roll) * 0.9;
  let vs = Math.sin(p.pitch) * p.speed * 0.88 - sink + currents.lift;
  if (agl < 16) vs += (1 - agl / 16) * 1.6; // ground effect cushion
  p.vspeed = lerp(p.vspeed, vs, dt * 2.2);

  // Stall: buffet builds, nose drops, a wing may let go.
  const stallMargin = p.speed / stallSpeed;
  p.buffet = clamp((1.18 - stallMargin) * 3.2, 0, 1);
  if (stallMargin < 1) {
    p.pitch -= dt * 0.55;
    p.vspeed -= dt * 6.5;
    if (Math.random() < dt * 1.4) events.push("stall-drop");
  }

  const vx = Math.sin(p.hdg) * p.speed + windX;
  const vy = Math.cos(p.hdg) * p.speed + windY;
  p.x += vx * dt;
  p.y += vy * dt;
  p.z += p.vspeed * dt;
  burnFuel(p, dt, 1);

  if (p.fuel / p.fuelCap < 0.18 && !p.bingoWarned) {
    p.bingoWarned = true;
    events.push("bingo");
  }
  if (p.fuel <= 0 && p.throttle > 0) {
    p.throttle = 0;
    events.push("flameout");
  }

  // Touchdown or terrain strike.
  const newGround = terrainHeight(p.x, p.y);
  if (p.z <= newGround + 1.6) {
    const sinkRate = -p.vspeed;
    const slopeHere = groundSlope(p);
    const rough = clamp(Math.abs(slopeHere) * 3.2, 0, 1);
    const cross = Math.abs(windX * Math.cos(p.hdg) - windY * Math.sin(p.hdg));
    p.z = newGround + 1.6;
    if (sinkRate > 6.2 || p.speed < stallSpeed * 0.72 || Math.abs(p.roll) > 0.62) {
      events.push("crash");
      p.damage.engine = clamp(p.damage.engine + 0.7, 0, 1);
      p.damage.gear = 1;
      p.speed = 0; p.onGround = true;
    } else {
      p.onGround = true;
      const grade = gradeLanding(sinkRate, cross, rough, fx, frame);
      events.push("touchdown:" + grade.letter + ":" + sinkRate.toFixed(2)
        + ":" + cross.toFixed(1));
      applyLandingDamage(p, sinkRate, rough, fx, frame);
      p.vspeed = 0;
      p.pitch = Math.atan(slopeHere);
    }
  }
  p.propAngle += dt * (6 + p.throttle * 52);
  return events;
}

function burnFuel(p, dt, k) {
  const burn = (0.16 + p.throttle * p.throttle * 0.85) * k;
  p.fuel = Math.max(0, p.fuel - burn * dt);
}

export function groundSlope(p) {
  const ahead = terrainHeight(p.x + Math.sin(p.hdg) * 26, p.y + Math.cos(p.hdg) * 26);
  const behind = terrainHeight(p.x - Math.sin(p.hdg) * 26, p.y - Math.cos(p.hdg) * 26);
  return (ahead - behind) / 52;
}

export function gradeLanding(sinkRate, crosswind, roughness, fx, frame) {
  let score = 100 - sinkRate * 13 - crosswind * 2.4 - roughness * 16
    + fx.rough * 8 + (frame.toughness - 1) * 10;
  score = clamp(score, 2, 100);
  const letter = score >= 86 ? "S" : score >= 72 ? "A" : score >= 55 ? "B"
    : score >= 38 ? "C" : "D";
  return { score, letter };
}

function applyLandingDamage(p, sinkRate, roughness, fx, frame) {
  const hit = clamp((sinkRate - 2.4) * 0.09 + roughness * 0.05, 0, 0.6)
    / (frame.toughness + fx.tough + fx.rough * 0.4);
  if (hit <= 0.01) return;
  p.damage.gear = clamp(p.damage.gear + hit, 0, 1);
  p.damage.wingL = clamp(p.damage.wingL + hit * 0.35, 0, 1);
  p.damage.wingR = clamp(p.damage.wingR + hit * 0.35, 0, 1);
  p.damage.hopper = clamp(p.damage.hopper + hit * 0.3, 0, 1);
  if (p.damage.hopper > 0.4) p.cargo *= 0.92; // seed leaks from a split hopper
}

// Seed drop ballistics: a sack leaves with the aircraft's velocity, drag
// slows it, wind pushes it; returns where it lands for scoring.
export function dropLanding(p, fx) {
  let x = p.x, y = p.y, z = p.z - 2;
  let vx = Math.sin(p.hdg) * p.speed * 0.92, vy = Math.cos(p.hdg) * p.speed * 0.92;
  let vz = p.vspeed;
  const spreadK = 1 - clamp(fx.spread, 0, 0.8);
  for (let t = 0; t < 14; t += 0.08) {
    vz -= 9.8 * 0.08;
    vx = lerp(vx, p.windNow.x, 0.05);
    vy = lerp(vy, p.windNow.y, 0.05);
    x += vx * 0.08; y += vy * 0.08; z += vz * 0.08;
    if (z <= terrainHeight(x, y)) break;
  }
  return { x, y, z: terrainHeight(x, y), spread: 26 * spreadK + p.z * 0.012 };
}

// Which strip (if any) the aircraft is stopped/rolling on.
export function stripUnder(p) {
  for (const s of STRIPS) {
    const lx = p.x - s.x, ly = p.y - s.y;
    const along = lx * Math.sin(s.hdg) + ly * Math.cos(s.hdg);
    const across = lx * Math.cos(s.hdg) - ly * Math.sin(s.hdg);
    if (Math.abs(along) <= s.len / 2 + 60 && Math.abs(across) <= s.wid) return s;
  }
  return null;
}
export { stripBaseHeight };
export const RAD2DEG = 1 / DEG;
