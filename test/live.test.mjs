import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import plugin from "../index.mjs";

const live = process.env.EGO_E2E === "1";

async function reader() {
  const hooks = await plugin();
  return hooks.search["ego-lite"];
}

async function readWithOneRetry(url) {
  const entry = await reader();
  try {
    return await entry.read({ url }, {});
  } catch (err) {
    return await entry.read({ url }, {});
  }
}

// Real pages, not just one site: static, large, JS-heavy and Chinese sites.
const PAGES = [
  { name: "example.com static page", url: "https://example.com/", title: /Example Domain/, text: /documentation examples/i },
  { name: "Python.org homepage", url: "https://www.python.org/", title: /Python\.org/, text: /Python/, minLength: 1000 },
  { name: "RFC 9110 full specification (very long page)", url: "https://www.rfc-editor.org/rfc/rfc9110.html", title: /RFC 9110/, text: /HTTP Semantics/, minLength: 100000 },
  { name: "Hacker News front page", url: "https://news.ycombinator.com/", title: /Hacker News/, text: /Hacker News/ },
  { name: "中国政府网 homepage", url: "https://www.gov.cn/", title: /中国政府网/, text: /中国政府网/ },
  { name: "httpbin HTML page without a title", url: "https://httpbin.org/html", text: /Moby-Dick/ },
  { name: "Baidu search homepage (not Baike)", url: "https://www.baidu.com/", title: /百度/, text: /百度/ },
  { name: "MDN JavaScript Document.title reference", url: "https://developer.mozilla.org/en-US/docs/Web/API/Document/title", title: /Document: title property/, text: /document\.title/i },
  { name: "GitHub repository page", url: "https://github.com/CRUDClass/magpie-ego-reader", title: /magpie-ego-reader/, text: /magpie-ego-reader/ },
];

for (const page of PAGES) {
  test("live: " + page.name, { skip: !live, timeout: 60000 }, async () => {
    const got = await readWithOneRetry(page.url);
    if (page.title) assert.match(got.title, page.title);
    assert.match(got.text, page.text);
    assert.ok(got.text.length > (page.minLength ?? 100));
    assert.match(got.url, /^https?:\/\//);
  });
}

test("live: JavaScript-rendered body and a local fixture page", { skip: !live, timeout: 30000 }, async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<!doctype html><html><head><title>渲染后的标题</title></head><body><main id=out>before</main><script>document.title = 'JS rendered title'; document.getElementById('out').textContent = 'rendered by JavaScript';</script></body></html>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const got = await (await reader()).read({ url: "http://127.0.0.1:" + port + "/" }, {});
    assert.equal(got.title, "JS rendered title");
    assert.match(got.text, /rendered by JavaScript/);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("live: Baike anti-bot page (original regression)", { skip: !live, timeout: 60000 }, async () => {
  const got = await readWithOneRetry("https://baike.baidu.com/item/%E9%95%BF%E6%98%A5%E9%A3%8E%E7%81%AB%E8%BD%AE%E7%A7%91%E6%8A%80%E6%9C%89%E9%99%90%E5%85%AC%E5%8F%B8");
  assert.match(got.title, /百度百科/);
  assert.match(got.text, /长春风火轮科技有限公司/);
  assert.ok(got.text.length > 1000);
});