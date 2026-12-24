// Loads every page (sitemap + 404) at several widths and reports layout and load problems.
//   node scripts/qa/sweep.mjs [base-url] [--widths 320,390] [--only /hydout/,/es/] [--shard 0/3]
// Without a base URL it serves the working tree. Exits 1 if anything is found.
import { launch, serve } from "./cdp.mjs"; import { readFile } from "node:fs/promises"; import { resolve } from "node:path";
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf(n); return i < 0 ? d : a.splice(i, 2)[1]; };
const widths = opt("--widths", "320,390,768,1280,1600").split(",").map(Number), only = opt("--only", "").split(",").filter(Boolean);
const shard = opt("--shard", "0/1").split("/").map(Number);
const srv = a[0] ? null : await serve(), base = (a[0] || srv.url).replace(/\/$/, "");
const xml = await readFile(resolve(import.meta.dirname, "../../sitemap.xml"), "utf8");
let paths = [...new Set([...xml.matchAll(/<loc>https:\/\/help\.gpen\.com([^<]*)<\/loc>/g)].map((m) => m[1]))].concat("/no-such-page/");
paths = paths.filter((_, i) => i % shard[1] === shard[0]);
if (only.length) paths = paths.filter((p) => only.includes(p));
const b = await launch(), bad = [];
const PROBE = `(async()=>{
  for(const i of document.images)i.loading="eager";
  await Promise.all([...document.images].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,5000)})));
  document.querySelectorAll("details").forEach(d=>d.open=true); await new Promise(r=>setTimeout(r,60));
  const W=innerWidth,out=[],vis=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.visibility!=="hidden"&&s.display!=="none"&&+s.opacity>0.01&&r.width>1&&r.height>1};
  const name=e=>e.tagName.toLowerCase()+(typeof e.className==="string"&&e.className?"."+e.className.trim().split(/\\s+/).join("."):"")+" "+JSON.stringify((e.textContent||"").trim().slice(0,40));
  if(document.documentElement.scrollWidth>W)out.push("page scrolls sideways "+document.documentElement.scrollWidth);
  for(const e of document.body.querySelectorAll("*:not(svg *):not(script):not(style)")){ const r=e.getBoundingClientRect(); if(r.width<2||r.height<2||!(r.right>W+1||r.left<-1)&&e.children.length||!vis(e))continue;
    if(r.right>W+1||r.left<-1){ let c=false; for(let p=e;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(s.position==="fixed"||p!==e&&/hidden|clip|auto|scroll/.test(s.overflowX)){c=true;break}}
      if(!c)out.push("past the screen edge: "+name(e)+" "+Math.round(r.left)+".."+Math.round(r.right)); }
    if(!e.children.length&&e.clientWidth&&e.scrollWidth>e.clientWidth+1&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&!/sr-only|visually/.test(e.className))out.push("text cut off: "+name(e)); }
  for(const e of document.querySelectorAll("a[href],button,summary,[role=button],[role=option],input,select")){ if(!vis(e))continue; const r=e.getBoundingClientRect(); if(r.height<24&&r.width<44||r.width<24&&r.height<44||r.height<20)out.push("small tap target "+Math.round(r.width)+"x"+Math.round(r.height)+": "+name(e)); }
  for(const i of document.images)if(!i.naturalWidth)out.push("broken image "+i.currentSrc+i.src);
  const ids=[...document.querySelectorAll("[id]")].map(e=>e.id),dup=ids.filter((x,i)=>ids.indexOf(x)!==i);if(dup.length)out.push("duplicate ids "+[...new Set(dup)]);
  if(document.querySelectorAll("h1").length!==1)out.push("h1 count "+document.querySelectorAll("h1").length);
  if(/\\{\\{|undefined|\\bNaN\\b|\\[object/.test(document.body.innerText))out.push("template leftovers in the text");
  return out})()`;
// Each page loads once and is resized through the widths, on a few reused tabs: light enough
// to run beside other work.
const tabs = await Promise.all([0, 1, 2].map(() => b.page({ width: widths[0], dpr: 1, mobile: true })));
let next = 0;
await Promise.all(tabs.map(async (p) => {
  while (next < paths.length) {
    const path = paths[next++], add = (w, r) => r.length && bad.push([path, w, r]);
    p.log.errors.length = p.log.failed.length = p.log.responses.length = 0;
    try {
      await p.size(widths[0]); await p.goto(base + path, 200);
      const got = await p.eval("location.pathname"); if (got !== path) add("load", ["ended up on " + got]);
      for (const w of widths) { await p.size(w, w < 768 ? 844 : 900); add(w, await p.eval(PROBE)); }
      const r = [];
      for (const e of p.log.errors) if (!(path === "/no-such-page/" && /404/.test(e))) r.push("console: " + e.slice(0, 200));
      for (const f of p.log.failed) r.push("request failed: " + f);
      for (const x of p.log.responses) if (x.status >= 400 && !x.url.includes("/no-such-page/")) r.push(x.status + " " + x.url);
      add("load", r);
    } catch (e) { add("load", ["sweep error " + e.message]); }
  }
}));
await b.close(); srv?.close();
const by = new Map(); for (const [p, w, r] of bad) for (const x of new Set(r)) by.set(x, [...(by.get(x) || []), `${p}@${w}`]);
for (const [x, at] of [...by].sort((m, n) => n[1].length - m[1].length)) console.log(`${String(at.length).padStart(4)}x ${x}\n       ${at.slice(0, 5).join("  ")}`);
console.log(`${paths.length} pages x ${widths.length} widths: ${by.size ? by.size + " kinds of problem" : "clean"}`);
process.exitCode = by.size ? 1 : 0;
