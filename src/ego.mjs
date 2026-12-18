import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const RESULT_PREFIX = "MAGPIE_EGO_READ_RESULT ";
export const DEFAULT_TIMEOUT_MS = 9500; // Magpie gives a page reader 10s per attempt

export function buildPageScript(url) {
  const urlLiteral = JSON.stringify(url);
  return [
    'const task = await createTaskSpace("magpie-ego-read-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8));',
    "let out;",
    "try {",
    '  const page = task.page("p1");',
    "  await page.goto(" + urlLiteral + ");",
    "  out = await page.evaluate(() => {",
    '    const main = document.querySelector("main, article, #J-lemma-content");',
    '    const text = ((main && main.innerText) || (document.body && document.body.innerText) || "").trim();',
    "    return { title: document.title, url: location.href, text };",
    "  });",
    "} catch (err) {",
    "  out = { error: String((err && err.stack) || err) };",
    "} finally {",
    "  try { await task.finish({ keep: [] }); } catch {}",
    "}",
    "console.log(" + JSON.stringify(RESULT_PREFIX) + " + JSON.stringify(out));",
  ].join("\n");
}

export function findEgoBrowser(env = process.env) {
  const candidates = [];
  if (env.EGO_BROWSER_BIN) candidates.push(env.EGO_BROWSER_BIN);
  candidates.push(path.join(os.homedir(), ".local", "bin", process.platform === "win32" ? "ego-browser.exe" : "ego-browser"));
  if (process.platform === "darwin") {
    candidates.push("/opt/homebrew/bin/ego-browser", "/usr/local/bin/ego-browser");
  }
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return "ego-browser";
}

export function readWithEgo(url, options = {}) {
  const { signal, timeoutMs = DEFAULT_TIMEOUT_MS, bin = findEgoBrowser() } = options;
  if (signal?.aborted) return Promise.reject(new Error("Ego Lite read was aborted"));

  return new Promise((resolve, reject) => {
    let child;
    let timer;
    let settled = false;
    let stdout = "";
    let stderr = "";

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (err) reject(err);
      else resolve(value);
    };
    const onAbort = () => {
      try { child?.kill("SIGKILL"); } catch {}
      finish(new Error("Ego Lite read was aborted"));
    };

    try {
      child = spawn(bin, ["nodejs"], { stdio: ["pipe", "pipe", "pipe"] });
    } catch (err) {
      finish(new Error("could not start ego-browser: " + err.message));
      return;
    }

    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (err) => finish(new Error("could not start ego-browser: " + err.message)));
    child.on("close", (code) => {
      const line = (stdout + "\n" + stderr)
        .split(/\r?\n/)
        .reverse()
        .find((l) => l.startsWith(RESULT_PREFIX));
      if (!line) {
        const tail = (stderr || stdout).trim().slice(-300);
        finish(new Error("ego-browser gave no result (exit " + code + "): " + tail));
        return;
      }
      try {
        finish(null, JSON.parse(line.slice(RESULT_PREFIX.length)));
      } catch (err) {
        finish(new Error("ego-browser returned invalid JSON: " + err.message));
      }
    });

    child.stdin.on("error", () => {});
    child.stdin.end(buildPageScript(url));

    timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch {}
      finish(new Error("Ego Lite read took longer than " + timeoutMs + " ms"));
    }, timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
