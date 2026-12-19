# Keeping chats from trackers

"Off the Record", from the suite's ideas, folded into Stand-In: Stand-In already keeps what you
paste and type about yourself from a chat; this keeps what the chat is about from the trackers on
the chat's own page.

## Why

- *Penny for Your Prompts* (Bekos, Tsouvalas, Nikiforakis, Polychronakis, Stony Brook; preprint,
  under review at IEEE S&P 2027): of 42 chatbot sites, 21 leaked conversation titles to trackers
  and 9 leaked prompts word for word; on 11 of the 13 general-purpose sites that leak content, the
  tracker also gets the person's email.
- *Tracking Conversations* (Jazlan, Wang, Vekaria, Shafiq, UC Davis; preprint, May 2026): 3 of 20
  chatbots send the full prompt to Microsoft Clarity's session recording.

Both are preprints: check the numbers before they go into store copy.

## What it does

1. **A plain tab title.** On the five chat sites, the tab shows only the site's name ("ChatGPT",
   "Claude"...). A script in the page's own world, run before the page's scripts, stands in front
   of `document.title` and watches the `<title>` element; the title the page wanted stays in that
   script, and comes back when the setting is turned off. Browser history then holds the site's
   name too. Cost: tabs of one chat site look alike; the chat's own sidebar still names each chat.
2. **Blocked session recorders and ad pixels.** Chrome's own blocking rules
   (`declarativeNetRequest`), a fixed list in the package, block requests that a chat site makes
   to session recorders (Clarity, Hotjar, FullStory, LogRocket and others) and ad pixels (Meta,
   Google Ads, LinkedIn, TikTok, Pinterest, X, Reddit, Snap, Quora). Only requests a chat site
   starts are touched; a page load or a sign-in frame never is. Blocking needs no access to a
   site, so it also covers DeepSeek, Mistral, Poe, Character.AI, Meta AI, Grok, Qwen and Pi.
3. **The popup counts them.** "3 trackers blocked here lately" (Chrome keeps its
   matches for a few minutes, and shows them for the tab the popup was opened on).
4. **Settings**: "Trackers on chat sites", two checkboxes, both on from install.

## Left out, and why

- **Chat ids in the address.** A script on the page reads `location` and the chat needs its own
  address; hiding it would break the site. With recorders and pixels blocked, what is left is the
  browser's default referrer policy, which already sends other sites only the chat site's origin.
- **A "recorded" warning.** The popup count says the same without drawing on the chat page.
- **Analytics in general.** Only the two routes the studies found; blocking every analytics
  script on a chat site risks breaking it for little more.

## Permissions

`declarativeNetRequest` (Chrome warns "Block content on any page") and `activeTab` (no warning),
with the owner's say in the project thread on 19 December 2026; each has its line in
`docs/store/listing.md`'s justifications and on the privacy page.
