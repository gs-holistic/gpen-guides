// Clicks through the guides the way a customer does and checks what happens.
//   node scripts/qa/behavior.mjs [base-url]     (no URL = the working tree)
// Buttons and links are made to act like Safari's: a click doesn't focus them. Exits 1 on any failure.
import { launch, serve, sleep } from "./cdp.mjs";
const srv = process.argv[2] ? null : await serve(), base = (process.argv[2] || srv.url).replace(/\/$/, "");
const b = await launch(); let bad = 0, n = 0;
const ok = (name, pass, got) => { n++; if (!pass) { bad++; console.log("FAIL", name, got === undefined ? "" : JSON.stringify(got)); } };
const SAFARI = `document.addEventListener("mousedown",e=>{if(e.target.closest("button,a"))e.preventDefault()},true)`;
async function open(path, o = {}) {
  const p = await b.page({ width: 390, dpr: 1, ...o }); await p.s("Page.addScriptToEvaluateOnNewDocument", { source: SAFARI });
  await p.goto(base + path, 200); p.path = () => p.eval("location.pathname+location.search+location.hash"); return p;
}
const done = async (name, p) => { ok(name + ": no console errors", !p.log.errors.filter((e) => !/vimeo|404/i.test(e)).length, p.log.errors); await p.close(); };
const shown = `[...document.querySelectorAll(".acc-card")].filter(c=>c.getClientRects().length).map(c=>c.getAttribute("href"))`;
const reg = `[...document.querySelectorAll("a")].map(a=>a.getAttribute("href")).find(h=>/register/.test(h))`;

const tests = {
  async stores() {
    let p = await open("/connect/");
    ok("US Connect hides the sold-out tank", (await p.eval(shown)).every((h) => h.startsWith("https://gpen.com/") && !h.includes("connect-tank")), await p.eval(shown));
    await done("US store", p);
    p = await open("/connect/?store=ca");
    ok("CA shows the tank, on ca.gpen.com", (await p.eval(shown)).includes("https://ca.gpen.com/products/g-pen-connect-tank/"), await p.eval(shown));
    ok("CA register", (await p.eval(reg)) === "https://ca.gpen.com/register/", await p.eval(reg));
    await p.goto(base + "/hydout/", 200);
    ok("CA sticks and uses its own slug", (await p.eval(shown))[0] === "https://ca.gpen.com/products/g-pen-hydout-lime-green-translucent/", await p.eval(shown));
    await done("CA store", p);
    for (const [ref, want] of [["https://eu.gpen.com/", "https://eu.gpen.com/register/"], ["https://ca.gpen.com/", "https://ca.gpen.com/register/"], ["https://gpen.com/", "https://gpen.com/pages/register"], ["https://www.google.com/", "https://gpen.com/pages/register"], ["https://evil.example/?https://eu.gpen.com/", "https://gpen.com/pages/register"]]) {
      p = await b.page({ width: 390, dpr: 1 }); await p.s("Page.navigate", { url: base + "/dash-ii/", referrer: ref, referrerPolicy: "unsafeUrl" }); await p.idle(300);
      ok("from " + ref, (await p.eval(reg)) === want, [await p.eval("document.referrer"), await p.eval(reg)]); await p.close();
    }
    // an English address opened on a German phone moves to /de/: the store has to survive that hop
    const BLOCKED = `Object.defineProperty(window,"localStorage",{get(){throw new DOMException("blocked","SecurityError")}})`;
    for (const blocked of [false, true]) {
      p = await b.page({ width: 390, dpr: 1, lang: "de-DE" }); if (blocked) await p.s("Page.addScriptToEvaluateOnNewDocument", { source: BLOCKED });
      await p.s("Page.navigate", { url: base + "/hydout/", referrer: "https://eu.gpen.com/", referrerPolicy: "unsafeUrl" }); await p.idle(500);
      const got = [await p.eval("location.pathname+location.search"), await p.eval(reg)];
      ok("EU shopper with a German phone" + (blocked ? ", storage blocked" : ""), got[0] === "/de/hydout/" + (blocked ? "?store=eu" : "") && got[1] === "https://eu.gpen.com/de/register/", got); await p.close();
    }
    p = await b.page({ width: 390, dpr: 1, lang: "de-DE" }); await p.s("Page.addScriptToEvaluateOnNewDocument", { source: BLOCKED });
    await p.goto(base + "/hydout/?lang=en", 300); await p.click("#guides-btn"); await sleep(400); await p.click("#product-sheet .sheet-id"); await p.idle(500);
    ok("storage blocked: English holds on the next page", (await p.eval("location.pathname+location.search")) === "/identify/?lang=en", await p.eval("location.href")); await p.close();
    p = await open("/de/roam/?store=eu", { lang: "de-DE" });
    ok("EU German links, without what EU doesn't sell", (await p.eval(shown)).join() === "https://eu.gpen.com/de/products/g-pen-roam-glass-tube/,https://eu.gpen.com/de/products/g-pen-roam-mouthpiece/", await p.eval(shown));
    await done("EU store", p);
  },
  async video() {
    const p = await open("/micro-ii/"); const h0 = await p.eval("history.length");
    await p.click(".vid[data-vimeo]"); await sleep(2500);
    ok("video opens", await p.eval(`document.getElementById("vm").matches(":modal")&&/player\\.vimeo\\.com/.test(document.getElementById("vm-iframe").src)`));
    ok("focus moves to Close", (await p.eval("document.activeElement.id")) === "vm-close");
    await p.click("#vm-close"); await sleep(400);
    ok("video closes", await p.eval(`!document.getElementById("vm").open&&!/vimeo/.test(document.getElementById("vm-iframe").src)`));
    ok("focus returns to the card", await p.eval(`document.activeElement.matches(".vid")`));
    ok("closing leaves no extra Back step", (await p.eval("history.length")) === h0, [h0, await p.eval("history.length")]);
    await p.click(".vid[data-vimeo]"); await sleep(300); await p.key("Escape"); await sleep(200); ok("Escape closes the video", await p.eval(`!document.getElementById("vm").open&&document.activeElement.matches(".vid")`));
    await p.click(".vid[data-vimeo]"); await sleep(700); await p.tap(12, 300); await sleep(300);
    ok("a tap beside the video closes it, and the page can scroll again", await p.eval(`!document.getElementById("vm").open&&document.body.style.overflow===""`));
    ok("cards link to the video itself", await p.eval(`[...document.querySelectorAll(".vid")].every(a=>a.href==="https://player.vimeo.com/video/"+a.dataset.vimeo+(a.dataset.vimeoHash?"?h="+a.dataset.vimeoHash:""))`));
    await done("video", p);
  },
  async menus() {
    let p = await open("/hydout/");
    await p.click("#lang-btn"); ok("language menu opens", await p.eval(`!document.getElementById("lang-drop").hidden`));
    await p.click('.lang-opt[data-lang="PL"]'); await p.idle(400);
    ok("picking Polish goes to /pl/", (await p.path()) === "/pl/hydout/", await p.path());
    await p.goto(base + "/dash-ii/", 300); ok("Polish is remembered", (await p.path()) === "/pl/dash-ii/", await p.path());
    await p.click("#lang-btn"); await p.click('.lang-opt[data-lang="EN"]'); await p.idle(400); ok("back to English", /^\/dash-ii\/(\?lang=en)?$/.test(await p.path()), await p.path());
    await p.click("#guides-btn"); await sleep(400); ok("All guides opens", await p.eval(`document.getElementById("product-sheet").matches(":modal")`));
    ok("page behind is out of reach", await p.eval(`(()=>{const a=document.querySelector("main a[href]");a.focus();return document.activeElement!==a&&document.getElementById("product-sheet").contains(document.activeElement)})()`));
    await p.key("Escape"); await sleep(400); ok("Escape closes it and focus returns", await p.eval(`!document.getElementById("product-sheet").open&&document.activeElement.id==="guides-btn"`), await p.eval("document.activeElement.id"));
    await p.click("#guides-btn"); await sleep(100); await p.tap(195, 40); await sleep(100); ok("a double tap leaves it open", await p.eval(`document.getElementById("product-sheet").open`));
    await sleep(500); await p.tap(195, 40); await sleep(450); ok("a tap above it closes it", await p.eval(`!document.getElementById("product-sheet").open&&getComputedStyle(document.getElementById("product-sheet")).display==="none"&&document.getElementById("guides-btn").getAttribute("aria-expanded")==="false"`));
    await p.click("#guides-btn"); await sleep(400); await p.click('#product-sheet a[href*="melt"]'); await p.idle(400); ok("sheet link opens the Melt guide", (await p.path()) === "/melt/", await p.path());
    await p.click("#guides-btn"); await sleep(400); await p.click("#product-sheet .sheet-id"); await p.idle(400); ok("sheet link opens the identify page", (await p.path()) === "/identify/", await p.path());
    await done("menus", p);
    p = await open("/hydout/"); await p.eval(`document.getElementById("lang-btn").focus()`);
    await p.key("ArrowDown"); await p.key("End"); ok("menu arrows and End work", (await p.eval(`document.activeElement.dataset.lang`)) === "DA", await p.eval("document.activeElement.outerHTML.slice(0,90)"));
    await p.key("Escape"); ok("Escape closes the menu", await p.eval(`document.getElementById("lang-drop").hidden&&document.activeElement.id==="lang-btn"`)); await p.key("ArrowDown"); await p.key("End"); await p.key("Tab"); await sleep(60);
    ok("tabbing past the last language closes the menu", await p.eval(`document.getElementById("lang-drop").hidden&&document.activeElement!==document.body`), await p.eval("document.activeElement.outerHTML.slice(0,90)"));
    await done("menu keyboard", p);
    p = await open("/fr/hydout/?store=ca", { lang: "fr-FR" });
    const links = await p.eval(`[...document.querySelectorAll(".lang-opt")].map(a=>a.pathname+a.search+(a.getAttribute("aria-current")?"*":""))`);
    ok("every language is a link to this guide", links.join() === "/hydout/?lang=en,/es/hydout/,/de/hydout/,/it/hydout/,/fr/hydout/*,/pt/hydout/,/sv/hydout/,/pl/hydout/,/da/hydout/", links);
    await p.goto(base + "/hydout/?lang=en", 300); ok("the English link holds on a French phone", (await p.path()) === "/hydout/?lang=en" && await p.eval(`document.documentElement.lang==="en"`), await p.path()); await p.close();
  },
  async links() {
    let q = await open("/roam/");
    for (const id of ["help", "upgrade", "use"]) {
      await q.click(`.bottom-nav a[href="#${id}"]`); await sleep(1200);
      const at = await q.eval(`(()=>{const s=document.getElementById("${id}"),h=s.querySelector("h2");return{focus:document.activeElement===h,top:Math.round(h.getBoundingClientRect().top),bar:Math.round(document.getElementById("bar").getBoundingClientRect().bottom),marked:!!document.querySelector('.bottom-nav a[href="#${id}"][aria-current="true"]')}})()`);
      ok("nav tap to #" + id + " lands on its heading, focused and marked", at.focus && at.marked && at.top >= at.bar - 2 && at.top < at.bar + 90, at);
    }
    await done("nav taps", q);
    let p = await open("/dash-plus/#faq-3"); await sleep(1200);   // the page scrolls there smoothly
    ok("#faq-3 opens and is on screen", await p.eval(`(()=>{const e=document.getElementById("faq-3"),r=e.getBoundingClientRect(),t=(document.querySelector("header,.bar")||{getBoundingClientRect:()=>({bottom:0})}).getBoundingClientRect().bottom;return (e.open||e.closest("details[open]")!==null)&&r.top>=0&&r.top<innerHeight})()`)); await p.close();
    p = await open("/dash-plus/#50%"); await p.click("#guides-btn"); await sleep(300); await p.key("Escape"); await sleep(400);
    ok("a malformed #hash breaks nothing", await p.eval(`!document.getElementById("product-sheet").open`) && !p.log.errors.length, p.log.errors); await p.close();
    for (const [from, want] of [["/HYDOUT/", "/hydout/"], ["/dashplus", "/dash-plus/"], ["/es/Micro2/", "/es/micro-ii/"], ["/en/hydout/", "/hydout/?lang=en"], ["/ES/", "/es/"], ["/pt-br/melt/", "/pt/melt/"], ["/hydout.", "/hydout/"], ["/hydout.html", "/hydout/"], ["/g-pen-hydout/", "/hydout/"], ["/dash%20ii/", "/dash-ii/"], ["/dash_ii/", "/dash-ii/"], ["/constructor/", "/constructor/"], ["/nope/", "/nope/"]]) {
      if (srv && from !== from.toLowerCase()) continue;   // a Mac's disk ignores case; the live site doesn't
      p = await open(from, { lang: (want.match(/^\/(es|pt)\//) || [])[1] || "en-US" }); ok(from + " goes to " + want, (await p.path()) === want, await p.path()); await p.close();
    }
  },
  async languages() {
    for (const [lang, want] of [["de-CH", "/de/hydout/"], ["pt-PT", "/pt/hydout/"], ["zh-CN", "/hydout/"], ["sv-SE", "/sv/hydout/"]]) {
      const p = await open("/hydout/?store=ca#help", { lang }); ok(lang + " lands on " + want, (await p.path()) === want + "?store=ca#help", await p.path()); await done(lang, p);
    }
  },
};
const only = process.env.ONLY?.split(",");
// one group at a time: Chrome slows the timers of tabs in the background
for (const [k, f] of Object.entries(tests)) if (!only || only.includes(k)) await f().catch((e) => ok(k + " ran to the end", false, e.message));
await b.close(); srv?.close(); console.log(`${n - bad} of ${n} checks passed`); process.exitCode = bad ? 1 : 0;
