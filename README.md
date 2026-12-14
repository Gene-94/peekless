<img src="icons/icon128.png" width="64" alt="">

# Peekless

*Blur what's yours. Hover to read.* · **Privacy by design.**

A Chrome extension that blurs your chats, mail, feeds and any website you choose, so people
walking past (or watching your screen share) can't read them. You still can: hover to read.

**No data collection.** The extension has no servers, no analytics and no tracking. It never sends
anything anywhere: everything happens inside your browser. See [Privacy](#privacy).

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/hlfklhpmemnnlmpfffiildcfgpcegjoj) ·
**Website:** https://gene-94.github.io/peekless/

| Site | What's blurred | Checked against |
|---|---|---|
| WhatsApp Web | chats | test pages |
| Telegram Web (`/a/` and `/k/`) | chats | test pages built from Telegram's source code |
| Discord | DMs, server channels (in codename modes a channel's badge replaces its # icon, in the list and the open channel's header) | the real site |
| Google Messages | conversations | the real site |
| Slack | channels, DMs (sidebar and the DMs view) | the real site |
| LinkedIn | messaging page; on other pages (feed...) the messaging panel (rows with badges) and a chat pop-up (messages under a blur layer, name, compose box; Alt+Shift+B over it unblurs it). LinkedIn now draws these in a shadow root, which the extension styles too | the real site (panel); pop-up on a test page only |
| Gmail | inbox rows (label chips included), open emails (hover reveals a paragraph), subject, folders & labels sidebar (with the list, revealed on hover), compose (with *Blur what I'm typing*). Checkbox, star and Gmail's hover buttons stay clear; badges follow the sender | the real site |
| Outlook (outlook.live.com, outlook.office.com) | mail list (badges on the sender photos, following the sender), folders (with the list, revealed on hover), open emails (subject with the sender's badge, hover reveals a paragraph, sender lines stay hidden in stealth), compose (with *Blur what I'm typing*) | the real site (outlook.live.com); compose not yet checked |
| Microsoft Teams | chats | the real site (teams.live.com) |
| Facebook | feed posts, contacts sidebar | the real site |
| Instagram | feed posts (the layer reaches over the author photo beside each post), stories row, the floating Messages bubble, and a chat left open in a floating window on other pages (Reels, feed): messages, name, compose box | the real site |
| Messenger (facebook.com/messages) | chats, the contact details panel on the right | the real site |
| Instagram DMs | chats | the real site |
| Reddit | feed posts, search results and the column beside them (suggested communities and people, recently viewed posts) | test pages only (the browser tool can't open reddit.com) |
| Reddit chat (/chat) | room list (badges, open room matched by its room id), messages, compose box | built from a layout dump of the real page + test page; the extension copies its styles into Reddit's shadow roots |

## Install (developer mode)
1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder
4. Reload any open tab of a supported site (also after every update to the extension)
   A tab that wasn't reloaded keeps blurring but its shortcuts and popup changes stop
   working; pressing a shortcut there shows *Peekless was updated: reload this tab*.

## Shortcuts
- **Alt+Shift+B**: blur or unblur the open chat, or the feed (resets when you reload the page).
  With Instagram's floating chat window open, it toggles that window when the mouse or
  typing is in it, or when the page has no feed (Reels)
- **Alt+Shift+S**: spotlight mode on or off (turning it off goes back to your previous hover mode)
- **Alt+Shift+P**: the extension on or off
- **Alt+Shift+L**: blur or unblur the chat list
- **Alt+Shift+I**: turn *Blur what I'm typing* on or off (chat boxes, and any search bar or text box you type in)

Change them in the popup under *Keyboard shortcuts* (click it to open): click one and press the new keys. They work
while a supported site's tab is focused. A key set for the extension at
`chrome://extensions/shortcuts` works in any tab and takes priority; the popup lists
those. (Versions before 3.1 set Alt+Shift+B and Alt+Shift+S there.)

With per-site settings on, Alt+Shift+P, Alt+Shift+L and Alt+Shift+I change only that site.

## Messages: on hover
- **Reveal that message** (default): only the bubble under the mouse is revealed, in a
  window with rounded, softly faded edges that glides from message to message
- **Spotlight**: a soft window follows the cursor; move along a long message to read it
  (the size is adjustable). *Over videos* chooses what happens over a video or GIF: the
  spotlight follows the cursor (default) or the whole video is revealed. Embedded players
  (YouTube and the like) let the mouse through so the spotlight keeps following; hold still
  for a moment to click them (play, pause)
- **Don't reveal**

## Chat list photos
- **Blurred** (default): revealed on hover along with the rest of the row
- **Always blurred**: hovering reveals nothing (stealth)
- **Emoji / Number codename**: the photo is replaced by a coloured badge that comes from
  the chat, so each chat always gets the same badge and you can find chats without
  revealing them (stealth)
- **Your own codename**: open a chat, click the extension icon and pick an emoji (or type
  one, or a number) and a colour under *Codename for open chat*. It is saved in this
  browser only and used in both the list and the open chat. *Reset* goes back to automatic.

**Stealth**: in every mode except the default, hovering reveals nothing in the chat list
or the open chat's header: no name, no photo, no preview. The badge is how you tell chats
apart. Messages in the open chat still reveal with your chosen hover mode.
*In stealth, show open chat's name on hover* (off by default) lets you check who you're
talking to: hovering the header reveals the name, while the photo stays hidden.

## Telegram extras
- **Chats are identified by Telegram's chat ID**, not by name: codenames and private chats
  survive renaming a contact, and a chat gets the same badge in Web A and Web K.
- **Blur profile side panel**: the right-hand panel (name, photo, phone number, bio,
  shared media) is blurred whenever the open chat is.
- **Blur stories bar**: the row of contacts' story avatars at the top of the chat list.
- **Stealth in groups**: sender names and avatars inside group messages stay blurred
  even when you reveal a message.

## Feeds (Facebook, Instagram, Reddit)
Posts are blurred and reveal with the same hover mode as messages: the part of the post
under the mouse (its header and picture, or its caption, not the whole post), or the
spotlight. *Blur posts* in the popup turns it off; with per-site settings you can keep it
on for one site only. Alt+Shift+B blurs or unblurs the feed until you reload.

On Reddit, the feed and chat follow their own options (*Blur posts* and *Blur messages*),
also when you move between them without reloading.

Reddit's right-hand column is blurred with the feed: on search it suggests communities and
people named after what you searched for, elsewhere it lists posts you viewed recently. Each
section in it reveals on its own when hovered, and Alt+Shift+B unblurs it with the feed. It's
found by Reddit's sidebar ids and, should those change, as whatever sits to the right of the feed.

A chat you leave open when going from Instagram's Messages to Reels or the feed stays in a
floating window at the bottom right. It gets its own blur layer with the same hover reveal
as the full chat; its name follows the header (and stealth) rules and its compose box
*Blur what I'm typing*. Alt+Shift+B (or the popup's blur/unblur button) unblurs the window.

Instagram also has *Blur stories bar* (the stories row with names) and *Blur Messages
bubble* (the floating box with recent chats' photos, bottom right).

## The popup
The header shows the Peekless eye and wordmark. Colours: deep sea `#0B3B4F` (logo), Aegean
`#1F8A9E` (buttons, switches), veil `#5FC4CF` (picker highlight) and coral `#E5674F`, used only for
"off" and "paused".
The header shows whether blurring is on for the open site; its switch pauses it everywhere.
Every on / off setting is a switch and applies at once. *Look & privacy* holds Style (Blur /
Frosted / Redact), Strength (with its value in px), *Blur everything when I switch away*, *Blur
everything when I'm idle* and *Hide names in the tab title*. The shortcut
list is folded away under *Keyboard shortcuts*, and *Custom websites…* sits at the bottom
next to the version. It follows Chrome's light or dark theme.

## Peekless Detect: personal data, found for you
Switch on **Peekless Detect** in the menu and Peekless finds personal data anywhere on the page
and blurs just those words, in the page you're on, as it loads and as new content arrives:

| Type | Examples | How false matches are kept out |
|---|---|---|
| Emails | `maria.costa@example.com` | needs a real domain ending |
| Phone numbers | `+351 912 345 678`, `(212) 555-0199`, `0044 20 7946 0958` | 9–15 digits, and either a `+` / `00` prefix or split into groups; plain digit runs (order numbers), dates and ISBNs don't count |
| Card numbers | `4111 1111 1111 1111` | 13–19 digits that pass the card checksum (Luhn) |
| IBANs | `PT50 0002 0123 1234 5678 9015 4` | must pass the IBAN checksum |
| API keys & tokens | GitHub, GitLab, Stripe, OpenAI / Anthropic, AWS, Google, Slack, npm keys, JWTs, private-key headers | known key formats only |

Choose the types with the chips under the switch. Hover a blurred value to read it. The menu
shows how many values are blurred on the open page. It follows your Style (blur, frosted,
redact) and Strength.

It runs where Peekless runs: the built-in sites and your custom websites. On a website you
haven't set up, switching Detect on sets it up (with no selectors) and asks Chrome for access
to it. Like every setting, it is shared by all sites unless a site has *Separate settings*.

How it works: Peekless doesn't change the page's HTML. It marks the matches with the browser's
*CSS Custom Highlight API* and paints them blurred, so sites built with React and the like
keep working. Text you're typing in a box isn't covered (use *Blur what I'm typing*), and
neither is text inside a site's shadow DOM (parts of LinkedIn and Reddit). Nothing found is
stored or sent anywhere.

## Tab titles
Tabs show chat names and mail subjects ("Alice Smith | Messenger", a Gmail subject line) in the
tab strip, in screen shares and in the window switcher, even while the page is blurred. With
*Hide names in the tab title* (on by default) the tab shows only the site's name, e.g.
"WhatsApp" or "mail.example.com"; an unread count in front, "(3) WhatsApp", is kept. Switch it
off to get the site's own titles back.

**Disguise the tab (no name, no logo)** goes further: the tab says "New Tab" with a grey Peekless
logo, so neither the site's name, its logo nor an unread count shows in the tab strip, the
window switcher or a screen share. The site's own icons are set aside (their `rel` is renamed)
and come back when you switch it off; icons the site redraws later (WhatsApp's unread badge)
are caught too.

**The address bar can't be hidden by an extension**: Chrome doesn't allow it, and rewriting
the page's address underneath breaks sites like Gmail and WhatsApp. Chrome's own ways to
hide it: full screen (F11, ⌃⌘F on Mac), or open the site as its own window (⋮ menu → *Cast,
save and share* → *Install page as app…* or *Create shortcut…* with *Open as window*), which
has no address bar or tabs; Peekless works there the same way.

## Peekless Vault: sites you shouldn't be seen on
The Vault is a Peekless page a site runs inside. The tab shows only the Peekless logo and name,
and the address bar shows only `…/vault.html#<random token>`: not the site, not the chat, not the
search. The site's address is kept in Chrome's memory under that token (never in the address,
the browser history or on disk), so reloading the Vault comes back to the same page, and closing
Chrome forgets it.

**Getting in**
- **The Vault home** (popup → *Home*, or a shortcut you set at `chrome://extensions/shortcuts`
  for *Open Peekless Vault*): type an address, or click WhatsApp, Telegram, Gmail and the
  other built-in sites. The site never opens in a normal tab first.
- **Popup → *Open in Vault***: reopens the page you're on inside the Vault, in the same tab.
- **Right-click → *Open link in Peekless Vault*** or ***Move this page to Peekless Vault***.
- **Favourites**, behind a short passkey (4 to 12 digits). Press ☆ in the Vault's bar to save a
  site. The list is encrypted with your passkey (AES-GCM, key made from it with PBKDF2), so it
  can't be read from the extension's storage without it. Wrong tries make you wait longer each
  time. A short passkey keeps out people at your computer; it isn't meant to resist someone with
  a copy of your disk and time to guess. Forgot it? *Erase favourites and start again*.

**Inside: covered by default**
- **What's covered** (⚙ or the popup, per site):
  - *The whole page (groups show parts)*: everything is covered except the spotlight; groups
    uncover parts. For chats and mail.
  - *Only my groups (the rest as usual)*: the page is normal and only your groups are blurred,
    each revealed on hover, with its shortcut, or kept covered. For sites you browse and click
    around, like a forum or image board: pick the images with *All like this*, and the
    navigation, links and text stay readable. Holding the deadman key reveals your groups.
- In *the whole page* mode the page is covered (Blur, Frosted or Redact, at the Vault's own Strength) except a soft
  **spotlight** around the mouse. Its size is in the Vault settings (⚙).
- **Groups** uncover parts of the page. Press **🎯 Pick** (in the Vault's bar, in ⚙, or *Pick on
  the page* in the toolbar popup while on a Vault tab), click the part, grow or shrink it with
  ↑ ↓, and choose how it shows: *On hover* (uncovered while the mouse is over one, like a chat
  row), *Always* (the compose box, say) or *With a shortcut* (you then press its key
  combination). You can also type a CSS selector in ⚙. Groups are kept per site; the popup lists
  them on a Vault tab, where you can change how each shows or delete it.
- **Deadman key** (the *Hold Right Alt* pill in the bar, ⚙, or the popup): you look only while
  you hold the key. **When I let go** (per site): *Hide the whole page* (the Peekless screen,
  media paused, tab muted, as described below), or go back to normal: *Blur my groups again* in
  *only my groups* mode, *Back to the cover with the spotlight* in *whole page* mode (nothing is
  paused or muted then). The default is *Hide the whole page* in whole-page mode and *Blur my
  groups again* in only-my-groups mode. Let go and it's shut behind a Peekless screen, its videos and sounds pause and the tab
  is muted (unmuted when you hold it again; a tab you muted yourself stays muted). Holding it
  shows the whole page, the spotlight and your groups, or only one group. The key is **Right
  Alt** unless you choose another: while a letter or Space is held, most touchpads stop ("disable
  while typing" on Linux and Windows), so you couldn't move the pointer or scroll. Modifier keys
  don't cause that; ⚙ warns if you choose a key that does. (Space, if you choose it, doesn't
  count while you type in a text box.)
- **Lock** in the bar hides the page at once, pauses and mutes it; unlocking asks for your
  passkey if you've set one.
- **Switching windows or tabs** hides the page (*Hide when I switch windows* in ⚙).
- **Moving between pages** of a site shows a short blur instead of the Peekless screen, and the
  spotlight starts where your mouse is, without having to move it first.
- **Links stay in the Vault**: links that would open a new tab open in the Vault; middle-click or
  Ctrl/⌘+click opens them in a new Vault tab. The site can't open pop-up windows or navigate the
  tab away from the Vault.

**Which pages share settings**
A site's Vault settings apply to its whole domain, subdomains included: set them on
`boards.4chan.org` and they apply on `www.4chan.org` and every other part of `4chan.org` too,
and the ☆ shows it's a favourite there. ⚙ → *This site* → **Applies to** lists the domains
(comma-separated, each with all its subdomains). Add the domains a site loads from, like
`4chan.org, 4cdn.org` (where 4chan's images open), or narrow it: Gmail's guess is `google.com`,
which also covers Google Docs in the Vault; write `mail.google.com` to keep it to Gmail.
(The domain is guessed from the address, `bbc.co.uk` style endings included; the field is
there for when the guess is wrong. Settings from 4.5.0, kept per exact address, move over.)

**Where settings are kept**
- The Vault's look (style, strength, spotlight size) is saved like other settings.
- A site's own settings (what's covered, groups, deadman key) are kept in Chrome's memory while
  Chrome is open. For a **favourite** they are also saved inside your encrypted favourites, and
  come back when you unlock them: nothing on disk says which sites you open in the Vault. Other
  sites' settings are forgotten when Chrome closes; save the site with ☆ to keep them.
  (4.4 saved them unencrypted; unlocking or setting up your favourites moves them in and
  deletes the old copy.)

**Limits**
- Sign in once in a normal tab first: Google's sign-in page and WhatsApp's QR pairing may refuse
  to run inside another page. After that the Vault uses the same sign-in.
- Some sites refuse to run inside another page no matter what (some banks, sites that check
  for it). The Vault then says so and offers *Try again* or *Back*.
- A site Peekless has no access to yet asks once (Chrome's prompt), like adding a custom website.
  The access asked for is the whole domain with its subdomains (`*.youtube.com`), since sites
  redirect between them (`youtube.com` → `www.youtube.com`, or `consent.youtube.com` in the EU).
  Until 4.5.3 it asked for the exact address only, so YouTube looped between "didn't open" and
  *Allow access*.
- Calls, camera and notifications inside the Vault are untested.
- Chrome may warn in the console that the Vault's frame "can escape its sandboxing": that only
  applies to pages from the extension itself, not to the sites in it.

## Switching away and idle: the cover
With *Blur everything when I switch away* (and *when I'm idle*), the whole window is covered
by a layer of its own, with a small "Hidden by peekless" badge in the middle. It follows your
Style: *Blur* and *Frosted* blur everything behind it strongly (at least 24 px, or 3× your
Strength); *Redact* covers it with the page's own colour, so nothing shows through. It never
touches the page itself, so the message blur layer stays exactly where it was when you come
back. (Until 4.2.2 the page itself was blurred at a fixed 14 px; that could move the message
blur layer out of place until you scrolled.)

## Idle blur
*Blur everything when I'm idle* blurs the whole page after 30 s, 1, 2 or 5 minutes without
mouse, keyboard, wheel or touch input in that tab. Moving the mouse or pressing a key brings it
back. Input inside an embedded frame (a video player, LinkedIn's chat frame) isn't seen by the
page, so watching a video without touching anything also counts as idle.

## Right-click: "Blur part of this page…"
Right-click anywhere on a page and choose *Blur part of this page…* to start the picker (the
same as *🎯 Pick on the page* in the menu). On a website you already set up, the part you
right-clicked is chosen straight away; press ↑ / ↓ to grow or shrink it. Chrome gives the
extension access to that tab for this click only. To keep the blur on future visits, open the
menu on that website and allow access. On the built-in sites (WhatsApp, Gmail…) it points you to
the menu instead.

## Per-site settings
On a supported site's tab, the popup has a **Separate settings for …** switch.
- Off (default): the site uses the shared settings.
- On: the site gets its own copy of every display setting (starting from the shared ones).
  Changes made in the popup on that site, and the spotlight shortcut, affect only that site.
  Turn it off to go back to the shared settings.

Opened on any other tab, the popup edits the shared settings. Private chats and codenames
are always separate per site.

## Switching a site off
*Off on <site>* at the top of the menu switches the extension off on that site only (the
other sites keep blurring). Alt+Shift+P on a switched-off site switches it back on.

## Custom websites
Blur parts of any other website: open it, click the extension icon and press *Blur parts of this
website*. Type CSS selectors right in the menu: what they match blurs on the page as you type, with
a count of what each one finds. Chrome asks
once for access to the website, so the rules also apply on future visits (without it they work in
that tab until it reloads). The chat settings are hidden on these websites. *All custom websites…*
opens a page listing every website you set up. It uses your Style and Strength, *Blur everything
when I switch away* and Alt+Shift+P (switches that website off and on). When you save, Chrome asks
for access to that website only.

**No selectors needed: 🎯 Pick on the page.** Press it in the menu, then hover the page (the part
under the mouse is outlined) and click what you want blurred. The extension writes the selector for
you. *All like this* (the default) catches every element built the same way, e.g. every search
result on Google. *Only this one* catches just that element. ↑ / ↓ (or *Bigger* / *Smaller*) grow the
choice to the surrounding box or shrink it back. Every match is outlined with a count. *Blur it*
(Enter) saves it as a rule and Esc cancels. While you pick, the page is shown unblurred and its
links and buttons don't react to clicks. Open the menu again to see the rule, change its reveal or
edit it by hand.

**Reveal modes.** Each selector is revealed on *hover* (the whole element under the mouse), with a
*spotlight* (only a circle around the mouse is clear, like the spotlight on the built-in sites; its
size is set right below the selectors) or *always* blurred.

**Groups with their own shortcuts.** Selectors live in groups that you name yourself, e.g. "Sidebar"
or "Results". *+ New group* adds one. Each group has a checkbox to blur it or not, and a shortcut
button: click it and press the keys (with Ctrl, Alt or ⌘). That shortcut then blurs / unblurs the
group on the page, with a small note saying which. Backspace removes the shortcut, and keys already
used by the extension's own shortcuts aren't accepted. When a website has several groups, the picker
asks which group the new selector goes in.

**Separate settings for a website.** Tick *Separate settings for <website>* to give it its own
Style, Strength, spotlight size and *Blur everything when I switch away*, like the built-in sites.
The menu on these websites doesn't show the chat shortcuts. The extension's on / off shortcut
(Alt+Shift+P by default, changeable from a built-in site's menu) still switches the website off and on.

The rules are plain CSS, so they keep working when the site redraws itself (React and the like).
Pick selectors the site uses on purpose (`[aria-label="…"]`, `[data-testid="…"]`, `[role="…"]`,
ids, tags) rather than generated class names, which change when the site updates. *Check matches*
counts what each selector finds in an open tab. The built-in sites' features (badges, the message
blur layer with hover reveal, private chats) aren't available on custom websites.

## Other
- **Only private chats** mode: open a chat, click the extension icon, then click
  *Mark open chat as private*. Each site has its own list.
- Blur everything when the window loses focus or the tab is hidden (stays on even on sites
  that rewrite the page's classes, such as Instagram, Reddit and Discord). Clicking into
  something embedded in the page, such as a video, doesn't count as leaving.
- *Blur what I'm typing* covers the chat's message box and any search bar or text box you
  type in. While you're typing in a box, hovering it doesn't reveal it: click away, or use
  Alt+Shift+I.
- **Style** and **Strength** (2–40 px):
  - *Blur* (default)
  - *Frosted*: blur plus a grey film with washed-out colours, so photos and the shape of
    text stop being recognisable
  - *Redact*: blurred areas are filled with the page's own background colour and list
    names fade almost to nothing; badges, the hover reveal and spotlight still work

## Privacy
**Privacy by design:** Peekless is built so that nothing about you can leave your computer, not
as a promise added afterwards.

- **Nothing is collected or sent.** The extension makes no network requests (the only file it loads is
  its own stylesheet, from inside the extension). No analytics, no tracking, no accounts, no servers.
- **What it reads, and why:** on the supported sites it reads the page to find chat names, photos,
  messages and text boxes, only to blur them and pick a codename badge. With Peekless Detect on, it
  also scans the page's text for emails, phone numbers, cards, IBANs and keys, only to blur them.
  That happens in the page and is forgotten when you close it.
- **What it saves:** only your settings, in your browser's own extension storage on this computer
  (`chrome.storage.local`). It is never synced to your Google account, and is deleted when you remove
  the extension. Your settings include the names of chats you mark private and your codename
  choices (a codename is stored under the chat's name, address or id), plus your custom websites and
  their selectors. Versions before 3.6 used Chrome Sync storage; updating moves those settings to
  this computer and clears the synced copy.
- **Permissions:** access to the supported sites only (to blur them), `storage` (your settings),
  `scripting` and `activeTab` (to run your custom-website rules; `activeTab` only covers the tab
  you clicked the extension icon or its right-click item on), `contextMenus` (the *Blur part of
  this page…* and Vault items), `declarativeNetRequestWithHostAccess` (the Vault: while a tab
  shows the Vault, the `X-Frame-Options` and `Content-Security-Policy` headers are removed from
  pages loaded inside that tab's frames, so sites agree to run inside it; only in Vault tabs, only
  for sites Peekless has access to, and the rule is gone when the tab leaves the Vault or closes). A custom website gets access only when you add it
  and approve Chrome's prompt; removing it gives the access back.
- **Websites can't talk to it:** it accepts messages only from its own parts, and exposes no files
  to websites.
- **What a site can notice:** the extension works inside the page, so the site's own code could see
  its blur styles and markers on the page and tell that something is blurring it. It can't read your
  settings, and the extension sends nothing to it.

## Publishing (Chrome Web Store)
- `bash store/build.sh` builds `store/dist/peekless-<version>.zip`: only the files the extension
  runs, checked for missing files and syntax. Bump `version` in `manifest.json` before each upload
  (the store refuses a version it already has).
- `store/LISTING.md`: the listing text, single-purpose statement, permission justifications,
  privacy answers and reviewer notes, ready to paste into the Developer Dashboard.
- `store/images/`: store icon, five 1280×800 screenshots (made-up demo pages captured with the real
  extension), small promo tile 440×280, marquee 1400×560.
- `store/PRIVACY.md` and `site/public/privacy.html`: the privacy policy, published at
  https://gene-94.github.io/peekless/privacy.html

## Website
The homepage, https://gene-94.github.io/peekless/, is a small SolidJS + Vite app in `site/`.
`cd site && npm install && npm run build` writes the finished page into `docs/`, which GitHub Pages
serves (commit `docs/` after building). `npm run dev` previews it locally. `LIVE` in
`site/src/App.jsx` is `true` now that the store has approved Peekless, so the buttons link to the store.

## Code layout
- `sites.js`: everything that depends on a site's page structure (one adapter per site). **If something stops blurring after a site
  update, the fix is almost always here.**
- `content.js`: the shared core (blur layer, hover/spotlight, badges, stealth, shortcuts)
- `content.css`: the blur rules
- `defaults.js`: settings, per-site storage, codename generation
- `popup.html` / `popup.js`: the settings popup
- `background.js`: keyboard shortcuts, custom-website scripts, moving old synced settings
- `custom.html` / `custom-page.js`: the custom websites page; `custom-content.js` runs on those websites
- `detect.js`: Peekless Detect, finding emails, phones, cards, IBANs and keys and blurring them with CSS highlights
- `icons/`: the Peekless logo (`logo.svg`) and the toolbar / store PNGs made from it
- `picker.js`: the point-and-click element picker (*Pick on the page*), injected into the open tab
- `vault.html` / `vault.css` / `vault.js`: Peekless Vault (bar, home, favourites, settings);
  `vault-frame.js` runs inside the site shown in it (the cover, spotlight, groups, deadman key)
