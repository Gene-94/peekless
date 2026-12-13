// Custom websites page: add a website, write CSS selectors to blur, save.
// Saving asks Chrome for access to that website only (background.js then runs
// custom-content.js there) and applies the rules to its open tabs.
const $ = (id) => document.getElementById(id);
let sites = {}; // hostname -> { enabled, rules: [{ selector, reveal }] } as edited here
const counts = {}; // hostname -> [matches per rule] from an open tab

const origins = (host) => [`*://${host}/*`];

function cleanHost(input) {
  let s = (input || "").trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z]+:\/\//.test(s)) s = `https://${s}`;
  try {
    const h = new URL(s).hostname;
    return /^[a-z0-9.-]+\.[a-z0-9-]+$|^localhost$/.test(h) ? h : null;
  } catch {
    return null;
  }
}

function message(text, warn) {
  $("msg").textContent = text;
  $("msg").className = warn ? "note warn" : "note";
}

const validSelector = (sel) => {
  if (/[{};@]|url\s*\(/i.test(sel)) return false; // same check as custom-content.js
  try {
    document.createDocumentFragment().querySelector(sel);
    return true;
  } catch {
    return false;
  }
};

function render() {
  const box = $("sites");
  box.textContent = "";
  const hosts = Object.keys(sites).sort();
  $("empty").style.display = hosts.length ? "none" : "";
  for (const host of hosts) box.append(siteCard(host));
}

function siteCard(host) {
  const s = sites[host];
  const card = document.createElement("div");
  card.className = "site";

  const head = document.createElement("div");
  head.className = "site-head";
  const title = document.createElement("h2");
  title.textContent = host;
  const on = document.createElement("label");
  const onBox = document.createElement("input");
  onBox.type = "checkbox";
  onBox.checked = s.enabled !== false;
  onBox.onchange = () => {
    s.enabled = onBox.checked;
    store();
  };
  on.append(onBox, " On");
  const del = document.createElement("button");
  del.textContent = "Remove website";
  del.onclick = async () => {
    delete sites[host];
    await store();
    chrome.permissions.remove({ origins: origins(host) }).catch(() => {});
    render();
  };
  head.append(title, on, del);
  card.append(head);

  (s.rules || []).forEach((rule, i) => {
    const row = document.createElement("div");
    row.className = "rule";
    const sel = document.createElement("input");
    sel.type = "text";
    sel.spellcheck = false;
    sel.placeholder = 'CSS selector, e.g. [aria-label="Chats"]';
    sel.value = rule.selector || "";
    const count = document.createElement("span");
    count.className = "count";
    const showCount = () => {
      const v = sel.value.trim();
      const n = counts[host]?.[i];
      if (v && !validSelector(v)) {
        count.textContent = "not a valid selector";
        count.className = "count bad";
      } else {
        count.textContent = n === undefined ? "" : `${n} match${n === 1 ? "" : "es"}`;
        count.className = n === 0 ? "count bad" : "count";
      }
    };
    sel.oninput = () => {
      rule.selector = sel.value;
      delete counts[host]?.[i];
      showCount();
    };
    showCount();
    const reveal = document.createElement("select");
    for (const [v, label] of [["hover", "Reveal on hover"], ["spotlight", "Spotlight under mouse"], ["never", "Always blurred"]]) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = label;
      reveal.append(o);
    }
    reveal.value = rule.reveal || "hover";
    reveal.onchange = () => (rule.reveal = reveal.value);
    const rm = document.createElement("button");
    rm.textContent = "✕";
    rm.title = "Remove rule";
    rm.onclick = () => {
      s.rules.splice(i, 1);
      delete counts[host];
      render();
    };
    row.append(sel, count, reveal, rm);
    card.append(row);
  });

  const actions = document.createElement("div");
  actions.className = "actions";
  const add = document.createElement("button");
  add.textContent = "+ Add rule";
  add.onclick = () => {
    s.rules.push({ selector: "", reveal: "hover" });
    render();
    const inputs = document.querySelectorAll(".site input[type=text]");
    [...inputs].find((x) => !x.value)?.focus();
  };
  const save = document.createElement("button");
  save.className = "primary";
  save.textContent = "Save";
  save.onclick = () => saveSite(host);
  const check = document.createElement("button");
  check.textContent = "Check matches";
  check.onclick = () => checkMatches(host);
  const note = document.createElement("span");
  note.className = "note";
  note.id = `note-${host}`;
  actions.append(add, save, check, note);
  card.append(actions);
  return card;
}

const siteNote = (host, text, warn) => {
  const el = document.getElementById(`note-${host}`);
  if (el) {
    el.textContent = text;
    el.className = warn ? "note warn" : "note";
  }
};

// Only the rules with a selector are kept.
function cleaned() {
  const out = {};
  for (const [host, s] of Object.entries(sites)) {
    out[host] = {
      enabled: s.enabled !== false,
      rules: (s.rules || [])
        .filter((r) => (r.selector || "").trim())
        .map((r) => ({ selector: r.selector.trim(), reveal: r.reveal || "hover", ...(r.group ? { group: r.group } : {}) })),
      ...(s.groups ? { groups: s.groups } : {}),
    };
  }
  return out;
}

const store = () => chrome.storage.local.set({ customSites: cleaned() });

async function saveSite(host) {
  const bad = (sites[host].rules || []).filter((r) => (r.selector || "").trim() && !validSelector(r.selector.trim()));
  if (bad.length) return siteNote(host, "Fix the invalid selectors first.", true);
  // Must run straight from the click: Chrome shows its permission prompt for this website.
  const granted = await chrome.permissions.request({ origins: origins(host) }).catch(() => false);
  if (!granted) return siteNote(host, "Chrome didn't give access to this website, so the rules can't run there.", true);
  await store();
  await injectOpenTabs(host);
  siteNote(host, "Saved. Open tabs of this website are updated.");
  checkMatches(host, true);
}

// Tabs already open on the website get the script now (new tabs get it from background.js).
async function injectOpenTabs(host) {
  const tabs = await chrome.tabs.query({ url: origins(host) });
  for (const t of tabs) {
    try {
      const [{ result: has } = {}] = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => !!window.__wabCustom });
      if (!has) await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ["defaults.js", "detect.js", "custom-content.js"] });
    } catch {}
  }
}

async function checkMatches(host, quiet) {
  const tabs = await chrome.tabs.query({ url: origins(host) }).catch(() => []);
  if (!tabs.length) {
    if (!quiet) siteNote(host, "Open the website in a tab to count matches.", true);
    return;
  }
  const selectors = (sites[host].rules || []).map((r) => (r.selector || "").trim());
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      args: [selectors],
      func: (sels) =>
        sels.map((s) => {
          try {
            return s ? document.querySelectorAll(s).length : 0;
          } catch {
            return 0;
          }
        }),
    });
    counts[host] = result;
    render();
    siteNote(host, quiet ? "Saved. Open tabs of this website are updated." : "Counted in the open tab.");
  } catch {
    if (!quiet) siteNote(host, "Save first: the extension needs access to the website to count.", true);
  }
}

$("addSite").onclick = () => {
  const host = cleanHost($("newHost").value);
  if (!host) return message("Type a website address, like mail.example.com.", true);
  if (WAB_HOSTS[host]) return message(`${host} is already supported by the extension: use its menu.`, true);
  if (!sites[host]) sites[host] = { enabled: true, rules: [{ selector: "", reveal: "hover" }] };
  $("newHost").value = "";
  message("");
  render();
};
$("newHost").onkeydown = (e) => {
  if (e.key === "Enter") $("addSite").click(); // (an on* handler returning false would block typing)
};

chrome.storage.local.get("customSites", ({ customSites = {} }) => {
  sites = JSON.parse(JSON.stringify(customSites));
  for (const s of Object.values(sites)) if (!s.rules?.length) s.rules = [{ selector: "", reveal: "hover" }];
  // Opened from the popup on a website: start with it.
  const want = cleanHost(new URLSearchParams(location.search).get("host"));
  if (want && !WAB_HOSTS[want] && !sites[want]) sites[want] = { enabled: true, rules: [{ selector: "", reveal: "hover" }] };
  render();
  if (want) checkMatches(want, true);
});
