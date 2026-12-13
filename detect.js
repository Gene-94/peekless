// Peekless Detect: finds email addresses, phone numbers, card numbers, IBANs and API keys /
// tokens in the page's text and blurs just those words. It uses the CSS Custom Highlight API:
// the matches are painted blurred, but the page's HTML is never changed, so sites built with
// React and the like keep working. Hover a blurred value to read it. Everything happens in
// the page; nothing found is stored or sent anywhere.

// ---------- What counts as personal data ----------
const WAB_DETECT_TYPES = {
  email: "Emails",
  phone: "Phone numbers",
  card: "Card numbers",
  iban: "IBANs",
  key: "API keys & tokens",
};

function wabLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}
function wabIbanOk(raw) {
  const s = raw.replace(/ /g, "");
  if (s.length < 15 || s.length > 34) return false;
  const moved = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
  let rest = 0;
  for (const ch of moved) rest = (rest * 10 + +ch) % 97;
  return rest === 1;
}

// Each finds candidates with a regular expression; `ok` drops the false ones (wrong checksum,
// too few digits). Order matters: an earlier type wins where two overlap.
const WAB_DETECTORS = [
  {
    type: "key",
    re: new RegExp(
      [
        "\\b(?:sk|pk|rk)_(?:live|test)_[0-9A-Za-z]{10,}", // Stripe
        "\\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}", // OpenAI, Anthropic
        "\\bgh[pousr]_[A-Za-z0-9]{30,}", // GitHub
        "\\bgithub_pat_[A-Za-z0-9_]{40,}",
        "\\bglpat-[A-Za-z0-9_-]{20,}", // GitLab
        "\\bAKIA[0-9A-Z]{16}\\b", // AWS access key id
        "\\bAIza[0-9A-Za-z_-]{35}", // Google
        "\\bxox[abprs]-[A-Za-z0-9-]{10,}", // Slack
        "\\bnpm_[A-Za-z0-9]{36}\\b", // npm
        "\\beyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}", // JWT
        "-----BEGIN [A-Z ]*PRIVATE KEY-----",
      ].join("|"),
      "g"
    ),
  },
  { type: "email", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  { type: "iban", re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, ok: wabIbanOk },
  {
    type: "card",
    re: /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g,
    ok: (m) => wabLuhn(m.replace(/\D/g, "")),
  },
  {
    // International (+351 912 345 678, 0044 20…) or split into groups (212-555-0199,
    // (212) 555 0199). A plain run of digits (an order number) doesn't count.
    type: "phone",
    re: /(?<![\w+])(?:\+|00)?\(?\d[\d ().-]{6,}\d(?![\w])/g,
    ok: (m) => {
      const digits = m.replace(/\D/g, "").length;
      if (digits < 9 || digits > 15) return false;
      if (/^(?:\+|00)/.test(m)) return true;
      if ((m.match(/\d+/g) || []).some((g) => g.length < 2)) return false; // ISBNs, part numbers: 978-3-16-…
      return (m.match(/[ ().-]+/g) || []).length >= 2 && !/^\d{4}[-.]\d{2}[-.]\d{2}/.test(m); // not a date
    },
  },
];

function wabFindPersonal(text, types) {
  const out = [];
  for (const d of WAB_DETECTORS) {
    if (!types[d.type]) continue;
    d.re.lastIndex = 0;
    for (let m; (m = d.re.exec(text)); ) {
      const start = m.index;
      const end = start + m[0].length;
      if (d.ok && !d.ok(m[0])) continue;
      if (out.some((o) => start < o.end && end > o.start)) continue;
      out.push({ start, end, type: d.type });
    }
  }
  return out;
}

// ---------- Painting them blurred ----------
// set({ on, types, style, amount }) switches it on / off and restyles. found() = how many
// values are blurred right now (shown in the menu).
function wabDetector() {
  if (!window.CSS?.highlights || typeof Highlight !== "function") return { set() {}, found: () => 0 };
  const NAME = "peekless-detect";
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "INPUT", "SELECT", "OPTION", "CODE-MIRROR"]);
  const hl = new Highlight();
  const byNode = new Map(); // text node -> its ranges
  const style = document.createElement("style");
  style.id = "peekless-detect-style";
  let on = false;
  let types = {};
  let revealed = null;
  let queue = new Set();
  let queued = 0;

  const skip = (t) => {
    for (let e = t.parentElement; e; e = e.parentElement) {
      if (SKIP.has(e.tagName) || e.localName === "wab-picker" || e.id === "wab-toast") return true;
      if (e === document.body) return false;
    }
    return false;
  };
  function clearNode(t) {
    for (const r of byNode.get(t) || []) hl.delete(r);
    byNode.delete(t);
  }
  function scanNode(t) {
    clearNode(t);
    const text = t.data;
    if (!t.isConnected || text.length < 6 || !/[\d@]/.test(text) || skip(t)) return;
    const found = wabFindPersonal(text, types);
    if (!found.length) return;
    const ranges = found.map(({ start, end }) => {
      const r = new Range();
      r.setStart(t, start);
      r.setEnd(t, end);
      hl.add(r);
      return r;
    });
    byNode.set(t, ranges);
  }
  function scanTree(node) {
    if (node.nodeType === 3) return scanNode(node);
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let n = 0;
    for (let t; (t = walk.nextNode()) && n < 40000; n++) scanNode(t);
  }
  function flush() {
    queued = 0;
    const nodes = queue;
    queue = new Set();
    for (const [t] of byNode) if (!t.isConnected) clearNode(t);
    for (const n of nodes) if (n.isConnected) scanTree(n);
  }
  const later = (n) => {
    queue.add(n);
    if (!queued) queued = setTimeout(flush, 250);
  };
  const watch = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") later(r.target);
      else for (const n of r.addedNodes) later(n);
    }
  });

  // Hover: the value under the mouse shows normally until the mouse leaves it.
  let frame = 0;
  let mouse = null;
  function hover() {
    frame = 0;
    if (!on || !mouse) return;
    const inside = (r) => [...r.getClientRects()].some((b) => mouse.x >= b.left - 2 && mouse.x <= b.right + 2 && mouse.y >= b.top - 2 && mouse.y <= b.bottom + 2);
    if (revealed && inside(revealed)) return;
    if (revealed) {
      if (revealed.startContainer.isConnected) hl.add(revealed);
      revealed = null;
    }
    const pos = document.caretPositionFromPoint?.(mouse.x, mouse.y);
    const node = pos ? pos.offsetNode : document.caretRangeFromPoint?.(mouse.x, mouse.y)?.startContainer;
    for (const r of byNode.get(node) || []) {
      if (inside(r)) {
        hl.delete(r);
        revealed = r;
        break;
      }
    }
  }
  window.addEventListener(
    "mousemove",
    (e) => {
      mouse = { x: e.clientX, y: e.clientY };
      if (on && byNode.size && !frame) frame = requestAnimationFrame(hover);
    },
    { capture: true, passive: true }
  );

  function start() {
    if (!document.body) return document.addEventListener("DOMContentLoaded", () => on && start(), { once: true });
    if (!style.isConnected) document.documentElement.appendChild(style);
    CSS.highlights.set(NAME, hl);
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    scanTree(document.body);
  }
  function stop() {
    watch.disconnect();
    hl.clear();
    byNode.clear();
    revealed = null;
    CSS.highlights.delete(NAME);
    style.remove();
  }

  return {
    set(next) {
      const nextTypes = next.types || {};
      const changed = JSON.stringify(nextTypes) !== JSON.stringify(types);
      types = nextTypes;
      const px = Math.max(4, Math.round(next.amount || 6));
      // Highlights can only change colours and shadows, so "blur" is the text turned into
      // its own soft shadow; "redact" covers it with a solid bar.
      style.textContent =
        next.style === "redact"
          ? `::highlight(${NAME}) { color: transparent; background-color: #8a949a; }`
          : `::highlight(${NAME}) { color: transparent; text-shadow: 0 0 ${px}px rgba(110, 122, 128, ${next.style === "frosted" ? 0.55 : 0.95}); }`;
      if (next.on && !on) {
        on = true;
        start();
      } else if (!next.on && on) {
        on = false;
        stop();
      } else if (on && changed) {
        hl.clear();
        byNode.clear();
        scanTree(document.body);
      }
    },
    found: () => hl.size + (revealed ? 1 : 0),
  };
}
