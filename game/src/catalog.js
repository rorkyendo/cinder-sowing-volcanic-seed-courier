// The hangar catalogue and the sowing calendar: three airframes, eighteen
// refits, twenty-four medals, six career ranks and twelve sorties, one for each
// month of the planting year. Numbers here are the game balance; the
// physics and screens only read them.

export const AIRFRAMES = [
  {
    id: "pipit", name: "Pipit L-2", role: "Terrace trainer",
    blurb: "Light, forgiving, sips fuel. The hopper is small but she lands on a handkerchief.",
    unlockRank: 0, cruise: 38, stall: 17, climb: 4.2, turn: 1.0,
    hopper: 220, tank: 150, toughness: 0.85, drag: 1.0,
    paint: "#d8b25c", trim: "#7a4a21", wing: "#e8dcc0",
  },
  {
    id: "walet", name: "Walet S-5", role: "Swift sower",
    blurb: "Fast between benches with a wide spreader. Twitchy in ash gusts, greedy at full throttle.",
    unlockRank: 1, cruise: 52, stall: 21, climb: 5.6, turn: 1.18,
    hopper: 340, tank: 190, toughness: 0.75, drag: 0.88,
    paint: "#b8452e", trim: "#f2e3c8", wing: "#e5d3ae",
  },
  {
    id: "banteng", name: "Banteng H-9", role: "Heavy hauler",
    blurb: "A flying grain silo. Slow to turn, shrugs off rough strips, carries a whole village's seed.",
    unlockRank: 3, cruise: 44, stall: 23, climb: 3.6, turn: 0.78,
    hopper: 620, tank: 280, toughness: 1.35, drag: 1.16,
    paint: "#3e6b5a", trim: "#e8c96a", wing: "#cfe0d2",
  },
];

// 18 refits. `fx` keys are read by physics.js; costs are in seed sacks,
// the co-op currency earned per sortie.
export const REFITS = [
  { id: "engine", name: "Highland engine tune", cost: 40, fx: { climb: 0.9 }, note: "+climb at altitude" },
  { id: "prop", name: "Wide-chord prop", cost: 35, fx: { cruise: 3 }, note: "+cruise speed" },
  { id: "winglets", name: "Terrace winglets", cost: 30, fx: { stall: -2 }, note: "slower stall" },
  { id: "lightframe", name: "Bamboo-spar lightening", cost: 45, fx: { drag: -0.08 }, note: "less drag" },
  { id: "bighopper", name: "+140 kg hopper", cost: 50, fx: { hopper: 140 }, note: "carry more seed" },
  { id: "spreader", name: "Precision spreader", cost: 45, fx: { spread: 0.45 }, note: "tighter seed pattern" },
  { id: "ashfilter", name: "Ash intake filter", cost: 38, fx: { ashProof: 1 }, note: "engine safe in ash fog" },
  { id: "tank", name: "Ferry fuel tank", cost: 42, fx: { tank: 70 }, note: "+fuel capacity" },
  { id: "tundra", name: "Tundra tyres", cost: 28, fx: { rough: 0.5 }, note: "softer rough landings" },
  { id: "brakes", name: "Disc brakes", cost: 24, fx: { brake: 1 }, note: "shorter ground roll" },
  { id: "gps", name: "Plot GPS marker", cost: 36, fx: { gps: 1 }, note: "drop lead computed for you" },
  { id: "radalt", name: "Radar altimeter", cost: 33, fx: { radalt: 1 }, note: "true height AGL" },
  { id: "leveler", name: "Wing leveller", cost: 30, fx: { stable: 0.4 }, note: "calmer in gusts" },
  { id: "gear", name: "Reinforced gear legs", cost: 34, fx: { tough: 0.25 }, note: "forgives hard arrivals" },
  { id: "ils", name: "Night ILS + PAPI kit", cost: 48, fx: { ils: 1 }, note: "glidepath needles at night" },
  { id: "coating", name: "Clay-coated seed", cost: 26, fx: { spread: 0.25 }, note: "seed falls truer" },
  { id: "scanner", name: "Rival scanner radio", cost: 22, fx: { scanner: 1 }, note: "hear Sari's calls" },
  { id: "armor", name: "Lapilli belly plate", cost: 39, fx: { tough: 0.2 }, note: "crater grit proof" },
];

export const RANKS = [
  "Seed Runner", "Terrace Hand", "Bench Pilot",
  "Slope Captain", "Crater Courier", "Keeper of the Rains",
];

// 24 medals; each is tested against the sortie stats at debrief.
export const MEDALS = [
  { id: "first", name: "First Furrow", note: "Finish any sortie" },
  { id: "bullseye", name: "Bullseye Sower", note: "3 drops inside one plot" },
  { id: "thermal", name: "Thermal Rider", note: "Gain 300 m in crater lift" },
  { id: "grease", name: "Greased Slope", note: "Land on Laras under 1 m/s sink" },
  { id: "crosswind", name: "Crosswind Hand", note: "Land with 6+ m/s crosswind" },
  { id: "divert", name: "Wise Divert", note: "Divert in ash fog and land safe" },
  { id: "push", name: "Ash Runner", note: "Push through ash fog and finish" },
  { id: "night", name: "Lantern Approach", note: "Night ILS landing graded A" },
  { id: "heavy", name: "Full Silo", note: "Sow 500 kg in one sortie" },
  { id: "rival", name: "Beat Sari", note: "Win a gate race vs the rival" },
  { id: "frugal", name: "Bingo Nerves", note: "Land with under 8% fuel" },
  { id: "crater", name: "Rim Walker", note: "Thread every crater-rim ring" },
  { id: "perfect", name: "Clean Sheet", note: "Every drop inside its plot" },
  { id: "swift", name: "Swift Sower", note: "Finish a sortie under 150 s" },
  { id: "high", name: "Thin Air", note: "Climb above 1,900 m" },
  { id: "sgrade", name: "Textbook", note: "Earn an S grade" },
  { id: "undamaged", name: "Not a Scratch", note: "Land with zero damage" },
  { id: "watu", name: "Alternate Friend", note: "Land safe at Watu Strip" },
  { id: "rimbench", name: "Rim Bench", note: "Land on the crater bench" },
  { id: "rings", name: "Gate Threader", note: "Thread 3 rings in one sortie" },
  { id: "sown300", name: "Heavy Hand", note: "Sow 300 kg in one sortie" },
  { id: "thermal600", name: "Thermal Master", note: "Gain 600 m in crater lift" },
  { id: "soft", name: "Feather Touch", note: "Land under 0.5 m/s sink" },
  { id: "season", name: "Full Calendar", note: "Complete all 12 sorties" },
];

// 12 sorties = 12 months. Task kinds: ring, drop, climb, land, divert,
// race, nightland, heavy. `hour` drives sun, wind and fog.
export const SORTIES = [
  { id: 1, month: "Jan", name: "First Furrow", hour: 7.7, wind: 2, fog: 0,
    brief: "Wet-season rice. Thread two rings over the mirror fields, sow Ibu Ratna's terrace, come home to the slope.",
    tasks: [ { k: "ring", x: -800, y: -950, z: 430 }, { k: "ring", x: -1000, y: -700, z: 470 },
             { k: "drop", plot: "p1", count: 2 }, { k: "land", strip: "laras" } ] },
  { id: 2, month: "Feb", name: "Mirror Fields", hour: 8.1, wind: 3, fog: 0,
    brief: "Flooded paddies glare like tin. Sow the mirror fields low and slow, mind the glare on final.",
    tasks: [ { k: "drop", plot: "p2", count: 3 }, { k: "ring", x: -250, y: 650, z: 540 },
             { k: "land", strip: "laras" } ] },
  { id: 3, month: "Mar", name: "Chili Benches", hour: 11, wind: 4, fog: 0,
    brief: "Chili benches above the river, then coffee shade rows. Two plots, one hopper, plan the order.",
    tasks: [ { k: "drop", plot: "p3", count: 2 }, { k: "drop", plot: "p4", count: 2 },
             { k: "land", strip: "laras" } ] },
  { id: 4, month: "Apr", name: "Thermal School", hour: 13, wind: 3, fog: 0,
    brief: "Ride the crater thermal to 1,900 m without the engine doing the work, then glide home.",
    tasks: [ { k: "ring", x: -500, y: 1900, z: 1050 }, { k: "climb", z: 1900 },
             { k: "land", strip: "laras" } ] },
  { id: 5, month: "May", name: "Ash-Edge Maize", hour: 10, wind: 5, fog: 0.25,
    brief: "Maize where the ash meets the green. Grey dust hangs over Watu; the alternate strip is your friend.",
    tasks: [ { k: "drop", plot: "p5", count: 3 }, { k: "land", strip: "watu" } ] },
  { id: 6, month: "Jun", name: "Katabatic Evening", hour: 17.3, wind: 6, fog: 0,
    brief: "Cold air pours off the cone at dusk. Sow the high potato steps and land across the drainage wind.",
    tasks: [ { k: "drop", plot: "p6", count: 3 }, { k: "land", strip: "laras" } ] },
  { id: 7, month: "Jul", name: "The Ash Decision", hour: 15.5, wind: 5, fog: 0.85,
    brief: "An ash-fog bank is swallowing the eastern fields. Sow what you can, then decide: divert or push.",
    tasks: [ { k: "drop", plot: "p5", count: 2 }, { k: "divert" }, { k: "land", strip: "any" } ] },
  { id: 8, month: "Aug", name: "Sari's Challenge", hour: 9, wind: 4, fog: 0,
    brief: "Rival courier Sari races you gate to gate over the terraces. Beat her clock, keep it clean.",
    tasks: [ { k: "race", gates: [[-800, -900, 480], [-150, 100, 560], [600, 800, 720],
             [150, 1500, 980], [-600, 1100, 760], [-1200, -100, 520]] },
             { k: "land", strip: "laras" } ] },
  { id: 9, month: "Sep", name: "Temple Garden", hour: 7.4, wind: 3, fog: 0.15,
    brief: "Dawn mist in the temple garden terraces. Precision drops between the shrine roofs.",
    tasks: [ { k: "ring", x: 80, y: 1500, z: 1000 }, { k: "drop", plot: "p7", count: 3 },
             { k: "land", strip: "laras" } ] },
  { id: 10, month: "Oct", name: "Full Silo", hour: 10.5, wind: 4, fog: 0, heavy: true,
    brief: "The co-op loads you to the brim. Heavy take-off up the slope, three plots, watch the fuel and the weight.",
    tasks: [ { k: "drop", plot: "p2", count: 2 }, { k: "drop", plot: "p3", count: 2 },
             { k: "drop", plot: "p1", count: 2 }, { k: "land", strip: "laras" } ] },
  { id: 11, month: "Nov", name: "Lantern Approach", hour: 19.6, wind: 3, fog: 0.1, night: true,
    brief: "Night sowing by lantern light, then an ILS approach to the slope with PAPI to judge the glide.",
    tasks: [ { k: "drop", plot: "p2", count: 2 }, { k: "nightland", strip: "laras" } ] },
  { id: 12, month: "Dec", name: "Rim Walker Finale", hour: 6.6, wind: 5, fog: 0.2,
    brief: "Dawn on the crater rim: thread every rim ring in the thermal, sow the trial plot, land on the Rim Bench.",
    tasks: [ { k: "ring", x: -620, y: 3150, z: 1750, rim: true }, { k: "ring", x: 0, y: 2920, z: 1800, rim: true },
             { k: "ring", x: 620, y: 3150, z: 1750, rim: true }, { k: "drop", plot: "p8", count: 2 },
             { k: "land", strip: "crater" } ] },
];

// The rival: Sari of Watuagung, flying the same calendar for the other co-op.
export const RIVAL = { name: "Sari", home: "Watuagung", pace: 0.92 };
