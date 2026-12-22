# Stand-In: Chrome Web Store listing

## Name

Stand-In

## Summary (122 characters, the same as the manifest's description)

Swaps your name, age and contact details for stand-ins before your message goes to a chatbot. Nothing leaves your browser.

## Description

Swaps your name, age and contact details for stand-ins before your message goes to a chatbot.

- Holds a paste into ChatGPT, Claude, Gemini, Copilot or Perplexity and shows what it will change first.
- Marks the same details as you type, and checks a typed message before it is sent.
- Swaps names for Jane Doe and others, emails and phone numbers for example ones, and passwords,
  keys, card, ID, health and bank numbers for labels like [card number].
- Widens the details that point to you: a town to its region, a school to its kind, an age to a range.
- Keeps what your question is about and well-known names, and leaves code alone apart from keys,
  passwords and contact details.
- Lets you keep any change as written, say more or less, or paste the original, in one click.
- Hides the words on your own private list every time: an unusual name, a condition, a workplace.
  Select one on any page and right-click to add it.
- Keeps chats from trackers: the tab shows only the site's name, and session recorders and ad
  pixels are blocked on chat sites.
- Switches to Auto or Off for any chat from the toolbar.

Stand-In reads only what you paste or type into those chats' message boxes, and rewrites it in your browser. It has no
server, makes no network requests and keeps nothing but its settings and your private list. Detection is rules and lists,
so it can miss things; read the preview before you send. What you type is in the site's own box as
you type it; Stand-In changes it before the message is sent. Nothing leaves your browser.

## Category

Privacy & Security (Tools as a second choice).

## Single purpose

Rewrites text pasted or typed into AI chat sites so the person's names, contact details and
identifying details are replaced or generalised before the message is sent.

## Permission justifications

- **storage**: keeps the person's settings (paste mode per chat site, which kinds of detail to
  change, whether typing is checked, whether replies show the real details) and their private
  list of words to always hide, in local storage on the device.
- **contextMenus**: adds "Always hide" to the right-click menu when text is selected, so the
  person can put a selected word on their private list. Chrome hands over the selected text only
  when the person picks the item; nothing is read from the page otherwise.
- **declarativeNetRequest**: blocks session recorders (Microsoft Clarity, Hotjar, FullStory and
  others) and ad pixels (Meta, Google Ads, LinkedIn, TikTok and others) on chat sites, through a
  fixed rule set in the package that acts only on requests made by a chat site. Studies found
  chat sites passing conversation titles and prompts to these services. The extension reads no
  request; Chrome applies the rules. The setting turns the rule set off.
- **activeTab**: lets the popup ask Chrome how many requests the rules blocked on the tab the
  person opened it on.
- **Host access to chatgpt.com, claude.ai, gemini.google.com, copilot.microsoft.com,
  copilot.com and www.perplexity.ai** (through the content script's matches; Microsoft is moving
  Copilot from the first of its two addresses to the second): to hold a paste into the chat's
  message box, mark details as the person types and hold a message that still has them when it
  is sent, rewrite it in the page, and put the chosen text in, and, from a small script in the
  page's own world, keep the tab's title to the site's name. No other site.

## Remote code

No. Every script, rule and list is in the package.

## Data usage (privacy practices tab)

Chrome asks for data an extension handles even when it stays on the device
([user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)), so tick
each kind Stand-In reads:

| Tick | Why |
|---|---|
| Personally identifiable information | It looks for names, addresses, emails, phone numbers, ages and ID numbers in the text. |
| Health information | It looks for health numbers, and a message may be about health. |
| Financial and payment information | It looks for card and bank numbers. |
| Authentication information | It looks for passwords, PINs and keys. |
| Personal communications | It reads the messages the person pastes or types into a chat. |
| Location | It looks for towns and IP addresses written in the text. It never asks where the person is. |
| Website content | It reads the message box, and the chat's replies if the person turns that setting on. |

Leave "Web history" and "User activity" unticked: it keeps no record of pages, clicks or keys.

- If there is a field to explain: "Read in the browser to swap details before a message is sent.
  Nothing is sent to us or anyone else, and messages are never stored. Only the settings and the
  person's private list of words are kept, in the extension's local storage on the device."
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single
  purpose; not used for creditworthiness or lending.

## Privacy policy URL

https://nickharder.github.io/plot-armor-site/stand-in/privacy.html (a copy of `src/privacy.html`,
placed in the plot-armor-site repository).

## Images and video

The images are made from the built extension on the made-up chat page `store/demo-chat.html`, the
videos from its own detector and a made-up chat, in the family's
frames (`tools/store-frames.ts`, shared with the other extensions), by `node
tools/make-store-images.ts` and `node tools/make-promo-videos.ts` after `npm run build`:

| File | What it shows |
|---|---|
| `store/images/screenshot-1-effect.png` | "You're about to tell a chatbot all this." The message box, close up, its eight details lit. |
| `store/images/screenshot-2-before-after.png` | "The question stays. You don't." The message box without and with Stand-In. |
| `store/images/screenshot-3-popup.png` | "Choose how much it asks, chat by chat. Preview shows each change. Auto makes them, with Undo." The popup. |
| `store/images/screenshot-4-control.png` | "Keep any detail, or say even less." The panel's message and first four rows, one detail kept and one made vaguer. |
| `store/images/screenshot-5-privacy.png` | "Nothing leaves your browser." The icon and four facts: no account, no network requests, the rules run in the browser, messages are never stored. |
| `store/images/promo-tile-440x280.png` | Small promo tile: icon and name, full bleed in plum, as Chrome asks for saturated tiles. |
| `store/images/marquee-tile-1400x560.png` | Marquee tile, in plum: icon, name, "An extension by Nick Harder" and the panel's message and first four rows. |
| `store/promo-trailer.mp4` | 30 seconds, 1920x1080, with music, for the listing's YouTube video: you ask a chatbot for help; it would learn your name, town and son; Stand-In swaps them before you send; you still get your answer; the end card. The marks and the swaps are the extension's own; the chat and its answer are made up. |
| `store/promo-video.mp4` | 15 seconds, 1280x720, with music, for X and LinkedIn: the same in three lines, with a shorter message. |
| `store/promo-short.mp4` | The same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok. |

The captions are drafts for the owner's review.
