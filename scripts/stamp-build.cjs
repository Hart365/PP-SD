const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function walk(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const result = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walk(fullPath));
    } else {
      result.push(fullPath);
    }
  }
  return result;
}

function stampFile(filePath) {
  const data = fs.readFileSync(filePath);
  const hash = crypto.createHash("sha256").update(data).digest("hex");
  const stampPath = `${filePath}.stamp.json`;
  const stamp = {
    file: path.basename(filePath),
    stampedAt: new Date().toISOString(),
    sha256: hash,
    product: "PP-SD",
    company: "Hart of the Midlands"
  };
  fs.writeFileSync(stampPath, JSON.stringify(stamp, null, 2));
  return stampPath;
}

const releaseRoots = [
  path.join(process.cwd(), "release_latest"),
  path.join(process.cwd(), "release_latest_portable"),
  path.join(process.cwd(), "release_latest_installer")
];

const exeFiles = releaseRoots.flatMap((dir) => walk(dir)).filter((file) => file.toLowerCase().endsWith(".exe"));

if (!exeFiles.length) {
  console.log("No executable files found to stamp.");
  process.exit(0);
}

for (const file of exeFiles) {
  const stampPath = stampFile(file);
  console.log(`Stamped ${path.basename(file)} -> ${path.basename(stampPath)}`);
}
