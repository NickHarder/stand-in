# Privacy Policy for Stand-In

**Last updated:** December 30, 2026

Stand-In is a local-only Chrome extension that detects personally identifiable information (PII) and sensitive details in text you paste or type into AI chat sites and replaces them with reversible stand-in placeholders or generalized equivalents locally in your browser before prompts are sent. Nothing leaves your browser through Stand-In.

## Summary

- **100% local processing:** All detection, rewriting, and placeholder substitution runs locally in your browser using bundled rules and word lists.
- **No accounts:** Stand-In does not require registration or sign-in.
- **No analytics or telemetry:** Stand-In collects no usage analytics, browsing history, crash logs, or telemetry.
- **No off-device transmission or sale:** Stand-In has no backend servers, makes no network requests of its own, uses no remote code, and never transmits, shares, transfers, or sells personal data to the developer or any third party.

## Data Processed Locally

Stand-In inspects text only locally in your browser to perform its single purpose:

- **Message box text on supported AI chat sites:** Text you paste into the message box—and, when the **"When you type"** setting is enabled, text you type into the message box—on ChatGPT (`chatgpt.com`), Claude (`claude.ai`), Gemini (`gemini.google.com`), Microsoft Copilot (`copilot.microsoft.com` and `copilot.com`), and Perplexity (`www.perplexity.ai`).
- **Types of details detected locally:** Names, email addresses, phone numbers, street addresses, towns/places, IP addresses, ages, dates, schools, employers, usernames, identification numbers (tax, passport, license, health, payment card, and bank numbers), passwords, API keys, and any words you add to your private **"Always hide"** list.
- **Optional reply restoration:** If you turn on **"Show the real names and details in replies"** (off by default), Stand-In also reads chat replies locally on your screen to swap reversible stand-ins back to your original details for your display.
- **Tab title protection:** On supported AI chat sites, Stand-In replaces the browser tab title with the site's name to help keep conversation subjects out of tab titles; the page's requested title remains strictly in that page.
- **Right-click "Always hide" menu:** Only when you highlight text and explicitly choose **"Always hide"** from the browser context menu does Chrome provide the selected text to Stand-In so it can be added to your local private list.

## Storage and Retention

- **Browser local storage (`chrome.storage.local`):** Stand-In stores only your extension settings (per-site mode, detail categories, typing check, reply restoration, plain tab titles, and tracker blocking) and your private **"Always hide"** word list in `chrome.storage.local` on your device. This data is never synced to other devices via `chrome.storage.sync`.
- **Reversible placeholder mappings:** While a chat tab is open, Stand-In keeps that tab's stand-in placeholder mappings locally in the tab's memory so the same person receives the same stand-in across the conversation and (if enabled) in replies. These mappings are cleared when the tab closes.
- **No message storage:** Stand-In never stores your chat prompts or messages.
- **Deletion:** Removing the Stand-In extension deletes all locally stored settings and custom word lists.

## What AI Chat Sites Receive

Stand-In does not send your data to the developer or third parties. Only the text you choose to paste or send (the rewritten text, or the original text if you explicitly choose **"Paste original"** or **"Send as written"**) is submitted to the AI chat site, where it is governed by that site's own privacy policy. Note that text typed directly into a chat site's message box exists in the page's input field before sending (Stand-In rewrites it before submission), and enabling **"Show the real names and details in replies"** renders original details into the chat page on your screen where the page's scripts could access them.

## Permissions Explained

Stand-In requests only the permissions declared in `src/manifest.json`:

- **`storage`**: Saves your settings and private "Always hide" list locally in `chrome.storage.local`.
- **`contextMenus`**: Adds the "Always hide" item to the right-click menu for selected text; Stand-In receives selected text only when you click that item.
- **`declarativeNetRequest`**: Applies a bundled static rule set (`tracker-rules.json`) so Chrome itself blocks third-party session recorders and ad pixels on requests initiated by AI chat sites (ChatGPT, Claude, Gemini, Copilot, Perplexity, DeepSeek, Mistral, Poe, Character.AI, Meta AI, Grok, Qwen, and Pi). Stand-In does not read those network requests.
- **`activeTab`**: Lets the toolbar popup ask Chrome how many tracker requests were blocked on the currently open tab when you open the popup.
- **Content script host access (`chatgpt.com`, `claude.ai`, `gemini.google.com`, `copilot.microsoft.com`, `copilot.com`, `www.perplexity.ai`)**: Lets Stand-In intercept pastes, mark typed details, hold sends containing detected details, insert rewritten text, optionally restore stand-ins in replies, and keep tab titles plain on those AI chat sites only.

## Contact

If you have questions about this privacy policy or Stand-In's privacy practices, contact Nick Harder at [me@nickharder.dev](mailto:me@nickharder.dev) or open an issue at [https://github.com/NickHarder/stand-in/issues](https://github.com/NickHarder/stand-in/issues).
