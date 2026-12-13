const $ = (id) => document.getElementById(id);
const CHECKBOXES = [
  "enabled", "blurList", "blurMessages", "blurHeader", "blurInput", "revealOnHover",
  "blurWhenAway", "blurProfile", "blurStories", "blurFeed", "namePeek", "hideTitle", "disguiseTab", "autoDetect",
];
const SELECTS = ["scope", "msgReveal", "avatarMode", "blurStyle", "videoReveal"];
const RANGES = ["blurAmount", "spotlightSize"];

let stored = { ...WAB_DEFAULTS }; // everything in storage
let settings = stored; // what applies on the current site (shared + the site's own copy)
let tab = null; // active tab if it is WhatsApp or Telegram
let site = "wa"; // whose private chats / codenames the popup shows
let openChat = null; // { key, name } of the chat open in that tab
let recording = null; // shortcut action whose keys are being recorded
let customHost = null; // the active tab's hostname if it isn't a built-in site (http/https only)
let activeTab = null; // the active tab (for the live preview on a custom website)

// The site whose settings the popup edits: the active tab's site, or none (shared).
// A custom website you set up counts as a site too (its own copy lives in siteOverrides[host]).
const settingsSite = () => (tab ? site : customHost && (stored.customSites || {})[customHost] ? customHost : null);

function save(patch) {
  const storagePatch = wabPatchFor(stored, settingsSite(), patch);
  Object.assign(stored, storagePatch);
  settings = wabEffective(stored, settingsSite());
  return chrome.storage.local.set(storagePatch);
}

function status(text) {
  $("status").textContent = text;
  setTimeout(() => ($("status").textContent = ""), 2500);
}

// ---------- Private chats (per site) ----------
function renderPrivateList() {
  $("privateLabel").textContent = `Private chats · ${WAB_SITE_STORAGE[site].label}`;
  const ul = $("privateList");
  ul.textContent = "";
  for (const entry of wabPrivateEntries(settings, site)) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = entry.name;
    const btn = document.createElement("button");
    btn.textContent = "✕";
    btn.title = "Remove";
    btn.onclick = () => {
      save(wabPrivatePatch(site, wabPrivateEntries(settings, site).filter((e) => e.key !== entry.key)));
      renderPrivateList();
    };
    li.append(span, btn);
    ul.append(li);
  }
}

function addPrivate(entry) {
  const name = (entry.name || "").trim();
  if (!name) return false;
  const key = entry.key || wabNorm(name);
  const list = wabPrivateEntries(settings, site);
  if (list.some((e) => e.key === key || wabNorm(e.name) === wabNorm(name))) return false;
  save(wabPrivatePatch(site, [...list, { key, name }]));
  renderPrivateList();
  return true;
}

// ---------- Codename for the open chat ----------
const siteCodes = () => settings[WAB_SITE_STORAGE[site].codes] || {};

function renderCodeEditor() {
  const badgeMode = settings.avatarMode === "emoji" || settings.avatarMode === "number";
  $("codeEditor").style.display = badgeMode ? "" : "none";
  $("codeNoChat").style.display = openChat ? "none" : "";
  $("codeForm").style.display = openChat ? "" : "none";
  if (!badgeMode || !openChat) return;
  const c = wabCodeFor(openChat.key, settings.avatarMode, siteCodes());
  const custom = siteCodes()[wabNorm(openChat.key)] || {};
  $("badge").textContent = c.code;
  $("badge").style.background = c.color;
  $("badge").title = openChat.name;
  if (document.activeElement !== $("codeText")) $("codeText").value = custom.code || "";
  $("codeText").placeholder = c.code;
  $("codeColor").value = c.color;
  $("codeReset").disabled = !c.custom;
}

function setCustom(patch) {
  const key = wabNorm(openChat.key);
  const codes = siteCodes();
  const entry = { ...(codes[key] || {}), ...patch };
  for (const k of Object.keys(entry)) if (!entry[k]) delete entry[k];
  const next = { ...codes };
  if (Object.keys(entry).length) next[key] = entry;
  else delete next[key];
  save({ [WAB_SITE_STORAGE[site].codes]: next });
  renderCodeEditor();
}

for (const e of WAB_EMOJI) {
  const b = document.createElement("button");
  b.textContent = e;
  b.onclick = () => {
    $("codeText").value = e;
    setCustom({ code: e });
  };
  $("emojiGrid").append(b);
}
$("codeText").oninput = (e) => setCustom({ code: e.target.value.trim() });
$("codeColor").oninput = (e) => setCustom({ color: e.target.value });
$("codeReset").onclick = () => {
  $("codeText").value = "";
  setCustom({ code: "", color: "" });
};

// ---------- Render ----------
function render() {
  for (const id of CHECKBOXES) $(id).checked = !!settings[id];
  for (const id of [...SELECTS, ...RANGES]) $(id).value = settings[id];
  $("idleBlur").value = String(settings.idleBlur || 0);
  $("hideTitle").closest(".row").style.opacity = settings.disguiseTab ? 0.5 : 1; // disguise covers it
  $("privateSection").style.opacity = settings.scope === "private" ? 1 : 0.55;
  $("spotRow").style.display = settings.msgReveal === "spotlight" ? "" : "none";
  $("videoRow").style.display = settings.msgReveal === "spotlight" ? "" : "none";
  // Gmail: folders & labels go with the list.
  $("listLabel").textContent = (site === "gl" || site === "ol") && tab ? "Blur inbox, folders & labels" : "Blur chat list";
  $("peekRow").style.display = settings.avatarMode === "blur" ? "none" : "";
  const label = tab ? WAB_SITE_STORAGE[site].label : customHost || "";
  const own = wabHasOwnSettings(stored, settingsSite());
  $("ownRow").style.display = settingsSite() ? "" : "none";
  $("siteNote").style.display = !tab && customHost && !settingsSite() ? "none" : "";
  $("ownLabel").textContent = `Separate settings for ${label}`;
  $("ownSettings").checked = own;
  $("siteNote").textContent = !settingsSite()
    ? "Shared settings (sites with their own settings aren't affected)"
    : own
      ? `These settings apply only to ${label}`
      : "Shared settings for all sites";
  // Hide options that don't exist on the current site.
  $("tgSection").style.display = tab && ["wa", "gm", "rd", "tm", "gl", "ol"].includes(site) ? "none" : "";
  $("profileLabel").textContent = site === "ig" ? "Blur Messages bubble" : "Blur profile & contacts panels";
  $("storiesRow").style.display = !tab || ["tg", "ig"].includes(site) ? "" : "none";
  $("feedSection").style.display = tab && !["fb", "ig", "rd"].includes(site) ? "none" : "";
  renderPrivateList();
  renderCodeEditor();
  renderShortcuts();
  renderSiteOff();
  renderWeb();
  renderHeader();
  renderDetect();
}

// ---------- Peekless Detect (detect.js): emails, phones, cards, IBANs, keys ----------
function renderDetect() {
  const where = tab || customHost;
  $("detectSection").style.display = where ? "" : "none";
  if (!where) return;
  const on = !!(settings.enabled && settings.autoDetect);
  $("detectSection").classList.toggle("on", on);
  const types = { ...WAB_DEFAULTS.detectTypes, ...(stored.detectTypes || {}) };
  const box = $("detectChips");
  box.textContent = "";
  for (const [t, label] of Object.entries(WAB_DETECT_TYPES)) {
    const b = document.createElement("button");
    b.textContent = label;
    b.setAttribute("aria-pressed", !!types[t]);
    b.onclick = () => {
      save({ detectTypes: { ...types, [t]: !types[t] } });
      renderDetect();
    };
    box.append(b);
  }
  countDetected();
}
let detectTimer = 0;
function countDetected() {
  clearTimeout(detectTimer);
  $("detectFound").textContent = "";
  if (!activeTab || !settings.autoDetect || !settings.enabled) return;
  detectTimer = setTimeout(async () => {
    const [{ result } = {}] = await chrome.scripting
      .executeScript({ target: { tabId: activeTab.id }, func: () => window.__peeklessFound?.() })
      .catch(() => []);
    if (typeof result !== "number") return;
    $("detectFound").textContent = result
      ? `${result} value${result === 1 ? "" : "s"} blurred on this page`
      : "Nothing found on this page yet";
  }, 450);
}
$("autoDetect").onchange = async (e) => {
  const want = e.target.checked;
  // A website that isn't set up yet: set it up (no selectors) so Detect can run there.
  if (want && customHost && !webSite()) {
    const asked = chrome.permissions.request({ origins: webOrigins() }).catch(() => false);
    await saveWeb([]);
    asked.then(webAccess);
  }
  await save({ autoDetect: want });
  if (customHost) await ensureWebScript();
  render();
};

// ---------- Header, style buttons, strength value ----------
function renderHeader() {
  const where = tab ? WAB_SITE_STORAGE[site].label : customHost;
  const siteOff = tab ? (stored.disabledSites || []).includes(site) : !!customHost && (stored.customSites || {})[customHost]?.enabled === false;
  const sub = $("hdrSub");
  const on = !!settings.enabled && !siteOff;
  const known = tab || (customHost && (stored.customSites || {})[customHost]);
  sub.textContent = !settings.enabled ? "Paused everywhere" : !known ? (customHost ? `Not set up on ${customHost}` : "Open a chat site to use it") : on ? `On · ${where}` : `Off on ${where}`;
  sub.className = "sub" + (known && !on ? " off" : "");
  if (document.body.classList.contains("in-vault")) {
    sub.textContent = "Vault";
    sub.className = "sub";
  }
  for (const b of $("styleSeg").children) {
    b.classList.toggle("on", b.dataset.v === settings.blurStyle);
    b.setAttribute("aria-pressed", b.dataset.v === settings.blurStyle);
  }
  $("amountVal").textContent = `${settings.blurAmount} px`;
  $("siteCard").style.display = $("siteOffRow").style.display === "none" && $("ownRow").style.display === "none" ? "none" : "";
}
for (const b of $("styleSeg").children)
  b.onclick = () => {
    save({ blurStyle: b.dataset.v });
    render();
  };
$("blurAmount").addEventListener("input", (e) => ($("amountVal").textContent = `${e.target.value} px`));
$("version").textContent = "v" + (chrome.runtime?.getManifest?.().version || "");

// ---------- Off on this site / custom websites ----------
function renderSiteOff() {
  const custom = customHost && (stored.customSites || {})[customHost];
  $("siteOffRow").style.display = tab || custom ? "" : "none";
  $("siteOffLabel").textContent = `Off on ${tab ? WAB_SITE_STORAGE[site].label : customHost}`;
  $("siteOff").checked = tab ? (stored.disabledSites || []).includes(site) : !!custom && custom.enabled === false;
}
$("siteOff").onchange = (e) => {
  const off = e.target.checked;
  if (tab) {
    const list = (stored.disabledSites || []).filter((s) => s !== site);
    stored.disabledSites = off ? [...list, site] : list;
    chrome.storage.local.set({ disabledSites: stored.disabledSites });
  } else if (customHost) {
    const all = { ...(stored.customSites || {}) };
    all[customHost] = { ...all[customHost], enabled: !off };
    stored.customSites = all;
    chrome.storage.local.set({ customSites: all });
  }
  renderSiteOff();
  renderHeader();
};
const openCustomPage = (host) => {
  const q = host ? `?host=${encodeURIComponent(host)}` : "";
  chrome.tabs.create({ url: chrome.runtime.getURL(`custom.html${q}`) });
  window.close();
};
$("customize").onclick = (e) => {
  e.preventDefault();
  openCustomPage(null);
};

// ---------- This website (a site that isn't built in): selectors typed here blur live ----------
const webOrigins = () => [`*://${customHost}/*`];
const webSite = () => (stored.customSites || {})[customHost];
let webBuilt = null; // host whose rule rows are on screen (rebuilt only when rules are added / removed)

function renderWeb() {
  $("webSection").style.display = customHost ? "" : "none";
  $("otherSection").style.display = customHost ? "none" : "";
  if (!customHost) return;
  // Chat settings mean nothing here: keep the popup short.
  for (const el of document.querySelectorAll(".chat-only")) el.style.display = "none";
  $("webLabel").textContent = `This website · ${customHost}`;
  const site = webSite();
  $("addWeb").style.display = site ? "none" : "";
  $("webEditor").style.display = site ? "" : "none";
  if (site && webBuilt !== customHost) buildWebRules();
}

function saveWeb(rules, groups) {
  const all = { ...(stored.customSites || {}) };
  all[customHost] = { ...(all[customHost] || { enabled: true }), rules };
  if (groups) all[customHost].groups = groups;
  stored.customSites = all;
  return chrome.storage.local.set({ customSites: all });
}

// Rules come in groups you name; each group can get its own on / off shortcut.
function buildWebRules() {
  webBuilt = customHost;
  const box = $("webRules");
  box.textContent = "";
  const site = webSite();
  const groups = wabGroups(site).map((g) => ({ ...g }));
  const rules = (site.rules || []).map((r) => ({ ...r, group: wabRuleGroup(site, r) }));
  if (!rules.length) rules.push({ selector: "", reveal: "hover", group: groups[0].id });
  const rebuild = (focusLast) =>
    saveWeb(rules, groups).then(() => {
      webBuilt = null;
      renderWeb();
      if (focusLast) [...$("webRules").querySelectorAll(`.web-group[data-g="${focusLast}"] .web-rule input`)].pop()?.focus();
    });

  for (const g of groups) {
    const wrap = document.createElement("div");
    wrap.className = "web-group";
    wrap.dataset.g = g.id;
    const head = document.createElement("div");
    head.className = "web-group-head";
    const on = document.createElement("input");
    on.type = "checkbox";
    on.checked = !g.off;
    on.title = "Blur this group";
    on.onchange = () => {
      g.off = !on.checked;
      saveWeb(rules, groups);
    };
    const name = document.createElement("input");
    name.type = "text";
    name.value = g.name;
    name.placeholder = "Group name";
    name.title = "Group name (shown when its shortcut switches it)";
    name.oninput = () => {
      g.name = name.value.trim() || "Group";
      saveWeb(rules, groups);
    };
    const key = document.createElement("button");
    key.className = "keyBtn" + (recording === "g:" + g.id ? " recording" : "");
    key.textContent = recording === "g:" + g.id ? "Press keys…" : g.key || "No shortcut";
    key.title = "Shortcut that blurs / unblurs this group. Backspace removes it";
    key.onclick = () => {
      recording = recording === "g:" + g.id ? null : "g:" + g.id;
      groupRecord = { rules, groups, g };
      buildWebRules();
    };
    head.append(on, name, key);
    if (groups.length > 1) {
      const rm = document.createElement("button");
      rm.textContent = "✕";
      rm.title = "Remove group and its selectors";
      rm.onclick = () => {
        groups.splice(groups.indexOf(g), 1);
        for (let i = rules.length - 1; i >= 0; i--) if (rules[i].group === g.id) rules.splice(i, 1);
        rebuild();
      };
      head.append(rm);
    }
    wrap.append(head);

    rules.forEach((rule, i) => {
      if (rule.group !== g.id) return;
      const row = document.createElement("div");
      row.className = "web-rule";
      const input = document.createElement("input");
      input.type = "text";
      input.spellcheck = false;
      input.placeholder = 'e.g. [aria-label="Chats"]';
      input.value = rule.selector || "";
      const found = document.createElement("span");
      found.className = "found";
      found.dataset.i = i;
      const reveal = document.createElement("select");
      reveal.title = "Reveal on hover, a spotlight under the mouse, or always blurred";
      for (const [v, t] of [["hover", "hover"], ["spotlight", "spotlight"], ["never", "always"]]) reveal.append(new Option(t, v));
      reveal.value = rule.reveal || "hover";
      const rm = document.createElement("button");
      rm.textContent = "✕";
      rm.title = "Remove selector";
      input.oninput = () => {
        rule.selector = input.value;
        saveWeb(rules, groups);
        queueCount(rules);
      };
      reveal.onchange = () => {
        rule.reveal = reveal.value;
        saveWeb(rules, groups);
        renderWebSpot(rules);
      };
      rm.onclick = () => {
        rules.splice(i, 1);
        rebuild();
      };
      row.append(input, found, reveal, rm);
      wrap.append(row);
    });
    const add = document.createElement("button");
    add.className = "web-add";
    add.textContent = "+ Selector";
    add.onclick = () => {
      rules.push({ selector: "", reveal: "hover", group: g.id });
      rebuild(g.id);
    };
    wrap.append(add);
    box.append(wrap);
  }
  $("addRule").onclick = () => {
    const id = "g" + Date.now().toString(36);
    groups.push({ id, name: `Group ${groups.length + 1}`, key: "", off: false });
    rules.push({ selector: "", reveal: "hover", group: id });
    rebuild(id);
  };
  renderWebSpot(rules);
  queueCount(rules);
}

// Spotlight size only matters once a selector uses the spotlight.
function renderWebSpot(rules) {
  $("webSpotRow").style.display = rules.some((r) => r.reveal === "spotlight") ? "" : "none";
  $("webSpot").value = settings.spotlightSize;
}
$("webSpot").oninput = (e) => save({ spotlightSize: Number(e.target.value) });

// Recording a group's shortcut (see the keydown handler below).
let groupRecord = null;
function recordGroupKey(e) {
  const { rules, groups, g } = groupRecord;
  const done = () => {
    recording = null;
    groupRecord = null;
    saveWeb(rules, groups).then(() => {
      webBuilt = null;
      renderWeb();
    });
  };
  if (e.key === "Escape") return done();
  if ((e.key === "Backspace" || e.key === "Delete") && !e.altKey && !e.ctrlKey && !e.metaKey) {
    g.key = "";
    return done();
  }
  const combo = wabComboFromEvent(e);
  if (!combo || !(e.altKey || e.ctrlKey || e.metaKey)) return; // wait for a full combination
  const taken = Object.entries(shortcuts()).find(([, k]) => k === combo);
  if (taken) {
    $("webNote").textContent = `${combo} is already "${WAB_SHORTCUT_LABELS[taken[0]]}". Pick other keys.`;
    return;
  }
  for (const other of groups) if (other !== g && other.key === combo) other.key = ""; // one group per combination
  g.key = combo;
  $("webNote").textContent = "";
  done();
}

// The rules run in the open tab right away (it gets the script now; activeTab allows it).
async function ensureWebScript() {
  if (!activeTab) return false;
  try {
    const [{ result: has } = {}] = await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, func: () => !!window.__wabCustom });
    if (!has) await chrome.scripting.executeScript({ target: { tabId: activeTab.id, allFrames: true }, files: ["defaults.js", "detect.js", "custom-content.js"] });
    return true;
  } catch {
    return false;
  }
}

const badSelector = (sel) => {
  if (/[{};@]|url\s*\(/i.test(sel)) return true; // same check as custom-content.js
  try {
    document.createDocumentFragment().querySelector(sel);
    return false;
  } catch {
    return true;
  }
};

let countTimer = 0;
function queueCount(rules) {
  clearTimeout(countTimer);
  countTimer = setTimeout(() => countWeb(rules), 120);
}
async function countWeb(rules) {
  const sels = rules.map((r) => (r.selector || "").trim());
  let counts = [];
  if (await ensureWebScript()) {
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        args: [sels],
        func: (list) =>
          list.map((s) => {
            try {
              return s ? document.querySelectorAll(s).length : null;
            } catch {
              return null;
            }
          }),
      });
      counts = result || [];
    } catch {}
  }
  for (const el of $("webRules").querySelectorAll(".found")) {
    const i = Number(el.dataset.i);
    const sel = sels[i];
    const n = counts[i];
    const bad = !!sel && badSelector(sel);
    el.textContent = !sel ? "" : bad ? "invalid" : n == null ? "" : `${n} found`;
    el.className = bad || n === 0 ? "found bad" : "found";
  }
}

// Without access to the website, the rules only run in this tab (activeTab) until it reloads.
async function webAccess() {
  const ok = await Promise.resolve(chrome.permissions?.contains({ origins: webOrigins() })).catch(() => false);
  const note = $("webNote");
  note.textContent = ok ? "" : "Works in this tab until it reloads. To keep it on future visits: ";
  if (!ok) {
    const a = document.createElement("a");
    a.href = "#";
    a.textContent = "allow access";
    a.onclick = (e) => {
      e.preventDefault();
      chrome.permissions.request({ origins: webOrigins() }).then(webAccess, webAccess);
    };
    note.append(a);
  }
}

$("addWeb").onclick = () => {
  // Asked straight from the click (Chrome needs that); the rules are saved whatever the answer.
  const asked = chrome.permissions.request({ origins: webOrigins() }).catch(() => false);
  saveWeb([{ selector: "", reveal: "hover" }]).then(() => {
    settings = wabEffective(stored, settingsSite());
    render();
    $("webRules").querySelector(".web-rule input")?.focus();
  });
  asked.then(webAccess);
};
// Point and click instead of writing selectors: the picker runs in the page and saves the rule.
async function startPicker() {
  if (!(await ensureWebScript())) {
    $("webNote").textContent = "Can't reach this page. Try reloading it.";
    return;
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, files: ["picker.js"] });
    window.close(); // out of the way so the page can be clicked
  } catch {
    $("webNote").textContent = "Can't reach this page. Try reloading it.";
  }
}
$("pickWeb").onclick = startPicker;
$("manageWeb").onclick = (e) => {
  e.preventDefault();
  openCustomPage(customHost);
};
$("removeWeb").onclick = (e) => {
  e.preventDefault();
  const all = { ...(stored.customSites || {}) };
  delete all[customHost];
  stored.customSites = all;
  const overrides = { ...(stored.siteOverrides || {}) };
  delete overrides[customHost];
  stored.siteOverrides = overrides;
  settings = wabEffective(stored, null);
  chrome.storage.local.set({ customSites: all, siteOverrides: overrides });
  render();
  chrome.permissions.remove({ origins: webOrigins() }).catch(() => {});
  webBuilt = null;
  renderWeb();
  renderSiteOff();
};


async function init() {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  const s = wabSiteFromUrl(active?.url);
  activeTab = active || null;
  if (active?.url?.startsWith(chrome.runtime.getURL("vault.html"))) vaultPanel(active);
  // Peekless Vault: move this page into it (http/https pages only), or open it empty.
  const vaultable = /^https?:/.test(active?.url || "");
  $("vaultMove").hidden = !vaultable;
  $("vaultMove").onclick = async () => {
    await chrome.runtime.sendMessage({ type: "vault-open", url: active.url, replaceTab: active.id });
    window.close();
  };
  $("vaultHome").onclick = async () => {
    await chrome.runtime.sendMessage({ type: "vault-open" });
    window.close();
  };
  if (!s) customHost = wabCustomHost(active?.url);
  if (s) {
    tab = active;
    site = s;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: "wab-current-chat" });
      openChat = res?.key ? { key: res.key, name: res.name } : null;
    } catch {}
  }
  settings = wabEffective(stored, settingsSite());
  render();
  if (customHost && webSite()) webAccess();
}

chrome.storage.local.get(null, (all) => {
  stored = { ...WAB_DEFAULTS, ...all };
  settings = stored;
  render();
  init();
});

$("ownSettings").onchange = (e) => {
  const patch = wabSetOwnSettings(stored, settingsSite(), e.target.checked);
  Object.assign(stored, patch);
  settings = wabEffective(stored, settingsSite());
  chrome.storage.local.set(patch);
  render();
};

for (const id of CHECKBOXES)
  if (id !== "autoDetect")
    $(id).onchange = (e) => {
      save({ [id]: e.target.checked });
      if (id === "disguiseTab") render();
    };
for (const id of SELECTS)
  $(id).onchange = (e) => {
    save({ [id]: e.target.value });
    render();
  };
for (const id of RANGES) $(id).oninput = (e) => save({ [id]: Number(e.target.value) });
$("idleBlur").onchange = (e) => save({ idleBlur: Number(e.target.value) });

$("toggleThread").onclick = () => {
  if (tab) chrome.tabs.sendMessage(tab.id, { type: "wab-toggle-thread" }).catch(() => {});
};

$("markCurrent").onclick = async () => {
  if (!tab) return status("Open a supported chat site first.");
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: "wab-current-chat" });
    if (!res?.key) return status("No chat is open.");
    if (addPrivate({ key: res.key, name: res.name })) {
      if (settings.scope !== "private") {
        save({ scope: "private" });
        render();
      }
      status(`Marked "${res.name}" as private.`);
    } else status(`"${res.name}" is already private.`);
  } catch {
    status("Reload the tab and try again.");
  }
};

$("addName").onclick = () => {
  if (addPrivate({ name: $("newName").value })) $("newName").value = "";
};
$("newName").onkeydown = (e) => {
  if (e.key === "Enter") $("addName").click(); // (an on* handler returning false would block typing)
};

// ---------- Shortcuts (shared by all sites) ----------
function shortcuts() {
  return { ...WAB_DEFAULTS.shortcuts, ...(stored.shortcuts || {}) };
}

function saveShortcuts(next) {
  stored.shortcuts = next;
  chrome.storage.local.set({ shortcuts: next });
  renderShortcuts();
}

function renderShortcuts() {
  const map = shortcuts();
  const box = $("shortcutRows");
  box.textContent = "";
  for (const [action, label] of Object.entries(WAB_SHORTCUT_LABELS)) {
    const row = document.createElement("div");
    row.className = "row";
    const span = document.createElement("span");
    span.textContent = label;
    const btn = document.createElement("button");
    btn.className = "keyBtn" + (recording === action ? " recording" : "");
    btn.textContent = recording === action ? "Press keys…" : map[action] || "None";
    btn.onclick = () => {
      recording = recording === action ? null : action;
      renderShortcuts();
    };
    row.append(span, btn);
    box.append(row);
  }
  for (const k of document.querySelectorAll("kbd[data-shortcut]")) {
    k.textContent = map[k.dataset.shortcut] || "";
    k.style.display = map[k.dataset.shortcut] ? "" : "none";
  }
}

document.addEventListener(
  "keydown",
  (e) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    if (recording.startsWith("g:")) return groupRecord ? recordGroupKey(e) : (recording = null);
    if (e.key === "Escape") {
      recording = null;
      return renderShortcuts();
    }
    const map = shortcuts();
    if ((e.key === "Backspace" || e.key === "Delete") && !e.altKey && !e.ctrlKey && !e.metaKey) {
      map[recording] = "";
      recording = null;
      return saveShortcuts(map);
    }
    const combo = wabComboFromEvent(e);
    if (!combo || !(e.altKey || e.ctrlKey || e.metaKey)) return; // wait for a full combination
    // A combination belongs to one action: take it away from any other.
    for (const a of Object.keys(map)) if (map[a] === combo) map[a] = "";
    map[recording] = combo;
    recording = null;
    saveShortcuts(map);
  },
  true
);

$("resetKeys").onclick = () => {
  recording = null;
  saveShortcuts({ ...WAB_DEFAULTS.shortcuts });
};

// Keys bound in Chrome itself win over the ones above (the page never sees them).
chrome.commands?.getAll((cmds) => {
  const bound = cmds.filter((c) => c.shortcut && c.name !== "_execute_action");
  if (!bound.length) return;
  const el = $("chromeKeys");
  el.textContent = `Also set in Chrome (these take priority): ${bound.map((c) => `${c.shortcut} = ${c.description}`).join("; ")}. `;
  const a = document.createElement("a");
  a.href = "#";
  a.textContent = "Change in Chrome";
  // chrome:// links can't be opened from a normal <a href>.
  a.onclick = (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  };
  el.append(a);
});

// ---------- On a Vault tab: that site's Vault settings ----------
async function vaultPanel(vtab) {
  document.body.classList.add("in-vault");
  $("hdrSub").textContent = "Vault";
  $("hdrSub").className = "sub";
  $("vaultSection").hidden = false;
  const token = new URL(vtab.url).hash.slice(1);
  const url = token ? (await chrome.storage.session.get("vault:" + token))["vault:" + token] : null;
  const vhost = url ? new URL(url).host : "";
  for (const id of ["vPick", "vDead", "vShow"]) $(id).disabled = !vhost;
  const draw = async () => {
    const { vaultSites = {} } = await chrome.storage.session.get("vaultSites"); // see vault.js
    const k = vhost ? wabVaultKey(vaultSites, vhost) : ""; // by domain, see vault.js
    $("vHost").textContent = k || "home";
    const c = wabVaultConf(vaultSites[k]);
    const save = (patch) =>
      chrome.storage.session.set({ vaultSites: { ...vaultSites, [k]: { ...c, domains: c.domains || [k], ...patch } } }).then(draw);
    $("vCover").value = c.cover === "groups" ? "groups" : "page";
    $("vCover").disabled = !vhost;
    $("vCover").onchange = (e) => save({ cover: e.target.value });
    const modes = WAB_VAULT_MODES[c.cover === "groups" ? "groups" : "page"].map(([v, l]) => [v, l.replace(/^(Show|Reveal) /, "").replace(/^\w/, (x) => x.toUpperCase())]);
    const box = $("vGroups");
    box.textContent = "";
    for (const g of vhost ? c.groups : []) {
      const row = document.createElement("div");
      row.className = "v-group";
      row.innerHTML = `<b></b><small></small><select></select><button title="Delete group">✕</button>`;
      row.querySelector("b").textContent = g.name;
      row.querySelector("small").textContent = `${(g.sel || []).length} sel.`;
      const sel = row.querySelector("select");
      for (const [v, l] of modes) sel.append(new Option(l, v));
      sel.value = g.mode;
      sel.onchange = () => save({ groups: c.groups.map((x) => (x.id === g.id ? { ...x, mode: sel.value } : x)) });
      row.querySelector("button").onclick = () => save({ groups: c.groups.filter((x) => x.id !== g.id) });
      box.append(row);
    }
    $("vDead").checked = c.deadman.on;
    $("vDead").onchange = (e) => save({ deadman: { ...c.deadman, on: e.target.checked } });
    $("vKey").textContent = wabKeyName(c.deadman.key);
    const show = $("vShow");
    show.textContent = "";
    show.append(new Option("Whole page", "all"), new Option("Spotlight + groups", "spot"));
    for (const g of c.groups) show.append(new Option(`Only ${g.name}`, g.id));
    show.value = [...show.options].some((o) => o.value === c.deadman.show) ? c.deadman.show : "all";
    show.onchange = () => save({ deadman: { ...c.deadman, show: show.value } });
    $("vRelease").options[1].textContent = c.cover === "groups" ? "Blur my groups" : "Back to spotlight";
    $("vRelease").value = wabDeadmanRelease(c);
    $("vRelease").disabled = !vhost;
    $("vRelease").onchange = (e) => save({ deadman: { ...c.deadman, release: e.target.value } });
  };
  $("vPick").onclick = async () => {
    await chrome.runtime.sendMessage({ type: "vault-pick", tabId: vtab.id }).catch(() => {});
    window.close();
  };
  draw();
}
