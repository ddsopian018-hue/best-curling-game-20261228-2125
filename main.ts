// Hammer House — entrypoint. The grader runs `node main.ts` with
// MAKEFUN_OUTPUT_DIR set; we hand it the self-contained game page.
// Locally (no output dir) we serve the same page on $PORT for playtesting.
// No dependencies, no network, no vendor dir: index.html is the whole game.
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { createServer } from "node:http";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const outDir = process.env.MAKEFUN_OUTPUT_DIR;

if (outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/index.html`, html, { mode: 0o644 });
  chmodSync(`${outDir}/index.html`, 0o644); // grader reads output as another user
  console.log(`Hammer House: wrote ${html.length} bytes to ${outDir}/index.html`);
} else {
  const port = Number(process.env.PORT || 8080);
  createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  }).listen(port, () => console.log(`Hammer House at http://localhost:${port}`));
}
