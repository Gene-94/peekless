// Site adapters: everything that depends on a site's page structure lives here.
// content.js (the core) only talks to the adapter returned by wabDetectSite().
//
// An adapter provides:
//   id                      "wa" | "tg" (selects storage keys, see defaults.js)
//   rows()                  chat list rows (outermost element per chat)
//   rowIdentity(row)        { key, name } - key is stable (peer id when available)
//   avatar(el)              optional: the photo element inside a row/header
//   selectedRow()           the row of the open chat, if the site marks it
//   header()                header of the open chat
//   headerName()            chat name as shown in the header
//   directCurrent()         optional: { key, name } of the open chat from ids/URL
//   main()                  container of the open chat (header + messages + composer)
//   footer()                composer area (bottom edge of the message area)
//   inputs()                elements you type into
//   bubble(el, main)        message bubble containing el (for hover reveal)
//   profiles()              side panels showing the chat's profile
//   stories()               stories bars
//   senders()               optional: sender names/avatars inside group messages (stealth)
//   area()                  optional: element whose box is the blurred message area
//                           (instead of main() minus header() and footer())
//   kind                    optional: "feed" = posts instead of chats (area + bubble only)
//   label                   optional: what a feed-kind page is called in messages ("Feed")
//   deep                    optional: the page is inside shadow roots (hover looks inside them)
//   fullPage()              optional: blur layer covers the window below this y (instead of area())
//   allFrames               optional: the site draws its page in an iframe; the top frame
//                           stays quiet when it holds nothing (manifest: all_frames)
//   nav()                   optional: folder/label sidebars, blurred with the list
//   rowKeep                 optional: selector of row cells that stay clear (controls)
//   badgeAnchor(el)         optional: no photos on this site; the badge goes at this element
//   clip()                  optional: pane the area scrolls in (the layer stays inside it)
//   padX                    optional: px the layer reaches past the area's sides (content that sticks out)
//   veilZ                   optional: z-index for the blur layer if the site's own layers
//                           sit above the default (50). Checked on the real pages.
//
// A site whose pages differ (Facebook feed vs Messenger) is a router: { id, pick() }
// returning the adapter for the current page. Pages change without reloading, so
// the core asks pick() every time.

const WAB_ADAPTERS = (() => {
  const norm = wabNorm;
  const text = (el) => (el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "");
  const all = (sel) => [...document.querySelectorAll(sel)];

  // ---------- WhatsApp ----------
  const WA_ROW = '#pane-side [role="listitem"], #pane-side [role="row"]';
  function waName(el) {
    if (!el) return "";
    const n = el.querySelector("span[title]") || el.querySelector('span[dir="auto"]');
    return n ? n.getAttribute("title") || n.textContent || "" : "";
  }

  // WhatsApp gives no ids, so the bubble is found by shape: walk up from the
  // hovered element to its message row and take the highest ancestor clearly
  // narrower than the row. Hovering empty space beside a bubble finds nothing.
  function waBubble(el) {
    const container =
      el.closest('#main [role="row"]') || el.closest("#main .message-in, #main .message-out") || el.closest("#main [data-id]");
    if (!container || el === container) return null;
    const cw = container.getBoundingClientRect().width;
    let best = null;
    for (let n = el; n && n !== container; n = n.parentElement) {
      const w = n.getBoundingClientRect().width;
      if (w > 0 && w < cw * 0.92) best = n;
    }
    return best;
  }

  const whatsapp = {
    id: "wa",
    rows: () => all(WA_ROW).filter((r) => !r.parentElement?.closest(WA_ROW)),
    rowIdentity(row) {
      const name = waName(row);
      return name ? { key: norm(name), name } : null;
    },
    selectedRow() {
      const s = document.querySelector('#pane-side [aria-selected="true"]');
      return s ? s.closest("[data-wab-row]") || s : null;
    },
    header: () => document.querySelector("#main header"),
    headerName: () => waName(document.querySelector("#main header")),
    main: () => document.getElementById("main"),
    footer: () => document.querySelector("#main footer"),
    inputs: () => all('#main footer [contenteditable="true"]'),
    bubble: waBubble,
    profiles: () => [],
    stories: () => [],
  };

  // ---------- Telegram Web A (web.telegram.org/a/) ----------
  const peerFromHash = () => (location.hash.match(/^#(-?\d+)/) || [])[1];

  const telegramA = {
    id: "tg",
    rows: () => all("#LeftColumn .ListItem.Chat"),
    rowIdentity(row) {
      const name = text(row.querySelector(".fullName"));
      const id = (row.dataset.testid || "").match(/chat-item-(-?\d+)/)?.[1];
      if (id) return { key: `tg:${id}`, name: name || id };
      return name ? { key: norm(name), name } : null;
    },
    avatar: (el) => el.querySelector(".Avatar"),
    selectedRow: () => document.querySelector("#LeftColumn .ListItem.Chat.selected"),
    header: () => document.querySelector("#MiddleColumn .MiddleHeader"),
    headerName: () => text(document.querySelector("#MiddleColumn .MiddleHeader .fullName")),
    directCurrent() {
      const sel = this.selectedRow();
      if (sel) return this.rowIdentity(sel);
      const id = peerFromHash();
      return id ? { key: `tg:${id}`, name: this.headerName() || id } : null;
    },
    main: () => document.getElementById("MiddleColumn"),
    footer: () =>
      document.querySelector("#MiddleColumn .middle-column-footer") || document.querySelector("#MiddleColumn .Composer"),
    inputs: () => all("#editable-message-text"),
    bubble: (el) => el.closest("#MiddleColumn .message-content"),
    profiles: () => all("#RightColumn"),
    stories: () => all("#StoryRibbon, #StoryToggler"),
  };

  // ---------- Telegram Web K (web.telegram.org/k/) ----------
  const kHeader = () =>
    document.querySelector("#column-center .chat.active .topbar") ||
    document.querySelector("#column-center .topbar:not(.hide)");

  const telegramK = {
    id: "tg",
    rows: () => all("#column-left .chatlist-chat[data-peer-id]"),
    rowIdentity(row) {
      const name = text(row.querySelector(".user-title .peer-title") || row.querySelector(".peer-title"));
      const id = row.dataset.peerId;
      if (id) return { key: `tg:${id}`, name: name || id };
      return name ? { key: norm(name), name } : null;
    },
    avatar: (el) => el.querySelector(".dialog-avatar, .avatar, avatar-element"),
    selectedRow: () => document.querySelector("#column-left .chatlist-chat.active[data-peer-id]"),
    header: kHeader,
    headerName: () => text(kHeader()?.querySelector(".peer-title")),
    directCurrent() {
      const sel = this.selectedRow();
      if (sel) return this.rowIdentity(sel);
      const title = kHeader()?.querySelector(".peer-title[data-peer-id]");
      const id = title?.dataset.peerId || peerFromHash();
      return id ? { key: `tg:${id}`, name: this.headerName() || id } : null;
    },
    main: () => kHeader()?.closest(".chat") || document.getElementById("column-center"),
    footer: () => kHeader()?.closest(".chat")?.querySelector(".chat-input") || null,
    inputs: () => all("#column-center .input-message-input"),
    bubble: (el) => el.closest("#column-center .bubble-content"),
    profiles: () => all("#column-right"),
    // Web K's stories bar uses hashed CSS-module class names; match the stable part.
    stories: () => all('#column-left [class*="ListContainer"]'),
  };


  // ---------- Shared helpers for the newer sites ----------
  const noRows = { rows: () => [], rowIdentity: () => null, selectedRow: () => null };
  const noPanels = { profiles: () => [], stories: () => [], senders: () => [] };
  const noChat = { header: () => null, headerName: () => "", main: () => null, footer: () => null, inputs: () => [] };

  // Bubble by shape (for sites without bubble markup): inside the message row,
  // the highest ancestor of the hovered element that's clearly narrower than the row.
  function shapeBubble(el, rowSel) {
    const row = el.closest(rowSel);
    if (!row || el === row) return null;
    const rw = row.getBoundingClientRect().width;
    let best = null;
    for (let n = el; n && n !== row; n = n.parentElement) {
      const w = n.getBoundingClientRect().width;
      if (w > 0 && w < rw * 0.92) best = n;
    }
    return best;
  }

  // The highest ancestor of el (below root) that is still at most maxH tall.
  function block(el, root, maxH) {
    if (!root) return null;
    let best = null;
    for (let n = el; n && n !== root; n = n.parentElement) {
      const r = n.getBoundingClientRect();
      if (r.height <= maxH && r.width > 20) best = n;
      else if (best) break;
    }
    return best;
  }

  const outermost = (el, sel) => {
    let a = el.closest(sel);
    while (a && a.parentElement?.closest(sel)) a = a.parentElement.closest(sel);
    return a;
  };

  // Feeds: hovering reveals the part of the post under the cursor (header + picture,
  // caption, comments...), not the whole post: the largest ancestor clearly smaller than it.
  function postPart(el, post) {
    if (!post) return null;
    const H = post.getBoundingClientRect().height;
    let best = null;
    for (let n = el; n && n !== post; n = n.parentElement) {
      const r = n.getBoundingClientRect();
      if (r.height <= H * 0.85 && r.width > 40) best = n;
      else if (best) break;
    }
    return best && best.getBoundingClientRect().height > 24 ? best : post;
  }
  const feed = (id, area, bubble, extra = {}) => ({ id, kind: "feed", ...noRows, ...noChat, ...noPanels, area, bubble, ...extra });

  // ---------- Facebook: Messenger (/messages, messenger.com) + feed ----------
  // Messenger labels its parts with data-pagelet; each message row is data-scope="messages_table".
  const FB_ROW = '[role="navigation"] [role="grid"] [role="row"], [data-pagelet="MWThreadListThreadListRow"]';
  const FB_MAIN = '[data-pagelet="MWInboxDetail_MessageList"]';
  const fbThread = (href) => (href || "").match(/\/t\/([^/?#]+)/)?.[1];
  const fbMain = () => document.querySelector(FB_MAIN) || document.querySelector('[role="main"]');
  const fbHeader = () => document.querySelector('[data-pagelet="MWInboxDetail_MessageList_Header"]');
  const messenger = {
    id: "fb",
    ...noPanels,
    profiles: () => all('[data-pagelet="MWInboxDetail_ThreadDetail"]'), // the contact's details panel
    rows: () => all(FB_ROW).filter((r) => r.querySelector('a[href*="/t/"]') && !r.parentElement?.closest(FB_ROW)),
    rowIdentity(row) {
      const id = fbThread(row.querySelector('a[href*="/t/"]')?.getAttribute("href"));
      const name = text(row.querySelector('span[dir="auto"]'));
      return id ? { key: `fb:${id}`, name: name || id } : null;
    },
    selectedRow() {
      const a = document.querySelector('a[href*="/t/"][aria-current="page"], a[href*="/t/"][aria-current="true"]');
      return a ? this.rows().find((r) => r.contains(a)) || null : null;
    },
    directCurrent() {
      const id = fbThread(location.pathname);
      if (!id) return null;
      const row = this.rows().find((r) => fbThread(r.querySelector('a[href*="/t/"]')?.getAttribute("href")) === id);
      return row ? this.rowIdentity(row) : { key: `fb:${id}`, name: this.headerName() || id };
    },
    header: fbHeader,
    headerName: () => text(fbHeader()?.querySelector('h2, span[dir="auto"]')),
    main: fbMain,
    footer: () => document.querySelector(`${FB_MAIN} [role="textbox"][contenteditable="true"]`)?.closest('[role="region"]') || null,
    inputs: () => all('[role="main"] [role="textbox"][contenteditable="true"]'),
    bubble: (el) => shapeBubble(el, '[data-scope="messages_table"]'),
  };
  const facebookFeed = feed(
    "fb",
    () => document.querySelector('[role="feed"]'),
    (el) => postPart(el, outermost(el, '[role="feed"] [role="article"]')),
    { profiles: () => all('[role="complementary"]') } // contacts sidebar (names + photos)
  );
  const facebook = {
    id: "fb",
    pick: () => (location.hostname.endsWith("messenger.com") || location.pathname.startsWith("/messages") ? messenger : facebookFeed),
  };

  // ---------- Instagram: DMs (/direct) + feed ----------
  // DM rows have no ids in the page, so chats are keyed by name (like WhatsApp); the open
  // chat is the row with aria-pressed, or matched by the header name.
  const IG_LIST = '[data-pagelet="IGDInboxThreadListScrollableAreaPagelet"]';
  const IG_HEAD = '[data-pagelet^="IGDInboxHeader"]';
  const IG_MSGS = '[data-pagelet="IGDMessagesList"]';
  const instagramDM = {
    id: "ig",
    ...noPanels,
    rows: () =>
      all(`${IG_LIST} [role="button"]`).filter((r) => {
        const h = r.getBoundingClientRect().height;
        return h >= 50 && h <= 100 && !r.parentElement?.closest(`${IG_LIST} [role="button"]`);
      }),
    rowIdentity(row) {
      const name = text(row.querySelector('span[dir="auto"]'));
      return name ? { key: norm(name), name } : null;
    },
    selectedRow() {
      return this.rows().find((r) => r.getAttribute("aria-pressed") === "true") || null;
    },
    header: () => document.querySelector(IG_HEAD),
    headerName: () => text(document.querySelector(`${IG_HEAD} h2`) || document.querySelector(`${IG_HEAD} span[dir="auto"]`)),
    main: () => document.querySelector(IG_MSGS),
    area: () => document.querySelector(IG_MSGS),
    footer: () => null,
    inputs: () => all('[data-pagelet^="IGDComposer"] [contenteditable="true"], [role="main"] [role="textbox"][contenteditable="true"]'),
    bubble: (el) => el.closest(`${IG_MSGS} [role="article"]`) || shapeBubble(el, `${IG_MSGS} [role="group"]`),
  };
  const instagramFeed = feed(
    "ig",
    () => document.querySelector("main article")?.parentElement || null,
    (el) => postPart(el, el.closest("main article")),
    {
      padX: 40, // the author's photo sticks out past the post's left edge
      // Stories row (faces + names) and the floating Messages bubble (recent chats' photos).
      stories: () => all('main div[role="presentation"]').filter((e) => e.querySelector("ul li [role=button]")),
      profiles: () => all('[data-pagelet^="IGDChatTabsRoot"]'),
      // A chat left open in Messages stays in a fixed window (bottom right) on other pages.
      mini() {
        const list = document.querySelector(IG_MSGS);
        if (!list) return null;
        let win = list;
        while (win && getComputedStyle(win).position !== "fixed") win = win.parentElement;
        if (!win) return null;
        const name = win.querySelector("h2");
        return {
          win,
          list,
          head: name?.closest('a, [role="link"]') || name,
          inputs: [...win.querySelectorAll('[role="textbox"], [contenteditable="true"]')],
          bubble: instagramDM.bubble,
        };
      },
    }
  );
  const instagram = { id: "ig", pick: () => (location.pathname.startsWith("/direct") ? instagramDM : instagramFeed) };

  // ---------- Discord: DMs and server channels ----------
  const DC_DM = 'nav[class*="privateChannels"] li[role="listitem"]';
  const DC_CHANNEL = 'nav li[class*="containerDefault"]';
  const dcHeader = () => document.querySelector('section[class*="title_"]');
  const dcLink = (row) => row.querySelector('a[href^="/channels/"]');
  const discord = {
    id: "dc",
    rows: () => [
      ...all(DC_DM).filter((li) => li.querySelector('a[href^="/channels/@me/"]')),
      ...all(DC_CHANNEL).filter((li) => li.querySelector('a[data-list-item-id^="channels___"]')),
    ],
    rowIdentity(row) {
      const id = dcLink(row)?.getAttribute("href").split("/")[3];
      const name = text(row.querySelector('[class*="name_"]'));
      return id ? { key: `dc:${id}`, name: name || id } : null;
    },
    avatar: (el) => el.querySelector('[class*="avatar_"] img, img[class*="avatar"]'),
    // Channels have no photo: the badge replaces their # icon (list and open channel's header).
    icon: (el) => el.querySelector('[class*="iconContainer"]') || el.querySelector("h1 svg, h1 [class*=icon]") || el.querySelector('svg[class*="icon"]'),
    selectedRow: () => document.querySelector(`${DC_CHANNEL}[class*="selected"]`),
    directCurrent() {
      const m = location.pathname.match(/^\/channels\/([^/]+)\/(\d+)/);
      if (!m) return null;
      const row = this.rows().find((r) => dcLink(r)?.getAttribute("href").split("/")[3] === m[2]);
      return row ? this.rowIdentity(row) : { key: `dc:${m[2]}`, name: this.headerName() || m[2] };
    },
    header: dcHeader,
    headerName: () => text(dcHeader()?.querySelector("h1")),
    main: () => document.querySelector('main[class*="chatContent"]'),
    footer: () => document.querySelector('main[class*="chatContent"] form'),
    inputs: () => all('[role="textbox"][data-slate-editor]'),
    bubble: (el) => el.closest('li[id^="chat-messages-"]'),
    profiles: () => all('[class*="membersWrap"], aside[class*="profilePanel"], [class*="userProfileOuter"]'),
    stories: () => [],
    senders: () => all('li[id^="chat-messages-"] img[class*="avatar_"], li[id^="chat-messages-"] [id^="message-username-"]'),
  };

  // ---------- Google Messages ----------
  // URLs are /web/conversations/<id> or, with several Google accounts, /web/u/<n>/conversations/<id>.
  // The row is the <a> inside the (inline) list item, so badges are positioned in a block box.
  const gmId = (href) => (href || "").match(/\/conversations\/([^/?#]+)/)?.[1];
  const GM_ROW = "mws-conversation-list-item a[data-e2e-conversation]";
  const googleMessages = {
    id: "gm",
    ...noPanels,
    rows: () => all(GM_ROW),
    rowIdentity(row) {
      const id = gmId(row.getAttribute("href"));
      const name = text(row.querySelector("[data-e2e-conversation-name]"));
      return id ? { key: `gm:${id}`, name: name || id } : null;
    },
    avatar: (el) => el.querySelector(".avatar-container, mws-avatar"),
    selectedRow: () => document.querySelector(`${GM_ROW}[aria-selected="true"]`),
    directCurrent() {
      const id = gmId(location.pathname);
      if (!id || id === "new") return null;
      const sel = this.selectedRow();
      return sel ? this.rowIdentity(sel) : { key: `gm:${id}`, name: this.headerName() || id };
    },
    header: () => document.querySelector("mws-header[data-e2e-conversation-header]"),
    headerName: () => text(document.querySelector("mws-header[data-e2e-conversation-header] h2")),
    main: () => document.querySelector("[data-e2e-conversation-container]"),
    footer: () => document.querySelector("mws-message-compose"),
    inputs: () => all('mws-message-compose [contenteditable="true"], mws-message-compose textarea'),
    bubble: (el) => el.closest(".part-content-container") || el.closest("mws-message-part-router"),
  };

  // ---------- Slack ----------
  // Channels and DMs in the sidebar, plus the DMs view (/client/<team>/dms), whose URL
  // doesn't name the open DM: there it's matched by the header name.
  const SL_DM_ITEM = '[data-qa="virtual-list-item"]';
  const slDmRows = () => all(`${SL_DM_ITEM} > [data-qa="dms_channel"]`).map((d) => d.parentElement);
  const slack = {
    id: "sl",
    veilZ: 201, // Slack's scroll container is z-index 200
    rows: () => [...all(".p-channel_sidebar__channel"), ...slDmRows()],
    rowIdentity(row) {
      const itemKey = row.getAttribute("data-item-key");
      if (itemKey) {
        const name = text(row.querySelector('[data-qa^="activity_ia"][data-qa*="senders_primary"], .p-activity_ia4_page__item__senders__primary'));
        return { key: `sl:${itemKey.split(".")[0]}`, name: name || itemKey };
      }
      const id = row.getAttribute("data-qa-channel-sidebar-channel-id");
      const name = text(row.querySelector(".p-channel_sidebar__name")) || text(row);
      if (id) return { key: `sl:${id}`, name: name || id };
      return name ? { key: norm(name), name } : null;
    },
    avatar: (el) => el.querySelector(".c-base_entity__avatar, .c-avatar, img"),
    selectedRow: () =>
      document.querySelector('.p-channel_sidebar__channel[data-qa-channel-sidebar-channel-is-selected="true"]') ||
      slDmRows().find((r) => r.querySelector('[aria-selected="true"], [class*="--selected"]')) ||
      null,
    directCurrent() {
      const m = location.pathname.match(/^\/client\/[^/]+\/([CDG][A-Z0-9]+)/);
      if (!m) return null;
      return { key: `sl:${m[1]}`, name: text(this.selectedRow()?.querySelector(".p-channel_sidebar__name")) || m[1] };
    },
    header: () => document.querySelector(".p-view_header"),
    headerName: () => text(document.querySelector('.p-view_header [data-qa="channel_name"]')),
    main: () => document.querySelector(".p-message_pane"),
    area: () => document.querySelector(".p-message_pane"),
    footer: () => null,
    inputs: () => all('[data-qa="message_input"] [contenteditable="true"]'),
    bubble: (el) => el.closest('[data-qa="message_container"]'),
    profiles: () => all(".p-flexpane, .p-workspace__secondary_view"),
    stories: () => [],
    senders: () => all('.p-message_pane .c-message_kit__avatar, .p-message_pane [data-qa="message_sender"]'),
  };

  // ---------- Microsoft Teams (teams.live.com, teams.microsoft.com) ----------
  // The open chat isn't marked in the list or the URL; it's matched by the header title.
  function firstText(el, skipSel) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (skipSel && n.parentElement?.closest(skipSel)) continue;
      const t = n.textContent.replace(/\s+/g, " ").trim();
      if (t) return t;
    }
    return "";
  }
  const teams = {
    id: "tm",
    rows: () => all('[role="treeitem"][data-testid="list-item"]'),
    rowIdentity(row) {
      const v = row.getAttribute("data-fui-tree-item-value");
      const name = firstText(row, '[data-tid="PersonaAvatar"]');
      if (v) return { key: `tm:${wabHash(v)}`, name: name || "?" };
      return name ? { key: norm(name), name } : null;
    },
    avatar: (el) => el.querySelector('[data-tid="PersonaAvatar"]'),
    selectedRow: () => null,
    header: () => document.querySelector('[data-tid="entity-header"]'),
    headerName: () => text(document.querySelector('[data-tid="chat-title"]')),
    main: () => document.querySelector('[data-tid="message-pane-layout"]'),
    area: () => document.querySelector('[data-tid="message-pane-list-viewport"]'),
    footer: () => null,
    inputs: () => all('[data-tid="ckeditor"]'),
    bubble: (el) => el.closest('[data-tid="chat-pane-message"]') || el.closest('[data-tid="chat-pane-item"]'),
    profiles: () => [],
    stories: () => [],
    senders: () => all('[data-tid="message-author-name"], [data-tid="chat-pane-item"] [data-tid="PersonaAvatar"]'),
  };

  // ---------- LinkedIn messaging ----------
  // LinkedIn draws its pages inside a same-site iframe, so this runs in every frame
  // (manifest: all_frames). Rows have no ids in the page; chats are keyed by name.
  // The messaging panel and chat pop-ups shown on other pages (feed...) now live in a
  // shadow root (#interop-outlet); everything is looked up in the page and in there.
  // Found on the real site (Dec 2026).
  const LI_ROW = ".msg-conversation-listitem, .msg-overlay-list-bubble__convo-item--v2";
  const liRoots = () => [document, document.getElementById("interop-outlet")?.shadowRoot].filter(Boolean);
  const liAll = (sel) => liRoots().flatMap((r) => [...r.querySelectorAll(sel)]);
  const liOne = (sel) => liAll(sel)[0] || null;
  const linkedin = {
    id: "li",
    allFrames: true,
    deep: true, // styles are copied into the shadow root
    rows: () => liAll(LI_ROW).filter((r) => !r.parentElement?.closest(LI_ROW)),
    rowIdentity(row) {
      const name = text(row.querySelector(".msg-conversation-listitem__participant-names"));
      return name ? { key: norm(name), name } : null;
    },
    avatar: (el) => el.querySelector(".presence-entity, img.presence-entity__image, .msg-facepile-grid"),
    selectedRow: () => liOne(".msg-conversations-container__convo-item-link--active")?.closest(LI_ROW) || null,
    header: () => document.querySelector(".msg-thread .msg-title-bar"),
    headerName: () => text(document.querySelector(".msg-thread .msg-entity-lockup__entity-title")),
    main: () => document.querySelector(".msg-thread"),
    area: () => document.querySelector(".msg-thread .msg-s-message-list"),
    footer: () => document.querySelector(".msg-thread .msg-form"),
    inputs: () => all(".msg-thread .msg-form__contenteditable"),
    bubble: (el) => el.closest(".msg-s-event-listitem__body") || el.closest(".msg-s-event-listitem"),
    // A chat pop-up on other pages: its own blur layer, like Instagram's floating chat.
    mini() {
      const win = liOne(".msg-overlay-conversation-bubble");
      const list = win?.querySelector(".msg-s-message-list");
      if (!list) return null;
      return {
        win,
        list,
        head: win.querySelector(".msg-overlay-bubble-header__title") || win.querySelector(".msg-overlay-bubble-header"),
        inputs: [...win.querySelectorAll(".msg-form__contenteditable")],
        bubble: (el) => el.closest(".msg-s-event-listitem__body") || el.closest(".msg-s-event-listitem"),
      };
    },
    profiles: () => [],
    stories: () => [],
    senders: () => all(".msg-thread .msg-s-message-group__name, .msg-thread .msg-s-event-listitem__profile-picture"),
  };

  // ---------- Gmail ----------
  // Inbox rows and open emails are keyed by sender address, so a codename or "private"
  // follows the sender. The reading view is the list of messages (.adn) under the subject.
  const GL_THREAD = () => document.querySelector('[role="main"] .adn')?.closest('[role="list"]') || null;
  const gmail = {
    id: "gl",
    ...noPanels,
    // Folders and labels (with unread counts) in the left sidebar, below Compose.
    // Label chips sit inside inbox rows and next to the subject, which are blurred already.
    nav: () => all('[role="navigation"] .V3'),
    // Checkbox, star, importance marker and the hover buttons (archive, delete...) stay clear.
    rowKeep: "td.oZ-x3, td.apU, td.WA, td.bq4, td.PF",
    // No photos in the inbox: badges go at the start of the sender / the subject.
    badgeAnchor: (el) => (el.matches("tr") ? el.querySelector("td.yX") : el.querySelector("h2.hP")),
    clip: () => (GL_THREAD() ? document.querySelector('[role="main"]') : null),
    rows: () => all('tr.zA'),
    rowIdentity(row) {
      const s = row.querySelector("[email]");
      if (!s) return null;
      const email = s.getAttribute("email");
      return { key: `gl:${norm(email)}`, name: s.getAttribute("name") || text(s) || email };
    },
    selectedRow: () => null,
    directCurrent() {
      if (!GL_THREAD()) return null;
      const s = document.querySelector('[role="main"] .gD[email]');
      if (!s) return null;
      const email = s.getAttribute("email");
      return { key: `gl:${norm(email)}`, name: s.getAttribute("name") || text(s) || email };
    },
    header: () => (GL_THREAD() ? document.querySelector('[role="main"] h2.hP')?.closest(".ha") || null : null),
    headerName: () => "",
    main: GL_THREAD,
    area: GL_THREAD,
    footer: () => null,
    // Compose windows and inline replies.
    inputs: () => all('div[role="textbox"][contenteditable="true"].editable, [role="dialog"] div[contenteditable="true"][role="textbox"]'),
    // An email is one long message: reveal the paragraph (or the sender line) under the cursor.
    bubble: (el) => block(el, el.closest(".adn"), 180),
    // Stealth: sender name, address (.go), recipients' names and photo stay blurred on hover.
    senders: () => all('[role="main"] .adn .gD, [role="main"] .adn .go, [role="main"] .adn .g2, [role="main"] .adn img.ajn'),
  };

  // ---------- Outlook (outlook.live.com, outlook.office.com) ----------
  // Mail list rows are [role=option][data-convid] with an avatar and the sender's address
  // in a title. The open conversation has the subject on top (heading id "CONV_...") and a
  // scrolling area of message cards ([data-itempart-id]) whose sender / recipient lines are
  // headings with id "MSG_..." and whose body is [role=document]. Like Gmail, a badge
  // follows the sender. Checked on the real site (outlook.live.com).
  const OL_MSG_HEAD = '[data-itempart-id] [role="heading"][id^="MSG_"]';
  const olScroller = () => document.querySelector("[data-itempart-id]")?.closest('[data-is-scrollable="true"]') || null;
  const olSubject = () => document.querySelector('[role="main"] [role="heading"][id^="CONV_"]');
  function olHeader() {
    const subj = olSubject(), scroller = olScroller();
    if (!subj || !scroller) return null;
    let n = subj;
    while (n.parentElement && !n.parentElement.contains(scroller)) n = n.parentElement;
    return n;
  }
  const olEmail = (s) => (s || "").match(/[^\s<>"]+@[^\s<>"]+\.[a-z]{2,}/i)?.[0] || "";
  const outlook = {
    id: "ol",
    ...noPanels,
    nav: () => all('[role="tree"]'), // folders, with the list (revealed on hover)
    rows: () => all('[role="option"][data-convid]'),
    rowIdentity(row) {
      const s = row.querySelector('span[title*="@"]');
      const email = olEmail(s?.getAttribute("title"));
      const name = text(s) || email;
      return email || name ? { key: `ol:${norm(email || name)}`, name } : null;
    },
    avatar: (el) => el.querySelector('.fui-Avatar, [class*="fui-Avatar"]'),
    // Rows: badge on the photo. Subject line: badge at the start of the (blurred) subject.
    badgeAnchor: (el) => (el.matches('[role="option"]') ? undefined : el.querySelector('[role="heading"][id^="CONV_"]') || (el.matches('[id^="CONV_"]') ? el : null)),
    clip: () => olScroller(),
    selectedRow: () => document.querySelector('[role="option"][data-convid][aria-selected="true"]'),
    directCurrent() {
      const h = document.querySelector(OL_MSG_HEAD);
      const email = olEmail(h?.textContent);
      return email ? { key: `ol:${norm(email)}`, name: text(h).replace(/<.*$/, "").trim() || email } : null;
    },
    header: olHeader,
    headerName: () => "",
    main: olScroller,
    area: olScroller,
    footer: () => null,
    inputs: () => all('[contenteditable="true"][role="textbox"], [role="main"] div[contenteditable="true"][aria-label]'),
    bubble: (el) => block(el, el.closest("[data-itempart-id]"), 180),
    // Stealth: sender lines (name + address) and photos inside the conversation stay blurred.
    senders: () =>
      all(`${OL_MSG_HEAD}, [data-itempart-id] .fui-Avatar`).filter(
        (e) => !e.closest('[role="document"]')
      ),
  };

  // ---------- Reddit feed (not inspected: the browser tool can't open reddit.com) ----------
  // Search results (and other lists) aren't <shreddit-post>s: there the result is the
  // nearest box clearly smaller than the list holding it.
  function listItem(el, area) {
    for (let n = el; n && n !== area && n.parentElement; n = n.parentElement) {
      const h = n.getBoundingClientRect().height;
      if (h > 40 && (n.parentElement === area || n.parentElement.getBoundingClientRect().height > h * 1.6)) return n;
    }
    return null;
  }
  const RD_POST = 'shreddit-post, shreddit-ad-post, article, [data-testid="search-post-unit"], [data-testid="sdui-post-unit"]';
  // The right-hand column: on search it suggests communities and people named after what you
  // searched for; elsewhere it lists recently viewed posts. It sits beside <main>, outside the
  // feed area. Found by its ids, and by position (anything next to <main>, to its right) in
  // case those change. Each section in it is revealed on its own when hovered.
  function rdSide() {
    const main = document.querySelector("main");
    const m = main?.getBoundingClientRect();
    const found = new Set(all('#right-sidebar-container, #right-sidebar-contents, [slot="right-sidebar"]'));
    if (m && m.width > 50) {
      for (let n = main, i = 0; n.parentElement && i < 4; n = n.parentElement, i++) {
        for (const s of n.parentElement.children) {
          if (s === n || s.contains(main) || /^(SCRIPT|STYLE|TEMPLATE)$/.test(s.tagName)) continue;
          const r = s.getBoundingClientRect();
          if (r.width > 120 && r.height > 60 && r.left >= m.right - 8) found.add(s);
        }
      }
    }
    const outer = [...found].filter((e) => !e.contains(main) && ![...found].some((o) => o !== e && o.contains(e)));
    return outer.map((e) => {
      while (e.children.length === 1 && e.firstElementChild.localName !== "a") e = e.firstElementChild;
      return e;
    });
  }
  const reddit = feed(
    "rd",
    () => document.querySelector("shreddit-feed") || document.querySelector("main"),
    (el, area) => postPart(el, el.closest(RD_POST) || listItem(el, area)),
    { side: rdSide }
  );

  // ---------- Reddit chat (/chat) ----------
  // Built from nested shadow roots: rs-app > rs-rooms-nav > rs-virtual-scroll >
  // rs-rooms-nav-room, each room with its own shadow root holding a link
  // (a.container[href="/room/!<id>:reddit.com"]) with .room-name, .last-message and
  // rs-room-icon. The link is the row; content.js copies its styles into those shadow
  // roots (deep: true). Layout taken from a structure dump the user ran in their tab:
  // the browser tool can't open reddit.com. The message pane wasn't in that dump, so it
  // is found by position (right of the room list) and messages by shape.
  function deepBlock(el) {
    const vw = window.innerWidth;
    let best = null;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement || n.getRootNode()?.host) {
      const r = n.getBoundingClientRect();
      if (r.width < vw * 0.7 && r.height < 320 && r.width > 40) best = n;
      else if (best) break;
    }
    return best;
  }
  const up = (n) => n.parentElement || n.getRootNode()?.host || null;
  function shadowAll(root, sel, out = []) {
    if (!root) return out;
    out.push(...root.querySelectorAll(sel));
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) shadowAll(el.shadowRoot, sel, out);
    return out;
  }
  const rdRoom = (s) => {
    const m = (s || "").match(/\/room\/(![^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };
  const rsApp = () => document.querySelector("rs-app")?.shadowRoot || null;
  const rsNav = () => rsApp()?.querySelector("rs-rooms-nav") || shadowAll(rsApp(), "rs-rooms-nav")[0] || null;
  function rdMain() {
    if (!rdRoom(location.pathname)) return null;
    const nav = rsNav();
    const box = nav?.parentElement || rsApp()?.querySelector(".rs-app-container");
    if (!box) return null;
    const nr = nav?.getBoundingClientRect();
    for (const k of box.children) {
      if (k === nav) continue;
      const r = k.getBoundingClientRect();
      if (r.width > 100 && r.height > 200 && (!nr || nr.width === 0 || r.left >= nr.right - 2)) return k;
    }
    return null;
  }
  let rdInputCache = { at: 0, main: null, els: [] };
  function rdInputs() {
    const main = rdMain();
    if (!main) return [];
    const now = Date.now();
    if (rdInputCache.main !== main || now - rdInputCache.at > 1500 || rdInputCache.els.some((e) => !e.isConnected)) {
      rdInputCache = { at: now, main, els: shadowAll(main.shadowRoot || main, 'textarea, [contenteditable="true"], [contenteditable=""]') };
      if (main.shadowRoot) rdInputCache.els.push(...main.querySelectorAll("textarea, [contenteditable]"));
    }
    return rdInputCache.els;
  }
  function rdFooter() {
    const main = rdMain(), input = rdInputs()[0];
    if (!main || !input) return null;
    const mw = main.getBoundingClientRect().width;
    for (let n = input; n && n !== main; n = up(n)) {
      if (n.getBoundingClientRect().width >= mw * 0.85) return n;
    }
    return null;
  }
  function rdBubble(el) {
    const main = rdMain();
    if (!main) return null;
    let best = null;
    for (let n = el; n && n !== main && n.nodeType === 1; n = up(n)) {
      const r = n.getBoundingClientRect();
      if (/timeline-event/.test(n.localName) && r.height < 600) return n;
      if (r.height <= 220 && r.width > 20) best = n;
      else if (best) break;
    }
    return best;
  }
  const redditChat = {
    id: "rd",
    ...noPanels,
    deep: true,
    rows: () =>
      shadowAll(rsNav()?.shadowRoot, "rs-rooms-nav-room")
        .map((h) => h.shadowRoot?.querySelector('a[href*="/room/!"]'))
        .filter(Boolean),
    rowIdentity(row) {
      const id = rdRoom(row.getAttribute("href"));
      const name = text(row.querySelector(".room-name"));
      return id ? { key: `rd:${id}`, name: name || id } : null;
    },
    avatar: (el) => el.querySelector("rs-room-icon"),
    selectedRow() {
      return this.rows().find((r) => r.classList.contains("selected") || r.getRootNode().host?.hasAttribute("selected")) || null;
    },
    directCurrent() {
      const id = rdRoom(location.pathname);
      if (!id) return null;
      const row = this.rows().find((r) => rdRoom(r.getAttribute("href")) === id);
      return row ? this.rowIdentity(row) : { key: `rd:${id}`, name: id };
    },
    header: () => null,
    headerName: () => "",
    main: rdMain,
    footer: rdFooter,
    inputs: rdInputs,
    bubble: rdBubble,
    senders: () => [],
  };
  const redditRouter = {
    id: "rd",
    pick: () => (location.hostname.startsWith("chat.") || location.pathname.startsWith("/chat") ? redditChat : reddit),
  };

  return { whatsapp, telegramA, telegramK, facebook, instagram, discord, googleMessages, slack, teams, linkedin, gmail, outlook, reddit: redditRouter };
})();

function wabDetectSite() {
  const { hostname, pathname, protocol } = location;
  // Local test pages only (the extension never runs on file:// URLs).
  if ((protocol === "file:" || hostname === "localhost") && window.__WAB_TEST_SITE) return WAB_ADAPTERS[window.__WAB_TEST_SITE];
  const site = WAB_HOSTS[hostname];
  if (site === "tg") return pathname.startsWith("/k") ? WAB_ADAPTERS.telegramK : WAB_ADAPTERS.telegramA;
  const bySite = {
    wa: "whatsapp", fb: "facebook", ig: "instagram", dc: "discord", gm: "googleMessages", sl: "slack", rd: "reddit",
    tm: "teams", li: "linkedin", gl: "gmail", ol: "outlook",
  };
  return site ? WAB_ADAPTERS[bySite[site]] : null;
}
