/**
 * Makes the site's own small Bootstrap Icons files from the names in
 * src/styles/icons/icon-names.json. The full font has 2,000+ icons (134 KB).
 *
 *   npm run icons        rebuild the files (after changing icon-names.json)
 *   npm run icons:check  fail if the code uses an icon that is not in the files
 *                        (also runs by itself before every `npm run build`)
 *
 * main  = icons in our own code. On every page, so this font is preloaded.
 * extra = icons the AI car descriptions and WordPress editors may pick. The
 *         browser downloads this font only on a page that shows one of them.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const OUT = join(SRC, "styles", "icons");
const PACKAGE = join(ROOT, "node_modules", "bootstrap-icons", "font");

/** Every Bootstrap icon: name -> character code. */
const ALL = JSON.parse(
  readFileSync(join(PACKAGE, "bootstrap-icons.json"), "utf8"),
);
const { main, extra } = JSON.parse(
  readFileSync(join(OUT, "icon-names.json"), "utf8"),
);

function fail(message) {
  console.error(`\n[icons] ${message}\n`);
  process.exit(1);
}

function checkList() {
  const names = [...main, ...extra];
  const unknown = names.filter((n) => !(n in ALL));
  if (unknown.length) fail(`Not a Bootstrap icon: ${unknown.join(", ")}`);
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) fail(`Listed twice in icon-names.json: ${twice.join(", ")}`);
}

/**
 * Icon names in the code: `bi-truck` in a class, or `icon: "truck"` in data.
 * (`icon: "list" | "gear"` is a type, not an icon, so it is skipped.)
 */
function iconsUsedInCode() {
  const used = new Map();
  for (const file of readdirSync(SRC, { recursive: true })) {
    if (!/\.(tsx?|jsx?)$/.test(file)) continue;
    const text = readFileSync(join(SRC, file), "utf8");
    for (const [, a, b] of text.matchAll(
      /\bbi-([a-z0-9-]+)|\bicon:\s*["']([a-z0-9-]+)["'](?!\s*\|)/g,
    )) {
      const name = a ?? b;
      // Skips text such as "bi-turbo", which is not an icon.
      if (name in ALL) used.set(name, file);
    }
  }
  return used;
}

function check() {
  const missing = [...iconsUsedInCode()].filter(
    ([name]) => !main.includes(name) && !extra.includes(name),
  );
  if (missing.length) {
    fail(
      "These icons would be blank on the site:\n" +
        missing.map(([name, file]) => `  ${name}  (src/${file.replaceAll("\\", "/")})`).join("\n") +
        '\nAdd them to "main" in src/styles/icons/icon-names.json, then run: npm run icons',
    );
  }
  const css = readFileSync(join(OUT, "icons.css"), "utf8");
  const inCss = new Set([...css.matchAll(/^\.bi-([a-z0-9-]+)::/gm)].map((m) => m[1]));
  const names = [...main, ...extra];
  if (inCss.size !== names.length || names.some((n) => !inCss.has(n))) {
    fail("icon-names.json was changed but the files were not. Run: npm run icons");
  }
  console.log(`[icons] OK: ${main.length} main + ${extra.length} extra icons`);
}

/** "U+F102,U+F119-F11B" for the given icons. */
function unicodeRange(names) {
  const codes = names.map((n) => ALL[n]).sort((a, b) => a - b);
  const hex = (n) => n.toString(16).toUpperCase();
  const ranges = [];
  for (const code of codes) {
    const last = ranges.at(-1);
    if (last && code === last[1] + 1) last[1] = code;
    else ranges.push([code, code]);
  }
  return ranges
    .map(([a, b]) => (a === b ? `U+${hex(a)}` : `U+${hex(a)}-${hex(b)}`))
    .join(",");
}

async function build() {
  const { default: subsetFont } = await import("subset-font");
  const fullFont = readFileSync(join(PACKAGE, "fonts", "bootstrap-icons.woff2"));

  for (const [group, names] of Object.entries({ main, extra })) {
    const characters = String.fromCodePoint(...names.map((n) => ALL[n]));
    const font = await subsetFont(fullFont, characters, { targetFormat: "woff2" });
    writeFileSync(join(OUT, `icons-${group}.woff2`), font);
    console.log(`[icons] icons-${group}.woff2: ${names.length} icons, ${font.length} bytes`);
  }

  const rules = [...main, ...extra]
    .sort()
    .map((n) => `.bi-${n}::before { content: "\\${ALL[n].toString(16)}"; }`);
  writeFileSync(
    join(OUT, "icons.css"),
    `/* Made by scripts/build-icons.mjs. Do not edit: change icon-names.json and run "npm run icons". */
/* Bootstrap Icons (https://icons.getbootstrap.com/), MIT licence. */
.bi::before,
[class^="bi-"]::before,
[class*=" bi-"]::before {
  display: inline-block;
  font-family: var(--font-icons), var(--font-icons-extra) !important;
  font-style: normal;
  font-weight: normal !important;
  font-variant: normal;
  text-transform: none;
  line-height: 1;
  vertical-align: -.125em;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

${rules.join("\n")}
`,
  );

  // next/font only accepts plain values here, so the ranges are written out.
  // U+20 (space) must be in the main range: browsers take the line height from
  // the first font that has a space. Without it, icons sit 1px too high.
  writeFileSync(
    join(OUT, "icon-fonts.ts"),
    `// Made by scripts/build-icons.mjs. Do not edit: change icon-names.json and run "npm run icons".
import localFont from "next/font/local";

/** Icons in our own code: preloaded on every page. */
const iconsMain = localFont({
  src: "./icons-main.woff2",
  variable: "--font-icons",
  display: "block",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "U+20,${unicodeRange(main)}",
    },
  ],
});

/** Icons the AI or WordPress may pick: downloaded only when a page shows one. */
const iconsExtra = localFont({
  src: "./icons-extra.woff2",
  variable: "--font-icons-extra",
  display: "block",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value: "${unicodeRange(extra)}",
    },
  ],
});

/** For <body>: gives icons.css its two fonts. */
export const iconFontClassName = \`\${iconsMain.variable} \${iconsExtra.variable}\`;
`,
  );
}

checkList();
if (!process.argv.includes("--check")) await build();
check();
