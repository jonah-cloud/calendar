/**
 * Inlines the Vite build into ONE self-contained index.html, which is what the
 * Claude artifact preview needs (no separate asset requests).
 *   npx vite build && node scripts/bundle-artifact.mjs
 * → dist/spark-academy.html
 *
 * The replacements below pass a FUNCTION rather than a string, which is not a
 * style choice. String.replace() treats `$` specially in a string replacement:
 * `$$` becomes a single `$` and `$&` becomes the matched text. A minified React
 * bundle is full of both — `$$typeof` silently lost a `$`, and every `$&` was
 * replaced by the matched HTML tag, injecting `<` into the JavaScript and
 * breaking the page. A function replacement disables that substitution
 * entirely. The assertions at the end make the same mistake impossible to ship
 * again, by proving the inlined bytes still match the source exactly.
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dist = "dist";
const assets = readdirSync(join(dist, "assets"));
const js = assets.find((f) => f.endsWith(".js"));
const css = assets.find((f) => f.endsWith(".css"));
if (!js || !css) throw new Error("dist/assets is missing a .js or .css file — run `vite build` first");

const jsSrc = readFileSync(join(dist, "assets", js), "utf8");
const cssSrc = readFileSync(join(dist, "assets", css), "utf8");

// a literal </script> inside the bundle would close our inline tag early
const CLOSE = "<\\/script>";
const safeJs = jsSrc.replaceAll("</script>", CLOSE);

let html = readFileSync(join(dist, "index.html"), "utf8");
html = html
  .replace(/<script type="module"[^>]*><\/script>/, () => "")
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${cssSrc}\n</style>`)
  .replace("</body>", () => `<script type="module">\n${safeJs}\n</script>\n</body>`);

/* ---- prove nothing was mangled on the way in ---- */
const scriptOpen = '<script type="module">';
const start = html.indexOf(scriptOpen) + scriptOpen.length;
const end = html.lastIndexOf("</script>");
// Compare against what we MEANT to write. Un-escaping first would be
// ambiguous: React's own source already contains a `<\/script>` of its own,
// so reversing the escape cannot tell ours from theirs.
const inlinedJs = html.slice(start, end).trim();
if (inlinedJs !== safeJs.trim()) {
  let i = 0;
  const want = safeJs.trim();
  while (i < Math.min(inlinedJs.length, want.length) && inlinedJs[i] === want[i]) i++;
  throw new Error(
    `inlined JS does not match the build output (first difference at ${i}):\n` +
      `  expected: ${JSON.stringify(safeJs.slice(i - 40, i + 40))}\n` +
      `  inlined : ${JSON.stringify(inlinedJs.slice(i - 40, i + 40))}`
  );
}
const styleOpen = "<style>";
const cssStart = html.indexOf(styleOpen) + styleOpen.length;
const inlinedCss = html.slice(cssStart, html.indexOf("</style>", cssStart)).trim();
if (inlinedCss !== cssSrc.trim()) throw new Error("inlined CSS does not match the build output");

const out = join(dist, "spark-academy.html");
writeFileSync(out, html);
console.log(`${out} — ${(html.length / 1024 / 1024).toFixed(2)} MB (js + css verified byte-identical)`);
