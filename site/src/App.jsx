import { createSignal, For, Show, onCleanup, onMount } from "solid-js";

// Set LIVE to true once the Chrome Web Store approves the listing.
const LIVE = true;
const STORE_URL = "https://chromewebstore.google.com/detail/hlfklhpmemnnlmpfffiildcfgpcegjoj";
const REPO = "https://github.com/Gene-94/peekless";
const BASE = import.meta.env.BASE_URL;

const SITES = [
  "WhatsApp", "Telegram", "Slack", "Teams", "Messenger", "Instagram",
  "Discord", "Google Messages", "Gmail", "Outlook", "Reddit", "LinkedIn",
];

// Made-up demo conversation.
const CHATS = [
  { name: "Maya Chen", last: "Landed! Call you after customs", time: "09:41", unread: 2 },
  { name: "Family", last: "Mum: dinner on Sunday at ours?", time: "09:12" },
  { name: "Jonas Weber", last: "The contract draft is in your inbox", time: "Yesterday" },
  { name: "Priya Nair", last: "haha that photo 😂", time: "Yesterday" },
];
const MESSAGES = [
  { me: false, text: "Did you see the offer from the other company?" },
  { me: true, text: "Yes — 18% more, but I haven't told my manager yet 🤫" },
  { me: false, text: "Your secret is safe. Lunch tomorrow to talk it over?" },
  { me: true, text: "Perfect. 12:30 at the usual place." },
];

function StoreButton(props) {
  return (
    <Show
      when={LIVE}
      fallback={
        <a class={"btn " + (props.class || "")} href={REPO} title="Under review at the Chrome Web Store">
          <span class="dot" /> Coming soon to Chrome
        </a>
      }
    >
      <a class={"btn " + (props.class || "")} href={STORE_URL}>Add to Chrome — it's free</a>
    </Show>
  );
}

/* ---------- Hero demo: a chat window with Peekless on it ---------- */

function ChatBody(props) {
  return (
    <div class="chat-body">
      <aside class="chat-list">
        <For each={CHATS}>
          {(c, i) => (
            <div class={"chat-item" + (i() === 0 ? " active" : "")}>
              <div class="avatar">{c.name[0]}</div>
              <div class="chat-meta">
                <div class="row"><b class="pv">{c.name}</b><small>{c.time}</small></div>
                <div class="row"><span class="pv last">{c.last}</span>
                  <Show when={c.unread}><i class="badge">{c.unread}</i></Show></div>
              </div>
            </div>
          )}
        </For>
      </aside>
      <div class="thread">
        <div class="thread-head"><div class="avatar sm">M</div><b class="pv">Maya Chen</b></div>
        <div class="bubbles">
          <For each={MESSAGES}>
            {(m) => <p class={"bubble pv" + (m.me ? " me" : "")}>{m.text}</p>}
          </For>
        </div>
        <div class="compose">Type a message</div>
      </div>
    </div>
  );
}

function Demo() {
  const [style, setStyle] = createSignal("blur");
  const [mode, setMode] = createSignal("hover");
  const [pos, setPos] = createSignal({ x: -999, y: -999 });
  let box;

  const move = (e) => {
    const r = box.getBoundingClientRect();
    setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
  };

  return (
    <div class="demo">
      <div class="demo-controls" role="group" aria-label="Demo settings">
        <div class="seg">
          <For each={[["blur", "Blur"], ["frost", "Frosted"], ["redact", "Redact"]]}>
            {([v, l]) => <button classList={{ on: style() === v }} onClick={() => setStyle(v)}>{l}</button>}
          </For>
        </div>
        <div class="seg">
          <For each={[["hover", "Hover to read"], ["spot", "Spotlight"]]}>
            {([v, l]) => <button classList={{ on: mode() === v }} onClick={() => setMode(v)}>{l}</button>}
          </For>
        </div>
      </div>

      <div class="window">
        <div class="titlebar"><i /><i /><i /><span>web.chat.example</span>
          <img src={`${BASE}logo.svg`} alt="" class="ext" /></div>
        <div
          ref={box}
          class={`stage st-${style()} md-${mode()}`}
          style={{ "--x": `${pos().x}px`, "--y": `${pos().y}px` }}
          onMouseMove={move}
          onMouseLeave={() => setPos({ x: -999, y: -999 })}
        >
          <Show when={mode() === "spot"} fallback={<div class="layer covered"><ChatBody /></div>}>
            <div class="layer clear" aria-hidden="true"><ChatBody /></div>
            <div class="layer covered whole"><ChatBody /></div>
          </Show>
        </div>
      </div>
      <p class="hint">{mode() === "hover"
        ? "Move your mouse over a name or a message to read it."
        : "The page stays covered; only the spot around your mouse is clear."}</p>
    </div>
  );
}

/* ---------- Vault demo: the deadman key ---------- */

function VaultDemo() {
  const [held, setHeld] = createSignal(false);
  const [released, setReleased] = createSignal(false);
  let timer;
  const down = () => { setHeld(true); setReleased(false); };
  const up = () => {
    if (!held()) return;
    setHeld(false); setReleased(true);
    clearTimeout(timer); timer = setTimeout(() => setReleased(false), 2200);
  };
  const kd = (e) => { if (e.key === "Shift" && !e.repeat) down(); };
  const ku = (e) => { if (e.key === "Shift") up(); };
  onMount(() => {
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", up);
  });
  onCleanup(() => {
    removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", up);
    clearTimeout(timer);
  });

  return (
    <div class="window vault-win">
      <div class="vault-bar">
        <img src={`${BASE}logo.svg`} alt="" /><b>peekless</b><span class="tag">VAULT</span>
        <div class="addr">Open a site in the Vault…</div>
        <span class={"pill" + (held() ? " on" : "")}>{held() ? "Looking" : "Deadman on"}</span>
      </div>
      <div
        class="vault-stage"
        onPointerDown={(e) => { e.preventDefault(); down(); }}
        onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
      >
        <div class={"vault-site" + (held() ? " open" : "")} aria-hidden={!held()}>
          <div class="fake-feed">
            <div class="video"><span>▶ 12:04</span></div>
            <div class="lines"><i /><i /><i class="s" /></div>
          </div>
        </div>
        <Show when={!held()}>
          <div class="shut">
            <img src={`${BASE}logo.svg`} alt="" />
            <b>Peekless</b>
            <span>Hold <kbd>Shift</kbd> or press and hold here to look.</span>
          </div>
        </Show>
        <Show when={released()}>
          <div class="toast">Hidden · video paused · tab muted</div>
        </Show>
      </div>
    </div>
  );
}

/* ---------- Screenshots ---------- */

const SHOTS = [
  ["shot1", "The Vault", "The site runs inside Peekless: the tab and address bar never show it."],
  ["shot2", "Only what matters", "Pick parts of any site; reveal them on hover, a shortcut, or while you hold a key."],
  ["shot3", "Deadman key", "Let go and it's gone: page hidden, videos paused, tab muted."],
  ["shot4", "Peekless Detect", "Emails, phone numbers, cards, IBANs and API keys blurred automatically."],
  ["shot5", "Built in", "Twelve chat, mail and social sites work the moment you install."],
];

function Gallery() {
  const [i, setI] = createSignal(0);
  return (
    <div class="gallery">
      <div class="tabs" role="tablist">
        <For each={SHOTS}>
          {(s, k) => (
            <button role="tab" aria-selected={i() === k()} classList={{ on: i() === k() }} onClick={() => setI(k())}>
              {s[1]}
            </button>
          )}
        </For>
      </div>
      <figure>
        <img src={`${BASE}img/${SHOTS[i()][0]}.webp`} width="1280" height="800" alt={SHOTS[i()][1]} loading="lazy" />
        <figcaption>{SHOTS[i()][2]}</figcaption>
      </figure>
    </div>
  );
}

/* ---------- Page ---------- */

const FEATURES = [
  ["👁", "Hover to read", "Everything private is blurred; point at it and it's clear. Move away and it's gone again."],
  ["🎯", "Any website", "Right-click any page, choose Blur part of this page…, and point at what to hide. No code, no selectors to type."],
  ["🔎", "Peekless Detect", "Emails, phone numbers, card numbers, IBANs and API keys are found and blurred on their own."],
  ["🪟", "Switch away, stay covered", "Change window or take a call, and the page covers itself until you're back."],
  ["🔐", "The Vault", "Open a site inside Peekless: the tab title, icon and address bar show only Peekless."],
  ["⏻", "Deadman key", "Hold a key to look. Let go: the page hides, videos pause and the tab mutes."],
];

const FAQ = [
  ["Does Peekless read my messages?",
    "It looks at the page only to know what to blur, right on your screen. Nothing is saved, and nothing is sent anywhere: Peekless has no servers."],
  ["Is it free?", "Yes. Everything on this page is free."],
  ["Which browsers?", "Chrome, and Chromium-based browsers that install from the Chrome Web Store, such as Edge, Brave and Opera."],
  ["Does it work with the WhatsApp or Slack apps?", "It works on their web versions in your browser — web.whatsapp.com, app.slack.com and the like — not the desktop or phone apps."],
];

export default function App() {
  return (
    <>
      <nav class="nav">
        <a class="brand" href="#top"><img src={`${BASE}logo.svg`} alt="" />peekless</a>
        <div class="links">
          <a href="#features">Features</a><a href="#vault">Vault</a><a href="#privacy">Privacy</a>
          <a href={REPO}>GitHub</a>
        </div>
        <StoreButton class="small" />
      </nav>

      <header class="hero" id="top">
        <div class="hero-text">
          <p class="eyebrow">Privacy blur for your screen</p>
          <h1>No more<br /><span>shoulder surfing.</span></h1>
          <p class="lead">
            Peekless blurs your chats, mail and feeds so people on the train, in the office or on your
            screen share can't read them. You still can: just hover.
          </p>
          <div class="cta"><StoreButton /><a class="ghost" href="#features">See what it does</a></div>
          <p class="fine">Free · works offline · collects nothing</p>
        </div>
        <Demo />
      </header>

      <section class="sites">
        <p>Works out of the box on</p>
        <ul><For each={SITES}>{(s) => <li>{s}</li>}</For><li class="plus">+ any site you pick</li></ul>
      </section>

      <section class="features" id="features">
        <h2>Private where it counts.<br /><span>Readable for you.</span></h2>
        <div class="grid">
          <For each={FEATURES}>
            {([icon, title, text]) => (
              <article class="card"><div class="ic">{icon}</div><h3>{title}</h3><p>{text}</p></article>
            )}
          </For>
        </div>
      </section>

      <section class="vault" id="vault">
        <div class="vault-text">
          <p class="eyebrow">Peekless Vault</p>
          <h2>Hold to look.<br /><span>Let go, it's gone.</span></h2>
          <p>
            Some pages shouldn't even show in your tab bar. Open them in the Vault and they run inside
            Peekless: the tab and address bar show only Peekless, links stay inside, and favourites sit
            behind a short passkey.
          </p>
          <p>
            Turn on the deadman key and the page stays hidden until you hold it. Let go and it hides
            instantly, pausing videos and muting the tab. Try it here.
          </p>
        </div>
        <VaultDemo />
      </section>

      <section class="shots"><Gallery /></section>

      <section class="privacy" id="privacy">
        <img src={`${BASE}logo.svg`} alt="" class="big-logo" />
        <h2>Privacy by design.</h2>
        <p class="lead">
          A privacy tool shouldn't need your trust — so Peekless is built to need none.
        </p>
        <div class="pgrid">
          <div><b>No servers</b><span>There is nowhere for your data to go. Peekless runs entirely in your browser.</span></div>
          <div><b>No analytics</b><span>No tracking, no telemetry, no ads. Not even on this page.</span></div>
          <div><b>Works offline</b><span>Settings stay in Chrome on your computer; Vault favourites are encrypted.</span></div>
        </div>
        <a class="ghost light" href={`${BASE}privacy.html`}>Read the privacy policy</a>
      </section>

      <section class="faq">
        <h2>Questions</h2>
        <For each={FAQ}>
          {([q, a]) => <details><summary>{q}</summary><p>{a}</p></details>}
        </For>
      </section>

      <section class="final">
        <h2>Blur what's yours. <span>Hover to read.</span></h2>
        <StoreButton />
      </section>

      <footer>
        <span>© 2026 Peekless</span>
        <a href={`${BASE}privacy.html`}>Privacy policy</a>
        <a href={REPO}>Source</a>
        <a href={`${REPO}/issues`}>Contact</a>
        <span class="muted">Not affiliated with WhatsApp, Telegram, Slack, Microsoft, Meta, Google or any other site named here.</span>
      </footer>
    </>
  );
}
