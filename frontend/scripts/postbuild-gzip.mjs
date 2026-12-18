import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DIST_DIR = path.resolve("dist");
const ASSETS_DIR = path.join(DIST_DIR, "assets");
const INDEX_HTML = path.join(DIST_DIR, "index.html");
const GZIP_EXTS = new Set([".js", ".css", ".html", ".svg", ".json", ".map", ".txt"]);

function injectFontPreloads() {
  if (!fs.existsSync(INDEX_HTML) || !fs.existsSync(ASSETS_DIR)) return;
  const files = fs.readdirSync(ASSETS_DIR);
  const preloadTargets = [
    files.find((f) => /^inter-vietnamese-600-normal-.*\.woff2$/.test(f)),
    files.find((f) => /^inter-latin-600-normal-.*\.woff2$/.test(f)),
  ].filter(Boolean);

  if (preloadTargets.length === 0) return;

  let html = fs.readFileSync(INDEX_HTML, "utf8");
  const tags = preloadTargets
    .map(
      (file) =>
        `    <link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${file}" />`
    )
    .join("\n");

  if (!html.includes(preloadTargets[0])) {
    html = html.replace("</head>", `${tags}\n  </head>`);
    fs.writeFileSync(INDEX_HTML, html, "utf8");
    console.log("Injected font preloads:", preloadTargets.join(", "));
  }
}

function precompressTree(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += precompressTree(full);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!GZIP_EXTS.has(ext)) continue;
      const raw = fs.readFileSync(full);
      const gz = zlib.gzipSync(raw, { level: 9 });
      fs.writeFileSync(`${full}.gz`, gz);
      count++;
    }
  }
  return count;
}

injectFontPreloads();
const totalGz = precompressTree(DIST_DIR);
console.log(`Precompressed ${totalGz} static text files (.gz).`);
