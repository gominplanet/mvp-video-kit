# Writing scripts: how `/write-videos` works

**What this is for.** This guide explains how Claude writes a batch of video scripts for a brand with `/write-videos`, and why it works in this order. The short version: it looks at your footage before writing a word, gives each video one angle, pairs every line with a shot you really have, lists the shots you're missing, keeps every script's wording and ending unique, takes claims only from the brand's brief, and hands you a scripts PDF to approve before any voice or music is made. Read it to know what to expect, what you'll be asked, and how to give useful notes on a draft.

---

## 1. The order, and why

1. **The catalog comes first.** Claude reads `footage/<brand>/catalog.json` (what every scene shows, with times) before writing. A script written before looking at the footage promises shots that don't exist, and then the edit either fakes them or breaks the rule that every line shows what it says. If the brand has no footage yet, Claude writes the scripts as a shoot plan instead (`/shoot-plan`), with a shot per line for you to film.
2. **The brief comes second.** Everything a script claims comes from `brands/<brand>/brief.md`: the brief word for word, the product page facts, and the rules (what to say, what never to say, required points, call to action, offer, length).
3. **Then the scripts**, one angle per video.
4. **Then the checks**, automatic and by eye.
5. **Then the scripts PDF**, for your approval. Nothing that costs credits (a voice clone, a music track) happens before you say yes.

## 2. One angle per video

An **angle** is the one reason this video gives someone to care: a desire, a type of buyer, or a stage they're at (they've never heard of the product; they know the problem; they're comparing). Ad platforms now group ads by angle, so a new angle reaches new people, while a new hook on the same angle, a new music track or a recut of the same footage mostly doesn't.

- Each video in a batch gets its own angle, written in one line at the top of the script: "freedom from worry, for someone who knows the problem but not this product".
- Pick angles the brief names as open, not the ones it says are crowded.
- Gift, sale and seasonal angles are dated: say so in the script's notes.
- **Every story beat fits the angle.** A beat that's true and fun but about something else is cut. (In a video about bumpy rides, a beat about what someone ate was cut and replaced by "Bumps, drops, and a lot of water" over the splash ride.)
- Demos, lists and stories beat skits. One person as themselves, not a character sketch.

Structure of a 25-45 s script: **hook** (1-3 s) → **setup or problem** → **turn** → **proof or features** → **offer + call to action** (last 10 s). Some brands want the product named in the first line; others want the angle first and the product only at the end. `brief.md` says which, and the checker enforces it.

## 3. Every line has a shot

The script is a table, not a paragraph:

| # | Speaker | Line | Shot (catalog id and seconds) | On screen |
|---|---|---|---|---|
| 1 | Creator A | "Pickpockets don't go for the richest tourist." | walk-in, 0.0-1.1 | RICHEST TOURIST (strike) |
| 2 | Creator A | "They go for the easiest one." | zip pull close-up, 22.4-24.0 | turns to EASIEST ONE |
| … | | | | |

Rules:
- **Every line's shot really shows it.** A line that names a flavour gets that bottle. A list of examples gets a matching shot for each example. A line about one person shows that person doing it. Near misses are not allowed: a different food on "chocolate on a stick" fails.
- **The shot comes from the catalog**, with times inside a usable stretch, clear of the "avoid" notes.
- **A first-person line plays over that person, or over no person.** "He hates throwing it out" never plays over the speaker's own hands.
- **One scene once per video**, and no callback to the opening shot.
- **The product's real moments stay real.** A timed claim ("in ten seconds") plays at exactly 1x. A demo (sealing, shrinking, setting up) plays uncut, sped up if needed.
- If no shot covers a line, **change the line**, pick another story, or put the shot on the missing-shots list. Never stand in a shot that shows something else.

## 4. The missing-shots list

Every batch comes with a short list of the shots that would make it better, each tied to the line it improves:

| # | Shot | For | How to film it |
|---|---|---|---|
| 1 | The handle screwing off, close-up | Video 2, line 6 | Phone held still, daylight, 3-4 s, hands only |
| 2 | The bag going into the overhead bin | Video 4, line 3 | Vertical, eye level, one take |

- Each shot gets a clip name to say at the start ("missing, shot one") so Claude can sort it.
- Until it's filmed, the script uses the closest honest stand-in and marks it in the plan. When the shot arrives, it's swapped in and the video is re-rendered.

## 5. Unique wording and a new ending per video

Brands run duplicate checkers, and some reject the same script submitted twice.
- **No 5-word run repeats** between scripts in the batch, or between this batch and the brand's earlier scripts. The checker counts it. The brand's own required phrases (a tagline the brief requires, the product's full name) count as one word, so they don't trip it.
- **Every ending is new.** A closing line used in any earlier video doesn't count as new. Endings tied to that video's own story land better than a formula: the call-back to the hook, the payoff of the joke.
- "Link below" formulas get used up quickly. Vary the words, or let the end cue carry "LINK BELOW" while the voice ends on the story.
- Never the same story reworded: a new story, a new look and new words.

## 6. Claims only from the brief

- Use the brief's own wording for every claim: "designed to support…", "may help…", "made in a certified facility". When the product page says more than the brief allows ("doctor recommended", "all natural", "sugar-free", "clinically proven"), the brief wins and those lines are never used.
- **Numbers come from the label or the brief**, written their way ("10 calories per serving", "1.2 mm"). When two sources disagree, use neither, or ask.
- **No results claimed** when you've only just got the product: say why you picked it, what it's made to do, and the brand's own timeline.
- **Price and "under $X" claims** match every product shown or named next to them, on the live page, in every colour.
- **Offers** exactly as the brand words them, one per video, checked on the live page before posting. No invented urgency or scarcity. Sale and evergreen versions are marked line by line (see [hooks-and-variations.md](hooks-and-variations.md)).
- **No other brands** named or shown; comparisons only against a category ("a basic multivitamin", "a regular zip bag").
- **Conflicts go to you.** If the brief promises something the site's policy doesn't (a refund vs a replacement), Claude asks before writing it.

### True stories

Most ad scripts are commercials: a personal story can be written for the ad, as long as every product claim and product moment is real or demonstrated. But **some briefs ask for true stories only** (no made-up before/after results, no pretend returns or purchases, no invented discoveries). For those brands:
- Only experiences that are really yours, the real way you heard about the product, and results you really noticed.
- Claude asks you for these facts rather than inventing them, and marks each story line as "yours to confirm".
- If no true story is known yet, the script stays a demo or a list, with no story.

Even in ordinary commercials, product moments never get invented: no alert that didn't happen, no lost bag that wasn't lost, no "it saved us in the storm" for a product you bought last month.

## 7. First person, with a speaker on every line

- Scripts are written in the first person, as the creator talking: "I", "my husband", "our dog". Never "we" for a brand that asks creators not to speak as the company.
- **Every line names its speaker.** For a duet, each line is its own take, written as a complete sentence that starts and ends naturally. Lines are never cut out of one long take.
- Names and words are written the way they should **sound** in the voice text (a brand name spelled one way and said another, a number said in words), and the way they should **look** in the captions. The plan maps one to the other.
- Write for the ear: short sentences, one idea each, about 2.5-3 words a second. Read it aloud before approving it.

## 8. The checks

```bash
python3 scripts/script-check.py brands/<brand>/scripts/<batch>.json
```

The checker refuses or warns on:
- banned words and phrases from `brief.md` (in the voice text and on-screen text);
- required points missing ("say it, show it");
- the product named too early or too late for the brand's structure;
- a hook longer than its limit (usually 3-4 s at the speaker's pace);
- length out of range, at the speaker's measured pace;
- 5-word repeats inside the batch and against earlier scripts;
- an ending that's been used before;
- a call to action that doesn't match the brief's allowed lines;
- for sale/evergreen pairs, each version checked on its own (no sale words in the evergreen one).

Claude also reads each hook with its body as one script: every hook must pay off (see [hooks-and-variations.md](hooks-and-variations.md)).

## 9. The scripts PDF, then your approval

```bash
python3 scripts/script-check.py brands/<brand>/scripts/<batch>.json --doc
```

This writes:
- **the scripts PDF**: one page per video with its angle, the line-by-line table (speaker, line, shot, on screen), the length, the claims used and where they come from, and the missing-shots list;
- **the teleprompter text**: plain text per video, starting with the slate to say ("Video three"), ready to paste into a teleprompter app (see [recording-guide.md](recording-guide.md)).

Then Claude stops and waits. Give your notes on the PDF: change a hook, drop a video, swap a line that isn't true for you. Only after your yes does it make voices (or wait for your recordings) and music.

## 10. Good notes to give on a draft

- "Line 4 isn't true for us: we've never done X." (It gets rewritten or cut.)
- "Use our real reason: …" (Story lines get better with your real details.)
- "This hook is too close to the last batch's." (It gets a new form.)
- "We don't have that shot, but we can film it." (It moves to the missing-shots list.)
- "The brand said in chat they want …" (Paste it: it goes into `brief.md`, so it's checked from now on.)
