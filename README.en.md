# magpie-ego-reader

[![test](https://github.com/CRUDClass/magpie-ego-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/CRUDClass/magpie-ego-reader/actions/workflows/ci.yml)

A page-reader plugin for [Magpie](https://github.com/yetone/magpie): let `web_fetch` read a page with the local [ego(lite)](https://github.com/citrolabs/ego-lite) browser.

It is for pages that block plain HTTP clients with an anti-bot challenge (for example Baidu Baike's 403 security-verification page) but open fine in a real browser.

## How it works

Magpie's `web_fetch` first checks **Settings → Web search → Read pages with** (`pageReader` in `settings.json`). This plugin registers a search API entry with a `read` hook (id `ego-lite`):

1. Magpie calls `read({ url })`.
2. The plugin runs `ego-browser nodejs`, creates a temporary task space and calls `page.goto(url)`.
3. `page.evaluate` returns `document.title`, `location.href` and the page text (prefer `main, article, #J-lemma-content`, otherwise `document.body.innerText`).
4. `task.finish({ keep: [] })` closes the task space and `{ title, url, text }` is returned.

It reads only the URL it is given: no search, no link following, no access to pages you already have open. Magpie still checks that the URL is a public address before handing it to the plugin.

## Requirements

- macOS (tested with macOS, ego(lite) 0.6.5.32 and Magpie 0.1.6651; other platforms untested)
- [ego(lite)](https://github.com/citrolabs/ego-lite) installed and running
- `ego-browser` on PATH, at `~/.local/bin/ego-browser`, or pointed to by `EGO_BROWSER_BIN`

## Install

```sh
magpie plugin add github:CRUDClass/magpie-ego-reader
magpie search add ego-lite
```

Then pick **Ego Lite Reader** under **Settings → Web search → Read pages with**, or set `"pageReader": "magpie-ego-reader:ego-lite"` in `~/.config/magpie/settings.json`.

Local checkout: `magpie plugin add /path/to/magpie-ego-reader`.

Check: `magpie search` should list `Ego Lite Reader`; a `web_fetch` of a previously 403 URL should now return its text.

## Notes

- **Not a search source**: `execute()` returns an empty list. The entry only appears in the search-API list because that is where Magpie looks for a `read` hook today. `web_search` still needs another search API (SearXNG, Tavily, Brave, ...).
- Turning the `ego-lite` entry off makes pageReader unavailable; `web_fetch` falls back to Magpie's own HTTP fetch (Baidu Baike returns 403 again).
- Each read opens a temporary ego(lite) task space and closes it afterwards.
- It uses your ego(lite) session and cookies. Only read pages you are allowed to access.
- Read timeout is 9.5s (Magpie gives a plugin reader 10s per attempt); on failure it falls back to Magpie's own fetch.
- It only extracts `innerText`; no image download and no PDF parsing.

## Development

```sh
node --test test/hook.test.mjs test/ego.test.mjs   # unit tests
EGO_E2E=1 node --test test/live.test.mjs             # needs a running ego(lite)
```

## License

MIT
