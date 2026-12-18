# magpie-ego-reader

<img src="assets/icon.svg" width="96" alt="magpie-ego-reader icon">

[![test](https://github.com/CRUDClass/magpie-ego-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/CRUDClass/magpie-ego-reader/actions/workflows/ci.yml)

A page-reader plugin for [Magpie](https://github.com/yetone/magpie): let `web_fetch` read a page with the local [ego(lite)](https://github.com/citrolabs/ego-lite) browser.

It is for pages that block plain HTTP clients with an anti-bot challenge (for example Baike's 403 security-verification page) but open fine in a real browser.

## Prerequisites

| Component | Requirement |
|---|---|
| Magpie | A build with search-hook `read` support; tested on **0.1.6651**. The capability landed in [e8afcfc5](https://github.com/yetone/magpie/commit/e8afcfc5) (2026-12-04); older builds have no `Read pages with`. |
| ego(lite) | Installed and **running**; tested on **0.6.5.32**. https://github.com/citrolabs/ego-lite |
| ego-browser CLI | `ego-browser` on PATH, at `~/.local/bin/ego-browser`, or an absolute path in `EGO_BROWSER_BIN`. `ego-browser --version` should print a version. |
| OS | Measured on macOS; ego(lite) supports macOS and Windows (Windows untested for this plugin); Linux is not supported by ego(lite) yet. |
| Network | The URL to read must be reachable (and open in ego(lite)). |
| Search API | Optional. Not needed to read a known URL; `web_search` still needs its own API (SearXNG, Tavily, Brave, ...). |
| Node.js | Development and tests only, >=20. Magpie runs plugins on its bundled Bun; installing the plugin needs no Node. |

Pre-flight checks:

```sh
magpie --version        # needs a build with the read hook; tested 0.1.6651
ego-browser --version   # tested 0.6.5.32
ego-browser nodejs -e "console.log('ok')"
```

If `ego-browser` is elsewhere, set the environment **before starting Magpie**; a running app does not pick up a new variable:

```sh
export EGO_BROWSER_BIN="$HOME/.local/bin/ego-browser"
```

## How it works

Magpie's `web_fetch` first checks **Settings → Models → Web search → Advanced → Read pages with** (`pageReader` in `settings.json`). This plugin registers a search API entry with a `read` hook (id `ego-lite`):

1. Magpie calls `read({ url })`.
2. The plugin runs `ego-browser nodejs`, creates a temporary task space and calls `page.goto(url)`.
3. `page.evaluate` returns `document.title`, `location.href` and the page text (prefer `main, article, #J-lemma-content`, otherwise `document.body.innerText`).
4. `task.finish({ keep: [] })` closes the task space and `{ title, url, text }` is returned.

It reads only the URL it is given: no search, no link following, no access to pages you already have open. Magpie still checks that the URL is a public address before handing it to the plugin.

## Install

```sh
magpie plugin add github:CRUDClass/magpie-ego-reader
magpie search add ego-lite
```

Then pick **Ego Lite Reader** under **Settings → Models → Web search → Advanced → Read pages with**, or set `"pageReader": "magpie-ego-reader:ego-lite"` in `~/.config/magpie/settings.json`.

Local checkout: `magpie plugin add /path/to/magpie-ego-reader`.

### Verify the install

```sh
magpie plugin list       # shows github:CRUDClass/magpie-ego-reader (...) on, with no load errors
magpie search            # should list Ego Lite Reader (no key)
jq -r .pageReader ~/.config/magpie/settings.json   # should be magpie-ego-reader:ego-lite
```

Then have an agent `web_fetch` a URL that returned 403 before: it should return the page title and text.

## Notes

- **Not a search source**: `execute()` returns an empty list. The entry only appears in the search-API list because that is where Magpie looks for a `read` hook today. `web_search` still needs another search API (SearXNG, Tavily, Brave, ...).
- Turning the `ego-lite` entry off makes pageReader unavailable; `web_fetch` falls back to Magpie's own HTTP fetch (Baike returns 403 again).
- Each read opens a temporary ego(lite) task space and closes it afterwards.
- It uses your ego(lite) session and cookies. Only read pages you are allowed to access.
- Read timeout is 9.5s (Magpie gives a plugin reader 10s per attempt); on failure it falls back to Magpie's own fetch.
- It only extracts `innerText`; no image download and no PDF parsing.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `web_fetch` still returns 403 | Check `jq -r .pageReader ~/.config/magpie/settings.json` is `magpie-ego-reader:ego-lite`; the Ego Lite Reader entry must not be `off` in `magpie search`. |
| `magpie search` does not list the Reader | The plugin did not load. Check `magpie plugin list` / `magpie plugin --json` for a load error; make sure `package.json` is at the repo root and `main` points to `index.mjs`. |
| `could not start ego-browser` | ego(lite) is missing or `ego-browser` is not on PATH; set `EGO_BROWSER_BIN` and restart Magpie. |
| `ego-browser gave no result` | ego(lite) is not running, or its nodejs script failed; the error ends with a stderr tail. |
| `read took longer than 9500 ms` | The page took over 9.5s; Magpie falls back to its own fetch. |
| `web_search` says `Reader found nothing` | The search API list contains only this reader entry; add SearXNG / Tavily / Brave, etc. |

## Uninstall

1. Set **Read pages with** back to Magpie's default (clear `pageReader`).
2. Remove the plugin by the name `magpie plugin list` shows (or from Plugins → Installed).

## Automatic publishing

`.github/workflows/publish.yml` runs on a pushed `v*` tag: it checks the tag equals `v` + the `package.json` version, runs `npm ci` and `npm test`, then runs `npm publish` through npm Trusted Publishing (OIDC). No long-lived token is used.

One-time setup: bind the workflow as a trusted publisher in the npmjs.com Trusted Publisher section, or run (requires npm 2FA):

```sh
npm trust github magpie-ego-reader --file publish.yml --repository CRUDClass/magpie-ego-reader --allow-publish --registry=https://registry.npmjs.org
```

Then push a tag:

```sh
git tag vX.Y.Z
git push origin vX.Y.Z
```

## Magpie plugin compliance

- `package.json` sits at the repository root; `main` points to `index.mjs`, whose only export is the default async function (helpers live in `src/ego.mjs`, because every exported function of the entry file is called as a plugin).
- It returns `{ search: { "ego-lite": { name, keyOptional: true, execute, read } } }`, following the [search-hook contract](https://github.com/yetone/magpie/blob/main/docs/subsystems/plugin-tools.md) (`read({url,key,base},ctx)` returns text or `{title,url,text}`).
- `magpie.name` is one line <= 80 bytes; each `magpie.summary` language is one line <= 300 bytes.
- No runtime dependencies and no install scripts; Magpie runs it on its bundled Bun.
- The GitHub repository carries the `magpie-plugin` topic; `LICENSE` is MIT and `repository` matches the npm package metadata.
- No machine paths are baked in: `ego-browser` is found via `EGO_BROWSER_BIN`, `PATH` and `$HOME/.local/bin`; on Windows put the full path of `ego-browser.exe` in `EGO_BROWSER_BIN`.

## Live-tested pages

Besides the Baike regression, the `EGO_E2E=1` suite reads example.com, Python.org, RFC 9110 (a >100k-character page), Hacker News, httpbin (a page with no title), Baidu's homepage, MDN's `Document.title` page, the GitHub repo page, and a local JavaScript-rendered fixture. 10 pass.

## Development

```sh
node --test test/hook.test.mjs test/ego.test.mjs test/package.test.mjs   # unit + compliance tests
EGO_E2E=1 node --test test/live.test.mjs                                 # needs a running ego(lite)
```

## License

MIT