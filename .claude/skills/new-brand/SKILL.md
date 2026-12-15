---
name: new-brand
description: Start a brand, or add a new brief to one: take the brief (pasted text, PDF, screenshot, link, or a signed-in TRYBE page in the browser), read the live product page, settle every conflict with the creator, and write brands/<brand>/brief.md with the rules block the checkers read, plus a short section in CLAUDE.md.
---

# New brand (or a new brief)

The brief is the law for every video of the brand. There is no TRYBE connection: the creator supplies the brief.

1. **Get the brief.** Ask for it if it isn't in the message. Accept any of:
   - pasted text;
   - files in `brands/<brand>/brief/` (PDF, screenshots, Word): read every page;
   - a public link (Notion, ClickUp, Google Docs): open it in the built-in browser;
   - the TRYBE campaign page in the built-in browser, signed in to their own account. This route is untested: if the page
     won't load or show the brief, ask them to paste it.
   The brand folder name is short, lower case, no spaces (`acme`). Make `brands/<brand>/` from `brands/_template/`.
2. **Keep it word for word** in section 1 of brief.md with today's date. A later brief goes above the older one, dated,
   with a line saying which old rules it replaces.
3. **Read the live product page** in the browser (the plain fetcher is often blocked). Save in section 2, with the date:
   what the product is, the facts in the page's own words, the live offer and its end date, the page's claims the brief
   doesn't allow.
4. **Find conflicts** between brief and page (a guarantee that differs from the refund policy, a claim the brief bans,
   an offer that ended, a product the creator doesn't have). Ask the creator about each one with AskUserQuestion; write
   their call in section 3. Never settle a conflict yourself.
5. **Write the rules** (section 4) and the `json` block (section 5): brandName, productWords, spellings, bannedWords
   (include the brief's "don'ts", health or result claims, competitor names, and prices/percentages unless the brief
   gives an offer), mustSay, hookSeconds, nameWithinSeconds or productFreeUntil, lengthSeconds, ctaLines, offer with
   `ends`, aiVoice, aiMusic, music. When the brief is silent on AI, say so and ask.
6. **Add a section to CLAUDE.md** under "Brands": the brand, the path to brief.md, and the three or four rules that
   matter most (in one line each).
7. Tell them what's next: drop footage in `footage/<brand>/originals/` and run `/catalog-footage`.
