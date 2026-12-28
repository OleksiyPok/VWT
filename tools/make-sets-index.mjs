// Writes sets/index.json: the list of all word set files of the folder sets/ (also in subfolders), as paths with "/".
// Run from the root of the project:  node tools/make-sets-index.mjs
// A set in a subfolder gets its place in the library from the folders: sets/nl/A2/Topic/file.txt -> nl / A2 / Topic
// (a "# path:" line in the file is stronger). Files in sets/ itself get their place from the language and the name.
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = "sets";
const found = [];
const walk = (dir, prefix) => {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))) {
    if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}${entry.name}/`);
    else if (entry.name.endsWith(".txt") && entry.name !== "SOURCES.txt") found.push(prefix + entry.name);
  }
};
walk(root, "");
writeFileSync(join(root, "index.json"), JSON.stringify({ sets: found }, null, 2) + "\n");
console.log(`${found.length} files`);
