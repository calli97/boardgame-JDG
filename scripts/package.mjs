// Arma el zip del release: boardgame.json, logic.js y client/ en la raíz.
// Uso: node scripts/package.mjs [tag]   (en CI, el tag que se pusheó)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";

const manifest = JSON.parse(readFileSync("boardgame.json", "utf8"));
const tag = process.argv[2] ?? process.env.GITHUB_REF_NAME ?? "v" + manifest.version;
if (tag.replace(/^v/, "") !== manifest.version) {
  console.error(`el tag ${tag} no coincide con la versión ${manifest.version} de boardgame.json`);
  process.exit(1);
}
const built = JSON.parse(readFileSync("dist/boardgame.json", "utf8"));
if (built.version !== manifest.version) {
  console.error("dist/ está desactualizado: corré npm run build");
  process.exit(1);
}
for (const f of ["dist/boardgame.json", "dist/" + manifest.logic, "dist/" + manifest.client]) {
  if (!existsSync(f)) {
    console.error("falta " + f);
    process.exit(1);
  }
}
const zip = `${manifest.id}-boardgame-${manifest.version}.zip`;
rmSync(zip, { force: true });
execFileSync("zip", ["-r", "-X", "-q", "../" + zip, "boardgame.json", manifest.logic, manifest.client.split("/")[0]], { cwd: "dist", stdio: "inherit" });
console.log(zip);
