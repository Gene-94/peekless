// Peekless Vault, inside the site: runs in the page vault.html shows (registered by
// background.js for every site Peekless may open in the Vault; does nothing elsewhere).
//
// The whole page is covered by one layer (blur, frosted or redact) with holes cut in it:
//   • the spotlight, a soft ellipse around the mouse;
//   • groups of selectors (this site's Vault settings, sent by vault.js): "visible" (always uncovered),
//     "hover" (uncovered while the mouse is over one) or "toggle" (its shortcut uncovers it);
//   • the deadman key: with it on, the page is shut (a solid Peekless screen) unless you
//     hold the key. Releasing it shuts the page again, pauses its videos and sounds and
//     (vault.js) mutes the tab. It shows the whole page, or one group, while held.
// Talks to vault.js through chrome.runtime messages only: the site's own scripts can't
// see them or forge them (unlike postMessage).
(() => {
  if (!wabInVault() || window.__peeklessVault) return;
  window.__peeklessVault = true;
  const host = location.host;
  const send = (msg) => chrome.runtime.sendMessage({ vault: true, ...msg }).catch(() => {});

  let look = { ...WAB_VAULT_LOOK };
  let conf = structuredClone(WAB_VAULT_SITE);
  let mx = -9999;
  let my = -9999;
  let inside = false; // mouse over this page
  let held = false; // deadman key down
  let away = false; // window not focused (vault.js)
  let locked = false; // Lock button (vault.js)
  let picking = false;
  const toggled = new Set(); // "toggle" groups switched on with their shortcut

  // ---------- the cover (closed shadow root: the page's CSS can't touch it) ----------
  const el = document.createElement("peekless-vault");
  el.setAttribute("aria-hidden", "true");
  const sh = el.attachShadow({ mode: "closed" });
  sh.innerHTML = `<style>
    :host { all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483646 !important;
      pointer-events: none !important; display: block !important; }
    .c { position: absolute; inset: 0; mask-repeat: no-repeat; -webkit-mask-repeat: no-repeat; }
    .shut { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center;
      gap: 14px; background: radial-gradient(120% 90% at 50% 40%, #12506A 0%, #0B3B4F 55%, #082A39 100%);
      color: #CFE9EE; font: 500 14px/1.4 system-ui, sans-serif; letter-spacing: -0.01em; text-align: center; }
    .shut b { color: #fff; font-size: 18px; font-weight: 650; }
    .shut kbd { font: 600 12px ui-monospace, monospace; padding: 2px 7px; border-radius: 6px; background: rgba(255,255,255,.12);
      border: 1px solid rgba(255,255,255,.2); color: #fff; }
    :host(.is-shut) .shut { display: flex; }
    :host(.is-shut) .c, :host(.is-open) .c { display: none; }
  </style><style id="look"></style>
  <div class="c" id="c"></div>
  <div class="shut"><svg width="64" height="64" viewBox="0 0 128 128" aria-hidden="true"><rect x="4" y="4" width="120" height="120" rx="28" fill="#1F8A9E"/><clipPath id="t"><rect width="128" height="63"/></clipPath><g clip-path="url(#t)"><path d="M16 63C34 33 94 33 112 63Z" fill="#fff"/><circle cx="64" cy="63" r="19" fill="#0B3B4F"/></g><rect x="14" y="62" width="100" height="5" rx="2.5" fill="#5FC4CF"/><g fill="#fff"><rect x="24" y="74" width="80" height="9" rx="4.5" opacity=".75"/><rect x="34" y="88" width="60" height="9" rx="4.5" opacity=".5"/><rect x="46" y="102" width="36" height="9" rx="4.5" opacity=".3"/></g></svg>
    <b>Peekless</b><span id="why"></span></div>`;
  const cover = sh.getElementById("c");
  const lookStyle = sh.getElementById("look");
  const why = sh.getElementById("why");
  const put = () => {
    const r = document.documentElement;
    if (r && (el.parentNode !== r || el.nextSibling)) r.appendChild(el);
  };
  put();
  new MutationObserver(put).observe(document, { childList: true, subtree: false });
  document.addEventListener("DOMContentLoaded", put);

  const pageColour = () => {
    for (const n of [document.body, document.documentElement]) {
      const m = n && getComputedStyle(n).backgroundColor.match(/rgba?\(([^)]+)\)/);
      const p = m ? m[1].split(",").map(parseFloat) : null;
      if (p && (p.length < 4 || p[3] > 0.9)) return `rgb(${p[0]}, ${p[1]}, ${p[2]})`;
    }
    return matchMedia("(prefers-color-scheme: dark)").matches ? "rgb(24, 24, 24)" : "rgb(255, 255, 255)";
  };
  function paintLook() {
    const px = Math.max(4, Number(look.amount) || 14);
    const bg = look.style === "redact" ? pageColour() : look.style === "frosted" ? "rgba(128,128,128,.3)" : "rgba(128,128,128,.08)";
    const f = look.style === "redact" ? "none" : look.style === "frosted" ? `blur(${px}px) grayscale(1) contrast(.45) brightness(1.1)` : `blur(${px}px)`;
    lookStyle.textContent = `.c { background: ${bg}; backdrop-filter: ${f}; -webkit-backdrop-filter: ${f}; }`;
  }

  // ---------- state ----------
  const dm = () => conf.deadman || WAB_VAULT_SITE.deadman;
  const hidesAll = () => dm().on && wabDeadmanRelease(conf) === "page"; // letting go hides the whole page
  const shut = () => away || locked || (hidesAll() && !held && !picking);
  let wasShut = null;
  function state() {
    const s = shut();
    const open = picking || (dm().on && held && dm().show === "all");
    el.classList.toggle("is-shut", s);
    el.classList.toggle("is-open", !s && open);
    why.innerHTML = locked
      ? "Locked. Unlock it in the bar above."
      : away
        ? "Hidden while you're in another window."
        : `Hold <kbd>${wabKeyName(dm().key)}</kbd> to look.`;
    if (s !== wasShut) {
      // Shut by you (deadman released, Lock): stop what's playing; vault.js mutes the tab.
      const stop = locked || hidesAll();
      if (s && stop && wasShut !== null) pauseMedia();
      wasShut = s;
      send({ t: "state", shut: s, muted: s && stop });
    }
    dirty = true;
  }
  function pauseMedia() {
    for (const m of document.querySelectorAll("video, audio")) if (!m.paused) m.pause();
  }

  // ---------- holes ----------
  let lists = []; // [{ g, els }] refreshed twice a second (selectors are matched, not every frame)
  let listedAt = 0;
  const matchAll = (sel) => {
    try {
      return [...document.querySelectorAll(sel)].slice(0, 60);
    } catch {
      return [];
    }
  };
  function refreshLists() {
    lists = (conf.groups || []).map((g) => ({ g, els: (g.sel || []).flatMap(matchAll) }));
    listedAt = performance.now();
  }
  const within = (r) => mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
  let dirty = true;
  let lastMask = "";
  function frame() {
    requestAnimationFrame(frame);
    if (el.classList.contains("is-shut") || el.classList.contains("is-open")) return;
    if (performance.now() - listedAt > 500) refreshLists(), (dirty = true);
    if (!dirty && !lists.length) return;
    dirty = false;
    // Holding the deadman key shows the whole page ("all", no layer at all), the spotlight
    // and your groups ("spot", as with it off), or one group without the spotlight.
    const deadGroup = dm().on && held && !["all", "spot"].includes(dm().show) ? dm().show : null;
    const spot = inside && !deadGroup;
    const rectsOf = (els) =>
      els.map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height && r.bottom > 0 && r.top < innerHeight);
    const box = (r) => [`${Math.round(r.width + 8)}px ${Math.round(r.height + 8)}px`, `${Math.round(r.left - 4)}px ${Math.round(r.top - 4)}px`];
    const img = [];
    const size = [];
    const pos = [];
    const comp = [];
    const layer = (i, sz, p, c) => (img.push(i), size.push(sz), pos.push(p), comp.push(c));
    const ellipse = (inner, outer) =>
      `radial-gradient(ellipse ${look.spotW / 2}px ${look.spotH / 2}px at ${mx}px ${my}px, ${inner} 55%, ${outer} 100%)`;
    if (conf.cover === "groups") {
      // Only your groups are covered; the rest of the page is as usual. Layers, top first:
      // "not the spotlight" intersected with the union of the covered parts below it.
      const covered = [];
      for (const { g, els } of lists) {
        if (deadGroup === g.id || (g.mode === "toggle" && toggled.has(g.id))) continue; // revealed
        for (const r of rectsOf(els)) if (!(g.mode === "hover" && inside && within(r))) covered.push(r);
      }
      if (covered.length && spot) layer(ellipse("transparent", "#000"), "100% 100%", "0 0", "intersect");
      for (const r of covered.slice(0, 150)) layer("linear-gradient(#000 0 0)", ...box(r), "add");
      if (!covered.length) layer("linear-gradient(transparent 0 0)", "100% 100%", "0 0", "add");
    } else {
      // The whole page is covered, minus the parts your groups show and the spotlight.
      layer("linear-gradient(#000 0 0)", "100% 100%", "0 0", "subtract");
      const holes = [];
      for (const { g, els } of lists) {
        const always = g.mode === "visible" || (g.mode === "toggle" && toggled.has(g.id)) || deadGroup === g.id;
        for (const r of rectsOf(els)) if (always || (g.mode === "hover" && inside && within(r))) holes.push(r);
      }
      for (const r of holes.slice(0, 60)) layer("linear-gradient(#000 0 0)", ...box(r), "add");
      if (spot) layer(ellipse("#000", "transparent"), "100% 100%", "0 0", "add");
    }
    const mask = `${img.join(",")}|${size.join(",")}|${pos.join(",")}|${comp.join(",")}`;
    if (mask === lastMask) return;
    lastMask = mask;
    const s = cover.style;
    const one = img.length === 1 && comp[0] === "subtract"; // the whole page, nothing cut out
    for (const p of ["mask", "-webkit-mask"]) {
      s.setProperty(`${p}-image`, one ? "none" : img.join(","));
      s.setProperty(`${p}-size`, size.join(","));
      s.setProperty(`${p}-position`, pos.join(","));
    }
    s.setProperty("mask-composite", comp.join(","));
    const webkit = { subtract: "source-out", intersect: "source-in", add: "source-over" };
    s.setProperty("-webkit-mask-composite", comp.map((c) => webkit[c]).join(","));
  }
  requestAnimationFrame(frame);

  addEventListener("mousemove", (e) => ([mx, my, inside, dirty] = [e.clientX, e.clientY, true, true]), true);
  document.addEventListener("mouseleave", () => ([inside, dirty] = [false, true]));
  addEventListener("scroll", () => (dirty = true), true);
  addEventListener("resize", () => (dirty = true));

  // ---------- keys: deadman (hold) and group shortcuts ----------
  const editable = (t) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  function key(type, e, fromBar) {
    if (picking) return false;
    const d = dm();
    if (d.on && e.code === d.key && !(e.code === "Space" && !fromBar && editable(e.target))) {
      if (!e.repeat) {
        held = type === "down";
        state();
      }
      return true;
    }
    if (type !== "down" || e.repeat) return false;
    const combo = wabComboFromEvent(e);
    const g = combo && (conf.groups || []).find((x) => x.mode === "toggle" && x.key === combo);
    if (!g) return false;
    toggled.has(g.id) ? toggled.delete(g.id) : toggled.add(g.id);
    state();
    return true;
  }
  const onKey = (type) => (e) => {
    if (key(type, e, false)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  addEventListener("keydown", onKey("down"), true);
  addEventListener("keyup", onKey("up"), true);
  // Focus left this page (another window, the Vault bar): a held key's release is never
  // seen here, so count it as released.
  addEventListener("blur", () => {
    if (held) (held = false), state();
  });

  // ---------- links stay in the Vault ----------
  // New-tab links open here; middle-click / Ctrl+click opens them in a new Vault tab. (The
  // Vault frame is sandboxed without popups, so window.open can't escape either.)
  function onClick(e) {
    if (picking) return; // the picker swallows clicks itself
    const a = e.composedPath().find((n) => n.tagName === "A" && n.href);
    if (!a || !/^https?:/.test(a.href)) return;
    const newTab = e.button === 1 || e.ctrlKey || e.metaKey || e.shiftKey;
    if (newTab) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type !== "click" || e.button !== 1) send({ t: "open", url: a.href });
      return;
    }
    if (e.type !== "click" || e.button !== 0) return;
    const target = (a.getAttribute("target") || "").toLowerCase();
    if (target && target !== "_self") {
      e.preventDefault();
      e.stopImmediatePropagation();
      location.assign(a.href);
    }
  }
  addEventListener("click", onClick, true);
  addEventListener("auxclick", onClick, true);

  // ---------- from vault.js ----------
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !msg?.vaultTo) return;
    if (msg.t === "away") away = !!msg.on;
    if (msg.t === "lock") locked = !!msg.on;
    if (msg.t === "key") key(msg.type, msg, true);
    if (msg.t === "conf") {
      conf = wabVaultConf(msg.conf);
      refreshLists();
    }
    if (msg.t === "mouse" && !inside && msg.inside) [mx, my, inside, dirty] = [msg.mx, msg.my, true, true];
    if (msg.t === "pick") {
      picking = true;
      window.__wabPickNew = !msg.group; // the picker then asks how the new group shows
      window.__wabPickCover = conf.cover || "page";
      window.__wabPickTo = (sel, n, mode) => send({ t: "picked", sel, n, group: msg.group, mode });
      window.__wabPickEnd = () => {
        picking = false;
        delete window.__wabPickTo;
        delete window.__wabPickNew;
        delete window.__wabPickCover;
        delete window.__wabPickEnd;
        state();
      };
    }
    state();
    reply?.({ ok: true });
  });

  // ---------- settings ----------
  // The look (style, strength, spotlight) is shared and stored; this site's settings come
  // from vault.js (they're kept encrypted with your favourites, or in memory), see "conf".
  function load() {
    chrome.storage.local.get("vaultLook", (s) => {
      look = { ...WAB_VAULT_LOOK, ...(s.vaultLook || {}) };
      paintLook();
      state();
    });
  }
  chrome.storage.onChanged.addListener((c, area) => area === "local" && c.vaultLook && load());
  document.addEventListener("DOMContentLoaded", () => (paintLook(), (dirty = true)));
  paintLook();
  load();

  // Tell vault.js this page is covered (it keeps its own cover until then) and where we
  // are, so reloading the Vault comes back here.
  let lastUrl = "";
  const hello = () => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    send({ t: "hi", url: location.href });
  };
  hello();
  setInterval(hello, 700);
  // The next page starts with the spotlight where the mouse is (vault.js passes it on).
  addEventListener("pagehide", () => send({ t: "bye", mx, my, inside }));
})();
