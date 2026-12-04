const fs = require("node:fs");
const path = require("node:path");

function copyDir(source, target) {
  if (!fs.existsSync(source)) {
    return;
  }
  fs.mkdirSync(target, { recursive: true });
  const entries = fs.readdirSync(source, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(source, entry.name);
    const dstPath = path.join(target, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

const stamp = new Date().toISOString().replace(/[:]/g, "-").replace(/\..+$/, "").replace("T", "_");
const targets = [
  { from: "release_latest_portable", to: "release_latest" },
  { from: "release_latest_installer", to: "release_latest" },
  { from: "release_latest_portable", to: `release_${stamp}_portable` },
  { from: "release_latest_installer", to: `release_${stamp}_installer` }
];

for (const target of targets) {
  copyDir(path.join(process.cwd(), target.from), path.join(process.cwd(), target.to));
  console.log(`Copied ${target.from} -> ${target.to}`);
}
