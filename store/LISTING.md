# Chrome Web Store submission: Peekless

Everything the Developer Dashboard asks for, in the order it asks. Copy and paste.

- **Upload:** `store/dist/peekless-<version>.zip` (build it with `bash store/build.sh`)
- **Images:** `store/images/`

---

## Store listing tab

**Name** (from the manifest): Peekless – Privacy Blur: No More Shoulder Surfing

**Summary** (from the manifest, 132 characters max):
Blur chats & mail, hover to read: WhatsApp, Telegram, Slack, Teams, Gmail, Outlook & any site. Free, offline, collects nothing.

**Category:** Privacy & Security if offered, otherwise Productivity › Tools.

**Language:** English

**Description:**

```
Privacy by design. No more shoulder surfing: Peekless blurs your chats, mail and feeds so people around you, on a train, in an office or on a screen share, can't read them. Hover to read what you need; everything else stays blurred.

PEEKLESS VAULT: OPEN PRIVATE SITES PRIVATELY
Open any site inside the Peekless Vault. The tab and the address bar show only Peekless, never the site, the chat or what you searched for, and links stay inside the Vault.
• The page starts covered: look through a soft spotlight that follows your mouse
• Or blur only the parts you pick (images, a sidebar, a feed) and keep the rest readable
• Deadman key: the page shows only while you hold a key. Let go and it's hidden, videos pause and the tab mutes
• Lock button, and the page hides when you switch windows
• Favourites behind a short passkey, encrypted on your computer, with each site's settings

BUILT IN FOR CHATS, MAIL AND FEEDS
Works with WhatsApp Web, Telegram Web, Messenger and Facebook, Instagram, Discord, Google Messages, Slack, Microsoft Teams, Gmail, Outlook, Reddit and LinkedIn.
• Blur messages, the chat list, names and photos; hover to read one message at a time, or use a spotlight
• Mark only some chats as private, give them codenames, or hide names entirely (stealth)
• Blur what you're typing, story bars and feeds
• Blur everything when you switch windows or after a while without activity
• Hide chat names and mail subjects in the tab title, or disguise the tab completely
• Keyboard shortcuts for everything

ANY WEBSITE, YOUR WAY
Customize Peekless for any website: point and click to blur the parts you want, no code needed. Group them, give each group its own shortcut, reveal on hover or with a spotlight.

PEEKLESS DETECT
Finds emails, phone numbers, card numbers, IBANs and API keys on the page and blurs just those words. Hover one to read it. Great for screen sharing and demos.

STYLES
Blur, frosted glass or redact (covered with the page's own colour), at the strength you like. Light and dark.

PRIVACY BY DESIGN
Peekless is built so that nothing about you can leave your computer.
• Collects nothing. No analytics, no accounts, no servers: Peekless makes no network requests of its own.
• Works offline. Your settings stay in your browser on this computer, never synced.
• Open about what it needs: access only to the supported sites, and to other sites only when you add them.

Peekless is not affiliated with, endorsed by or sponsored by any of the services named above. All trademarks belong to their owners.
```

**Images** (`store/images/`):
- Store icon: `store-icon-128.png` (128×128)
- Screenshots, in this order: `shot1.png` … `shot5.png` (1280×800)
- Small promo tile: `promo-small.png` (440×280)
- Marquee promo tile (optional): `promo-marquee.png` (1400×560)

The screenshots use made-up demo pages (fake names, test card numbers, example.com addresses),
captured with the real extension.

**Official URL / Homepage URL:** optional; leave empty or add your site later.
**Support URL:** optional (an email or a page).

---

## Privacy practices tab

**Single purpose:**

```
Peekless hides private content on the user's screen from people nearby: it blurs chats, mail, feeds and parts of websites the user chooses, and reveals them on hover. The Vault opens a site inside a Peekless page so the tab and address bar don't show it either.
```

**Permission justifications:**

| Permission | Justification (paste) |
|---|---|
| `storage` | Saves the user's settings (blur style, which chats are private, custom website selectors) locally in chrome.storage.local, and the Vault's per-tab state in chrome.storage.session. Nothing is synced or sent anywhere. |
| `scripting` | Runs Peekless's own blur script on websites the user adds themselves (registerContentScripts for granted sites only), injects the element picker when the user clicks "Pick on the page", and checks the Detect count in the active tab. All scripts are packaged in the extension. |
| `activeTab` | Lets the user try blurring on the current website from the popup or the right-click menu before granting it permanent access. |
| `contextMenus` | Adds "Blur part of this page…", "Open link in Peekless Vault" and "Move this page to Peekless Vault" to the right-click menu. |
| `declarativeNetRequestWithHostAccess` | Needed for the Vault, which shows a site inside the extension's own page (vault.html) so the tab and address bar don't reveal it. While a tab shows the Vault, one session rule removes the X-Frame-Options and Content-Security-Policy response headers from sub-frames loaded in that tab only (condition: tabIds of Vault tabs, resourceTypes: sub_frame), so the site the user chose can load in the frame. The rule is removed when the tab leaves the Vault or closes, and only applies to sites the user granted access to. |
| Host permissions (12 sites) | The built-in sites (WhatsApp Web, Telegram Web, Messenger/Facebook, Instagram, Discord, Google Messages, Slack, Teams, Gmail, Outlook, Reddit, LinkedIn): the content script reads the page structure to blur messages, chat lists, names and photos there. |
| Optional host permissions (`https://*/*`, `http://*/*`) | Requested at runtime, one site at a time, only when the user adds a custom website or opens a site in the Vault (Chrome shows its prompt). Never requested all at once. |

**Remote code:** No, I am not using remote code. (All JavaScript is in the package; no eval, no remotely loaded scripts.)

**Data usage:** tick **none** of the data types. Peekless reads page content only inside the
browser to blur it; nothing is collected, stored off the device or transmitted.

Then tick the three certifications:
- I do not sell or transfer user data to third parties, apart from the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://gene-94.github.io/peekless/privacy.html (served by GitHub Pages
from `docs/privacy.html`, built from `site/public/privacy.html`; the same text is in `store/PRIVACY.md`).

---

## Distribution tab

- Visibility: **Public** (or **Unlisted** to test the store version first with a link)
- Regions: all
- Pricing: free (the planned premium tier can be added later)

---

## Notes for the reviewer (Test instructions tab, if shown)

```
No account or login is needed to test.
1. Click the Peekless icon, press "Home" in the Peekless Vault card, then click "Reddit" (or type any address). Allow access when Chrome asks. The site opens inside the Vault page: covered, with a spotlight following the mouse. ⚙ shows the settings; "Hold Right Alt" turns on the deadman key.
2. Any website: open the popup on a normal site, press "Blur parts of this website", then "Pick on the page".
3. Built-in sites need the user's own account (WhatsApp Web, Gmail…); the blurring there is the main feature.
About declarativeNetRequest: the only rule is a session rule limited to the tab ids of open Vault tabs and to sub_frame requests. It lets the site the user chose load inside the Vault page. Normal browsing is never affected.
```
