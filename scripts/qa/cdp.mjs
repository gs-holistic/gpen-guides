// Small headless-Chrome driver for the QA scripts (no dependencies, Node 22+).
//   import { launch, serve } from "./cdp.mjs";
//   const b = await launch(); const p = await b.page({ width: 390, mobile: true });
//   await p.goto("https://help.gpen.com/hydout/"); await p.eval("document.title"); await b.close();
// Chrome picks its own debugging port, so runs never collide with another Chrome.
import { spawn } from "node:child_process";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join, extname, resolve } from "node:path";
import { createGzip } from "node:zlib";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Never the Chrome people use: while a hidden copy of it runs, macOS won't open theirs.
// Playwright's separate headless build (npx playwright install chromium), or $QA_CHROME.
const PW = join(homedir(), "Library/Caches/ms-playwright");
const CHROME = process.env.QA_CHROME || readdirSync(PW).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse()
  .map((d) => join(PW, d, "chrome-headless-shell-mac-arm64/chrome-headless-shell")).find(existsSync);
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

// Static server for a folder, shaped like GitHub Pages: /dir -> /dir/, 404.html, gzip.
export async function serve(root = resolve(import.meta.dirname, "../..")) {
  const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon" };
  const s = createServer((q, r) => {
    const u = new URL(q.url, "http://x"); let f = join(root, decodeURIComponent(u.pathname)), code = 200;
    const isDir = () => { try { return statSync(f).isDirectory(); } catch { return false; } };
    if (isDir()) { if (!u.pathname.endsWith("/")) { r.writeHead(301, { location: u.pathname + "/" + u.search }); return r.end(); } f = join(f, "index.html"); }
    try { statSync(f); } catch { f = join(root, "404.html"); code = 404; }
    const h = { "content-type": T[extname(f)] || "application/octet-stream" }, zip = /html|js|css|json|svg|xml|txt/.test(extname(f));
    if (zip) h["content-encoding"] = "gzip";
    r.writeHead(code, h); const st = createReadStream(f); zip ? st.pipe(createGzip()).pipe(r) : st.pipe(r);
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections(); s.close(); } };
}

export async function launch(args = []) {
  const profile = await mkdtemp(join(tmpdir(), "gpg-qa-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", ...args, "about:blank"], { stdio: "ignore" });
  let ws; for (let i = 0; i < 300 && !ws; i++) { try { const [p, path] = (await readFile(`${profile}/DevToolsActivePort`, "utf8")).trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${p}${path}`); } catch { await sleep(100); } }
  if (!ws) { chrome.kill(); throw new Error("Chrome did not start"); }
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const waiting = new Map(), subs = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(w.method + ": " + m.error.message)) : w.res(m.result); }
    else subs.get(m.sessionId)?.(m); };
  const call = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej, method }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

  // Each page gets its own browser context: separate storage and language, like a new visitor.
  async function page({ width = 390, height = 844, dpr = 2, mobile = width < 768, lang = "en-US", dark, reducedMotion } = {}) {
    const { browserContextId } = await call("Target.createBrowserContext");
    const { targetId } = await call("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => call(m, p, sessionId);
    const log = { errors: [], failed: [], responses: [], requests: 0 }; let pending = new Set(), loaded = false, last = Date.now();
    subs.set(sessionId, (m) => { const P = m.params;
      if (m.method === "Runtime.exceptionThrown") log.errors.push("EXC " + (P.exceptionDetails.exception?.description || P.exceptionDetails.text));
      if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(P.type)) log.errors.push(P.type + " " + P.args.map((a) => a.value ?? a.description).join(" "));
      if (m.method === "Log.entryAdded" && P.entry.level === "error") log.errors.push("LOG " + P.entry.text + " " + (P.entry.url || ""));
      if (m.method === "Network.requestWillBeSent") { pending.add(P.requestId); log.requests++; last = Date.now(); }
      if (m.method === "Network.responseReceived") log.responses.push({ url: P.response.url, status: P.response.status, type: P.type });
      if (m.method === "Network.loadingFailed") { pending.delete(P.requestId); last = Date.now(); if (!P.canceled) log.failed.push(P.errorText); }
      if (m.method === "Network.loadingFinished") { pending.delete(P.requestId); last = Date.now(); }
      if (m.method === "Page.loadEventFired") loaded = true; });
    await Promise.all(["Page", "Runtime", "Network", "Log"].map((d) => s(d + ".enable")));
    const size = (w, h = height) => s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile });
    await size(width);
    if (mobile) await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await s("Emulation.setUserAgentOverride", { userAgent: mobile ? IPHONE : "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", acceptLanguage: lang });
    const features = []; if (dark !== undefined) features.push({ name: "prefers-color-scheme", value: dark ? "dark" : "light" }); if (reducedMotion) features.push({ name: "prefers-reduced-motion", value: "reduce" });
    if (features.length) await s("Emulation.setEmulatedMedia", { features });
    const ev = async (expression) => { const r = await s("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const mouse = (type, x, y) => s("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    const P = {
      s, eval: ev, log, size, sleep,
      async idle(quiet = 400, max = 12000) { const t = Date.now(); while (Date.now() - t < max && !(loaded && !pending.size && Date.now() - last > quiet)) await sleep(50); },
      async goto(url, quiet) { loaded = false; pending.clear(); last = Date.now(); await s("Page.navigate", { url }); await P.idle(quiet); },
      // A real click in the middle of the element (what a person would hit, overlays included).
      async click(sel) { const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:"center",behavior:"instant"});const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,t=document.elementFromPoint(x,y);return{x,y,hit:!!t&&(e.contains(t)||t.contains(e)),top:t&&(t.tagName+"."+t.className)}})()`); if (!r) throw new Error("no element " + sel); await mouse("mouseMoved", r.x, r.y); await mouse("mousePressed", r.x, r.y); await mouse("mouseReleased", r.x, r.y); await sleep(60); return r; },
      // a press and release at a point on the screen, whatever is there
      async tap(x, y) { await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); },
      async key(key, code = key, vk = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35, " ": 32 }[key] || 0, modifiers = 0) { await s("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, modifiers, text: key === "Enter" ? "\r" : key === " " ? " " : undefined }); await s("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, modifiers }); await sleep(40); },
      // full: whole page with lazy images loaded; otherwise what's on screen now
      async shot(file, { full = false, clip } = {}) { if (full) { await ev(`(async()=>{document.querySelectorAll("img").forEach(i=>i.loading="eager");await Promise.all([...document.images].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000)})))})()`); const h = await ev("Math.ceil(document.documentElement.scrollHeight)"); clip = { x: 0, y: 0, width: await ev("innerWidth"), height: Math.min(h, 12000), scale: 1 }; }
        const { data } = await s("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!clip, ...(clip ? { clip } : {}) }); await writeFile(file, Buffer.from(data, "base64")); },
      close: () => { subs.delete(sessionId); return call("Target.disposeBrowserContext", { browserContextId }).catch(() => {}); },
    };
    return P;
  }
  return { page, call, async close() { try { ws.close(); } catch {} chrome.kill(); await sleep(200); await rm(profile, { recursive: true, force: true }).catch(() => {}); } };
}

// Run fn over items, n at a time.
export async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
