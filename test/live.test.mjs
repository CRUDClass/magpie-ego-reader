import test from "node:test";
import assert from "node:assert/strict";
import plugin from "../index.mjs";

// Opt-in: needs a running ego(lite) and network access to the page.
test("reads the Baike page through the real ego(lite) browser", { skip: process.env.EGO_E2E !== "1", timeout: 30000 }, async () => {
  const hooks = await plugin();
  const got = await hooks.search["ego-lite"].read({
    url: "https://baike.baidu.com/item/%E9%95%BF%E6%98%A5%E9%A3%8E%E7%81%AB%E8%BD%AE%E7%A7%91%E6%8A%80%E6%9C%89%E9%99%90%E5%85%AC%E5%8F%B8",
  }, {});
  assert.match(got.title, /百度百科/);
  assert.match(got.text, /长春风火轮科技有限公司/);
  assert.ok(got.text.length > 1000);
});
