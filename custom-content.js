// Websites you set up yourself (popup / custom.html): blur the elements your CSS selectors match.
// "hover" and "always" rules are plain CSS, so they keep applying when the site re-renders
// (React and the like) without watching the page. "spotlight" rules are covered by a blur
// layer with a hole that follows the mouse. Uses Style / Strength / "Blur everything when I
// switch away" (shared, or this site's own copy in siteOverrides[host]), Alt+Shift+P (this
// site off and on) and each group's own shortcut (that group off and on).
(() => {
  if (window.__wabCustom || wabInVault()) return; // injected again after you save in custom.html; the Vault has its own
  window.__wabCustom = true;
  const host = location.hostname;
  const root = document.documentElement;
  let stored = { ...WAB_DEFAULTS };
  let away = false;
  let idle = false;
  const cover = window !== window.top ? null : wabAwayCover(); // whole window covered while away / idle
  const showCover = () => {
    const e = eff();
    cover?.set(isOn() && ((away && !!e.blurWhenAway) || idle), e.blurStyle, e.blurAmount);
  };
  const detector = typeof wabDetector === "function" ? wabDetector() : { set() {}, found: () => 0 }; // Peekless Detect (detect.js)
  window.__peeklessFound = () => detector.found();
  const inFrame = window !== window.top;
  const titleGuard = inFrame ? null : wabTitleGuard();
  const iconGuard = inFrame ? null : wabIconGuard();
  const idleWatch = inFrame
    ? null
    : wabIdleWatch((i) => {
        idle = i;
        setAway(away);
      });

  const style = document.createElement("style");
  style.id = "wab-custom-style";

  const site = () => (stored.customSites || {})[host];
  // What you right-click, so "Blur part of this page…" can start with it chosen.
  window.addEventListener("contextmenu", (e) => (window.__wabCtx = { el: e.composedPath()[0], t: Date.now() }), true);
  // A rule goes into a stylesheet: accept only a valid selector, with nothing that could
  // end the rule and add other CSS ("}", "{", ";", "@", url()).
  const safeSelector = (sel) => {
    if (!sel || /[{};@]|url\s*\(/i.test(sel)) return false;
    try {
      document.createDocumentFragment().querySelector(sel);
      return true;
    } catch {
      return false;
    }
  };
  const eff = () => wabEffective(stored, host); // shared settings, or this site's own copy
  const isOn = () => !!(eff().enabled && site() && site().enabled !== false);

  function apply() {
    const s = site();
    if (!inFrame) {
      const disguise = isOn() && !!eff().disguiseTab;
      titleGuard.set(disguise ? "New Tab" : isOn() && eff().hideTitle ? host.replace(/^www\./, "") : null, { plain: disguise });
      iconGuard.set(disguise);
      idleWatch.set(isOn() ? eff().idleBlur : 0);
    }
    const ef = eff();
    detector.set({ on: isOn() && !!ef.autoDetect, types: ef.detectTypes || {}, style: ef.blurStyle, amount: ef.blurAmount });
    if (!isOn()) {
      style.textContent = "";
      showCover();
      setSpot([]);
      return;
    }
    const e = eff();
    const f = wabFilters(e.blurStyle, e.blurAmount);
    const off = new Set(wabGroups(s).filter((g) => g.off).map((g) => g.id));
    const css = [];
    const spot = [];
    for (const r of s.rules || []) {
      const sel = (r.selector || "").trim();
      if (!safeSelector(sel) || off.has(wabRuleGroup(s, r))) continue;
      if (r.reveal === "spotlight") {
        spot.push(sel);
        continue;
      }
      // :is() takes selector lists ("a, b") and ignores the parts it can't read.
      css.push(`:is(${sel}) { filter: ${f.filter} !important; transition: filter 0.15s ease; }`);
      if (r.reveal !== "never") css.push(`:is(${sel}):hover { filter: none !important; }`);
    }
    style.textContent = css.join("\n");
    showCover();
    if (!style.isConnected) root.appendChild(style);
    setSpot(spot, f, e);
  }

  // ---------- Spotlight: a blur layer over each matching element, with a hole at the mouse ----------
  let spotSel = "";
  let spotF = null;
  let spotR = 55;
  let spotRedact = false;
  let layer = null;
  let mouse = { x: -9999, y: -9999 };
  let frame = 0;
  let spotTimer = 0;
  function setSpot(sels, f, e) {
    spotSel = sels.length ? sels.map((x) => `:is(${x})`).join(",") : "";
    spotF = f;
    spotR = (Number(e?.spotlightSize) || 110) / 2;
    spotRedact = e?.blurStyle === "redact";
    clearInterval(spotTimer);
    if (!spotSel) {
      layer?.remove();
      layer = null;
      return;
    }
    spotTimer = setInterval(queueSpot, 400); // the page changes without telling us
    queueSpot();
  }
  function queueSpot() {
    if (!frame) frame = requestAnimationFrame(drawSpot);
  }
  function drawSpot() {
    frame = 0;
    if (!spotSel) return;
    if (!layer || !layer.isConnected) {
      layer = document.createElement("div");
      layer.id = "wab-spot-layer";
      layer.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483646";
      root.appendChild(layer);
    }
    let els = [];
    try {
      els = document.querySelectorAll(spotSel);
    } catch {}
    const boxes = [];
    for (const el of els) {
      if (boxes.length >= 300) break;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      boxes.push(r);
    }
    while (layer.children.length > boxes.length) layer.lastChild.remove();
    while (layer.children.length < boxes.length) layer.append(document.createElement("div"));
    const soft = Math.max(8, spotR * 0.25);
    boxes.forEach((r, i) => {
      const d = layer.children[i];
      const x = mouse.x - r.left;
      const y = mouse.y - r.top;
      const mask = `radial-gradient(circle at ${x}px ${y}px, transparent ${spotR - soft}px, #000 ${spotR}px)`;
      d.style.cssText =
        `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` +
        `backdrop-filter:${spotF.backdrop};-webkit-backdrop-filter:${spotF.backdrop};` +
        (spotRedact ? "background:color-mix(in srgb, Canvas 92%, transparent);" : "") +
        `-webkit-mask-image:${mask};mask-image:${mask};pointer-events:none`;
    });
  }
  window.addEventListener("mousemove", (e) => {
    mouse = { x: e.clientX, y: e.clientY };
    if (spotSel) queueSpot();
  }, true);
  document.addEventListener("mouseleave", () => {
    mouse = { x: -9999, y: -9999 };
    if (spotSel) queueSpot();
  });
  window.addEventListener("scroll", () => spotSel && queueSpot(), true);
  window.addEventListener("resize", () => spotSel && queueSpot());

  // Some sites rebuild <head> or <html>'s children: put the rules back.
  new MutationObserver(() => !style.isConnected && apply()).observe(root, { childList: true });

  const setAway = (a) => {
    away = a;
    showCover();
  };
  window.addEventListener("blur", () => !inFrame && setTimeout(() => setAway(!document.hasFocus())));
  window.addEventListener("focus", () => setAway(false));
  document.addEventListener("visibilitychange", () => setAway(document.hidden && !inFrame));

  let toastEl = null;
  let toastTimer = 0;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.style.cssText =
        "position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483647;background:rgba(11,59,79,.92);color:#fff;" +
        "font:13px system-ui,sans-serif;padding:8px 14px;border-radius:8px;pointer-events:none;transition:opacity .2s";
      root.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.style.opacity = "0"), 1400);
  }

  // Alt+Shift+P (or whatever "on / off" is set to): this site off and on.
  // A group's own shortcut: that group off and on.
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || !(e.altKey || e.ctrlKey || e.metaKey) || !site()) return;
      const combo = wabComboFromEvent(e);
      if (!combo) return;
      const map = stored.shortcuts || WAB_DEFAULTS.shortcuts;
      const groups = wabGroups(site());
      const group = groups.find((g) => g.key && g.key === combo);
      if (!group && combo !== map.power) return;
      e.preventDefault();
      e.stopPropagation();
      if (!chrome.runtime?.id) return toast("Peekless was updated: reload this tab");
      if (group) {
        const next = groups.map((g) => (g === group ? { ...g, off: !g.off } : g));
        chrome.storage.local.set({ customSites: { ...stored.customSites, [host]: { ...site(), groups: next } } });
        return toast(group.off ? `🔒 ${group.name} blurred` : `👁 ${group.name} unblurred`);
      }
      const on = site().enabled !== false;
      chrome.storage.local.set({ customSites: { ...stored.customSites, [host]: { ...site(), enabled: !on } } });
      toast(on ? `Privacy blur off on ${host}` : `🔒 Privacy blur on for ${host}`);
    },
    true
  );

  chrome.storage.local.get(null, (all) => {
    stored = { ...WAB_DEFAULTS, ...all };
    apply();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [k, { newValue }] of Object.entries(changes)) stored[k] = newValue === undefined ? WAB_DEFAULTS[k] : newValue;
    apply();
  });
})();
