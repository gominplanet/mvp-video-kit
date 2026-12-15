# Editing with intent: show what's being said

**What this is for.** Captions repeat the words. Intent editing shows the *shape* of what's said: the turn from before to after, the count of a list, a question and its answer, the number that matters, the thing being named. This guide explains how Claude reads a transcript into "beats", which treatment each beat gets (using the look kit), where it goes on screen, how much is too much, and the checks that keep it honest. Use it to understand why a title appears where it does, or to ask for a different treatment ("make that a before/after split instead of a strike").

---

## 1. The idea in one test

**The sound-off test.** Mute the video and read only the titles, in order. They should tell the story on their own.

Examples (said → shown):
- A talking head about an old habit: "Before, I'd drop the bag at the counter and hope… *Since* I started using this, it's a different trip." → the first half plays in black and white under BEFORE; colour returns on "Since", with AFTER in the same spot.
- A gift hook: "Every December my husband tells me he doesn't need anything. *So* this year he's getting something he'll use every trip." → I DON'T NEED ANYTHING on screen from the first word, crossed out on "So", HE NEEDS THIS under it.
- A five-point comparison: "Let me show you the five differences. First, and the biggest, the compression…" → 1 OF 5 … 5 OF 5 tags in the same corner, and one old → new strike per difference.

Three questions for every sentence:
1. What is this sentence doing? Opening, setting up a problem, turning, proving, listing, asking, answering, or asking the viewer to act.
2. What would a viewer with the sound off need to see to get it?
3. Does the picture already show it? If the product is in your hand, point at it or leave it alone. Don't cover it with a title.

**Restraint.** Given a clean, a story and a bold version of the same cut, creators chose the clean one every time. A video gets one structural device and a handful of moments, not a graphic on every sentence.

---

## 2. What the intent pass needs first

- **Word times on the final cut**, not the raw take. Times shift after the silence cut, so the words are re-timed on the tightened sound (`th-retime.py`) and scanned for dropped words (`th-dropscan.py`).
- **The cut list.** Graphics and inserts hide jump cuts or ride on them.
- **Where the faces are** in each shot, read from stills.
- **The brand's rules** (`brands/<brand>/brief.md`): graphics obey them exactly as the voice does.
- **Product facts**: names spelled the brand's way, numbers from the label or brief.
- **The footage catalog**, if there's B-roll.
- **The last few videos' looks**, so neighbours differ.

Bonus: the beat map can be made from the **script**, before anything is filmed. Then it doubles as a shot list: "line 4 names the wheels: film the wheels close-up."

---

## 3. Step A: the beat map

Split the transcript into sentences. Give each one its job in the arc. Where it has a beat type, note the anchor words and their times.

The arc of a 25-60 s ad: **hook** (0-3 s) → **setup / problem** → **turn** → **proof / features** → **offer + call to action**.

| Beat | How to spot it in the words | What the viewer needs to see |
|---|---|---|
| before → after (time) | "before", "I used to", "for years", "back when"… then "now", "since", "these days", "not anymore", "this year" | two states, and the moment it turns |
| old → new (thing) | "my old one", "regular", "most of them"… then "these", "this one", the product name | the old thing's flaw crossed out, the new one's fix |
| myth → truth | "I thought", "everyone says", "you'd think", "it's not X, it's Y", "a lot of X are just…" | the wrong belief struck out, the right one written in |
| list / count | a number + a plural ("three things", "five differences"), then "one", "first", "second", "and fifth" | how many, and where we are in the list |
| steps | "step one", "first you", "then", "done", "under a minute" | numbered steps, and a real clock if time is claimed |
| question / objection | a question said or quoted: "what if…", "why not just…", "isn't it just…", "somebody asked me…" | the question, then the answer within the next lines |
| number / spec | digits, %, stars, reviews, days, sizes | the number big, with its unit |
| named thing | a feature, part, ingredient, flavour, place, person or product name | the thing itself on screen, labelled |
| pointer | "this", "look at this", "watch", "see that?" | the product, on that word |
| demo | "watch", "look", "right on camera", "see how it…" | the action, full screen, uncut |
| twist / reveal / punchline | "turns out", "so this year", "but", "here's the thing", a line written to land a laugh | a tease first, the answer on the turning word |
| verdict / proof | "passed", "approved", "four for four", "she ate it" | a stamp or tally, only for what's shown or honestly said |
| journey / places | two or more places in a row | a route, a boarding pass, a bar of places |
| recipient / gift | "for my mom who…", "for the guy who…" | who it's for |
| offer + CTA | the deal, the guarantee, "link below" | the action words, and fine print when terms apply |
| claim with terms | guarantee, coverage, return window, health wording | fine print from that word to the end |

A sentence can carry two beats ("Three things I check…" is a list and a hook). **Most sentences carry none.** They just get captions, and that's fine.

---

## 4. Step B: from beat to treatment

Style names are from [look-kit.md](look-kit.md).

### 4.1 Before → after

From strongest to lightest:
- **Grade split** (`look.before`). The before half plays in black and white (or sepia); colour comes back exactly on the turning word.
  - "For years I cooked our vegetables in a pan… they just tasted like the kitchen. *Now* they go in this basket." → black and white until "Now".
- **Paired labels.** BEFORE and AFTER (or THE OLD WAY and NOW) in the same style and spot. The second reads as the answer to the first.
- **Split screen** (`split`), only when the same subject was filmed the same way both times.
  - "The difference shows up instantly, right on camera." → the before shot over the after shot, same overhead angle, labelled BEFORE and AFTER.
- **Strike** (`strike`): the old state written, crossed out, the new one under it. When the change fits in two or three words.
  - "Squeaky clean used to mean dried out. Not anymore." → DRIED OUT, struck, then JUST CLEAN.

Rules:
- The turn happens **on the turning word** ("Since", "Now", "Not anymore"), not at a sentence boundary nearby.
- Both halves use the same position and style; only the state changes.
- One before/after device per video, not a grade split plus a strike plus a split screen.
- A split screen shows a real before and a real after of the same subject, filmed the same way. Never stage one, and never imply a result the brand's rules forbid. A supplement gets no before/after of a body or skin. A cosmetic cover-up applied on camera is fine: the demo is the after.

### 4.2 Old → new, myth → truth: the strike pair

The old thing's flaw in one or two words, struck out, then the speaker's own fix, shortened:
- "My old ones squeezed everywhere… these are gentle, ankle up." → SQUEEZES / gentle, ankle up
- "A fight every morning… these just glide right up." → A FIGHT / glides right up
- "I don't just want more years with her. I want more good ones." → MORE YEARS / MORE GOOD ONES
- "A lot of 'silver' rings are just plated." → "SILVER" / PLATED
- A wrong-way / right-way list: "Mistake one: swallowing it…" → SWALLOW IT / DROP IT IN WATER

Rules:
- **Strike sparingly.** If the line is a setup and a punchline rather than a wrong word worth crossing out, use two titles: tease first ("I'M RETURNING THESE..."), then the twist ("GOING BACK FOR MORE").
- The struck word must be readable. Over busy texture, use a solid style.
- A two-line strike at y 0.3 clips the top of the 4:5 box: use 0.37 or lower.
- When the fix comes later than the same breath, set the strike's `turn` to the seconds from the title's start to the turning word.

### 4.3 Lists and counts

- **Announce the count** on the line that says it: "Three things I check on every bottle now" → counter 3 / THINGS I CHECK; "Three ways people waste it" → slam 3 WAYS TO WASTE IT.
- **Mark each item** as its ordinal is said, in the same style and spot every time: a 1 OF 5 tape at the top left, then 2 OF 5… Or numbered `chapter` strips. Or big 1, 2, 3 on "One:", "Two:", "And three".
- **Or a progress bar** (`look.progress`) with every item named up front, filling as each is reached: TWIRL / POCKETS / MOVE / CLOSE-UP.
- **Close the list with a tally** when there's a verdict: "Four for four" → counter 4/4 TESTS PASSED.
- **A list of examples without ordinals** gets one stamp per item as it's said ("sunglasses on a ferry, a charger in a hotel room, his jacket" → SUNGLASSES, CHARGER, JACKET). With B-roll, each example gets its own matching shot.
- **A checklist** ticks items off as they're named (`giftlist`).

Rules:
- One list device per video: a bar, numbered tags or chapter strips, not two.
- The number on screen matches the words: "five differences" means five marks.
- The bar ends before the call to action.
- "Three" said in the hook also matches a later "three": anchor each title on the right occurrence and check where it fires.

### 4.4 Steps and setup

- "Step one, I would tie…" → STEP 1 stamp, then STEP 2, STEP 3.
- A steps checklist that ticks off, with a stopwatch (`look.timer` with `style: "steps"`).

Rule: a time claim on screen ("under a minute") needs a real, timed demo. The clock shows the real time.

### 4.5 Questions and objections

Show the question while it's asked, then the answer in a solid title or a shot.
- "Somebody asked me, why not just use a regular zip bag?" → a `bubble` with the question. Later, "This takes the air out" → highlight IT TAKES THE AIR OUT.
- "What if he doesn't love it?" → bubble. The answer: "100 days to make up his mind" → counter 100 / DAYS TO TRY.
- A hook can imply the question: "Don't buy your dog another dental chew just because the bag says 'dental'." → bubble "So what actually makes it dental?" The body answers it.

Rules:
- The bubble holds a question the speaker voices: their own worry, or "somebody asked me". **No username, no avatar of a real person, no like count**: it must never pass as a real viewer's comment.
- It comes off before the cut to the product.
- Every question gets its answer on screen within the next few lines.

### 4.6 Numbers and specs

- `counter` (rolling digits) for the number that is the point: "100 days to try" → 100 / DAYS TO TRY; "4.7 stars from over 5,000 reviews" → 4.7 / 5,000+ REVIEWS; "10 settings right on the button" → 10 / SETTINGS.
- `echo` for one punchy figure: "98% recycled fabric" → 98%.
- `sticker` or `tape` for a small spec: "It packs seven plus days" → 7+ DAYS.

Rules:
- Write the number the way the label or brief writes it. Merge spoken numbers into one caption word ("seven plus" → 7+, "one hundred percent" → 100%), or the title and the caption disagree.
- Only numbers the brand allows. No price or % where they're banned.
- The unit goes in the sub line.

### 4.7 Named things

- A label-maker `tape` for a feature: "it includes a fitted cover" → COVER INCLUDED.
- A `callout` with a line to the part: "a lock built into the shell" → LOCK / built into the shell, pointing at the lock. An `arrow` pointing at the wheels.
- A `pass` or `ink` stamp for a place: "in the new year it's coming skiing with us" → pass SKI WEEK, FROM:HOME · TO:THE SLOPES.
- A `lower` third for the product's full name.

Rules:
- **Show the thing as it's named.** When a flavour is named, cut to that bottle.
- A thing you don't have on film is written on a plain panel or over food or hands. **Never write one product's name over another product** (a flavour name over another flavour's bottle reads as a mislabelled bottle).
- Don't repeat the caption at the same moment.

### 4.8 Pointer and demo

- "This" means the product, on that word: "What do you get the dad who already has everything? This." → slam THIS., with the product on screen.
- A `spotlight` on the product at the open: "Look how this is made."
- Demo lines play the action full screen and uncut (sped up if needed, never cut). Keep titles off the action.

### 4.9 Twist, reveal, punchline

- "Turns out it's a face brush." → slam IT'S A FACE BRUSH.
- "It's not another onesie." → reveal NOT ANOTHER ONESIE.
- A **punch zoom** (`look.punch`) on the punchline word: a quick bump of 6-12 %. Push in on the turn or the joke, not on a timer.

Rule: **tease first, reveal on the turning word.** Never put the answer on screen before it's said.

### 4.10 Verdict and proof

- "It made the nice list." → ink NICE LIST / APPROVED.
- "She's fussy… she wasn't having any of it" → ink REJECTED; the payoff follows when she eats it without noticing.
- PASSED after each test, then 4/4 TESTS PASSED.
- `confetti` on a real payoff.

Rule: only for what the video shows or what the speaker can honestly say. Never a result the brand's rules forbid: no "WORKED!" stamp on a supplement.

### 4.11 Journeys, places, recipients

- A `route` card for a run of places.
- A progress bar of places: HOME / ROAD / PATIO.
- A `gifttag` for who it's for: HIS GIFT. It drops from above and swings, so on a selfie it sweeps across the face: put it on B-roll, or where the face is off to the side.
- A `highlight` for the recipient: GIFT FOR MY MOTHER-IN-LAW.

### 4.12 Hook, offer, call to action, fine print

- **The hook title** is a sharper cut of the spoken hook, or its unspoken half. "If your feet ache by evening…" → typewriter IF YOUR FEET ACHE BY EVENING...
- **The hook title is on screen from 0.1 s**, or from the first spoken word when speech starts later, and never later than 0.5 s. Most viewers are gone by second 3. A title that starts on a later word of the first sentence is late.
- **The end cue** starts on the call to action's first word, with short action words (LINK BELOW, SHOP THE DRESS).
- **Fine print** starts on the claim's own word and runs to the end: "covered for life" → "Coverage terms and exclusions apply."

---

## 5. Step C: the picture follows the words (inserts)

When there's B-roll:
- **Cut to what's named, on the word**, a few frames early (about 0.2-0.3 s).
- **Every insert starts or ends on a cut in the take.** Then the jump cut hides under the B-roll, or becomes the cut into or out of it. Creators notice jump cuts "coming back from a B-roll".
- **One matching shot per example** in a list. Never a near miss. If nothing shows the line, stay on the face or change the line.
- **The face carries the human lines**: the hook, the worry, the joke, the twist. B-roll carries features and specs.
- A title in the face area (y < 0.5) lives inside its B-roll shot and ends with it.

Without B-roll, the take itself carries the intent: a grade split for before/after, punch zooms on turning words and punchlines, structure graphics (tags, bars, counters, stamps, bubbles) placed off the face.

---

## 6. Step D: placement and timing

- **The faces decide where.** In a selfie the face fills the upper middle. Titles go over the shirt, below the chin (y 0.6-0.69); above the head where there's room (y 0.22-0.28); or on a B-roll shot at y 0.3. Measure each take: if you sit lower in frame, titles and captions move down with you.
- **Start on the anchor word**, 0-0.1 s before it. Stay at least 1.2-1.5 s, and through the payoff. End on a cut, or before the face returns.
- **Typed styles** (typewriter, tape) add a letter every 1.1 frames. Give them time, or keep the words short.
- **Pairs land on their own words**: BEFORE on "Before", AFTER on "Since"; the strike's new line on the fix. Same x and y.
- **Two-part titles need a turn time** (`turn` on a strike), or use two titles.
- **Anchor on the right occurrence** when a word repeats ("Three", "For", "One"): `after` in a B-roll ad plan, `nth` in a talking-head plan. Then check where every title fires in the built `edit.json`.
- **Titles and captions never touch.** A low title pushes the captions down (`captionY` 0.78-0.8). The end cue pushes them up (its `capY`).
- **Never cover** a face, the product's own packaging, or something held up to the camera. Other brands' logos get a label strip or a reframe.

---

## 7. Dose, rhythm and rotation

- **One structural device per video**: a grade split, strike pairs, numbered tags, a progress bar or a checklist. Pick the one the script's shape asks for: before/after → grade split or strike; a count → tags or a bar; a test → a bar plus PASSED stamps. If none fits, use none.
- **Moments on top: 3-5 titles per 30 s**, counting the hook. That's a hook, one or two facts or names, and the payoff. 0-2 accents.
- **Something new every 2-3 s**: a title, a punch, an insert or a cut. But never a cut just for rhythm: no chopping.
- **Rotate across a batch.** Neighbouring videos don't share a structural device, font, title style or grade. Not every video gets a before/after, even when the script has one.
- **Clean beats busy.** When unsure, leave it out.

---

## 8. Honesty: the brand's rules apply to graphics too

- Graphics never say more than the speaker said, or more than the brand allows. Every title's text passes the same checks as the voice: banned words, sale words, prices, "free", claims, other brands. The build checks `bannedWords` against every title, chip, accent and end cue.
- Before/after footage is real, of the same subject, in the same framing.
- APPROVED, PASSED and the like only for a test the video shows.
- A bubble is the speaker's own question, never a fake commenter.
- Numbers come only from the label or brief, written their way.
- Never blur or cover the brand's own packaging, even where its label says something you can't say.

---

## 9. Every hook pays off: read the whole video as one script

- Every question, tease or "..." title has an answer title or shot later in the video.
- A hook that **promises information** ("nobody mentions this", "the real reason") is answered **in words** right after it. A product shot doesn't count as an answer.
- A hook that **points at a thing** ("you're overlooking this", "do this instead") can be paid off by cutting to the product on "this".

Check each pair: question → answer, tease → reveal, count → every item, BEFORE → AFTER. If one half is missing, flag it. Don't ship it. More in [hooks-and-variations.md](hooks-and-variations.md).

---

## 10. Checks before any render

- Every anchor word exists, and each title fires on the intended occurrence.
- Every pair is complete: question/answer, tease/reveal, BEFORE/AFTER, a count and all its items.
- The hook title is on screen by 0.5 s (target 0.1 s).
- A two-part title's turn lands on its turning word, never before it.
- Title text isn't the caption at the same moment.
- Title text passes the brand's rules.
- No title over a face or over the product held up to the camera.
- Titles and captions don't touch; everything stays inside the 4:5 box.
- Titles above y 0.5 end inside their B-roll shot.
- Inserts start or end on cuts, and none runs into the next scene of its clip.
- One structural device; 3-5 titles per 30 s; no device shared with the previous video in the batch.
- The structural device is off before the call to action.
- **The sound-off read**: list the titles in order and read them as a story.

Then the stills sheet (a frame 0.7 s into each treatment), the flash scan and the 4:5 crop sheet, as in [workflow-spec.md](workflow-spec.md).

---

## 11. Three worked examples (generic)

**A before/after talking head, your own cut.** Said: "Before, I dropped the suitcase at the counter, and that was the last I knew of it until we landed… *Since*, it's a totally different trip. Set up in under a minute… I can see the bag on the map… I get an alert when it moves and when it arrives… Got a trip coming up?" Shown: black and white from the start under BEFORE (y 0.22); colour returns on "Since", with AFTER in the same spot; a ring stopwatch for the timed setup; screen recordings in phone frames over each feature line. No other titles: the grade split was the structural device.

**A gift hook with a late twist, tight cut with B-roll.** Said: "Every December my husband tells me he doesn't need anything. *So* this year he's getting something he'll use every trip… It's covered for life against defects. It packs seven plus days… For the guy who doesn't need anything: link below." Shown: a strike I DON'T NEED ANYTHING from the first word, over the shirt (y 0.67), crossing out on "So" (its `turn`) with HE NEEDS THIS; the product shot on its name with highlight COVERED FOR LIFE, and fine print starting on "covered"; a 7+ DAYS sticker on "seven"; the parts' B-roll on their words; a LINK BELOW pill on the call to action. The callback ending isn't drawn again: the words already do it.

**A five-point comparison, the creator's own long cut.** Said: "These are my old ones. These are the new ones. Let me show you the five main differences…" then five old-versus-new contrasts, then the deal. Shown: the hook as a typewriter title; 1 OF 5 … 5 OF 5 tags at the same spot on each ordinal; one strike pair per difference, placed off the face and off the item being held; a counter on the deal's number; an arrow end cue. Offered alongside a cleaner version (chapter strips, fewer titles): the cleaner one was chosen. Default to clean.
