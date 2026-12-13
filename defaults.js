// Shared default settings (loaded by background.js, popup.html and the content script).
const WAB_DEFAULTS = {
  enabled: true,
  scope: "all", // "all" = blur every chat, "private" = only chats in privateChats
  blurList: true, // chat list in the sidebar (names, previews, photos)
  blurMessages: true, // messages in the open chat
  blurHeader: true, // name + photo at the top of the open chat
  blurInput: false, // the text you are typing
  revealOnHover: true, // hovering a chat in the list / the header reveals it
  msgReveal: "message", // "message" = hovered bubble, "spotlight" = text under cursor, "off"
  spotlightSize: 110, // px, width of the spotlight
  avatarMode: "blur", // "blur" (revealed on hover) | "always" | "emoji" | "number"
  namePeek: false, // stealth modes: hovering the open chat's header reveals its name (not the photo)
  blurWhenAway: false, // blur the whole page when the window loses focus
  idleBlur: 0, // seconds without mouse / keyboard activity before the whole page blurs; 0 = never
  hideTitle: true, // replace the tab title (chat names, mail subjects) with the site's name
  disguiseTab: false, // tab shows "New Tab" and a grey Peekless logo: no site name, no site logo
  autoDetect: false, // Peekless Detect: blur emails, phone numbers, cards, IBANs, keys found in the page
  detectTypes: { email: true, phone: true, card: true, iban: true, key: true }, // which of those (shared)
  blurAmount: 6, // px
  videoReveal: "follow", // spotlight over a video/GIF: follow (the cursor) | whole (reveal the whole video)
  blurStyle: "blur", // blur | frosted (blur + grey, washed out) | redact (covered with the page colour)
  blurProfile: true, // Telegram: profile side panel of the open chat
  blurStories: true, // stories bars (show contacts' faces and names)
  blurFeed: true, // Facebook / Instagram / Reddit feeds: blur posts
  privateChats: [], // WhatsApp: chat names
  customCodes: {}, // WhatsApp: normalized chat name -> { code, color }
  tgPrivateChats: [], // Telegram: [{ key, name }] (key = "tg:<peer id>", or a name added by hand)
  tgCustomCodes: {}, // Telegram: key -> { code, color }
  siteOverrides: {}, // site -> its own copy of WAB_SITE_KEYS, or absent = use shared settings
  disabledSites: [], // built-in site ids the extension is switched off on ("Off on this site")
  // Websites you set up yourself: hostname -> { enabled, rules: [{ selector, reveal: "hover" | "never" }] }
  customSites: {},
  // Keyboard shortcuts (shared by all sites), remappable in the popup. "" = none.
  shortcuts: { chat: "Alt+Shift+B", spotlight: "Alt+Shift+S", power: "Alt+Shift+P", list: "Alt+Shift+L", input: "Alt+Shift+I" },
};

const WAB_SHORTCUT_LABELS = {
  chat: "Blur / unblur the open chat",
  spotlight: "Spotlight on / off",
  power: "Extension on / off",
  list: "Blur / unblur the chat list",
  input: "Blur what I'm typing on / off",
};

// "Ctrl+Alt+Shift+Meta+<key>" from a keydown event; the key comes from its position
// (e.code), so Alt/Shift don't change it (Alt+Shift+B, not Alt+Shift+ı). null for a lone modifier.
function wabComboFromEvent(e) {
  const code = e.code || "";
  if (/^(Control|Alt|Shift|Meta|OS)/.test(code)) return null;
  const key = code.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "Num");
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean);
  return [...mods, key].join("+");
}

// ---------- Per-site settings ----------
// Display settings a site can have its own copy of. (Private chats and codenames
// are always per site; see WAB_SITE_STORAGE.)
const WAB_SITE_KEYS = [
  "enabled", "scope", "blurList", "blurMessages", "blurHeader", "blurInput", "revealOnHover",
  "msgReveal", "prevMsgReveal", "spotlightSize", "videoReveal", "avatarMode", "namePeek", "blurWhenAway", "blurAmount", "blurStyle",
  "blurProfile", "blurStories", "blurFeed", "idleBlur", "hideTitle", "disguiseTab", "autoDetect",
];

const wabHasOwnSettings = (settings, site) => !!(site && settings.siteOverrides && settings.siteOverrides[site]);

// The settings that apply on a site: shared settings, overlaid with the site's own copy.
function wabEffective(settings, site) {
  return wabHasOwnSettings(settings, site) ? { ...settings, ...settings.siteOverrides[site] } : settings;
}

// Turn a change made while looking at `site` into a storage patch: site-specific keys
// go into the site's own copy if it has one, everything else is shared.
function wabPatchFor(settings, site, patch) {
  if (!wabHasOwnSettings(settings, site)) return patch;
  const own = {};
  const shared = {};
  for (const [k, v] of Object.entries(patch)) (WAB_SITE_KEYS.includes(k) ? own : shared)[k] = v;
  if (!Object.keys(own).length) return shared;
  return {
    ...shared,
    siteOverrides: { ...settings.siteOverrides, [site]: { ...settings.siteOverrides[site], ...own } },
  };
}

// Give a site its own settings (starting from what it uses now), or drop them.
function wabSetOwnSettings(settings, site, on) {
  const overrides = { ...(settings.siteOverrides || {}) };
  if (on) {
    const copy = {};
    for (const k of WAB_SITE_KEYS) if (settings[k] !== undefined) copy[k] = settings[k];
    overrides[site] = copy;
  } else delete overrides[site];
  return { siteOverrides: overrides };
}

// ---------- Per-site storage ----------
// WhatsApp and Telegram keep their original storage names; newer sites use "<id>PrivateChats".
const WAB_SITE_STORAGE = {
  wa: { private: "privateChats", codes: "customCodes", label: "WhatsApp" },
  tg: { private: "tgPrivateChats", codes: "tgCustomCodes", label: "Telegram" },
  fb: { private: "fbPrivateChats", codes: "fbCustomCodes", label: "Facebook / Messenger" },
  ig: { private: "igPrivateChats", codes: "igCustomCodes", label: "Instagram" },
  dc: { private: "dcPrivateChats", codes: "dcCustomCodes", label: "Discord" },
  gm: { private: "gmPrivateChats", codes: "gmCustomCodes", label: "Google Messages" },
  sl: { private: "slPrivateChats", codes: "slCustomCodes", label: "Slack" },
  rd: { private: "rdPrivateChats", codes: "rdCustomCodes", label: "Reddit" },
  li: { private: "liPrivateChats", codes: "liCustomCodes", label: "LinkedIn" },
  gl: { private: "glPrivateChats", codes: "glCustomCodes", label: "Gmail" },
  ol: { private: "olPrivateChats", codes: "olCustomCodes", label: "Outlook" },
  tm: { private: "tmPrivateChats", codes: "tmCustomCodes", label: "Microsoft Teams" },
};

// hostname -> site id
const WAB_HOSTS = {
  "web.whatsapp.com": "wa",
  "web.telegram.org": "tg",
  "www.facebook.com": "fb",
  "facebook.com": "fb",
  "www.messenger.com": "fb",
  "messenger.com": "fb",
  "www.instagram.com": "ig",
  "instagram.com": "ig",
  "discord.com": "dc",
  "messages.google.com": "gm",
  "app.slack.com": "sl",
  "www.reddit.com": "rd",
  "reddit.com": "rd",
  "teams.live.com": "tm",
  "www.linkedin.com": "li",
  "linkedin.com": "li",
  "chat.reddit.com": "rd",
  "mail.google.com": "gl",
  "outlook.live.com": "ol",
  "outlook.office.com": "ol",
  "outlook.office365.com": "ol",
  "outlook.cloud.microsoft": "ol",
  "teams.microsoft.com": "tm",
};

// The CSS filter for blurred elements and the blur layer, per style (Blur / Frosted / Redact).
function wabFilters(style, amount) {
  const px = `${Number(amount) || 6}px`;
  return {
    px,
    filter:
      style === "frosted" ? `blur(${px}) grayscale(1) contrast(0.45) brightness(1.15)` : style === "redact" ? `blur(${px}) opacity(0.06)` : `blur(${px})`,
    backdrop: style === "frosted" ? `blur(${px}) grayscale(1) contrast(0.45)` : `blur(${px})`,
  };
}

// A website you can set up yourself: http(s) and not one of the built-in sites.
function wabCustomHost(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && !WAB_HOSTS[u.hostname] ? u.hostname : null;
  } catch {
    return null;
  }
}

function wabSiteFromUrl(url) {
  try {
    return WAB_HOSTS[new URL(url).hostname] || null;
  } catch {
    return null;
  }
}

// Private chats as [{ key, name }]. WhatsApp stores plain names (key = name).
function wabPrivateEntries(settings, site) {
  const list = settings[WAB_SITE_STORAGE[site].private] || [];
  return site === "wa" ? list.map((name) => ({ key: wabNorm(name), name })) : list;
}
function wabPrivatePatch(site, entries) {
  const value = site === "wa" ? entries.map((e) => e.name) : entries;
  return { [WAB_SITE_STORAGE[site].private]: value };
}

// ---------- Codenames (shared by the page and the popup) ----------
const WAB_EMOJI = [..."🦊🐼🐸🐙🦉🐢🦁🐝🦋🐳🌵🍄🌻🍋🍉🍒🥑🎈🎲🎸🚀⚓🔑💎🧭🎯🧩🛸🌙⭐🔥🌈🍀🐧🦄🐞🦀🐌🍩🎃"];
const WAB_COLORS = ["#e5484d", "#f76b15", "#ffb224", "#46a758", "#12a594", "#0090ff", "#3e63dd", "#6e56cf", "#ab4aba", "#d6409f", "#8d8d86", "#978365"];

const wabNorm = (s) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();

function wabHash(s) {
  let h = 2166136261;
  for (const ch of s) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// The badge for a chat: your custom choice if you made one, otherwise a stable
// emoji/number + colour derived from the chat name.
function wabCodeFor(key, mode, customCodes) {
  const custom = (customCodes || {})[wabNorm(key)] || {};
  const h = wabHash(wabNorm(key));
  const auto = mode === "number" ? String(10 + ((h >>> 8) % 90)) : WAB_EMOJI[h % WAB_EMOJI.length];
  return {
    code: custom.code || auto,
    color: custom.color || WAB_COLORS[(h >>> 16) % WAB_COLORS.length],
    custom: !!(custom.code || custom.color),
  };
}

// ---------- Custom website groups ----------
// customSites[host] = { enabled, rules: [{ selector, reveal: "hover"|"spotlight"|"never", group }],
//   groups: [{ id, name, key, off }] }. Each group can be switched on / off with its own shortcut.
// Sites saved before groups existed get one group, "Main", holding every rule.
function wabGroups(site) {
  return site && Array.isArray(site.groups) && site.groups.length ? site.groups : [{ id: "main", name: "Main", key: "", off: false }];
}
function wabRuleGroup(site, rule) {
  const groups = wabGroups(site);
  return groups.some((g) => g.id === rule.group) ? rule.group : groups[0].id;
}

// ---------- Tab title and idle blur (content.js and custom-content.js) ----------
// The tab title shows chat names and mail subjects in the tab strip, in screen shares and in
// the window switcher, even while the page itself is blurred. While masked, whatever title the
// site sets is kept aside and replaced with `mask`; an unread count in front, "(3) …", is kept.
function wabTitleGuard() {
  let mask = null;
  let real = "";
  let exact = false; // disguise: the mask alone, without the site's unread count
  const masked = () => {
    const unread = exact ? "" : (real.match(/^\(\d+\+?\)\s*/) || [""])[0];
    return unread + mask;
  };
  const put = () => {
    if (mask !== null && document.title !== masked()) document.title = masked();
  };
  const watch = new MutationObserver(() => {
    if (mask === null || document.title === masked()) return;
    real = document.title; // the site changed it: remember, then mask again
    put();
  });
  const start = () => {
    if (!document.head) return document.addEventListener("DOMContentLoaded", start, { once: true });
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
  };
  start();
  return {
    set(next, { plain = false } = {}) {
      if (next === mask && plain === exact) return;
      exact = plain;
      if (mask === null) real = document.title;
      mask = next;
      if (mask === null) document.title = real;
      else put();
    },
  };
}

// The tab's icon (favicon) replaced with a grey Peekless logo while on. The site's own icon
// links get their rel renamed (kept in data-peekless-rel) so the browser ignores them, also
// ones the site adds or updates later (WhatsApp redraws its icon with an unread badge).
const WAB_PLAIN_ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    // The Peekless eye in greys: discreet in the tab strip, in light and dark themes.
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect x="4" y="4" width="120" height="120" rx="28" fill="#80868b"/>' +
      '<clipPath id="t"><rect width="128" height="63"/></clipPath><g clip-path="url(#t)"><path d="M16 63C34 33 94 33 112 63Z" fill="#fff"/>' +
      '<circle cx="64" cy="63" r="19" fill="#5f6368"/><circle cx="64" cy="63" r="8" fill="#3c4043"/></g>' +
      '<rect x="14" y="62" width="100" height="5" rx="2.5" fill="#dadce0"/><g fill="#fff"><rect x="24" y="74" width="80" height="9" rx="4.5" opacity=".75"/>' +
      '<rect x="34" y="88" width="60" height="9" rx="4.5" opacity=".5"/><rect x="46" y="102" width="36" height="9" rx="4.5" opacity=".3"/></g></svg>'
  );
function wabIconGuard() {
  const ICONS = 'link[rel~="icon" i], link[rel="apple-touch-icon" i], link[rel="mask-icon" i]';
  const own = document.createElement("link");
  own.rel = "icon";
  own.href = WAB_PLAIN_ICON;
  own.setAttribute("data-peekless", "");
  let on = false;
  const hideSite = () => {
    for (const l of document.querySelectorAll(ICONS)) {
      if (l === own) continue;
      l.setAttribute("data-peekless-rel", l.getAttribute("rel"));
      l.setAttribute("rel", "peekless-hidden-icon");
    }
    if (document.head && (own.parentNode !== document.head || own.nextElementSibling)) document.head.appendChild(own);
  };
  const watch = new MutationObserver(() => on && hideSite());
  const start = () => {
    if (!document.head) return document.addEventListener("DOMContentLoaded", () => on && start(), { once: true });
    hideSite();
    watch.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["rel", "href"] });
  };
  return {
    set(next) {
      if (next === on) return;
      on = next;
      if (on) return start();
      watch.disconnect();
      own.remove();
      for (const l of document.querySelectorAll("link[data-peekless-rel]")) {
        l.setAttribute("rel", l.getAttribute("data-peekless-rel"));
        l.removeAttribute("data-peekless-rel");
        const href = l.getAttribute("href"); // nudge the browser to show it again
        if (href) l.setAttribute("href", href);
      }
    },
  };
}

// Calls onIdle(true) after `seconds` without mouse, keyboard, wheel or touch input in the
// page, and onIdle(false) at the next input. set(0) switches it off.
function wabIdleWatch(onIdle) {
  let seconds = 0;
  let last = Date.now();
  let idle = false;
  const active = () => {
    last = Date.now();
    if (idle) {
      idle = false;
      onIdle(false);
    }
  };
  for (const t of ["mousemove", "mousedown", "keydown", "wheel", "touchstart"])
    window.addEventListener(t, active, { capture: true, passive: true });
  setInterval(() => {
    if (!seconds || idle || Date.now() - last < seconds * 1000) return;
    idle = true;
    onIdle(true);
  }, 1000);
  return {
    set(s) {
      seconds = Number(s) || 0;
      if (!seconds && idle) active();
      last = Date.now();
    },
  };
}

// ---------- "Switch away" / idle cover (content.js and custom-content.js) ----------
// One element of its own over the whole window, instead of a filter on the page: a filter
// on the page's elements moves fixed-position layers inside them (the message blur layer
// jumped away and stayed off until the next scroll) and only ever blurred at one strength.
// The cover follows the Style: blur and frosted blur everything behind it strongly; redact
// covers it with the page's own colour, so nothing shows through.
function wabAwayCover() {
  const host = document.createElement("peekless-cover");
  host.setAttribute("aria-hidden", "true");
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `<style>
    :host { all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important;
      display: flex !important; align-items: center !important; justify-content: center !important; pointer-events: none !important; }
    .badge { display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 8px; border-radius: 999px;
      background: rgba(11, 59, 79, 0.92); color: #fff; font: 600 14px/1 system-ui, sans-serif; letter-spacing: -0.01em;
      box-shadow: 0 8px 30px rgba(0, 0, 0, 0.25); }
  </style>
  <div class="badge"><svg width="28" height="28" viewBox="0 0 128 128" aria-hidden="true"><rect x="4" y="4" width="120" height="120" rx="28" fill="#1F8A9E"/><clipPath id="t"><rect width="128" height="63"/></clipPath><g clip-path="url(#t)"><path d="M16 63C34 33 94 33 112 63Z" fill="#fff"/><circle cx="64" cy="63" r="19" fill="#0B3B4F"/></g><rect x="14" y="62" width="100" height="5" rx="2.5" fill="#fff"/><g fill="#fff"><rect x="24" y="74" width="80" height="9" rx="4.5" opacity=".75"/><rect x="34" y="88" width="60" height="9" rx="4.5" opacity=".5"/></g></svg>Hidden by peekless</div>`;
  const look = document.createElement("style"); // background + blur for the current Style
  shadow.append(look);
  const pageColour = () => {
    for (const n of [document.body, document.documentElement]) {
      const m = n && getComputedStyle(n).backgroundColor.match(/rgba?\(([^)]+)\)/);
      const p = m ? m[1].split(",").map(parseFloat) : null;
      if (p && (p.length < 4 || p[3] > 0.9)) return `rgb(${p[0]}, ${p[1]}, ${p[2]})`;
    }
    return matchMedia("(prefers-color-scheme: dark)").matches ? "rgb(24, 24, 24)" : "rgb(255, 255, 255)";
  };
  return {
    set(on, style = "blur", amount = 6) {
      if (!on) return host.remove();
      const px = Math.max(24, Math.round(amount * 3));
      const bg = style === "redact" ? pageColour() : style === "frosted" ? "rgba(128, 128, 128, 0.35)" : "rgba(128, 128, 128, 0.18)";
      const f = style === "redact" ? "none" : style === "frosted" ? `blur(${px}px) grayscale(1) contrast(0.45) brightness(1.15)` : `blur(${px}px) saturate(0.6)`;
      look.textContent = `:host { background: ${bg} !important; backdrop-filter: ${f} !important; -webkit-backdrop-filter: ${f} !important; }`;
      if (host.parentNode !== document.documentElement || host.nextSibling) document.documentElement.appendChild(host);
    },
  };
}

// ---------- Peekless Vault (vault.html, vault-frame.js) ----------
// A site opened in the Vault runs inside Peekless's own page (vault.html), so the address
// bar and the tab show Peekless, not the site. Everything in it starts covered, except a
// spotlight around the mouse; groups of selectors uncover parts (always, on hover or with
// a shortcut), and the deadman key shows the page only while you hold it.
const WAB_VAULT_LOOK = { style: "blur", amount: 14, spotW: 260, spotH: 150 }; // vaultLook in storage
// Deadman default: Right Alt. While a letter or Space is held, most touchpads stop ("disable
// while typing" on Linux and Windows): no pointer, no scrolling. Modifier keys don't do that.
// cover: "page" = the whole page is covered and groups show parts of it; "groups" = only the
// groups are covered (the rest of the page as usual), revealed on hover, shortcut or deadman.
const WAB_VAULT_SITE = { cover: "page", groups: [], deadman: { on: false, key: "AltRight", show: "all" } }; // vaultSites[host]
// What a group's mode means, for each cover.
const WAB_VAULT_MODES = {
  page: [["hover", "Show on hover"], ["visible", "Always show"], ["toggle", "Show with a shortcut"]],
  groups: [["hover", "Reveal on hover"], ["toggle", "Reveal with a shortcut"], ["visible", "Keep covered"]],
};
// A site's Vault settings with defaults filled in. 4.4.0 saved Space as the default key: moved
// to Right Alt unless you chose it yourself (chosen).
function wabVaultConf(site) {
  const s = site || {};
  const deadman = { ...WAB_VAULT_SITE.deadman, ...(s.deadman || {}) };
  if (deadman.key === "Space" && !deadman.chosen) deadman.key = "AltRight";
  return { ...structuredClone(WAB_VAULT_SITE), ...s, deadman };
}
// Vault settings apply to domains, with their subdomains: boards.4chan.org → "4chan.org", so
// following a link to another part of the site keeps them. A site's settings can list more
// domains (domains: ["4chan.org", "4cdn.org"]); the first one is its key in vaultSites.
// (No public-suffix list: "x.co.uk" style endings are recognized by shape; the domains can be
// edited in the Vault settings when the guess is wrong.)
function wabBaseDomain(host) {
  const p = (host || "").toLowerCase().replace(/^www\./, "").split(".");
  if (p.length <= 2 || /^\d+$/.test(p[p.length - 1])) return p.join(".");
  const [sld, tld] = p.slice(-2);
  if (tld.length === 2 && /^(co|com|net|org|gov|ac|edu|ne|or|go|gob|nic)$/.test(sld)) return p.slice(-3).join(".");
  return p.slice(-2).join(".");
}
const wabDomainMatch = (host, d) => !!host && !!d && (host === d || host.endsWith("." + d));
// Which entry of vaultSites applies to a host: the one with the longest matching domain, or
// (none yet) the host's base domain, which is where new settings go.
function wabVaultKey(sites, host) {
  let best = null;
  let len = -1;
  for (const [k, c] of Object.entries(sites || {}))
    for (const d of (c && c.domains) || [k]) if (wabDomainMatch(host, d) && d.length > len) [best, len] = [k, d.length];
  return best || wabBaseDomain(host);
}
// Settings from 4.4–4.5.0 were keyed by the exact host: move them to the base domain.
function wabVaultMigrate(sites) {
  const out = {};
  const old = [];
  for (const [k, c] of Object.entries(sites || {})) (c && c.domains ? (out[k] = c) : old.push([k, c]));
  for (const [k, c] of old) {
    const base = wabBaseDomain(k);
    if (!out[base]) out[base] = { ...c, domains: [base] };
  }
  return out;
}
// What letting go of the deadman key does: "page" = hide the whole page behind the Peekless
// screen, pause and mute; "normal" = back to the usual cover (whole page with the spotlight,
// or only your groups blurred). Not set: "page" when the whole page is covered, "normal" when
// only groups are (what 4.5 did).
const wabDeadmanRelease = (c) => (c.deadman && c.deadman.release) || (c.cover === "groups" ? "normal" : "page");
const wabIsModifierCode = (code) => /^(Alt|Control|Shift|Meta)(Left|Right)$/.test(code || "");
// True in the page shown inside the Vault (its frame, not frames nested in it).
function wabInVault() {
  try {
    const a = location.ancestorOrigins;
    return !!a && a.length === 1 && a[0] === chrome.runtime.getURL("").replace(/\/$/, "");
  } catch {
    return false;
  }
}
// "Space", "Right Alt", "Q"… for a KeyboardEvent.code.
function wabKeyName(code) {
  const m = /^(Control|Alt|Shift|Meta)(Left|Right)$/.exec(code || "");
  if (m) return `${m[2]} ${m[1] === "Control" ? "Ctrl" : m[1]}`;
  return (code || "").replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "Num ") || "—";
}
