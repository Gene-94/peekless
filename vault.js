// Peekless Vault: the page a vaulted site runs in (see vault-frame.js for the part inside
// the site). The address bar shows this page, vault.html#<token>; the site's address is
// kept in chrome.storage.session under the token (memory only, gone when Chrome closes),
// so a reload comes back to it without the address ever being in the URL or history.
const $ = (id) => document.getElementById(id);
const frame = $("site");
const QUICK = [
  ["WhatsApp", "https://web.whatsapp.com/"],
  ["Telegram", "https://web.telegram.org/"],
  ["Messenger", "https://www.messenger.com/"],
  ["Instagram", "https://www.instagram.com/direct/inbox/"],
  ["Discord", "https://discord.com/app"],
  ["Messages", "https://messages.google.com/web/"],
  ["Slack", "https://app.slack.com/client"],
  ["Gmail", "https://mail.google.com/"],
  ["Outlook", "https://outlook.live.com/mail/"],
  ["Reddit", "https://www.reddit.com/"],
  ["LinkedIn", "https://www.linkedin.com/messaging/"],
];

let tabId = null;
let frameId = null; // the site's frame, once vault-frame.js says hello
let token = location.hash.slice(1) || "";
let current = ""; // the site's address
let covered = false; // vault-frame.js is running in the site (so it is covered)
let away = false;
let locked = false;
let weMuted = false;
let look = { ...WAB_VAULT_LOOK, away: true };
// Each site's Vault settings (cover, groups, deadman). Kept in chrome.storage.session
// (memory, gone when Chrome closes); a favourite's are also kept inside the encrypted
// favourites, so nothing on disk says which sites you open in the Vault.
let sites = {};
const host = () => {
  try {
    return new URL(current).host;
  } catch {
    return "";
  }
};

function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2600);
}
const toFrame = (msg) =>
  frameId === null ? Promise.resolve() : chrome.tabs.sendMessage(tabId, { vaultTo: true, ...msg }, { frameId }).catch(() => {});

// ---------- opening sites ----------
function normalize(input) {
  let s = (input || "").trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : null;
  } catch {
    return null;
  }
}
const originOf = (url) => new URL(url).origin + "/*";
// Access is asked for the whole domain with its subdomains (youtube.com → www., m., consent.…),
// since sites redirect between them; an IP address or localhost gets just itself.
const domainPattern = (url) => {
  const u = new URL(url);
  const base = wabBaseDomain(u.hostname);
  return base.includes(".") && !/^[\d.]+$/.test(base) ? `${u.protocol}//*.${base}/*` : originOf(url);
};
async function remember(url) {
  if (!token) {
    token = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    history.replaceState(null, "", "#" + token);
  }
  await chrome.storage.session.set({ ["vault:" + token]: url });
}

async function openSite(input) {
  const url = normalize(input);
  if (!url) return toast("That doesn't look like a web address");
  current = url;
  await remember(url);
  document.body.classList.remove("home");
  $("home").hidden = true;
  $("addr").value = "";
  $("addr").blur();
  renderStar();
  renderDrawer();
  // Peekless needs access to the site to let it open inside the Vault (and to cover it).
  if (!(await chrome.permissions.contains({ origins: [originOf(url)] })) && !(await chrome.permissions.contains({ origins: [domainPattern(url)] }))) {
    frame.src = "about:blank"; // don't leave the previous site behind the question
    frameId = null;
    covered = false;
    return askAccess(url);
  }
  load(url);
}
function load(url) {
  covered = false;
  frameId = null;
  shield("Opening…");
  frame.hidden = false;
  frame.src = url;
}
function askAccess(url) {
  const h = new URL(url).host;
  shield(`Peekless needs your OK to open ${wabBaseDomain(h)} (and its subdomains) in the Vault. Chrome will ask you once.`, [
    [
      "Allow",
      async () => {
        const ok = await chrome.permissions.request({ origins: [domainPattern(url)] }).catch(() => false);
        if (!ok) return toast("Not allowed: the site can't open in the Vault");
        await chrome.runtime.sendMessage({ type: "vault-sync" }); // registers vault-frame.js for it
        load(url);
      },
      true,
    ],
    ["Back", goHome],
  ]);
}
function goHome() {
  current = "";
  covered = false;
  frameId = null;
  frame.src = "about:blank";
  frame.hidden = true;
  $("shield").hidden = true;
  $("home").hidden = false;
  document.body.classList.add("home");
  if (token) chrome.storage.session.remove("vault:" + token);
  token = "";
  history.replaceState(null, "", location.pathname);
  setMuted(false);
  $("drawer").hidden = true;
  renderFav();
  setTimeout(() => $("addr2").focus(), 0);
}

// The site's frame loaded but vault-frame.js didn't say hello: the site refused to open
// inside the Vault, or it's an address Peekless has no access to (a link to another site).
frame.addEventListener("load", () => {
  if (frame.hidden || !current) return;
  setTimeout(() => {
    if (covered || frame.hidden) return;
    const h = host();
    shield(`${h || "This page"} didn't open in the Vault. Some sites refuse to run inside another page, or Peekless may need your OK for this address.`, [
      ["Allow access", () => askAccess(current), true],
      ["Try again", () => load(current)],
      ["Back", goHome],
    ]);
  }, 1500);
});

// ---------- the shield: over the site until it's covered, and while away / locked ----------
function shield(text, buttons = []) {
  $("shield").classList.remove("soft");
  $("shieldText").textContent = text;
  const box = $("shieldBtns");
  box.textContent = "";
  for (const [label, fn, primary] of buttons) {
    const b = document.createElement("button");
    b.className = primary ? "primary" : "tool";
    b.textContent = label;
    b.onclick = fn;
    box.append(b);
  }
  $("shield").hidden = false;
}
let lastMouse = null;
// Between two pages of the site: blur whatever is in the frame until the next page is covered.
// (Only if it takes long, say a link to a site Peekless can't open here, the frame's load
// handler shows the full message.)
function softShield() {
  shield("");
  $("shield").classList.add("soft");
}
function refreshShield() {
  if (!current || frame.hidden) return;
  if (locked) return; // the lock screen is shown by setLocked
  if (away) return shield("Hidden while you're in another window.");
  if (covered) $("shield").hidden = true;
}

// ---------- messages from vault-frame.js ----------
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg?.vault || sender.tab?.id !== tabId || sender.id !== chrome.runtime.id) return;
  if (msg.t === "hi") {
    frameId = sender.frameId;
    covered = true;
    if (msg.url && msg.url !== current) {
      current = msg.url;
      remember(current);
      renderStar();
      renderDrawer();
    }
    toFrame({ t: "away", on: away });
    toFrame({ t: "lock", on: locked });
    pushConf();
    if (lastMouse) toFrame({ t: "mouse", ...lastMouse });
    refreshShield();
  } else if (msg.t === "bye" && sender.frameId === frameId) {
    covered = false;
    lastMouse = { mx: msg.mx, my: msg.my, inside: msg.inside };
    if (!locked && !away) softShield(); // between pages: a blur, not the Peekless screen
  } else if (msg.t === "state") {
    setMuted(!!msg.muted);
  } else if (msg.t === "open") {
    chrome.runtime.sendMessage({ type: "vault-open", url: msg.url });
  } else if (msg.t === "picked") {
    if (msg.group) addSelector(msg.group, msg.sel);
    else {
      const c = conf();
      const g = { id: "g" + Date.now().toString(36), name: `Group ${c.groups.length + 1}`, mode: msg.mode || "hover", key: "", sel: [msg.sel] };
      saveConf({ groups: [...c.groups, g] });
      renderDrawer();
      if (g.mode === "toggle") {
        $("drawer").hidden = false; // set its shortcut
        capturing = g.id;
        renderDrawer();
        return toast("Now press the shortcut for this group");
      }
    }
    toast(`${conf().cover === "groups" ? "Blurring" : "Showing"} ${msg.n} element${msg.n === 1 ? "" : "s"} with this group`);
  }
});

async function setMuted(on) {
  if (tabId === null) return;
  if (on && !weMuted) {
    const t = await chrome.tabs.get(tabId);
    if (t.mutedInfo?.muted) return; // already muted by you: leave it to you
    weMuted = true;
    chrome.tabs.update(tabId, { muted: true });
  } else if (!on && weMuted) {
    weMuted = false;
    chrome.tabs.update(tabId, { muted: false });
  }
}

// ---------- away: another window or tab has focus ----------
function checkAway() {
  const now = !!look.away && !!current && (!document.hasFocus() || document.visibilityState !== "visible");
  if (now === away) return;
  away = now;
  toFrame({ t: "away", on: away });
  refreshShield();
}
setInterval(checkAway, 250);
addEventListener("blur", () => setTimeout(checkAway, 0));
addEventListener("focus", checkAway);
document.addEventListener("visibilitychange", checkAway);

// ---------- Lock: hide now, pause, mute; unlocking asks for the passkey if there is one ----------
async function setLocked(on) {
  locked = on;
  $("lock").classList.toggle("on", on);
  $("lock").textContent = on ? "Locked" : "Lock";
  toFrame({ t: "lock", on });
  if (on) {
    setMuted(true);
    const hasPin = !!(await chrome.storage.local.get("vaultFav")).vaultFav;
    shield(hasPin ? "Locked. Enter your passkey to unlock." : "Locked.", [["Unlock", () => unlockPrompt(hasPin), true]]);
  } else {
    setMuted(false);
    $("shield").hidden = true;
    if (current && !covered) shield("Opening…");
    refreshShield();
  }
}
function unlockPrompt(hasPin) {
  if (!hasPin) return setLocked(false);
  const box = $("shieldBtns");
  box.innerHTML = '<form class="pin-row" id="unlockForm"><input type="password" inputmode="numeric" maxlength="12" placeholder="Passkey" id="unlockPin"><button class="primary">Unlock</button></form>';
  $("unlockPin").focus();
  $("unlockForm").onsubmit = async (e) => {
    e.preventDefault();
    const ok = await favOpen($("unlockPin").value).then(() => true, () => false);
    if (ok) {
      setLocked(false);
      adoptFavSettings();
    }
    else {
      $("unlockPin").value = "";
      $("shieldText").textContent = "Wrong passkey.";
    }
  };
}
$("lock").onclick = () => setLocked(!locked);

// ---------- keys pressed in the bar go to the site (deadman, group shortcuts) ----------
let capturing = null; // a key being chosen in the settings
const typing = (t) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
for (const type of ["down", "up"])
  addEventListener("key" + type, (e) => {
    if (capturing) return;
    if (typing(e.target) && e.code === "Space") return;
    const d = conf().deadman;
    if (d.on && e.code === d.key) e.preventDefault();
    toFrame({ t: "key", type, code: e.code, repeat: e.repeat, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey });
  });

// ---------- favourites, behind a passkey ----------
// Stored encrypted (AES-GCM, key from the passkey with PBKDF2): without the passkey the
// list can't be read, even from the extension's storage. A short passkey keeps out people
// at your computer; it isn't meant to stop a determined attacker with a copy of your disk.
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let favKey = null; // CryptoKey while unlocked (this tab only)
let favs = [];
let favSalt = null;
let fails = 0;
let waitUntil = 0;
async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
}
async function favOpen(pin) {
  const { vaultFav } = await chrome.storage.local.get("vaultFav");
  if (!vaultFav) throw new Error("none");
  if (Date.now() < waitUntil) throw new Error("wait");
  const salt = unb64(vaultFav.salt);
  const key = await deriveKey(pin, salt);
  try {
    const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(vaultFav.iv) }, key, unb64(vaultFav.data));
    favs = JSON.parse(new TextDecoder().decode(data));
    favKey = key;
    favSalt = salt;
    fails = 0;
    return favs;
  } catch {
    fails++;
    if (fails >= 3) waitUntil = Date.now() + 1000 * 2 ** Math.min(fails - 2, 8); // 2s, 4s, 8s…
    throw new Error("wrong");
  }
}
async function favSave() {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, favKey, new TextEncoder().encode(JSON.stringify(favs)));
  await chrome.storage.local.set({ vaultFav: { salt: b64(favSalt), iv: b64(iv), data: b64(data) } });
}
// Change the favourites starting from what's stored now (another Vault tab may have
// changed them), then save. Serialized, so two changes don't overwrite each other.
let favQueue = Promise.resolve();
function favUpdate(fn) {
  favQueue = favQueue
    .then(async () => {
      if (!favKey) return;
      const { vaultFav } = await chrome.storage.local.get("vaultFav");
      if (vaultFav) {
        const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(vaultFav.iv) }, favKey, unb64(vaultFav.data));
        favs = JSON.parse(new TextDecoder().decode(data));
      }
      favs = fn(favs);
      await favSave();
    })
    .catch((e) => console.warn("Peekless: favourites", e));
  return favQueue;
}
async function favCreate(pin) {
  favSalt = crypto.getRandomValues(new Uint8Array(16));
  favKey = await deriveKey(pin, favSalt);
  favs = [];
  await favSave();
}

async function renderFav() {
  const { vaultFav } = await chrome.storage.local.get("vaultFav");
  const form = $("pinForm");
  const setUp = !vaultFav;
  form.hidden = !!favKey;
  $("favList").hidden = !favKey || !favs.length;
  $("favEmpty").hidden = !favKey || !!favs.length;
  $("favTools").hidden = !favKey;
  $("favState").textContent = favKey ? "Unlocked in this tab" : setUp ? "" : "🔒 Locked";
  if (!favKey) {
    $("pin2").hidden = !setUp;
    $("pinGo").textContent = setUp ? "Set passkey" : "Unlock";
    $("pinReset").hidden = setUp;
    $("pinHint").textContent = setUp
      ? "Choose a short passkey (4 to 12 digits) to lock your favourites. It's also asked when you unlock a locked Vault."
      : "Enter your passkey to see your favourites.";
    return;
  }
  const list = $("favList");
  list.textContent = "";
  favs.forEach((f, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<div><b></b><small></small></div><button title="Remove">✕</button>`;
    li.querySelector("b").textContent = f.name;
    li.querySelector("small").textContent = new URL(f.url).host;
    li.onclick = () => openSite(f.url);
    li.querySelector("button").onclick = async (e) => {
      e.stopPropagation();
      const url = f.url;
      await favUpdate((list) => list.filter((x) => x.url !== url));
      renderFav();
    };
    list.append(li);
  });
}
$("pinForm").onsubmit = async (e) => {
  e.preventDefault();
  const pin = $("pin").value;
  const err = $("pinErr");
  err.textContent = "";
  if (!$("pin2").hidden) {
    if (!/^\d{4,12}$/.test(pin)) return (err.textContent = "Use 4 to 12 digits");
    if (pin !== $("pin2").value) return (err.textContent = "The two don't match");
    await favCreate(pin);
  } else {
    try {
      await favOpen(pin);
    } catch (x) {
      err.textContent = x.message === "wait" ? "Too many tries: wait a few seconds" : "Wrong passkey";
      $("pin").value = "";
      return;
    }
  }
  $("pin").value = $("pin2").value = "";
  await adoptFavSettings();
  renderFav();
  renderStar();
};
$("pinReset").onclick = async () => {
  if (!confirm("Erase all Vault favourites and the passkey? This can't be undone.")) return;
  await chrome.storage.local.remove("vaultFav");
  favKey = null;
  favs = [];
  renderFav();
};
$("favLock").onclick = () => {
  favKey = null;
  favs = [];
  renderFav();
  renderStar();
};

function renderStar() {
  const on = isFavourite();
  $("star").classList.toggle("on", on);
  $("star").textContent = on ? "★" : "☆";
}
$("star").onclick = async () => {
  if (!current) return;
  if (!favKey) {
    toast("Unlock your favourites on the Vault home first");
    return;
  }
  const k = key();
  const mine = (f) => wabVaultKey(sites, hostOf(f.url)) === k;
  const i = favs.findIndex(mine);
  const name = QUICK.find(([, u]) => wabVaultKey(sites, hostOf(u)) === k)?.[0] || k;
  await favUpdate((list) => (i >= 0 ? list.filter((f) => !mine(f)) : [...list, { name, url: current, ...(sites[k] ? { conf: sites[k] } : {}) }]));
  renderStar();
  renderDrawer();
  toast(i >= 0 ? "Removed from favourites" : "Saved to favourites");
};

// ---------- settings ----------
// This site's entry in sites: by domain (see wabVaultKey), so all of 4chan.org shares one.
const key = () => (current ? wabVaultKey(sites, host()) : "");
const conf = () => wabVaultConf(sites[key()]);
const saveConf = (patch) => {
  const k = key();
  if (!k) return;
  const c = conf();
  sites = { ...sites, [k]: { ...c, domains: c.domains || [k], ...patch } };
  chrome.storage.session.set({ vaultSites: sites });
  pushConf();
  keepWithFavourite(k);
};
const pushConf = () => current && toFrame({ t: "conf", conf: sites[key()] || null });
const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
};
// Is the open site (any page on its domains) a favourite?
const isFavourite = (k = key()) => !!favKey && !!k && favs.some((f) => wabVaultKey(sites, hostOf(f.url)) === k);
// A favourite site's settings go into the encrypted favourites too.
function keepWithFavourite(k) {
  if (!k || !isFavourite(k) || !sites[k]) return;
  favUpdate((list) => list.map((f) => (wabVaultKey(sites, hostOf(f.url)) === k ? { ...f, conf: sites[k] } : f)));
}
// After unlocking: the favourites' settings apply, and settings saved by older versions
// (vaultSites in local storage, readable on disk) move into them and are deleted from disk.
async function adoptFavSettings() {
  const { vaultSites: legacy } = await chrome.storage.local.get("vaultSites");
  const { vaultSites: now = {} } = await chrome.storage.session.get("vaultSites");
  const fromFavs = wabVaultMigrate(Object.fromEntries(favs.filter((f) => f.conf).map((f) => [f.conf.domains?.[0] || hostOf(f.url), f.conf])));
  sites = { ...wabVaultMigrate(legacy), ...fromFavs, ...wabVaultMigrate(now) };
  await chrome.storage.session.set({ vaultSites: sites });
  await favUpdate((list) =>
    list.map((f) => {
      const c = sites[wabVaultKey(sites, hostOf(f.url))];
      return c ? { ...f, conf: c } : f;
    })
  );
  if (legacy) await chrome.storage.local.remove("vaultSites");
  pushConf();
  renderDrawer();
}
const saveLook = (patch) => {
  look = { ...look, ...patch };
  chrome.storage.local.set({ vaultLook: look });
};

function renderDrawer() {
  for (const b of $("styleSeg").children) b.classList.toggle("on", b.dataset.v === look.style);
  $("amount").value = look.amount;
  $("amountVal").textContent = look.amount + " px";
  $("spot").value = look.spotW;
  $("spotVal").textContent = look.spotW + " px";
  $("awayOn").checked = !!look.away;
  const c = conf();
  $("drHost").textContent = "";
  if (document.activeElement !== $("scope")) $("scope").value = (c.domains || [key()]).join(", ");
  $("dmOn").checked = c.deadman.on;
  $("dmKey").textContent = capturing === "dm" ? "Press a key…" : wabKeyName(c.deadman.key);
  $("dmKey").classList.toggle("wait", capturing === "dm");
  const show = $("dmShow");
  show.textContent = "";
  show.append(new Option("The whole page", "all"));
  show.append(new Option("The spotlight and my groups", "spot"));
  for (const g of c.groups) show.append(new Option(`Only “${g.name}”`, g.id));
  show.value = c.deadman.show === "spot" || c.groups.some((g) => g.id === c.deadman.show) ? c.deadman.show : "all";
  $("dmWarn").hidden = !c.deadman.on || wabIsModifierCode(c.deadman.key);
  $("coverSel").value = c.cover === "groups" ? "groups" : "page";
  $("confNote").textContent = isFavourite()
    ? "★ Saved with your favourites, encrypted with your passkey."
    : favKey
      ? "Kept until Chrome closes. Save the site with ☆ to keep its settings (encrypted with your favourites)."
      : "Kept until Chrome closes. A favourite's settings are kept with it: unlock your favourites on the Vault home, then ☆.";
  $("coverHint").textContent =
    c.cover === "groups"
      ? "Only your groups are blurred; the rest of the page is as usual. Each group reveals on hover, with its shortcut, or only while you hold the deadman key."
      : "Everything is covered except the spotlight. A group uncovers what its selectors match: always, while the mouse is over it, or with its shortcut.";
  $("dmText").textContent = "Look only while I hold a key";
  $("dmRelease").value = wabDeadmanRelease(c);
  $("dmRelease").options[1].textContent = c.cover === "groups" ? "Blur my groups again" : "Back to the cover with the spotlight";
  $("dmAfter").textContent =
    wabDeadmanRelease(c) === "page"
      ? "The whole page is hidden behind the Peekless screen, its videos and sounds pause and the tab is muted, until you hold the key again."
      : c.cover === "groups"
        ? "Your groups are blurred again; the rest of the page stays as it is."
        : "The page goes back to being covered, with the spotlight following the mouse.";
  $("dead").classList.toggle("on", c.deadman.on);
  $("deadLabel").textContent = c.deadman.on ? `Hold ${wabKeyName(c.deadman.key)}` : "Deadman off";
  renderGroups(c);
}
for (const b of $("styleSeg").children) b.onclick = () => (saveLook({ style: b.dataset.v }), renderDrawer());
$("amount").oninput = (e) => (saveLook({ amount: +e.target.value }), renderDrawer());
$("spot").oninput = (e) => (saveLook({ spotW: +e.target.value, spotH: Math.round(+e.target.value * 0.58) }), renderDrawer());
$("awayOn").onchange = (e) => (saveLook({ away: e.target.checked }), checkAway());
$("dmOn").onchange = (e) => (saveConf({ deadman: { ...conf().deadman, on: e.target.checked } }), renderDrawer());
// "Applies to": which domains (with their subdomains) share this site's settings.
$("scope").onchange = (e) => {
  const list = [
    ...new Set(
      e.target.value
        .split(/[\s,]+/)
        .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^\*\./, "").replace(/^www\./, ""))
        .filter((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d))
    ),
  ];
  if (!list.some((d) => wabDomainMatch(host(), d))) {
    list.unshift(wabBaseDomain(host()));
    toast(`Kept ${list[0]}: it's the site you're on`);
  }
  const old = key();
  const c = conf();
  const next = { ...sites };
  delete next[old];
  for (const d of list) for (const [k, x] of Object.entries(next)) if ((x.domains || [k]).includes(d)) delete next[k]; // one entry per domain
  next[list[0]] = { ...c, domains: list };
  sites = next;
  chrome.storage.session.set({ vaultSites: sites });
  pushConf();
  keepWithFavourite(list[0]);
  e.target.blur();
  renderDrawer();
};
$("coverSel").onchange = (e) => (saveConf({ cover: e.target.value }), renderDrawer());
$("dmRelease").onchange = (e) => (saveConf({ deadman: { ...conf().deadman, release: e.target.value } }), renderDrawer());
$("dmShow").onchange = (e) => saveConf({ deadman: { ...conf().deadman, show: e.target.value } });
$("dead").onclick = () => {
  saveConf({ deadman: { ...conf().deadman, on: !conf().deadman.on } });
  renderDrawer();
  toast(conf().deadman.on ? `Deadman on: hold ${wabKeyName(conf().deadman.key)} to see the page` : "Deadman off");
};
$("dmKey").onclick = () => {
  capturing = "dm";
  renderDrawer();
};
$("gear").onclick = () => {
  $("drawer").hidden = !$("drawer").hidden;
  renderDrawer();
};
$("drClose").onclick = () => ($("drawer").hidden = true);

// Choosing a key: the deadman key is any single key (Space, Right Alt…); a group's
// shortcut is a combination (Alt+Shift+1).
addEventListener(
  "keydown",
  (e) => {
    if (!capturing) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === "Escape") {
      capturing = null;
      return renderDrawer();
    }
    if (capturing === "dm") {
      saveConf({ deadman: { ...conf().deadman, key: e.code, chosen: true } });
    } else {
      const combo = wabComboFromEvent(e);
      if (!combo) return; // a lone modifier: wait for the rest
      saveConf({ groups: conf().groups.map((g) => (g.id === capturing ? { ...g, key: combo } : g)) });
    }
    capturing = null;
    renderDrawer();
  },
  true
);

function renderGroups(c) {
  const box = $("groups");
  box.textContent = "";
  for (const g of c.groups) {
    const d = document.createElement("div");
    d.className = "group";
    d.innerHTML = `<div class="g-top"><input class="field name" aria-label="Group name"><button class="small del" title="Delete group">✕</button></div>
      <div class="g-mode"><select class="mode"></select><button class="keycap key" hidden></button></div>
      <ul class="sels"></ul>
      <form class="g-add"><input class="field sel" placeholder="CSS selector, or pick →" spellcheck="false"><button type="button" class="small accent pick">Pick</button></form>`;
    const name = d.querySelector(".name");
    name.value = g.name;
    name.onchange = () => saveConf({ groups: conf().groups.map((x) => (x.id === g.id ? { ...x, name: name.value.trim() || x.name } : x)) });
    d.querySelector(".del").onclick = () => {
      saveConf({ groups: conf().groups.filter((x) => x.id !== g.id) });
      renderDrawer();
    };
    const mode = d.querySelector(".mode");
    for (const [v, l] of WAB_VAULT_MODES[c.cover === "groups" ? "groups" : "page"]) mode.append(new Option(l, v));
    mode.value = g.mode;
    mode.onchange = () => {
      saveConf({ groups: conf().groups.map((x) => (x.id === g.id ? { ...x, mode: mode.value } : x)) });
      renderDrawer();
    };
    const key = d.querySelector(".key");
    key.hidden = g.mode !== "toggle";
    key.textContent = capturing === g.id ? "Press keys…" : g.key || "Set shortcut";
    key.classList.toggle("wait", capturing === g.id);
    key.onclick = () => {
      capturing = g.id;
      renderDrawer();
    };
    const ul = d.querySelector(".sels");
    (g.sel || []).forEach((s, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<code></code><button class="small" title="Remove">✕</button>`;
      li.querySelector("code").textContent = s;
      li.querySelector("code").title = s;
      li.querySelector("button").onclick = () => {
        saveConf({ groups: conf().groups.map((x) => (x.id === g.id ? { ...x, sel: x.sel.filter((_, j) => j !== i) } : x)) });
        renderDrawer();
      };
      ul.append(li);
    });
    const form = d.querySelector(".g-add");
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = form.querySelector(".sel").value.trim();
      if (!v) return;
      try {
        document.createDocumentFragment().querySelector(v); // throws on an invalid selector
      } catch {
        return toast("That isn't a valid CSS selector");
      }
      addSelector(g.id, v);
    };
    d.querySelector(".pick").onclick = () => pick(g.id);
    box.append(d);
  }
}
function addSelector(groupId, sel) {
  saveConf({ groups: conf().groups.map((g) => (g.id === groupId ? { ...g, sel: [...new Set([...(g.sel || []), sel])] } : g)) });
  renderDrawer();
}
$("addGroup").onclick = () => {
  const c = conf();
  const id = "g" + Date.now().toString(36);
  saveConf({ groups: [...c.groups, { id, name: `Group ${c.groups.length + 1}`, mode: "hover", key: "", sel: [] }] });
  renderDrawer();
};
$("pickNew").onclick = () => pick(null);
$("pickBar").onclick = () => pick(null);
// "Pick on the page" from the popup, for this Vault tab.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "vault-pick" && msg.tabId === tabId) pick(msg.group || null);
});
async function pick(groupId) {
  if (frameId === null) return toast("Wait for the site to open first");
  $("drawer").hidden = true;
  await toFrame({ t: "pick", group: groupId });
  await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ["picker.js"] }).catch(() => toast("Can't pick on this page"));
  frame.focus();
}

// ---------- start ----------
function goFrom(form, input) {
  form.onsubmit = (e) => {
    e.preventDefault();
    openSite(input.value);
  };
}
goFrom($("go"), $("addr"));
goFrom($("go2"), $("addr2"));
$("brand").onclick = (e) => {
  e.preventDefault();
  goHome();
};
for (const [name, url] of QUICK) {
  const b = document.createElement("button");
  b.className = "chip";
  b.textContent = name;
  b.onclick = () => openSite(url);
  $("quick").append(b);
}
chrome.storage.onChanged.addListener((c, area) => {
  if (area === "session" && c.vaultSites) {
    // Changed in the popup or another Vault tab.
    sites = c.vaultSites.newValue || {};
    pushConf();
    keepWithFavourite(key());
    renderDrawer();
  }
  if (area === "local" && c.vaultLook) {
    look = { ...look, ...(c.vaultLook.newValue || {}) };
    renderDrawer();
  }
});

(async () => {
  tabId = (await chrome.tabs.getCurrent())?.id ?? null;
  await chrome.runtime.sendMessage({ type: "vault-hello" }).catch(() => {}); // lets sites open inside this tab
  const s = await chrome.storage.local.get(["vaultLook", "vaultSites"]);
  look = { ...WAB_VAULT_LOOK, away: true, ...(s.vaultLook || {}) };
  const { vaultSites: now = {} } = await chrome.storage.session.get("vaultSites");
  sites = { ...wabVaultMigrate(s.vaultSites), ...wabVaultMigrate(now) }; // older versions' settings apply until favourites are unlocked
  await chrome.storage.session.set({ vaultSites: sites });
  const saved = token ? (await chrome.storage.session.get("vault:" + token))["vault:" + token] : null;
  if (saved) openSite(saved);
  else goHome();
})();
