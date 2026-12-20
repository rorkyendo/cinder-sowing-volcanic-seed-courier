// CINDER SOWING hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json using the
// kit's vendored buildDossier. Same input bytes, same output bytes.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("Cinder Sowing: game/, screenshots/ and dossier.json written to " + out);
} catch (err) {
  if (err instanceof DossierError) console.error("dossier refused: " + err.message);
  else throw err;
  process.exitCode = 1;
}
