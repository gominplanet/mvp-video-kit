# <Brand> · brief

Made by `/new-brand` on <date>. Claude reads this file before writing or editing any video for the brand. The checkers
read the `json` block at the end, so keep it in step with the text.

## 1. The brief, word for word

Supplied <date> as <pasted text | PDF in brief/ | link>. Copy it here exactly; don't summarize. A newer brief goes in its
own dated section above the older one, with a line saying which rules it replaces.

> (paste the brief here)

## 2. The product page (read <date>)

<URL>

- What the product is, in one line.
- Facts we may use, in the page's own words (sizes, materials, what's included, guarantee, shipping).
- The live offer, if any, with its end date.
- Things the page says that the brief doesn't allow (never repeat these).

## 3. Conflicts and our calls

| What | Brief says | Page says | Our call (who decided, when) |
|---|---|---|---|
| | | | |

## 4. Rules

- **Say it this way:** the brief's approved wording.
- **Never say or show:** banned words and claims (health, results, competitors, prices…).
- **Required in every video:** the points the brief asks for.
- **Hook:** first <3> seconds; product named by <5> s (or not before <X> s).
- **CTA:** the exact lines allowed.
- **Format:** <1080x1920>, <20-45> s, captions on/off versions, music allowed?
- **AI:** AI voice allowed? AI music allowed? (A ban here wins even when the connector is on.)
- **Footage notes:** stretches never to use and why (a logo, a wrong demo, a face).

## 5. Rules for the checkers

```json
{
  "brandName": "Acme",
  "productWords": ["Acme"],
  "spellings": {"Acmee": "Acme"},
  "bannedWords": ["guaranteed", "cure", "best on the market", "/\\b\\d+% off\\b/"],
  "mustSay": [{"name": "free returns", "any": ["free returns", "return it free"]}],
  "hookSeconds": 3,
  "nameWithinSeconds": 5,
  "productFreeUntil": 0,
  "lengthSeconds": [20, 45],
  "ctaLines": ["Link below.", "Tap the link below."],
  "offer": {"text": "Buy 2, get 1 free", "ends": "2026-12-31"},
  "aiVoice": true,
  "aiMusic": true,
  "music": true,
  "wordsPerSecond": 2.6
}
```
