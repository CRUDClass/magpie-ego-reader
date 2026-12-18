import test from "node:test";
import assert from "node:assert/strict";
import plugin from "../index.mjs";

test("registers the ego-lite search API with a read hook", async () => {
  const hooks = await plugin();
  const entry = hooks.search["ego-lite"];
  assert.equal(entry.name, "Ego Lite Reader");
  assert.equal(entry.keyOptional, true);
  assert.equal(typeof entry.execute, "function");
  assert.equal(typeof entry.read, "function");
  assert.deepEqual(await entry.execute({ query: "x", count: 1 }, {}), { results: [] });
});

test("rejects a non-http URL before starting a browser", async () => {
  const hooks = await plugin();
  await assert.rejects(
    () => hooks.search["ego-lite"].read({ url: "file:///etc/passwd" }, {}),
    /http\(s\) URLs only/,
  );
});
