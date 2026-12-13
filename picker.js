// Element picker for custom websites: started from the popup ("Pick on the page").
// Hover to see what you would pick, click to choose it, then adjust:
//   ↑ / ↓  bigger / smaller part of the page     S  all like this ⇄ only this one
//   Enter  blur it (saved as a rule for this site)  Esc  cancel
// It writes a CSS selector for you, so nobody has to dig through developer tools.
(() => {
  if (window.__wabPicker) return window.__wabPicker.focus();
  const host = location.hostname;
  const root = document.documentElement;
  const esc = (s) => CSS.escape(s);
  const count = (sel) => {
    try {
      return document.querySelectorAll(sel).length;
    } catch {
      return 0;
    }
  };
  const matches = (sel) => {
    try {
      return [...document.querySelectorAll(sel)];
    } catch {
      return [];
    }
  };

  // Class names that look generated per page load or that change with state are useless.
  const goodClass = (c) =>
    c.length < 40 && !/^wab-/.test(c) && !/\d{3,}/.test(c) &&
    !/(^|[-_])(hover|hovered|active|focus|focused|selected|open|opened|visible|hidden|show|shown|current|checked|expanded|loading)($|[-_])/i.test(c);
  const goodId = (id) => id.length < 40 && !/\d{3,}/.test(id) && !/^[_:]|[:]/.test(id);
  const classesOf = (el) => [...el.classList].filter(goodClass).slice(0, 6);
  const quote = (v) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

  // All elements built like this one: the most specific tag+classes combination that
  // still matches more than one element; failing that, "<similar parent> > tag".
  function similarSel(el, depth = 0) {
    const tag = el.localName;
    for (const a of ["data-testid", "data-test", "data-qa", "data-e2e"]) {
      const v = el.getAttribute(a);
      if (v && v.length < 60) {
        const s = `${tag}[${a}=${quote(v)}]`;
        if (count(s) > 1) return s;
      }
    }
    const cls = classesOf(el);
    // Fewest matches wins; on a tie, fewer class names (they break less when the site changes).
    let best = null;
    let bestN = Infinity;
    let bestK = Infinity;
    for (let mask = 1; mask < 1 << cls.length; mask++) {
      const picked = cls.filter((_, i) => mask & (1 << i));
      const s = tag + picked.map((c) => "." + esc(c)).join("");
      const n = count(s);
      if (n > 1 && (n < bestN || (n === bestN && picked.length < bestK))) [best, bestN, bestK] = [s, n, picked.length];
    }
    if (best) return best;
    const role = el.getAttribute("role");
    if (role && count(`${tag}[role=${quote(role)}]`) > 1) return `${tag}[role=${quote(role)}]`;
    const p = el.parentElement;
    if (p && p !== document.body && p !== root && depth < 3) {
      const ps = similarSel(p, depth + 1);
      if (ps) {
        const s = `${ps} > ${tag}`;
        if (count(s) > 1) return s;
      }
    }
    return uniqueSel(el);
  }

  // Only this element: an id or a unique attribute, else a short path from a unique ancestor.
  function uniqueSel(el) {
    const own = (e) => {
      if (e.id && goodId(e.id) && count("#" + esc(e.id)) === 1) return "#" + esc(e.id);
      for (const a of ["data-testid", "data-test", "data-qa", "aria-label", "name"]) {
        const v = e.getAttribute(a);
        if (v && v.length < 60) {
          const s = `${e.localName}[${a}=${quote(v)}]`;
          if (count(s) === 1) return s;
        }
      }
      const cls = classesOf(e).slice(0, 3);
      const s = e.localName + cls.map((c) => "." + esc(c)).join("");
      if (cls.length && count(s) === 1) return s;
      return null;
    };
    const steps = [];
    let e = el;
    while (e && e !== root) {
      const u = own(e);
      if (u) {
        steps.unshift(u);
        break;
      }
      const cls = classesOf(e).slice(0, 2);
      let step = e.localName + cls.map((c) => "." + esc(c)).join("");
      const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.localName === e.localName) : [];
      if (same.length > 1) step += `:nth-of-type(${same.indexOf(e) + 1})`;
      steps.unshift(step);
      if (e === document.body) break;
      e = e.parentElement;
    }
    // Drop leading steps the selector doesn't need, as long as it still finds only this element.
    while (steps.length > 1 && count(steps.slice(1).join(" > ")) === 1 && document.querySelector(steps.slice(1).join(" > ")) === el)
      steps.shift();
    return steps.join(" > ");
  }

  // ---------- the overlay (in a shadow root so the page's CSS can't touch it) ----------
  const hostEl = document.createElement("wab-picker");
  hostEl.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const shadow = hostEl.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
    .box{position:fixed;border:2px solid #5FC4CF;background:rgba(95,196,207,.16);border-radius:3px;pointer-events:none;box-sizing:border-box}
    .box.sel{border-color:#1F8A9E;background:rgba(31,138,158,.22)}
    .tip{position:fixed;background:#0B3B4F;color:#fff;font:11px ui-monospace,monospace;padding:2px 6px;border-radius:4px;pointer-events:none;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .panel{position:fixed;right:16px;bottom:16px;width:320px;background:#0F1E26;color:#E6EEF0;font:13px system-ui,sans-serif;border-radius:10px;
      box-shadow:0 6px 24px rgba(0,0,0,.4);padding:10px 12px;pointer-events:auto}
    .panel b{font-weight:600}
    .sel-text{font:11px ui-monospace,monospace;background:#081217;padding:5px 6px;border-radius:5px;margin:6px 0;word-break:break-all;max-height:60px;overflow:auto;color:#5FC4CF}
    .row{display:flex;gap:6px;margin-top:6px}
    button{flex:1;font:12px system-ui,sans-serif;padding:5px 6px;border-radius:6px;border:1px solid #24343D;background:#1A2A33;color:#E6EEF0;cursor:pointer}
    button:hover{background:#20323C}
    button.main{background:#1F8A9E;border-color:#1F8A9E;color:#fff;font-weight:600}
    button.on{background:#5FC4CF;border-color:#5FC4CF;color:#0B3B4F}
    select{flex:1;font:12px system-ui,sans-serif;padding:4px;border-radius:6px;border:1px solid #24343D;background:#1A2A33;color:#E6EEF0}
    .hint{color:#93A5AD;font-size:11px;margin-top:6px}
    [hidden]{display:none !important}
  </style>
  <div id="boxes"></div><div class="tip" id="tip" hidden></div>
  <div class="panel" id="panel">
    <div id="head"><b>Peekless · pick what to blur</b><br><span class="hint" style="margin:0">Hover the page and click the part you want blurred.</span></div>
    <div id="chosen" hidden>
      <div><b id="n">0</b> found</div>
      <div class="sel-text" id="sel"></div>
      <div class="row"><button id="similar">All like this</button><button id="only">Only this one</button></div>
      <div class="row"><button id="up">▲ Bigger</button><button id="down">▼ Smaller</button></div>
      <div class="row" id="groupRow" hidden><span style="align-self:center">Group</span><select id="group"></select></div>
    </div>
    <div class="row"><button class="main" id="save" hidden>Blur it</button><button id="cancel">Cancel</button></div>
    <div class="hint">↑ ↓ bigger / smaller · S switch · Enter blur · Esc cancel</div>
  </div>`;
  const $ = (id) => shadow.getElementById(id);
  if (window.__wabPickTo) {
    // In the Vault the picked part is shown, not blurred.
    $("head").innerHTML =
      window.__wabPickCover === "groups"
        ? '<b>Peekless Vault · pick what to blur</b><br><span class="hint" style="margin:0">Hover the page and click the part to cover.</span>'
        : '<b>Peekless Vault · pick what to show</b><br><span class="hint" style="margin:0">Hover the page and click the part this group should uncover.</span>';
    $("save").textContent = window.__wabPickCover === "groups" ? "Blur it" : "Show it";
    shadow.querySelector(".panel > .hint:last-child").textContent = `↑ ↓ bigger / smaller · S switch · Enter ${window.__wabPickCover === "groups" ? "blur" : "show"} · Esc cancel`;
    if (window.__wabPickNew) {
      // A new group: choose how it uncovers the part (a shortcut can be added in the Vault settings).
      $("groupRow").firstElementChild.textContent = "Show";
      const modes = window.__wabPickCover === "groups"
        ? [["hover", "Blur, reveal on hover"], ["toggle", "Blur, reveal with a shortcut"], ["visible", "Blur, keep covered"]]
        : [["hover", "On hover"], ["visible", "Always"], ["toggle", "With a shortcut"]];
      for (const [v, l] of modes) $("group").append(new Option(l, v));
      $("groupRow").hidden = false;
    }
  }
  const blockStyle = document.createElement("style");
  // While picking, show the page unblurred so you can see what you're choosing.
  blockStyle.textContent =
    "html.wab-picking, html.wab-picking :not(#wab-p1#wab-p2#wab-p3){filter:none !important;cursor:crosshair !important}";

  let hovered = null;
  let chosen = null;
  let mode = "similar";
  let downStack = [];
  let selector = "";

  const drawBoxes = (els, cls) => {
    const box = $("boxes");
    box.textContent = "";
    for (const e of els.slice(0, 300)) {
      const r = e.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const d = document.createElement("div");
      d.className = "box " + cls;
      Object.assign(d.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
      box.append(d);
    }
  };

  function refresh() {
    if (chosen) {
      selector = mode === "similar" ? similarSel(chosen) : uniqueSel(chosen);
      const list = matches(selector);
      $("n").textContent = list.length;
      $("sel").textContent = selector;
      $("similar").className = mode === "similar" ? "on" : "";
      $("only").className = mode === "only" ? "on" : "";
      $("chosen").hidden = false;
      $("save").hidden = false;
      $("head").hidden = true;
      $("tip").hidden = true;
      drawBoxes(list, "sel");
    } else if (hovered) {
      drawBoxes([hovered], "");
      const r = hovered.getBoundingClientRect();
      const tip = $("tip");
      tip.hidden = false;
      tip.textContent = hovered.localName + [...hovered.classList].filter(goodClass).slice(0, 3).map((c) => "." + c).join("");
      tip.style.left = Math.max(0, r.left) + "px";
      tip.style.top = (r.top > 20 ? r.top - 20 : r.bottom + 2) + "px";
    }
  }

  const ours = (e) => e.composedPath().includes(hostEl);
  const pick = (el) => el && el !== root && el !== document.body && el !== hostEl && el.nodeType === 1;

  function onMove(e) {
    if (chosen || ours(e)) return;
    const el = e.target;
    if (pick(el) && el !== hovered) {
      hovered = el;
      refresh();
    }
  }
  function block(e) {
    if (ours(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === "click" && pick(e.target)) {
      chosen = e.target;
      downStack = [];
      refresh();
    }
  }
  function bigger() {
    if (chosen?.parentElement && chosen.parentElement !== document.body && chosen.parentElement !== root) {
      downStack.push(chosen);
      chosen = chosen.parentElement;
      refresh();
    }
  }
  function smaller() {
    const next = downStack.pop() || chosen?.firstElementChild;
    if (next) {
      chosen = next;
      refresh();
    }
  }
  function onKey(e) {
    if (ours(e) && e.key !== "Escape" && e.key !== "Enter") return;
    const k = e.key;
    const handled = { Escape: stop, Enter: save, ArrowUp: bigger, ArrowDown: smaller };
    if (handled[k] || k === "s" || k === "S") {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (k === "s" || k === "S") {
        if (!chosen) return;
        mode = mode === "similar" ? "only" : "similar";
        refresh();
      } else if (k !== "Enter" || chosen) handled[k]();
    }
  }
  const onScroll = () => refresh();

  function toast(text) {
    const t = document.createElement("div");
    t.textContent = text;
    t.style.cssText =
      "position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483647;background:#0B3B4F;color:#fff;" +
      "font:13px system-ui,sans-serif;padding:8px 14px;border-radius:8px;pointer-events:none;transition:opacity .3s";
    root.appendChild(t);
    setTimeout(() => (t.style.opacity = "0"), 2200);
    setTimeout(() => t.remove(), 2600);
  }

  function save() {
    if (!chosen || !selector) return;
    const sel = selector;
    const n = count(sel);
    const toVault = window.__wabPickTo; // (stop() clears it)
    const vaultMode = $("group").value || "hover";
    stop();
    if (toVault) return toVault(sel, n, vaultMode); // Vault: becomes a "show" selector
    if (!chrome.runtime?.id) return toast("Peekless was updated: reload this tab");
    chrome.storage.local.get("customSites", ({ customSites = {} }) => {
      const site = customSites[host] || { enabled: true, rules: [] };
      const rules = (site.rules || []).filter((r) => (r.selector || "").trim() && r.selector !== sel);
      rules.push({ selector: sel, reveal: "hover", group: groupId || wabGroupsOf(site)[0].id });
      chrome.storage.local.set({ customSites: { ...customSites, [host]: { ...site, enabled: true, rules } } });
      toast(`🔒 Blurring ${n} element${n === 1 ? "" : "s"}. Open the extension to change it.`);
    });
  }

  // Which group the new selector joins (only asked when the site has more than one).
  const wabGroupsOf = (site) => (site && site.groups && site.groups.length ? site.groups : [{ id: "main", name: "Main" }]);
  let groupId = "";
  if (chrome.runtime?.id && !window.__wabPickTo)
    chrome.storage.local.get("customSites", ({ customSites = {} }) => {
      const groups = wabGroupsOf(customSites[host]);
      groupId = groups[0].id;
      if (groups.length < 2) return;
      const sel = $("group");
      for (const g of groups) sel.append(new Option(g.name, g.id));
      sel.onchange = () => (groupId = sel.value);
      $("groupRow").hidden = false;
    });

  const evs = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick"];
  function stop() {
    for (const t of evs) window.removeEventListener(t, block, true);
    window.removeEventListener("mousemove", onMove, true);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onScroll, true);
    root.classList.remove("wab-picking");
    blockStyle.remove();
    hostEl.remove();
    delete window.__wabPicker;
    window.__wabPickEnd?.();
  }

  $("cancel").onclick = stop;
  $("save").onclick = save;
  $("up").onclick = bigger;
  $("down").onclick = smaller;
  $("similar").onclick = () => ((mode = "similar"), refresh());
  $("only").onclick = () => ((mode = "only"), refresh());

  for (const t of evs) window.addEventListener(t, block, true);
  window.addEventListener("mousemove", onMove, true);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", onScroll, true);
  root.append(blockStyle, hostEl);
  root.classList.add("wab-picking");
  // Started from the right-click menu: begin with what was right-clicked.
  const ctx = window.__wabCtx;
  if (ctx && Date.now() - ctx.t < 15000 && pick(ctx.el) && ctx.el.isConnected) {
    chosen = ctx.el;
    refresh();
  }
  delete window.__wabCtx;
  window.__wabPicker = { focus: () => window.focus(), similarSel, uniqueSel };
})();
