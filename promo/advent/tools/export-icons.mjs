// Baut export-icons.jsx mit esbuild aus dem Frontend und führt es aus.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const fe = path.resolve(here, "../../../frontend");
const tmp = path.join(fe, "node_modules", ".cache-advent-icons.cjs");
execFileSync(path.join(fe, "node_modules", ".bin", process.platform === "win32" ? "esbuild.cmd" : "esbuild"),
  [path.join(here, "export-icons.jsx"), "--bundle", "--platform=node", "--format=cjs", "--jsx=automatic", `--outfile=${tmp}`,
   `--resolve-extensions=.jsx,.js`, "--log-level=warning"], { cwd: fe, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, NODE_PATH: path.join(fe, "node_modules") } });
execFileSync(process.execPath, [tmp, path.resolve(here, "../assets/icons")], { stdio: "inherit" });
