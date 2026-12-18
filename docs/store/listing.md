# Stand-In: Chrome Web Store listing

## Name

Stand-In

## Summary (111 characters; the brand guide's Voice table, word for word, and the manifest's description)

Swaps your name, age and contact details for stand-ins before a chatbot sees them. Nothing leaves your browser.

## Description

Swaps your name, age and contact details for stand-ins before a chatbot sees them.

- Holds a paste into ChatGPT, Claude, Gemini, Copilot or Perplexity and shows what it will change first.
- Swaps names for Jane Doe and others, and emails, phone numbers, card and ID numbers for example ones.
- Widens the details that point to you: a town to its region, a school to its kind, an age to a range.
- Keeps what your question is about, and leaves code alone apart from keys and contact details.
- Lets you keep any change as written, say more or less, or paste the original, in one click.
- Switches to Auto or Off for any chat from the toolbar.

Stand-In reads only what you paste into those chats, and rewrites it in your browser. It has no
server, makes no network requests and keeps nothing but its settings. Detection is rules and lists,
so it can miss things; read the preview before you send. Nothing leaves your browser.

## Category

Privacy & Security (Tools as a second choice).

## Single purpose

Rewrites text pasted into AI chat sites so the person's names, contact details and identifying
details are replaced or generalised before the site receives them.

## Permission justifications

- **storage**: keeps the person's settings (paste mode per chat site, which kinds of detail to
  change, whether replies show the real details).
- **Host access to chatgpt.com, claude.ai, gemini.google.com, copilot.microsoft.com and
  www.perplexity.ai** (through the content script's matches): to hold a paste into the chat's
  message box, rewrite it in the page, and put the chosen text in. No other site.

## Remote code

No. Every script, rule and list is in the package.

## Data usage (privacy practices tab)

- Does not collect any of the listed data types. Pasted text is processed in the page in memory
  and never stored or transmitted.
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single
  purpose; not used for creditworthiness or lending.

## Privacy policy URL

https://nickharder.github.io/plot-armor-site/stand-in/privacy.html (a copy of `src/privacy.html`,
placed in the plot-armor-site repository).

## Assets still to make

The five 1280x800 screenshots, both promo tiles and the promo video, in the family's frames (the
other extensions' `store-frames` scripts), from the welcome page's try-it box and a demo chat page.
