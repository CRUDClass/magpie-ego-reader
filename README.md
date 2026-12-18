# magpie-ego-reader

[![test](https://github.com/CRUDClass/magpie-ego-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/CRUDClass/magpie-ego-reader/actions/workflows/ci.yml)

一个 [Magpie](https://github.com/yetone/magpie) 的 page-reader 插件：让 `web_fetch` 用本机 [ego(lite)](https://github.com/citrolabs/ego-lite) 浏览器读取页面正文。

适合普通 HTTP 客户端被反爬验证挡住（如百度百科的 403《百度安全验证》），但真实浏览器可以打开的页面。

## 工作原理

Magpie 的 `web_fetch` 先看 **Settings → Web search → Read pages with**（`settings.json` 的 `pageReader`）。
本插件注册一个带 `read` hook 的 search API 条目、id 为 `ego-lite`：

1. Magpie 把 URL 交给插件：`read({ url })`
2. 插件运行 `ego-browser nodejs`，新建临时 task space 并 `page.goto(url)`
3. `page.evaluate` 取 `document.title`、`location.href` 和页面正文（优先 `main, article, #J-lemma-content`，否则 `document.body.innerText`）
4. `task.finish({ keep: [] })` 关闭 task space，返回 `{ title, url, text }`

它只读传入的 URL：不搜索、不跟链接、不读已有标签页。Magpie 仍会在交给插件前检查它是不是公网地址。

## 要求

- macOS（已在 macOS、ego(lite) 0.6.5.32、Magpie 0.1.6651 实测；其他平台未测试）
- 已安装并运行 [ego(lite)](https://github.com/citrolabs/ego-lite)
- `ego-browser` 在 PATH，或位于 `~/.local/bin/ego-browser`，或用 `EGO_BROWSER_BIN` 指定

## 安装

```sh
magpie plugin add github:CRUDClass/magpie-ego-reader
magpie search add ego-lite
```

然后在 **Settings → Web search → Read pages with** 选择 **Ego Lite Reader**。
等价于在 `~/.config/magpie/settings.json` 设置 `"pageReader": "magpie-ego-reader:ego-lite"`。

本地目录安装：`magpie plugin add /path/to/magpie-ego-reader`。

验证：`magpie search` 应出现 `Ego Lite Reader`；`web_fetch` 一个之前 403 的 URL 应能读到正文。

## 注意

- **这不是搜索源**：`execute()` 返回空数组。它出现在 search API 列表，只是因为 Magpie 目前只从那里找带 `read` hook 的条目。`web_search` 仍需要另一个搜索 API（如 SearXNG、Tavily、Brave）。
- 关掉这个 `ego-lite` 条目后 pageReader 找不到它，`web_fetch` 会退回 Magpie 自带的 HTTP 抓取（百度百科会重新 403）。
- 每次读页会在 ego(lite) 开一个临时 task space，读完后关闭。
- 会使用你的 ego(lite) 登录态 / cookie；请只读你有权访问的页面。
- 单次读页超时 9.5 秒（Magpie 给插件 reader 的单次预算是 10 秒）；失败或超时会回退 Magpie 自带 fetch。
- 只取页面 `innerText`，不下载图片，不解析 PDF。

## 开发

```sh
node --test test/hook.test.mjs test/ego.test.mjs   # 单元测试
EGO_E2E=1 node --test test/live.test.mjs             # 需正在运行的 ego(lite)
```

## License

MIT
