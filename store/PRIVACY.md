# Peekless privacy policy

*Effective 13 December 2026*

Peekless is a browser extension that blurs private content on your screen. **Privacy by design:**
it is built so that nothing about you leaves your computer.

## What Peekless collects
**Nothing.** Peekless has no servers, no accounts, no analytics and no tracking. It makes no
network requests of its own and never sends any data anywhere.

## What it reads, and why
- **On the sites it supports** (WhatsApp Web, Telegram Web, Messenger/Facebook, Instagram,
  Discord, Google Messages, Slack, Microsoft Teams, Gmail, Outlook, Reddit, LinkedIn) it reads
  the structure of the page to find messages, chat lists, names, photos and text boxes, only to
  blur them on your screen.
- **On websites you add yourself** it finds the parts of the page you chose, only to blur them.
- **Peekless Detect**, when you turn it on, looks for emails, phone numbers, card numbers, IBANs
  and API keys in the page's text, only to blur them.
- **Peekless Vault** shows a site you choose inside the extension's own page. For that page only,
  it lets the site load inside it by removing two response headers (X-Frame-Options and
  Content-Security-Policy) for the frames in that tab.

All of this happens inside your browser. What is read is not stored or sent anywhere, and is
forgotten when you close the page.

## What it stores, and where
- **Your settings**, in your browser's own extension storage on this computer
  (`chrome.storage.local`): blur style and strength, which chats you mark private and their
  codenames, the websites and page parts you chose to blur, shortcuts. They are not synced to
  your Google account.
- **Vault favourites**, encrypted with the passkey you choose (AES-GCM with a key derived from
  your passkey by PBKDF2), together with each favourite site's Vault settings. Without your
  passkey they can't be read.
- **Other Vault state** (which site an open Vault tab shows, other sites' Vault settings) is kept
  only in memory (`chrome.storage.session`) and is gone when Chrome closes.

Removing the extension deletes everything it stored.

## Permissions
Peekless asks only for what it needs: access to the supported sites, plus access to other
websites one at a time, when you add one or open it in the Vault (Chrome asks you first). The
full list and the reason for each is in the extension's README.

## Sharing and selling
Peekless does not sell, share or transfer any data, because it has none.

## Changes
If this policy changes, the new version will be published at this address with a new date.

## Contact
Questions about this policy or Peekless: open an issue at https://github.com/Gene-94/peekless/issues
