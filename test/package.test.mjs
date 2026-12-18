import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const entry = await import(pathToFileURL(path.join(root, pkg.main)).href);

test("package metadata stays inside Magpie's documented limits", () => {
  assert.equal(pkg.type, "module");
  assert.equal(pkg.main, "index.mjs");
  assert.equal(pkg.license, "MIT");
  assert.ok(pkg.keywords.includes("magpie-plugin"));
  assert.ok(!pkg.magpie.name.includes("\n"));
  assert.ok(Buffer.byteLength(pkg.magpie.name) <= 80, "magpie.name must be <= 80 bytes");
  for (const [lang, text] of Object.entries(pkg.magpie.summary)) {
    assert.ok(!text.includes("\n"), lang);
    assert.ok(Buffer.byteLength(text) <= 300, lang + " summary must be <= 300 bytes");
  }
});

test("the loader entry has only its default export, so helpers are not called as plugins", () => {
  assert.deepEqual(Object.keys(entry), ["default"]);
  assert.equal(typeof entry.default, "function");
});

test("the entry returns Magpie's search hook with a read function", async () => {
  const hooks = await entry.default();
  assert.deepEqual(Object.keys(hooks), ["search"]);
  const ids = Object.keys(hooks.search);
  assert.equal(ids.length, 1);
  assert.match(ids[0], /^[a-z0-9][a-z0-9-]{0,31}$/);
  const def = hooks.search[ids[0]];
  assert.equal(typeof def.name, "string");
  assert.equal(def.keyOptional, true);
  assert.equal(typeof def.execute, "function");
  assert.equal(typeof def.read, "function");
  assert.deepEqual(await def.execute({ query: "x", count: 1 }, {}), { results: [] });
});

test("every path package.json promises to ship exists", async () => {
  for (const file of pkg.files) await access(path.join(root, file));
  await access(path.join(root, "LICENSE"));
});

test("there are no runtime dependencies or install scripts", () => {
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.scripts?.postinstall, undefined);
  assert.equal(pkg.scripts?.preinstall, undefined);
});

test("repository metadata points at the published repository", () => {
  assert.match(pkg.repository.url, /github\.com\/CRUDClass\/magpie-ego-reader/);
  assert.match(pkg.homepage, /github\.com\/CRUDClass\/magpie-ego-reader/);
});

test("magpie.icon points to the shipped SVG in this repository", async () => {
  const icon = new URL(pkg.magpie.icon);
  assert.equal(icon.hostname, "raw.githubusercontent.com");
  assert.match(icon.pathname, /\/CRUDClass\/magpie-ego-reader\/main\/assets\/icon\.svg$/);
  const svg = await readFile(path.join(root, "assets", "icon.svg"), "utf8");
  assert.match(svg, /^<svg /);
});
