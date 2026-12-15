# Hooks and variations

**What this is for.** The first three seconds decide whether anyone watches the rest. This guide covers how to write hooks that stop the scroll, the one rule every hook must pass (it has to pay off), how to cut several ads from a brand's shoot sheet of interchangeable hooks, bodies and calls to action, how to make A/B hook versions of a finished video, and how to make a sale version and an evergreen version from one recording session. Claude follows it in `/write-videos`, `/broll-ad` and `/talking-head`; read it so you can pick hooks and mixes with confidence.

---

## 1. What a hook has to do

- **Land in the first 1-3 seconds.** Most viewers are gone by second 3.
- **Be on screen as text from 0.1 s.** The on-screen hook is a sharper cut of the spoken one, or its unspoken half, and never later than 0.5 s. (Some briefs ask for one hook on screen and a different one spoken: follow the brief.)
- **Open a question the video answers.** Curiosity, a surprise, a recognisable problem, a named audience.
- **Pass the brand's rules.** Sale and price hooks only where the brand allows sale talk. Some brands want the product named in the first seconds; others want the angle first and the product only at the end (`brief.md` says which).

## 2. Hook formulas

These are patterns that work well in creator-program ads. Write the hook from one, then check it against the brand's rules.

| Formula | Example (generic) | Pays off by |
|---|---|---|
| **"These are way too expensive…"** | "These socks are way too expensive." → the reasons → "…and I'm never going back." | Listing the reasons, then the turn. Only where the brand allows price talk. |
| **"I'm never buying ___ again."** | "I'm never buying regular sandwich bags again." | Showing why, then the product. |
| **"Not one, not two, not three…"** | "Not one, not two, not three, but four pairs." | Counting up; fits buy-X-get-Y offers. |
| **"If you're ___, here's what you need."** | "If you're the one who always forgets the charger…" | Naming the audience on screen too, then the fix. |
| **Side-by-side comparison** | "Same lunch. Different 3 p.m." / the old one next to the new one | The two shown together, then the difference. |
| **Pointer** | "You're probably overlooking this." / "Start doing this instead." | Cutting to the product on "this". |
| **Question you'd ask yourself** | "Why not just use a zip bag?" | The answer in the next lines. |
| **Confession / twist** | "I bought this for my husband. He's not getting it." | The reason, in words. |
| **Condition** | "If your feet ache by evening…" | The fix, tied to that condition. |
| **Small specific memory** | "There's a sweater in another country I still think about." | A real story, the product arriving late as the fix, an ending that returns to the first line. |

Also:
- **Talk to the person watching.** "If your husband…", "Do you have a friend who…", "I don't know about you, but…". Each video in a batch uses a different form.
- **Demos, lists and stories beat skits.** One person as themselves, a real demo or a real story, rather than a two-person sketch. A role-play now and then can land; a whole batch of characters reads as silly.
- **The product early** when the brief wants it ("the first 3 seconds are the ad"): the product on screen and named in the first line or two, the proof right after it. Never save the best feature for the end.

## 3. Every hook pays off

This is the most important rule in this guide. There are two kinds of hook:

- **A hook that points at a thing or an action** ("Chances are you're overlooking this", "You need to start doing this instead") can be paid off by **showing** it: cut to the product on the word "this".
- **A hook that promises information** ("Nobody mentions this about…", "Nobody tells you…", "The real reason…") must be **answered in words, right after it**. A product shot doesn't count as an answer.

The real failure behind this rule: a hook said "Nobody tells you this about cast iron." and went straight into a demo body ("Watch what happens when I pour this on…"). Nothing ever said what "this" was. The hook promised a secret and never paid it off, and the video was rejected. The same session's pointing hooks, paid off by cutting to the product on "this", were approved.

So, for every video:
1. Read the hook and the start of the body **as one script**. Does the body answer the hook?
2. If not, either add a one-line bridge for the creator to record ("It's this: you season it after every wash, not once a year."), or don't use that hook with that body.
3. Every tease, question or "..." title on screen has its answer on screen later.
4. Watch the finished video once as a viewer, asking the same question.

## 4. Shoot sheets: one recording, several ads

Some brands send a **shoot sheet** of interchangeable lines: a few hooks, one or two bodies and a few calls to action, each with a "Say" and a "Film" note, plus an on-screen offer and the line "any hook works with any body and any CTA". You film the B-roll and record every line once into a single file. Claude cuts several finished ads from it.

### 4.1 Before asking you anything, Claude looks at everything

1. **Number the lines** the way the brand does: H1-H4, B1, B2, C1-C3. Bodies are split into their lines (B1a, B1b…).
2. **Look at every clip** (stills, never the file name).
3. **Transcribe the voice** and map each sheet line to its take(s) and to candidate shots. Where you said different words from the sheet, what you said wins: captions follow the voice.
4. **Read the packaging in the footage** and check every claim against it. A claim the label contradicts (a sheet saying "no chemicals" over an ingredient panel listing preservatives) comes to you as a question, with a fix ready: cut those words at a real pause, so nothing has to be re-recorded.
5. **Note every shot the sheet asks for that wasn't filmed**, and how it'll be stood in for (a title over the product shot instead of a phone tapping a link page; a split screen built from the before and after clips). Never faked.

Then Claude asks you once, in one round, with a recommendation for each:
1. each claim conflict: cut the words, or keep them as the brand wrote them;
2. music under the voice, or voice only;
3. size and versions (for example 1080x1920, each with captions plus a copy without);
4. the mix table (below) and the number of videos.

### 4.2 The line table

Each line id gets its source start and end in your recording, and the words as said.
- Edges are measured on the waveform, not the transcript: about 60 ms before the first sound and 120 ms after the last, so soft endings aren't clipped.
- Restarts and false starts are left out.
- When a line has two good takes, both are kept as alternates; different videos can use different takes.
- A cut inside a line happens only at a measured silence.

One mix is joined per video, with about **0.4 s of silence after the hook, 0.3 s between body lines and 0.45 s before the call to action**, short fades on each piece, and never a cut inside a word:

```bash
python3 scripts/vo-join.py <cuts-file.json> <video id> edits/<brand>/<folder>
```

Then the words are re-timed on the joined file and the voice is levelled.

### 4.3 The mix table

- **Spread the lines**: every hook at least once, every body, every call to action, no two videos alike, alternate takes where they exist.
- **Read every mix as one script** (section 3). List the pairs you rejected and why.
- Example:

| Video | Hook | Body | CTA | Notes |
|---|---|---|---|---|
| 1 | H2 (pointer: "overlooking this") | B2 | C2 | Cut to the product on "this". |
| 2 | H3 (pointer: "this instead") | B1, alternate take | C3 | Cut to the box on "this instead". |
| 3 | H4 (problem) | B2 | C1 | |
| 4 | H2 | B1 | C3 | Same hook as 1, different body and look. |
| ✗ | H1 (promise: "nobody mentions this") | B1 or B2 | — | Rejected: neither body says what "this" is. Offer a bridge line. |

### 4.4 The call-to-action frame

- The sheet's offer is on screen in every variation and must read at a glance. What works: solid backgrounds or bold type (highlight bars, a counter, bold rising letters). What fails: a translucent stamp over wood, a sticker or starburst asked to hold a whole offer (too small), a long label tape (runs off the edge).
- Put the offer where the frame is empty: the call to action plays on a product beauty shot with empty wall above it, the offer sits above the product, the captions below it, a one-line pill end cue at the bottom.
- **Never put the offer on a selfie or reaction shot**: the face fills the top of the 4:5 area. Move the reaction shot to the line before the call to action.
- When the voice never says the brand name, the end cue does ("ACME · LINK BELOW"). Percentages go in the offer title, not in the cue.

Each variation gets its own look (font, grade, caption style, title styles, end-cue words): see [look-kit.md](look-kit.md).

## 5. A/B hook versions of a finished video

When a brand asks for new hooks to test, with the rest of the video the same:
- **Check the brief first.** Some brands ask for hook swaps; others reject the same script submitted twice. Only swap hooks where it's allowed.
- **Only the opening changes.** The body, the look and the music stay, so the test is clean.
- **Voiceover ads:** each new hook is its own take, joined at a quiet gap before the body's first line (measured silence, never at a word time). The body's word times are shifted to match. Each version gets its own music fit, so it still ends on the song's ending.
- **Your own cut:** if the hook is its own shot, the new hook replaces that shot and the body plays on from the same cut. Words for the body are reused (shifted) once the sound is confirmed to match.
- **The hook title changes too**, and never repeats the first caption.
- **Every new hook still pays off** (section 3).
- File names: `<ID>-<slug>-hook2.mp4`, `-hook3.mp4`.

## 6. Sale and evergreen versions

A sale ad stops running when the sale ends. To keep a video running, make an **evergreen** version from the same recording session.

**When writing:**
- Each line is marked: in both versions, sale only, or evergreen only.
- A shared line can have different on-screen text per version (a sale title swapped for a product title).
- When recording, read every sale line followed straight away by its evergreen twin.
- The checker checks each version on its own: the evergreen version must have **no sale words** (sale name, price, %, "deal", "limited") spoken or on screen.

**When editing:**
- The evergreen version swaps sale titles (a price counter, a sale name) for product titles, and ends on a product end card instead of the sale card.
- Check each version's titles against its own lines: shorter evergreen lines can make a title timed for the sale cut run onto the wrong shot.
- File names: `<ID>-<slug>-sale.mp4` and `<ID>-<slug>.mp4` (evergreen).

**Offer rules:**
- Say the offer exactly as the brand words it: its approved lines, the sale's real name, and nothing it bans ("massive", "flash sale", "limited time", a % where none is allowed). One offer per video.
- Check the live offer page before posting, and note the date checked. Offers and countdowns change.
- No invented urgency or scarcity.
- **Holiday and seasonal videos are dated.** A "last-minute gift" or a holiday close stops making sense after the holiday: pause it, or re-cut the close.
- Where a brand wants top-of-funnel content (stories, real-life moments, people who've never heard of the product), the sale comes up only at the end, as the call to action. Never a sale-first hook.

## 7. Quick checklist

- [ ] Hook in 1-3 s, and on screen from 0.1 s.
- [ ] The hook pays off: answered in words (a promise) or shown on "this" (a pointer).
- [ ] Every question, tease and count on screen is completed later.
- [ ] Each video in a batch has its own hook form and its own look.
- [ ] Hook swaps only where the brief allows them; only the opening changes.
- [ ] Sale version and evergreen version each checked on their own; the evergreen version has no sale words anywhere.
- [ ] Live offer checked before posting.
