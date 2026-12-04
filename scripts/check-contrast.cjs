const fs = require("node:fs");
const path = require("node:path");

function hexToRgb(hex) {
  const normalized = hex.replace("#", "").trim();
  const value = normalized.length === 3
    ? normalized.split("").map((x) => x + x).join("")
    : normalized;
  const int = Number.parseInt(value, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255
  };
}

function luminance({ r, g, b }) {
  const transform = (v) => {
    const channel = v / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * transform(r) + 0.7152 * transform(g) + 0.0722 * transform(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = luminance(hexToRgb(hexA));
  const l2 = luminance(hexToRgb(hexB));
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function loadCss() {
  const cssPath = path.join(process.cwd(), "src", "styles.css");
  return fs.readFileSync(cssPath, "utf8");
}

function readVar(css, name, selector = ":root") {
  const selectorIndex = css.indexOf(selector);
  if (selectorIndex < 0) {
    throw new Error(`Could not find CSS selector block ${selector}`);
  }

  const blockStart = css.indexOf("{", selectorIndex);
  const blockEnd = css.indexOf("}", blockStart + 1);
  if (blockStart < 0 || blockEnd < 0) {
    throw new Error(`Could not parse CSS selector block ${selector}`);
  }

  const blockContent = css.slice(blockStart + 1, blockEnd);
  const varRegex = new RegExp(`${name}\\s*:\\s*([^;]+);`);
  const varMatch = blockContent.match(varRegex);
  if (!varMatch) {
    throw new Error(`Could not find CSS variable ${name} in ${selector}`);
  }
  return varMatch[1].trim();
}

function validateTheme(css, selector, label) {
  const bg = readVar(css, "--bg", selector);
  const surface = readVar(css, "--bg-alt", selector);
  const ink = readVar(css, "--ink", selector);
  const subtle = readVar(css, "--muted", selector);
  const accent = readVar(css, "--accent", selector);
  const accentInk = readVar(css, "--accent-ink", selector);

  const checks = [
    { name: `${label} body text`, ratio: contrastRatio(bg, ink), threshold: 4.5 },
    { name: `${label} subtle text`, ratio: contrastRatio(surface, subtle), threshold: 4.5 },
    { name: `${label} button text`, ratio: contrastRatio(accent, accentInk), threshold: 4.5 }
  ];

  const failures = checks.filter((check) => check.ratio < check.threshold);

  for (const check of checks) {
    console.log(`${check.name}: ${check.ratio.toFixed(2)} (required ${check.threshold})`);
  }

  return failures;
}

const css = loadCss();
const failures = [
  ...validateTheme(css, ":root", "Light"),
  ...validateTheme(css, ":root[data-theme=\"dark\"]", "Dark")
];

if (failures.length) {
  console.error("Contrast validation failed:");
  for (const failure of failures) {
    console.error(`- ${failure.name} = ${failure.ratio.toFixed(2)}`);
  }
  process.exit(1);
}

console.log("Contrast checks passed.");
