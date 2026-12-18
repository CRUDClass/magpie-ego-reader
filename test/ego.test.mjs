import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, chmod, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  buildPageScript,
  DEFAULT_TIMEOUT_MS,
  findEgoBrowser,
  readWithEgo,
  RESULT_PREFIX,
} from "../src/ego.mjs";

const canRunPosixScript = process.platform !== "win32";

test("buildPageScript embeds the URL as a string literal and closes its task space", () => {
  const url = "https://example.com/?q=\"quoted\"&x=1";
  const script = buildPageScript(url);
  assert.ok(script.includes(JSON.stringify(url)));
  assert.ok(script.includes("task.finish({ keep: [] })"));
  assert.ok(script.includes(RESULT_PREFIX));
});

test("default timeout stays under Magpie's 10s per-attempt reader budget", () => {
  assert.ok(DEFAULT_TIMEOUT_MS < 10000);
});

test("findEgoBrowser honors an existing EGO_BROWSER_BIN", () => {
  assert.equal(findEgoBrowser({ EGO_BROWSER_BIN: process.execPath }), process.execPath);
});

test("readWithEgo parses the marked JSON line from the child", { skip: !canRunPosixScript }, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "magpie-ego-reader-"));
  const bin = path.join(dir, "fake-ego");
  await writeFile(bin, [
    "#!/usr/bin/env node",
    "process.stdin.resume();",
    "process.stdin.on('end', () => {",
    "  console.error('some log line');",
    "  console.error(" + JSON.stringify(RESULT_PREFIX) + " + JSON.stringify({ title: 'T', url: 'https://example.com/', text: 'hello' }));",
    "});",
  ].join("\n"));
  await chmod(bin, 0o755);
  try {
    assert.deepEqual(await readWithEgo("https://example.com/", { bin }), {
      title: "T",
      url: "https://example.com/",
      text: "hello",
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("readWithEgo rejects when aborted", { skip: !canRunPosixScript }, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "magpie-ego-reader-"));
  const bin = path.join(dir, "fake-ego");
  await writeFile(bin, "#!/usr/bin/env node\nprocess.stdin.resume(); setInterval(() => {}, 1000);\n");
  await chmod(bin, 0o755);
  const controller = new AbortController();
  try {
    const pending = readWithEgo("https://example.com/", { bin, signal: controller.signal, timeoutMs: 5000 });
    setTimeout(() => controller.abort(), 30);
    await assert.rejects(pending, /aborted/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
