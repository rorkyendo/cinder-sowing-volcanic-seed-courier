// Procedural WebAudio: engine thrum tied to throttle, slipstream wind,
// seed-drop whoosh, ring chime, landing thud, warning beeper and a soft
// gamelan-ish pentatonic motif in the hangar. No audio files, starts only
// after a user gesture, and stays silent in staged screenshots.

let ctx = null;
let engineOsc = null, engineGain = null, windGain = null, master = null;
let motifTimer = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  // Engine: two detuned saws through a lowpass, pitch follows throttle.
  engineOsc = ctx.createOscillator();
  engineOsc.type = "sawtooth";
  const sub = ctx.createOscillator();
  sub.type = "square";
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter); sub.connect(filter);
  filter.connect(engineGain); engineGain.connect(master);
  engineOsc.start(); sub.start();
  engineOsc._sub = sub; engineOsc._filter = filter;
  // Wind: filtered noise, gain follows airspeed.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 700;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
  noise.start();
}

export function updateAudio(plane, flying, dt) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = flying ? 46 + plane.throttle * 118 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(rpm, 1), t, 0.08);
  engineOsc._sub.frequency.setTargetAtTime(Math.max(rpm * 0.5, 1), t, 0.08);
  engineOsc._filter.frequency.setTargetAtTime(300 + plane.throttle * 900, t, 0.1);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + plane.throttle * 0.11 : 0, t, 0.12);
  windGain.gain.setTargetAtTime(
    flying ? Math.min(0.16, Math.max(0, (plane.speed - 18) * 0.0035)) : 0, t, 0.15);
  // Hangar motif: sparse pentatonic plucks, like a distant gamelan.
  if (!flying) {
    motifTimer -= dt;
    if (motifTimer <= 0) {
      motifTimer = 1.6 + Math.random() * 2.4;
      const scale = [261.6, 293.7, 329.6, 392, 440, 523.3];
      pluck(scale[(Math.random() * scale.length) | 0], 0.05);
    }
  }
}

function pluck(freq, vol) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
  osc.connect(gain); gain.connect(master);
  osc.start(t); osc.stop(t + 1.9);
}

export function sfx(name) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (name === "ring") { pluck(880, 0.14); setTimeout(() => pluck(1318, 0.1), 90); }
  else if (name === "drop") {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.5);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + 0.6);
  } else if (name === "sown") { pluck(659, 0.12); setTimeout(() => pluck(988, 0.1), 110); }
  else if (name === "thud" || name === "crash") {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(name === "crash" ? 90 : 64, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.4);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(name === "crash" ? 0.4 : 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + 0.5);
  } else if (name === "warn") {
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = 1046;
      const gain = ctx.createGain();
      const start = t + i * 0.22;
      gain.gain.setValueAtTime(0.05, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain); gain.connect(master);
      osc.start(start); osc.stop(start + 0.18);
    }
  } else if (name === "medal") {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => pluck(f, 0.12), i * 130));
  } else if (name === "click") pluck(440, 0.06);
}
