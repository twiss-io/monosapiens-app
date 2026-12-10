// Screenshot pages of the running HUD, to check visual changes.
//   cd tools/hud-shots && npm install
//   node shots.js                      every page
//   node shots.js /lifeos /lifeos/05   just these (routes as in the address bar after #)
//   LOOK='{"accent":"violet","text_size":"large"}' node shots.js /     try an Appearance setting without saving it
// Saves PNGs to tools/hud-shots/out/ and prints any page errors. Reads the HUD code from the installed server/.env.
const puppeteer = require("puppeteer-core");
const fs = require("fs"), path = require("path");
const env = fs.readFileSync(path.join(process.env.HOME, ".monosapiens/app/server/.env"), "utf8");
const token = (env.match(/^JARVIS_HUD_TOKEN=(.*)$/m) || [])[1]?.trim();
if (!token) { console.error("No HUD code found: is Monosapiens installed?"); process.exit(1); }
const ALL = ["/", "/chat", "/lifeos", "/lifeos/01", "/lifeos/05", "/lifeos/quests", "/chronicle", "/business", "/projects",
             "/calendar", "/tasks", "/people", "/knowledge", "/automations", "/plugins", "/guild", "/settings",
             "/settings/app", "/settings/providers", "/settings/connections", "/settings/system"];
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const out = path.join(__dirname, "out");
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                                     headless: true, acceptInsecureCerts: true });
  const p = await b.newPage();
  const errs = [];
  p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  p.on("response", r => { if (r.status() >= 400) errs.push(`${r.status()} ${r.url().slice(0, 120)}`); });
  if (process.env.LOOK) {
    await p.setRequestInterception(true);
    p.on("request", q => q.url().includes("/api/hud/look")
      ? q.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, ...JSON.parse(process.env.LOOK) }) })
      : q.continue());
  }
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.setCookie({ name: "jarvis_token", value: token, domain: "127.0.0.1", path: "/", secure: true });
  await p.goto("https://127.0.0.1:8766/", { waitUntil: "networkidle2", timeout: 30000 });
  if (process.env.LOOK) await p.reload({ waitUntil: "networkidle2" });
  await new Promise(r => setTimeout(r, 7000));                      // the boot animation
  for (const r of routes) {
    errs.length = 0;
    await p.evaluate(h => { location.hash = h; }, r);
    await new Promise(r => setTimeout(r, 4500));
    const name = r.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home";
    await p.screenshot({ path: path.join(out, `${name}.png`) });
    console.log(`${name}.png`, errs.length ? "ERRORS: " + errs.join(" | ") : "");
  }
  await b.close();
})();
