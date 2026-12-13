importScripts("defaults.js");

// Settings live only in this browser (chrome.storage.local): private chat names and
// codenames name people, so they are never synced to a Google account. Versions before
// 3.6 used Chrome Sync storage: move anything found there and clear it.
chrome.runtime.onInstalled.addListener(async () => {
  const old = await chrome.storage.sync.get(null).catch(() => ({}));
  const current = await chrome.storage.local.get(null);
  await chrome.storage.local.set({ ...WAB_DEFAULTS, ...old, ...current });
  if (Object.keys(old).length) await chrome.storage.sync.clear().catch(() => {});
  syncCustomScripts();
  syncVault();
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: "wab-pick",
    title: "Blur part of this page…",
    contexts: ["page", "selection", "link", "image", "video", "editable"],
  });
  chrome.contextMenus.create({ id: "wab-vault-link", title: "Open link in Peekless Vault", contexts: ["link"] });
  chrome.contextMenus.create({ id: "wab-vault-page", title: "Move this page to Peekless Vault", contexts: ["page"] });
});

// ---------- Right-click → "Blur part of this page…" ----------
// Starts the picker (the same as "Pick on the page" in the menu). On a website you already
// set up, the part you right-clicked is chosen right away. Chrome grants access to the tab
// for this one click (activeTab), so it works on any website.
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "wab-vault-link" && info.linkUrl) return vaultOpen(info.linkUrl, { after: tab });
  if (info.menuItemId === "wab-vault-page" && tab?.id) return vaultOpen(info.pageUrl || tab.url, { replace: tab });
  if (info.menuItemId !== "wab-pick" || !tab?.id) return;
  const builtIn = wabSiteFromUrl(tab.url || "");
  if (builtIn) {
    const text = `Peekless already covers ${WAB_SITE_STORAGE[builtIn].label}: use its menu in the toolbar`;
    return chrome.tabs.sendMessage(tab.id, { type: "wab-toast", text }).catch(() => {});
  }
  try {
    const target = { tabId: tab.id };
    const [{ result: has } = {}] = await chrome.scripting.executeScript({ target, func: () => !!window.__wabCustom });
    if (!has) await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ["defaults.js", "detect.js", "custom-content.js"] });
    await chrome.scripting.executeScript({ target, files: ["picker.js"] });
  } catch (e) {
    console.warn("Peekless: can't pick on this page", e); // chrome:// pages, the Web Store…
  }
});

// Shadow-root sites (Reddit chat, LinkedIn) need content.css as text to copy into their
// shadow roots. Read here rather than in the page, so the file needn't be exposed to
// websites (which could otherwise detect the extension by loading it).
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== "wab-css" || sender.id !== chrome.runtime.id) return;
  fetch(chrome.runtime.getURL("content.css"))
    .then((r) => r.text())
    .then((css) => reply({ css }), () => reply({}));
  return true; // reply comes later
});

// ---------- Websites you set up yourself (custom.html) ----------
// custom-content.js runs on each of them that you granted access to (asked when you save).
let syncing = Promise.resolve();
function syncCustomScripts() {
  syncing = syncing.then(async () => {
    const { customSites = {} } = await chrome.storage.local.get("customSites");
    const matches = [];
    for (const host of Object.keys(customSites)) {
      const origins = [`*://${host}/*`];
      if (await chrome.permissions.contains({ origins })) matches.push(...origins);
    }
    await chrome.scripting.unregisterContentScripts({ ids: ["wab-custom"] }).catch(() => {});
    if (!matches.length) return;
    await chrome.scripting.registerContentScripts([
      { id: "wab-custom", matches, js: ["defaults.js", "detect.js", "custom-content.js"], runAt: "document_start", allFrames: true },
    ]);
  }).catch((e) => console.warn("Peekless: custom sites", e));
  return syncing;
}
chrome.runtime.onStartup.addListener(syncCustomScripts);
chrome.permissions.onAdded.addListener(syncCustomScripts);
chrome.permissions.onRemoved.addListener(syncCustomScripts);
chrome.storage.onChanged.addListener((changes, area) => area === "local" && changes.customSites && syncCustomScripts());

// Shortcuts are normally handled in the page (content.js), where they can be remapped
// in the popup. These commands only fire if a key is also set for them at
// chrome://extensions/shortcuts; the page then does the same thing.
const COMMANDS = {
  "toggle-chat": "chat",
  "toggle-spotlight": "spotlight",
  "toggle-power": "power",
  "toggle-list": "list",
  "toggle-input": "input",
};

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "open-vault") return vaultOpen();
  const action = COMMANDS[command];
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (action && tab && wabSiteFromUrl(tab.url)) chrome.tabs.sendMessage(tab.id, { type: "wab-action", action }).catch(() => {});
});

// ---------- Peekless Vault (vault.html) ----------
// Most sites refuse to run inside another page (X-Frame-Options, CSP frame-ancestors).
// While a tab shows the Vault, those two headers are dropped for the frames loaded in that
// tab, and only in that tab: a session rule listing the Vault tabs, kept up to date here.
// Chrome applies it only to sites Peekless has access to (declarativeNetRequestWithHostAccess).
const VAULT_RULE = 1;
const VAULT_PAGE = chrome.runtime.getURL("vault.html");
let vaultRuleQueue = Promise.resolve();
function vaultTab(add, remove) {
  vaultRuleQueue = vaultRuleQueue
    .then(async () => {
      const rules = await chrome.declarativeNetRequest.getSessionRules();
      const tabs = new Set(rules.find((r) => r.id === VAULT_RULE)?.condition.tabIds || []);
      if (add != null) tabs.add(add);
      if (remove != null) tabs.delete(remove);
      const addRules = tabs.size
        ? [
            {
              id: VAULT_RULE,
              priority: 1,
              action: {
                type: "modifyHeaders",
                responseHeaders: [
                  { header: "x-frame-options", operation: "remove" },
                  { header: "content-security-policy", operation: "remove" },
                ],
              },
              condition: { tabIds: [...tabs], resourceTypes: ["sub_frame"] },
            },
          ]
        : [];
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [VAULT_RULE], addRules });
    })
    .catch((e) => console.warn("Peekless: vault rule", e));
  return vaultRuleQueue;
}
chrome.tabs.onRemoved.addListener((id) => vaultTab(null, id));
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.url && !change.url.startsWith(VAULT_PAGE)) vaultTab(null, id); // left the Vault
});

// vault-frame.js runs in every site Peekless has access to, and does nothing unless the
// page is the one shown by the Vault.
let vaultSyncing = Promise.resolve();
function syncVault() {
  vaultSyncing = vaultSyncing
    .then(async () => {
      const { origins = [] } = await chrome.permissions.getAll();
      const matches = origins.filter((o) => /^(https?|\*):\/\//.test(o));
      await chrome.scripting.unregisterContentScripts({ ids: ["peekless-vault"] }).catch(() => {});
      if (!matches.length) return;
      await chrome.scripting.registerContentScripts([
        { id: "peekless-vault", matches, js: ["defaults.js", "vault-frame.js"], runAt: "document_start", allFrames: true },
      ]);
    })
    .catch((e) => console.warn("Peekless: vault script", e));
  return vaultSyncing;
}
chrome.runtime.onStartup.addListener(syncVault);
chrome.permissions.onAdded.addListener(syncVault);
chrome.permissions.onRemoved.addListener(syncVault);

// A site's address goes in session storage (memory only) under a random token; the
// Vault's own address is just vault.html#<token>.
async function vaultOpen(url, { after, replace } = {}) {
  let target = VAULT_PAGE;
  if (url && /^https?:/.test(url)) {
    const token = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    await chrome.storage.session.set({ ["vault:" + token]: url });
    target += "#" + token;
  }
  if (replace?.id) return chrome.tabs.update(replace.id, { url: target });
  return chrome.tabs.create({ url: target, index: after ? after.index + 1 : undefined, openerTabId: after?.id });
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (msg?.type === "vault-hello" && sender.tab?.id != null && sender.url?.startsWith(VAULT_PAGE)) {
    vaultTab(sender.tab.id).then(() => reply({ ok: true }));
    return true;
  }
  if (msg?.type === "vault-sync") {
    syncVault().then(() => reply({ ok: true }));
    return true;
  }
  if (msg?.type === "vault-open") {
    // A Ctrl/middle-clicked link in the Vault, or "Open in Vault" in the popup.
    const from = sender.tab;
    vaultOpen(msg.url, msg.replaceTab ? { replace: { id: msg.replaceTab } } : { after: from });
    reply?.({ ok: true });
  }
});
