/* "Update available": a small bar at the top of the HUD, and one desktop alert per new version.
   The voice server looks for updates once a day (/api/update/notice never contacts GitHub itself).
   Updating is always the person's choice: "Update" opens Settings → System, "Later" hides it until the next version. */
(function () {
  const LATER = "ms.update.later", ALERTED = "ms.update.alerted";
  const css = `#updBar{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:10px;
    padding:7px 8px 7px 14px;border-radius:999px;background:rgba(28,22,36,.92);border:1px solid rgba(217,164,65,.45);
    color:#f3ece4;font-size:12.5px;box-shadow:0 6px 24px rgba(0,0,0,.35);backdrop-filter:blur(8px)}
    #updBar b{font-weight:600} #updBar small{color:#b9aea4}
    #updBar button{border:0;border-radius:999px;padding:5px 12px;font:inherit;cursor:pointer}
    #updBar .go{background:#d9a441;color:#21180f;font-weight:600} #updBar .later{background:transparent;color:#b9aea4}`;
  let shown = "";

  function bar(v) {
    if (document.getElementById("updBar")) return;
    if (!document.getElementById("updCss")) { const s = document.createElement("style"); s.id = "updCss"; s.textContent = css; document.head.appendChild(s); }
    const el = document.createElement("div"); el.id = "updBar";
    el.innerHTML = `<span><b>Update available</b> <small>· takes about a minute</small></span>
      <button class="go">Update</button><button class="later">Later</button>`;
    el.querySelector(".go").onclick = () => { el.remove(); location.hash = "#/settings/system"; };
    el.querySelector(".later").onclick = () => { localStorage.setItem(LATER, v); el.remove(); };
    document.body.appendChild(el);
  }

  async function check() {
    let n;
    try { n = await fetch("/api/update/notice", { cache: "no-store" }).then(r => r.ok ? r.json() : null); } catch { return; }
    const bar0 = document.getElementById("updBar");
    if (!n || !n.available) { if (bar0) bar0.remove(); return; }
    const v = String(n.version || "new");
    if (localStorage.getItem(ALERTED) !== v && window.MS_alert) {
      if (await window.MS_alert("Monosapiens update available", "Open Settings → System to update. It takes about a minute.", "ms-update"))
        localStorage.setItem(ALERTED, v);
    }
    if (localStorage.getItem(LATER) !== v && shown !== v) { shown = v; bar(v); }
  }

  setTimeout(check, 4000);
  setInterval(check, 60 * 60 * 1000);
})();
