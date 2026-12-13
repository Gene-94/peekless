(() => {
  const SITE = wabDetectSite(); // site adapter or router (sites.js)
  if (!SITE || wabInVault()) return; // in the Vault, vault-frame.js covers the page
  // Routers (Facebook, Instagram) pick an adapter per page, and pages change
  // without reloading, so every access goes through pick().
  const A = SITE.pick
    ? new Proxy(SITE, {
        get(target, key) {
          if (key === "id") return target.id;
          const cur = target.pick();
          const v = cur[key];
          return typeof v === "function" ? v.bind(cur) : v;
        },
      })
    : SITE;

  const root = document.documentElement;
  root.classList.add(`wab-site-${A.id}`);
  const norm = wabNorm;
  let settings = { ...WAB_DEFAULTS };
  const inFrame = window !== window.top;
  // Tab title masked with the site's name; whole page blurred after a while without input.
  const titleGuard = inFrame ? null : wabTitleGuard();
  const iconGuard = inFrame ? null : wabIconGuard();
  let idle = false;
  const cover = inFrame ? null : wabAwayCover(); // whole window covered while away / idle
  const showCover = () =>
    cover?.set(!!settings.enabled && ((away && !!settings.blurWhenAway) || idle), settings.blurStyle, settings.blurAmount);
  const detector = typeof wabDetector === "function" ? wabDetector() : { set() {}, found: () => 0 }; // Peekless Detect (detect.js)
  window.__peeklessFound = () => detector.found();
  const idleWatch = inFrame
    ? null
    : wabIdleWatch((i) => {
        idle = i;
        setAway(away);
      });
  let privateKeys = new Set(); // keys and normalized names of private chats
  let codes = {}; // custom codenames for this site
  const overrides = new Map(); // chat key -> blurred? (open-chat toggle, this page load only)
  let mainBlur = false;
  let away = false; // window lost focus / tab hidden
  let redact = false; // "Redact" style: layers are filled with the page's own colour
  let current = null; // { key, name } of the open chat
  const mouse = { x: -1, y: -1 };

  const isPrivate = (id) => !!id && (privateKeys.has(id.key) || privateKeys.has(norm(id.name)));

  // ---------- Which chat is open ----------
  // Sites with ids (Telegram) answer directly. Otherwise (WhatsApp) the header
  // name is matched to the list, in order of trust:
  //   1. a chat in the list with exactly the header's name
  //   2. the list's selected row, or the row you clicked in the last 5 seconds
  //   3. a header-name -> chat link learned earlier from (2), unless that header
  //      text was seen for two different chats (then it's generic)
  //   4. the header name as-is
  const seenByName = new Map(); // norm(name) -> identity, for every row seen
  const headerAlias = new Map(); // norm(header name) -> identity
  const ambiguousHeader = new Set();
  let lastClicked = null;
  let lastClickedAt = 0;

  document.addEventListener(
    "mousedown",
    (e) => {
      const row = e.target.closest?.("[data-wab-row]");
      if (!row) return;
      lastClicked = A.rowIdentity(row);
      lastClickedAt = Date.now();
    },
    true
  );

  function resolveCurrent() {
    const direct = A.directCurrent?.();
    if (direct) return direct;

    const raw = A.headerName();
    if (!raw) return null;
    const key = norm(raw);
    if (seenByName.has(key)) return seenByName.get(key);

    const sel = A.selectedRow();
    const resolved = (sel && A.rowIdentity(sel)) || (Date.now() - lastClickedAt < 5000 ? lastClicked : null);
    if (resolved) {
      const known = headerAlias.get(key);
      if (known && known.key !== resolved.key) ambiguousHeader.add(key);
      if (ambiguousHeader.has(key)) headerAlias.delete(key);
      else headerAlias.set(key, resolved);
      return resolved;
    }
    if (headerAlias.has(key)) return headerAlias.get(key);
    return { key, name: raw };
  }

  // ---------- Photo measuring + codename badges ----------
  // Measured in the element's own (unscaled) pixels: sites animate panels with
  // transform: scale(), which getBoundingClientRect includes.
  function measure(container, el) {
    const cr = container.getBoundingClientRect();
    const scale = container.offsetWidth ? cr.width / container.offsetWidth : 1;
    const r = el.getBoundingClientRect();
    return { x: (r.left - cr.left) / scale, y: (r.top - cr.top) / scale, w: r.width / scale, h: r.height / scale };
  }

  const isPhotoSize = (m, min = 24) => m.w >= min && m.w <= 72 && Math.abs(m.w - m.h) <= 2 && m.x < 120;

  // The profile photo: the adapter's photo element if it looks right, else a
  // roughly square 24-72px element near the left edge (prefer <img>, else the
  // smallest, since wrappers can be larger than the visible circle).
  function findAvatar(container) {
    const hinted = A.avatar?.(container);
    if (hinted) {
      const m = measure(container, hinted);
      if (isPhotoSize(m, 16)) return { el: hinted, m }; // sites' own photo elements can be small (Slack: 20px)
    }
    let best = null;
    for (const el of container.querySelectorAll("img, div, span")) {
      const m = measure(container, el);
      if (!isPhotoSize(m)) continue;
      if (el.tagName === "IMG") return { el, m };
      if (!best || m.w < best.m.w) best = { el, m };
    }
    return best;
  }

  // Rows without a photo (Discord channels): the site's icon (#) carries the badge.
  function iconAvatar(container) {
    const icon = A.icon?.(container);
    if (!icon) return null;
    const m = measure(container, icon);
    return m.w >= 14 && m.h >= 14 ? { el: icon, m } : null;
  }

  function setVar(el, name, value) {
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  }

  function setCode(el, id) {
    const c = wabCodeFor(id.key, settings.avatarMode, codes);
    const key = `${c.code}|${c.color}|${id.key}`;
    if (el.dataset.wabKey !== key) {
      el.dataset.wabKey = key;
      el.dataset.wabCode = c.code;
      el.style.setProperty("--wab-bg", c.color);
      if (getComputedStyle(el).position === "static") el.setAttribute("data-wab-rel", "");
    }
  }

  function clearCode(el) {
    if (!el.dataset.wabKey) return;
    delete el.dataset.wabKey;
    delete el.dataset.wabCode;
  }

  function tagIdentity(el, id) {
    // Sites without photos (Gmail): the badge sits at the start of the (blurred) name.
    const anchor = A.badgeAnchor ? A.badgeAnchor(el) : undefined; // undefined: badge on the photo
    if (anchor !== undefined) {
      if (!anchor) return clearCode(el);
      const m = measure(el, anchor);
      const size = Math.round(Math.min(22, Math.max(16, m.h + 2)));
      setCode(el, id);
      setVar(el, "--wab-ax", `${Math.round(m.x)}px`);
      setVar(el, "--wab-ay", `${Math.round(m.y + (m.h - size) / 2)}px`);
      setVar(el, "--wab-as", `${size}px`);
      return;
    }
    // Re-check the photo every pass: it may load late or be measured mid-animation.
    let av = el.querySelector("[data-wab-avatar]");
    let m = av && measure(el, av);
    const betterImg =
      av && !A.avatar && av.tagName !== "IMG" && [...el.querySelectorAll("img")].some((img) => isPhotoSize(measure(el, img)));
    if (!av || !isPhotoSize(m, A.avatar || A.icon ? 16 : 24) || betterImg) {
      av?.removeAttribute("data-wab-avatar");
      const found = findAvatar(el) || iconAvatar(el);
      if (!found) return clearCode(el); // no photo (e.g. a channel): the row is just blurred
      av = found.el;
      m = found.m;
      av.setAttribute("data-wab-avatar", "");
    }
    setCode(el, id);
    // Centred in the photo / icon it replaces (icons can be taller than wide).
    const size = Math.min(m.w, m.h);
    setVar(el, "--wab-ax", `${Math.round(m.x + (m.w - size) / 2)}px`);
    setVar(el, "--wab-ay", `${Math.round(m.y + (m.h - size) / 2)}px`);
    setVar(el, "--wab-as", `${Math.round(size)}px`);
  }

  // Sites built from shadow DOM (A.deep): page styles can't reach inside, so a copy of
  // content.css with "html.x" turned into ":host-context(html.x)" is adopted into each
  // shadow root that holds something we tag.
  let shadowSheet = null;
  let shadowSheetLoading = false; // stays true after a failure: no refetching on every event
  const styledRoots = new WeakSet();
  function loadShadowSheet() {
    if (shadowSheetLoading) return;
    shadowSheetLoading = true;
    chrome.runtime
      .sendMessage({ type: "wab-css" })
      .then(({ css } = {}) => {
        if (!css) throw new Error("no css");
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(
          css
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/(^|[},]\s*)html((?:[.:][\w-]+(?:\([^)]*\))?)+)/g, "$1:host-context(html$2)")
        );
        shadowSheet = sheet;
        styleTyped();
        scheduleRefresh();
      })
      .catch(() => {}); // this site isn't allowed to load it (only Reddit needs it)
  }
  function styleShadow(el) {
    const root = el.getRootNode();
    if (!(root instanceof ShadowRoot) || styledRoots.has(root)) return;
    if (!shadowSheet) return loadShadowSheet();
    styledRoots.add(root);
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, shadowSheet];
  }

  // contains() that also looks through shadow roots.
  function deepContains(outer, el) {
    for (let n = el; n; n = n.parentNode || n.host) if (n === outer) return true;
    return false;
  }

  const mark = (els, attr) => {
    for (const el of els) {
      if (!el.hasAttribute(attr)) el.setAttribute(attr, "");
      if (A.deep) styleShadow(el);
    }
  };

  // ---------- Tagging pass ----------
  function refresh() {
    if (A.kind === "feed") return refreshFeed();
    const all = settings.scope === "all";
    const needIdentity = settings.avatarMode !== "blur";

    for (const row of A.rows()) {
      if (!row.hasAttribute("data-wab-row")) row.setAttribute("data-wab-row", "");
      if (A.deep) styleShadow(row);
      const id = A.rowIdentity(row);
      if (id) seenByName.set(norm(id.name), id);
      const priv = !all && isPrivate(id);
      if (priv !== row.hasAttribute("data-wab-private")) row.toggleAttribute("data-wab-private", priv);
      if (needIdentity && id) tagIdentity(row, id);
    }

    current = resolveCurrent();
    const header = A.header();
    if (header) {
      if (!header.hasAttribute("data-wab-head")) header.setAttribute("data-wab-head", "");
      if (A.deep) styleShadow(header);
      if (needIdentity && current) tagIdentity(header, current);
    }
    mark(A.inputs(), "data-wab-input");
    if (A.deep) observeDeep();
    mark(A.nav?.() || [], "data-wab-nav");
    if (A.rowKeep) for (const row of A.rows()) mark(row.querySelectorAll(`:scope > ${A.rowKeep}`), "data-wab-keep");
    mark(A.profiles(), "data-wab-profile");
    mark(A.stories(), "data-wab-stories");
    mark(A.senders?.() || [], "data-wab-sender");

    const base = all || isPrivate(current);
    mainBlur = !!current && (overrides.has(current.key) ? overrides.get(current.key) : base);
    root.classList.toggle("wab-main", mainBlur);
    layoutVeil();
    layoutMini();
  }

  // Feeds (Facebook, Instagram, Reddit): no chats, just posts in one column.
  // Alt+Shift+B toggles the feed blur for this page load.
  function refreshFeed() {
    mark(A.profiles(), "data-wab-profile");
    mark(A.side?.() || [], "data-wab-side");
    mark(A.stories(), "data-wab-stories");
    current = A.area() ? { key: `feed:${A.id}`, name: "Feed" } : null;
    const base = !!settings.blurFeed;
    mainBlur = !!current && (overrides.has(current.key) ? overrides.get(current.key) : base);
    root.classList.toggle("wab-main", mainBlur);
    layoutVeil();
    layoutMini();
  }

  // ---------- Message veil ----------
  const veil = document.createElement("div");
  veil.id = "wab-veil";
  veil.className = "wab-veil-off";
  let veilRect = null;
  let toastEl = null;

  // Fading: only when you toggle (shortcut / popup). Opening a chat blurs
  // instantly so nothing is visible for even a frame.
  const FADE_MS = 300;
  let veilOn = false;
  let hideTimer = 0;
  let animateUntil = 0;
  const animating = () => Date.now() < animateUntil;
  function animateNextChange() {
    animateUntil = Date.now() + FADE_MS + 100;
    root.classList.add("wab-anim");
    setTimeout(() => !animating() && root.classList.remove("wab-anim"), FADE_MS + 150);
  }

  function hideVeil() {
    veilOn = false;
    veil.style.display = "none";
    veil.classList.add("wab-veil-off");
    veilRect = null;
  }

  function layoutVeil() {
    const area = A.area?.();
    const main = area || A.main();
    const wanted = A.kind === "feed" ? true : settings.blurMessages; // feeds: blurFeed decided mainBlur
    const active = settings.enabled && wanted && mainBlur && main;
    if (!active) {
      if (!veilOn) return;
      if (main && animating()) {
        veilOn = false;
        veil.classList.add("wab-veil-off");
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => !veilOn && hideVeil(), FADE_MS);
      } else hideVeil();
      return;
    }
    clearTimeout(hideTimer);
    // Shadow-DOM pane (Reddit): light children aren't rendered, so the layer goes in its shadow root.
    const host = (A.deep && main.shadowRoot) || main;
    if (veil.parentNode !== host) host.appendChild(veil);
    if (A.deep) styleShadow(veil);
    const turningOn = !veilOn;
    veilOn = true;

    let m = main.getBoundingClientRect();
    if (A.padX) m = { left: m.left - A.padX, right: m.right + A.padX, width: m.width + 2 * A.padX, top: m.top, bottom: m.bottom };
    let top, bottom;
    if (A.fullPage) {
      m = { left: 0, right: window.innerWidth, width: window.innerWidth };
      top = Math.min(Math.max(A.fullPage(), 0), window.innerHeight);
      bottom = window.innerHeight;
    } else if (area) {
      // The area's box, clipped to the window (feeds are taller than the screen) and to
      // the pane it scrolls in, if the site has one (Gmail's reading pane).
      const clip = A.clip?.()?.getBoundingClientRect();
      top = Math.max(m.top, 0, clip ? clip.top : 0);
      bottom = Math.min(m.bottom, window.innerHeight, clip ? clip.bottom : Infinity);
    } else {
      const header = A.header();
      const footer = A.footer();
      top = header && deepContains(main, header) ? header.getBoundingClientRect().bottom : m.top;
      bottom = footer && deepContains(main, footer) ? footer.getBoundingClientRect().top : m.bottom;
    }
    const height = Math.max(0, bottom - top);

    veil.style.display = "block";
    veil.style.zIndex = A.veilZ ? String(A.veilZ) : "";
    veil.style.left = `${m.left}px`;
    veil.style.top = `${top}px`;
    veil.style.width = `${m.width}px`;
    veil.style.height = `${height}px`;
    // If an ancestor makes position:fixed relative to itself, correct the offset.
    const r = veil.getBoundingClientRect();
    if (Math.abs(r.left - m.left) > 0.5 || Math.abs(r.top - top) > 0.5) {
      veil.style.left = `${m.left - (r.left - m.left)}px`;
      veil.style.top = `${top - (r.top - top)}px`;
    }
    veilRect = { left: m.left, top, right: m.right, bottom };
    fillLayer(veil, main);
    updateHole();

    if (turningOn) {
      if (animating()) requestAnimationFrame(() => veilOn && veil.classList.remove("wab-veil-off"));
      else veil.classList.remove("wab-veil-off");
    }
  }

  // The message bubble under (x, y), found by the site adapter.
  function deepElementFromPoint(x, y) {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }

  function bubbleAt(x, y) {
    const main = A.area?.() || A.main();
    if (A.deep) {
      const el = deepElementFromPoint(x, y);
      return el ? A.bubble(el, main) : null;
    }
    const el = document.elementFromPoint(x, y);
    if (!el || !main || !main.contains(el)) return null;
    return A.bubble(el, main);
  }

  function updateHole() {
    if (veilRect) paintHole(veil, veilRect, bubbleAt);
    if (miniRect) paintHole(miniVeil, miniRect, miniBubbleAt);
  }

  // Cut the hover window (spotlight or message hole) into a blur layer covering rect v.
  function paintHole(layer, v, findBubble) {
    const inside = mouse.x >= v.left && mouse.x <= v.right && mouse.y >= v.top && mouse.y <= v.bottom;
    const s = layer.style;

    // The layer's mode is set only here. (Setting it elsewhere too, e.g. on every
    // re-layout, restarts the hole's glide each time on busy pages and it never arrives.)
    // A moving spotlight over a playing video/GIF re-blurs every frame and stutters:
    // over media, reveal the whole video (rounded hole) instead.
    const media = settings.msgReveal === "spotlight" && settings.videoReveal === "whole" && inside && mediaAt(mouse.x, mouse.y);
    const spot = settings.msgReveal === "spotlight" && !media;
    const msg = settings.msgReveal === "message" || !!media;
    if (layer.classList.contains("wab-veil-spot") !== spot) layer.classList.toggle("wab-veil-spot", spot);
    if (layer.classList.contains("wab-veil-msg") !== msg) layer.classList.toggle("wab-veil-msg", msg);
    if (media) return setHole(s, media.getBoundingClientRect(), v);

    if (settings.msgReveal === "spotlight") {
      const w = Number(settings.spotlightSize) || 110;
      s.setProperty("--sw", `${w}px`);
      s.setProperty("--sh", `${Math.round(w * 0.32)}px`);
      s.setProperty("--mx", inside ? `${mouse.x - v.left}px` : "-9999px");
      s.setProperty("--my", inside ? `${mouse.y - v.top}px` : "-9999px");
    } else if (settings.msgReveal === "message") {
      const b = inside && findBubble(mouse.x, mouse.y);
      if (b) {
        setHole(s, b.getBoundingClientRect(), v);
      } else {
        // Shrink towards the middle of the last hole instead of snapping shut.
        const hw = parseFloat(s.getPropertyValue("--hw")) || 0;
        const hh = parseFloat(s.getPropertyValue("--hh")) || 0;
        if (hw || hh) {
          s.setProperty("--hx", `${(parseFloat(s.getPropertyValue("--hx")) || 0) + hw / 2}px`);
          s.setProperty("--hy", `${(parseFloat(s.getPropertyValue("--hy")) || 0) + hh / 2}px`);
        }
        s.setProperty("--hw", "0px");
        s.setProperty("--hh", "0px");
      }
    }
  }

  // ---------- Floating chat window (Instagram's chat that stays open on other pages) ----------
  // Its own small blur layer over the message list (same hover window as the main one);
  // the name follows the header rules, the compose box "Blur what I'm typing".
  const miniVeil = document.createElement("div");
  miniVeil.className = "wab-mini-veil";
  let mini = null;
  let miniRect = null;
  function miniBubbleAt(x, y) {
    const el = A.deep ? deepElementFromPoint(x, y) : document.elementFromPoint(x, y);
    return el && mini && deepContains(mini.list, el) ? mini.bubble(el) : null;
  }
  // Alt+Shift+B on the window: per chat (its name), until the page reloads.
  const miniKey = (m) => `mini:${A.id}:${norm(m.head?.textContent || "")}`;
  const miniBlurred = (m) => {
    const k = miniKey(m);
    return overrides.has(k) ? overrides.get(k) : true;
  };
  function layoutMini() {
    mini = (settings.enabled && A.mini?.()) || null;
    if (mini) {
      mark([mini.win], "data-wab-mini");
      mark(mini.head ? [mini.head] : [], "data-wab-mini-head");
      mark(mini.inputs || [], "data-wab-input");
      const open = !miniBlurred(mini);
      if (open !== mini.win.hasAttribute("data-wab-mini-open")) mini.win.toggleAttribute("data-wab-mini-open", open);
    }
    if (!mini || !settings.blurMessages || !miniBlurred(mini)) {
      miniVeil.remove();
      miniRect = null;
      return;
    }
    const r = mini.list.getBoundingClientRect();
    if (miniVeil.parentNode !== mini.win) mini.win.appendChild(miniVeil);
    if (A.deep) styleShadow(miniVeil);
    const st = miniVeil.style;
    st.left = `${r.left}px`;
    st.top = `${r.top}px`;
    st.width = `${r.width}px`;
    st.height = `${r.height}px`;
    const m = miniVeil.getBoundingClientRect(); // a transformed ancestor shifts position:fixed
    if (Math.abs(m.left - r.left) > 0.5 || Math.abs(m.top - r.top) > 0.5) {
      st.left = `${2 * r.left - m.left}px`;
      st.top = `${2 * r.top - m.top}px`;
    }
    miniRect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    fillLayer(miniVeil, mini.list);
    paintHole(miniVeil, miniRect, miniBubbleAt);
  }

  // "Redact": fill a layer with the colour behind the area it covers (first opaque
  // background up the tree), so the content disappears instead of blurring.
  function pageColour(el) {
    for (let n = el; n; n = n.parentElement || n.getRootNode?.().host) {
      if (n.nodeType !== 1) continue;
      const c = getComputedStyle(n).backgroundColor;
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (m) {
        const p = m[1].split(",").map((x) => parseFloat(x));
        if (p.length < 4 || p[3] > 0.9) return `rgb(${p[0]}, ${p[1]}, ${p[2]})`;
      }
    }
    return matchMedia("(prefers-color-scheme: dark)").matches ? "rgb(24, 24, 24)" : "rgb(255, 255, 255)";
  }
  function fillLayer(layer, under) {
    const bg = redact ? pageColour(under) : "";
    if (layer.style.getPropertyValue("--wab-veil-bg") !== bg) {
      if (bg) layer.style.setProperty("--wab-veil-bg", bg);
      else layer.style.removeProperty("--wab-veil-bg");
    }
  }

  // Open the rounded hole over rect r (viewport coordinates) in a layer covering v.
  function setHole(s, r, v) {
    // Clip to the layer: a tall video may extend past it.
    const top = Math.max(r.top, v.top - 4);
    const bottom = Math.min(r.bottom, v.bottom + 4);
    const pad = 3; // clear space around the message
    const w = Math.round(r.width + pad * 2);
    const h = Math.round(Math.max(0, bottom - top) + pad * 2);
    // The hole image is FEATHER px larger on each side; its edge fades over that band.
    s.setProperty("--hole", holeImage(w, h));
    s.setProperty("--hx", `${r.left - v.left - pad - FEATHER}px`);
    s.setProperty("--hy", `${top - v.top - pad - FEATHER}px`);
    s.setProperty("--hw", `${w + FEATHER * 2}px`);
    s.setProperty("--hh", `${h + FEATHER * 2}px`);
  }

  // A video, GIF or animated player under (x, y) inside the blurred area, if any.
  const MEDIA_TAG = /^(video|canvas)$|player|video|gif/i;
  function mediaAt(x, y) {
    const area = A.area?.() || A.main();
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === veil || el === miniVeil) continue;
      const isMedia =
        MEDIA_TAG.test(el.localName) ||
        (el.localName === "img" && /\.gif\b|format=gif|\/gif|giphy|tenor/i.test(el.currentSrc || el.src || ""));
      if (!isMedia) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= 60 && r.height >= 60 && (!area || area.contains(el) || mini?.win.contains(el))) return el;
    }
    return null;
  }

  // Message-mode hole: a rounded rectangle whose edge fades out over FEATHER px.
  const FEATHER = 5;
  const holeCache = new Map();
  function holeImage(w, h) {
    const key = `${w}x${h}`;
    let url = holeCache.get(key);
    if (!url) {
      const W = w + FEATHER * 2;
      const H = h + FEATHER * 2;
      const rx = Math.min(10, h / 2, w / 2);
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
        `<filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${FEATHER / 2.2}"/></filter>` +
        `<rect x="${FEATHER}" y="${FEATHER}" width="${w}" height="${h}" rx="${rx}" fill="#000" filter="url(#f)"/></svg>`;
      url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
      if (holeCache.size > 200) holeCache.clear();
      holeCache.set(key, url);
    }
    return url;
  }

  let holeQueued = false;
  let scrollEnd = 0;
  function queueHole() {
    if (holeQueued) return;
    holeQueued = true;
    requestAnimationFrame(() => {
      holeQueued = false;
      updateHole();
    });
  }
  window.addEventListener(
    "mousemove",
    (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      queueHole();
      if (passFrame) checkPassFrame();
    },
    { passive: true, capture: true }
  );

  // Embedded players (YouTube and the like in Reddit posts) are frames: over them the page
  // gets no mouse moves, so the spotlight would freeze. While the spotlight is on, a frame
  // in the blurred area lets the mouse through; hold still for a moment and it takes clicks
  // again (play, pause), then lets the mouse through again shortly after.
  const PASS_STILL_MS = 200; // still this long: the frame takes clicks
  const PASS_CLICK_MS = 700; // ...for this long, then the spotlight follows again
  let passFrame = null;
  let passTimer = 0;
  const spotActive = () => veilOn && !!veilRect && settings.msgReveal === "spotlight";
  const overRect = (r) => mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
  function letThrough(frame, on) {
    if (on) frame.style.setProperty("pointer-events", "none", "important");
    else frame.style.removeProperty("pointer-events");
  }
  function checkPassFrame() {
    const f = passFrame;
    clearTimeout(passTimer);
    if (!f.isConnected || !spotActive() || !overRect(f.getBoundingClientRect())) {
      letThrough(f, false);
      passFrame = null;
      return;
    }
    passTimer = setTimeout(() => {
      letThrough(f, false); // clickable while the mouse rests on it
      passTimer = setTimeout(() => {
        if (passFrame === f && f.isConnected && spotActive() && overRect(f.getBoundingClientRect())) letThrough(f, true);
        else if (passFrame === f) passFrame = null;
      }, PASS_CLICK_MS);
    }, PASS_STILL_MS);
  }
  document.addEventListener(
    "mouseover",
    (e) => {
      const f = e.composedPath()[0];
      if (f?.localName !== "iframe" || f === passFrame || !spotActive()) return;
      const r = f.getBoundingClientRect();
      if (r.right < veilRect.left || r.left > veilRect.right || r.bottom < veilRect.top || r.top > veilRect.bottom) return;
      if (passFrame) letThrough(passFrame, false);
      mouse.x = e.clientX; // the last move the page saw was just outside the frame
      mouse.y = e.clientY;
      passFrame = f;
      letThrough(f, true);
      checkPassFrame();
    },
    true
  );
  document.addEventListener("mouseleave", () => {
    mouse.x = mouse.y = -1;
    queueHole();
  });
  window.addEventListener(
    "scroll",
    // Feeds: the area moves with the page. Sites whose area scrolls inside a pane
    // (A.clip): re-place the layer. Otherwise only the hover hole moves.
    () => {
      // While scrolling, the hole follows the text exactly (no glide), so it never trails.
      veil.classList.add("wab-veil-scrolling");
      miniVeil.classList.add("wab-veil-scrolling");
      clearTimeout(scrollEnd);
      scrollEnd = setTimeout(() => {
        veil.classList.remove("wab-veil-scrolling");
        miniVeil.classList.remove("wab-veil-scrolling");
      }, 150);
      A.kind === "feed" || A.clip ? scheduleRefresh() : queueHole();
    },
    { passive: true, capture: true }
  );
  window.addEventListener("resize", scheduleRefresh);
  // WhatsApp's open/close animations don't always cause DOM changes; re-measure when they end.
  document.addEventListener("animationend", scheduleRefresh, true);
  document.addEventListener("transitionend", scheduleRefresh, true);

  // ---------- Settings ----------
  function applySettings() {
    privateKeys = new Set(wabPrivateEntries(settings, A.id).flatMap((e) => [e.key, norm(e.name)]));
    codes = settings[WAB_SITE_STORAGE[A.id].codes] || {};
    const c = root.classList;
    c.toggle("wab-on", !!settings.enabled);
    c.toggle("wab-all", settings.scope === "all");
    c.toggle("wab-list", !!settings.blurList);
    c.toggle("wab-header", !!settings.blurHeader);
    c.toggle("wab-input", !!settings.blurInput);
    c.toggle("wab-hover", !!settings.revealOnHover);
    styleTyped();
    c.toggle("wab-av-hide", settings.avatarMode !== "blur");
    c.toggle("wab-badge", settings.avatarMode === "emoji" || settings.avatarMode === "number");
    c.toggle("wab-name-peek", !!settings.namePeek);
    c.toggle("wab-profile", !!settings.blurProfile);
    c.toggle("wab-stories", !!settings.blurStories);
    showCover();
    if (!inFrame) {
      const disguise = !!(settings.enabled && settings.disguiseTab);
      titleGuard.set(disguise ? "New Tab" : settings.enabled && settings.hideTitle ? WAB_SITE_STORAGE[A.id].label : null, { plain: disguise });
      iconGuard.set(disguise);
      idleWatch.set(settings.enabled ? settings.idleBlur : 0);
    }
    const style = settings.blurStyle || "blur";
    detector.set({ on: !!(settings.enabled && settings.autoDetect), types: settings.detectTypes || {}, style, amount: settings.blurAmount });
    const f = wabFilters(style, settings.blurAmount);
    root.style.setProperty("--wab-blur", f.px);
    root.style.setProperty("--wab-filter", f.filter);
    root.style.setProperty("--wab-backdrop", f.backdrop);
    root.style.setProperty("--wab-veil-bg", style === "frosted" ? "rgba(128, 128, 128, 0.28)" : "transparent");
    redact = style === "redact";
    refresh();
  }

  // Re-tag when the site re-renders (scrolling the list, switching chats, new messages).
  // Some sites (Discord) rewrite <html class="..."> and wipe these classes; put them back.
  new MutationObserver(() => {
    if (root.classList.contains(`wab-site-${A.id}`)) return;
    root.classList.add(`wab-site-${A.id}`);
    applySettings();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });

  let scheduled = false;
  function scheduleRefresh() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      refresh();
    });
  }
  // Our own elements (blur layer, toast) change too; ignore those to avoid busy loops.
  const own = (n) => n === veil || n === miniVeil || n === toastEl;
  const observer = new MutationObserver((records) => {
    if (records.every((r) => own(r.target))) return;
    scheduleRefresh();
  });
  window.addEventListener("hashchange", scheduleRefresh); // Telegram: open chat is in the URL
  // Single-page sites (Reddit: chat <-> feed) change the address without reloading or a
  // hash change; re-check the page whenever the address changes.
  let lastHref = location.href;
  const onUrl = () => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    scheduleRefresh();
  };
  window.navigation?.addEventListener("navigatesuccess", () => setTimeout(onUrl));
  window.addEventListener("popstate", onUrl);
  setInterval(onUrl, 400);
  const OBSERVE = {
    childList: true,
    subtree: true,
    characterData: true, // chat name text replaced in place
    attributes: true,
    // Selection / names. Never our own data-wab-* attributes.
    attributeFilter: ["title", "aria-selected", "class", "data-peer-id", "selected"],
  };
  function startObserving() {
    if (document.body) observer.observe(document.body, OBSERVE);
    else document.addEventListener("DOMContentLoaded", startObserving, { once: true });
  }
  // Shadow-DOM sites: the observer on <body> doesn't see inside shadow roots, so each
  // root holding a row or the pane is observed too, with a slow timer as a fallback
  // (rooms switch without a reload or a hash change).
  const observedRoots = new WeakSet();
  function observeRoot(r) {
    if (r instanceof ShadowRoot && !observedRoots.has(r)) {
      observedRoots.add(r);
      observer.observe(r, OBSERVE);
    }
  }
  function observeDeep() {
    const rows = A.rows();
    for (const row of rows.slice(0, 1).concat(rows.slice(-1))) {
      for (let n = row; n; n = n.getRootNode().host) observeRoot(n.getRootNode());
    }
    const main = A.main();
    if (main) {
      observeRoot(main.getRootNode());
      observeRoot(main.shadowRoot);
    }
  }
  setInterval(() => A.deep && !document.hidden && scheduleRefresh(), 1000);

  // ---------- Away blur ----------
  const setAway = (a) => {
    away = a;
    showCover();
  };
  // Focus moving into a frame inside the page (an embedded video, LinkedIn's chat frame)
  // also fires "blur": only count it if the page as a whole lost focus. Frames inside the
  // page leave this to the top page, or the frame would blur whenever you click outside it.
  window.addEventListener("blur", () => !inFrame && setTimeout(() => setAway(!document.hasFocus())));
  window.addEventListener("focus", () => {
    setAway(false);
    scheduleRefresh(); // re-measure the blur layer in case the page moved while away
  });
  document.addEventListener("visibilitychange", () => setAway(document.hidden && !inFrame));

  // ---------- Toast + blur / unblur the open chat (popup button or shortcut) ----------
  let toastTimer;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "wab-toast";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1400);
  }

  function toggleThread() {
    if (!settings.enabled) return toast("Blur is turned off in the extension");
    // Floating chat window: toggled when the mouse or typing focus is in it, or when the
    // page has no feed to toggle (Instagram Reels).
    const m = A.mini?.();
    if (m) {
      const r = m.win.getBoundingClientRect();
      const pointerIn = mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
      let focus = document.activeElement;
      while (focus?.shadowRoot?.activeElement) focus = focus.shadowRoot.activeElement;
      if (pointerIn || deepContains(m.win, focus) || !(A.area?.() || A.main())) {
        const key = miniKey(m);
        overrides.set(key, !miniBlurred(m));
        animateNextChange();
        refresh();
        return toast(miniBlurred(m) ? "🔒 Chat window is blurred" : "👁 Chat window is unblurred");
      }
    }
    const isFeed = A.kind === "feed";
    const label = A.label || "Feed";
    if (isFeed) current = A.area() ? { key: `feed:${A.id}`, name: label } : null;
    else current = resolveCurrent();
    if (!current) return toast(isFeed ? `No ${label.toLowerCase()} on this page` : "No chat is open");
    overrides.set(current.key, !mainBlur);
    animateNextChange();
    refresh();
    const what = isFeed ? label : "This chat";
    toast(mainBlur ? `🔒 ${what} is blurred` : `👁 ${what} is unblurred`);
  }

  // Settings changed from the page (shortcuts). Goes to this site's own settings
  // if it has them, else to the shared ones.
  function savePatch(patch) {
    chrome.storage.local.set(wabPatchFor(stored, A.id, patch));
  }

  const ACTIONS = {
    chat: toggleThread,
    spotlight() {
      const on = settings.msgReveal === "spotlight";
      const prev = settings.prevMsgReveal && settings.prevMsgReveal !== "spotlight" ? settings.prevMsgReveal : "message";
      savePatch(on ? { msgReveal: prev } : { msgReveal: "spotlight", prevMsgReveal: settings.msgReveal });
      toast(on ? "Spotlight off" : "🔦 Spotlight on");
    },
    power() {
      if (siteOff()) {
        chrome.storage.local.set({ disabledSites: stored.disabledSites.filter((s) => s !== A.id) });
        return toast("🔒 Privacy blur on for this site");
      }
      savePatch({ enabled: !settings.enabled });
      toast(settings.enabled ? "Privacy blur off" : "🔒 Privacy blur on");
    },
    list() {
      savePatch({ blurList: !settings.blurList });
      toast(settings.blurList ? "👁 Chat list unblurred" : "🔒 Chat list blurred");
    },
    input() {
      savePatch({ blurInput: !settings.blurInput });
      toast(settings.blurInput ? "👁 Typing unblurred" : "🔒 Typing blurred");
    },
  };

  // Whatever box you type in inside the open chat counts as the message input, even
  // when the site hides it where A.inputs() can't find it (Reddit draws it deep inside
  // nested components, possibly in a closed shadow root: then the outermost reachable
  // element is what gets focus, and blurring it blurs the box).
  const editable = (el, main, foot) =>
    el instanceof Element &&
    (el.isContentEditable || el.localName === "textarea" ||
      (el.localName === "input" && /^(text|search|)$/.test(el.type || "")) ||
      (el.localName.includes("-") && !el.shadowRoot && inCompose(el, main, foot))); // closed component in the compose area
  // The compose area: the site's footer, or (not found) a small box at the bottom of the chat.
  function inCompose(el, main, foot) {
    if (foot) return deepContains(foot, el);
    const r = el.getBoundingClientRect(), m = main.getBoundingClientRect();
    return r.height < 200 && r.top > m.top + m.height * 0.6;
  }
  // Any other text field you type in (search bars, comment boxes) is blurred too while
  // "Blur what I'm typing" is on: [data-wab-typed], blurred whatever the chat's state.
  var typedEls = new Set(); // var: applySettings may run before this line
  const typable = (el) =>
    el instanceof Element &&
    !own(el) &&
    (el.isContentEditable || el.localName === "textarea" ||
      (el.localName === "input" && /^(text|search|email|url|tel|)$/.test(el.type || "")));
  // Some fields are an invisible input with the text drawn next to it (Reddit's search
  // is a 0-px-wide textarea): then blur the nearest visible field around it.
  function typedBox(el) {
    let box = el;
    for (let i = 0; i < 5; i++) {
      const r = box.getBoundingClientRect();
      if (r.height > 160 || r.width > 900) break; // too big to be the field itself
      if (r.width >= 40 && r.height >= 12) return box;
      const up = box.parentElement || box.getRootNode().host;
      if (!up || up === document.body) break;
      box = up;
    }
    return el;
  }
  // The on / off state goes on the field itself (data-wab-typed="on hover"): inside
  // nested shadow roots, styles keyed to the page's html class don't reliably update.
  const typedState = () =>
    settings.enabled && settings.blurInput ? (settings.revealOnHover ? "on hover" : "on") : "off";
  function styleTyped() {
    if (!typedEls) return;
    const state = typedState();
    for (const el of typedEls) {
      if (!el.isConnected) typedEls.delete(el);
      else {
        if (el.getAttribute("data-wab-typed") !== state) el.setAttribute("data-wab-typed", state);
        styleShadow(el);
      }
    }
  }
  window.addEventListener(
    "focusin",
    (e) => {
      const el = e.composedPath()[0];
      if (!(el instanceof Element) || el.hasAttribute("data-wab-input") || el.hasAttribute("data-wab-typed")) return;
      const main = A.kind !== "feed" && A.main?.();
      const foot = main && A.footer?.();
      if (main && editable(el, main, foot) && (deepContains(main, el) || (foot && deepContains(foot, el)))) return mark([el], "data-wab-input");
      if (!typable(el)) return;
      const box = typedBox(el);
      if (box.hasAttribute("data-wab-typed")) return;
      typedEls.add(box);
      box.setAttribute("data-wab-typed", typedState());
      styleShadow(box);
    },
    true
  );

  // On sites that sometimes draw the page in an iframe (LinkedIn) the extension runs in
  // every frame; frames holding no chat leave shortcuts and popup messages to the one that does.
  const quiet = () => A.allFrames && !A.rows().length && !A.main();

  // Shortcuts, remappable in the popup. If Chrome itself also binds a key to the
  // extension (chrome://extensions/shortcuts), the page never sees that key and the
  // command arrives from background.js instead.
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || !(e.altKey || e.ctrlKey || e.metaKey)) return;
      const combo = wabComboFromEvent(e);
      const map = stored.shortcuts || WAB_DEFAULTS.shortcuts;
      const action = Object.keys(ACTIONS).find((a) => map[a] && map[a] === combo);
      if (!action || quiet()) return;
      e.preventDefault();
      e.stopPropagation();
      // After the extension is reloaded or updated, the copy still running in an already
      // open tab is cut off from it (storage calls fail): say so instead of doing nothing.
      if (!chrome.runtime?.id) return toast("Peekless was updated: reload this tab");
      ACTIONS[action]();
    },
    true
  );

  // ---------- Startup ----------
  // `stored` is everything in storage; `settings` is what applies on this site
  // (shared settings overlaid with this site's own copy, if it has one).
  let stored = { ...WAB_DEFAULTS };
  // "Off on this site" in the popup: the site's settings, switched off.
  const siteOff = () => (stored.disabledSites || []).includes(A.id);
  const effective = () => {
    const s = wabEffective(stored, A.id);
    return siteOff() ? { ...s, enabled: false } : s;
  };
  chrome.storage.local.get(null, (all) => {
    stored = { ...WAB_DEFAULTS, ...all };
    settings = effective();
    applySettings();
    startObserving();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [k, { newValue }] of Object.entries(changes)) {
      if (newValue === undefined) stored[k] = WAB_DEFAULTS[k];
      else stored[k] = newValue;
    }
    const wasEnabled = settings.enabled;
    settings = effective();
    if (settings.enabled !== wasEnabled) animateNextChange();
    applySettings();
  });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (quiet()) return;
    if (msg?.type === "wab-action" && ACTIONS[msg.action]) ACTIONS[msg.action]();
    if (msg?.type === "wab-current-chat") {
      const cur = resolveCurrent();
      reply(cur ? { site: A.id, key: cur.key, name: cur.name } : { site: A.id });
    }
    if (msg?.type === "wab-toast") toast(msg.text);
    if (msg?.type === "wab-toggle-thread") {
      toggleThread();
      reply({ blurred: mainBlur });
    }
  });
})();
