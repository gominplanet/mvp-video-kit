# The look kit: every font, title, caption and effect by name

**What this is for.** Every on-screen flourish in a kit video (titles, captions, accents, phone frames, colour grades, end cues, fine print) comes from one shared look kit, drawn in code by the renderer. This guide lists every piece by its exact name, what it looks like, when to use it, the settings it takes, and the layout lessons behind each rule. Claude uses it to pick a "mix" for each video. You use it to ask for a change ("use the tape style for that title", "make the captions karaoke") or to understand why Claude placed something where it did. The names here are the only ones the builds accept (`scripts/kit-names.mjs`); an unknown name renders nothing.

How positions work everywhere:
- `x` and `y` are fractions of the frame: `x` 0 is the left edge, 1 the right; `y` 0 is the top, 1 the bottom. A title's (x, y) is its **centre**.
- `size` is a fraction of the frame width (so 1080 and 4K renders look the same). Its meaning varies by style (font size, stamp width, burst radius); it's noted below where it differs.
- Timing: an overlay starts on a spoken word, `{"word": "pockets"}`, or a time, `{"at": 4.2}`, and lasts `dur` seconds. In a B-roll ad plan, `after` (seconds) picks the first time the word is said after that point. In a talking-head plan, `nth` picks the nth time it's said, and `lead` starts it a little early.

---

## 1. The frame and the safe area

- The frame is 9:16, 1080x1920 by default.
- **The 4:5 safe area** is the centred box from **y 0.148 to y 0.852**. A 4:5 ad crops everything outside it. Faces, the product, titles, captions, the end cue and fine print stay inside.
- The build treats every title as reaching 0.2 of the frame width above and below its centre, so **a title's centre sits between y 0.265 and y 0.735**. Two-line titles reach further: a two-line `strike` at y 0.3 clips the top of the box, so use y 0.37 or lower.
- Default slots:
  - word-by-word captions (pop, bold, wordbox, fill): y 0.70; sentence captions (sentence, boxed, karaoke, minimal, brandbox, outline): y 0.79;
  - pill end cue: centre at y 0.79; stacked end cues (arrow, chevrons, ring): bottom edge at about y 0.835;
  - fine print: top edge at y 0.822 (0.826 under a stacked end cue);
  - progress bar: along the top of the 4:5 box;
  - feature chips: y 0.2;
  - stickers: y 0.28-0.36.

---

## 2. Fonts (`look.font`)

A font kit sets two faces: a **display** face (titles, word captions, the end cue label) and a **body** face (sentence captions, fine print, chips, small labels).

| `look.font` | Display face | Body face | Character |
|---|---|---|---|
| `montserrat` | Montserrat | Montserrat | The old default. Clean, neutral. |
| `anton` | Anton | DM Sans | Tall, condensed, loud. |
| `bebas` | Bebas Neue | DM Sans | Very narrow capitals. Captions look small: scale them up (`captionScale` 1.35-1.45). |
| `archivo` | Archivo Black | DM Sans | Wide and heavy. Keep end-cue labels short. |
| `bricolage` | Bricolage Grotesque | Bricolage Grotesque | Friendly, modern, slightly quirky. Wide: short labels. |
| `fraunces` | Fraunces | DM Sans | A soft, heavy serif. Warm, editorial. |
| `serif` | DM Serif Display | DM Sans | Elegant serif. Good for fashion, jewellery, gifts. |
| `marker` | Permanent Marker | DM Sans | Handwritten marker. Casual. |
| `bungee` | Bungee | Space Grotesk | Blocky signage. Very wide: give slam titles a `size`, keep labels short. |
| `shrikhand` | Shrikhand | DM Sans | Fat retro script. Playful. |
| `unbounded` | Unbounded | Space Grotesk | Extra wide, techy. Labels overflow easily. |
| `grotesk` | Space Grotesk | Space Grotesk | Techy, clean. Good for apps and specs. |
| `lilita` | Lilita One | DM Sans | Rounded, chunky, bubbly. Kids, pets, food. |
| `bangers` | Bangers | DM Sans | Comic book. Narrow: scale captions up (about 1.45). |
| `syne` | Syne | DM Sans | Wide, arty. Short labels. |
| `inter` | Inter | Inter | Plain UI sans. For brands whose subtitle spec names Inter. |
| `poppins` | Poppins | Poppins | Round geometric sans. For brands whose text guide names Poppins. |

Rules:
- **Fonts must read at a glance.** If you have to squint at a still, change the font or the style.
- **Wide fonts** (unbounded, syne, archivo, bungee, bricolage) overflow with long end-cue labels: keep those labels to about 12 characters.
- **Narrow fonts** (bebas, bangers) need captions scaled up.
- A title can use its own face with `font`. Besides the kit names, four extra faces work for title styles: `mono` (Space Mono), `neon` (Tilt Neon), `stencil` (Black Ops One) and `dmsans` (DM Sans). The name check warns on these four; it's safe to ignore that warning for title fonts.
- Check that the font renders any symbol you use (·, ×, curly quotes).

---

## 3. Titles (`look.titles[]`)

Each title: `{text, word | at, after | nth, dur, x, y, rotate, size, style, color, accent, font, sub, label, turn}`. `dur` defaults to 2.2 s, `x` to 0.5, `y` to 0.3. `\n` in `text` breaks a line (most styles). Without a `style`, you get the plain pop title: big white capitals with a black outline that pop in with a small overshoot.

| Style | What it looks like | Use it for | Notes |
|---|---|---|---|
| `slam` | One huge word drops onto the screen, shakes, and throws two outline rings. Yellow fill, black outline by default. | A shock hook, a twist, a punchline, a big number. | Capitals. `color` = fill, `accent` = rings. Over a white wall use a dark or saturated `color`. In wide fonts give it a `size` (about 0.1). Its landing can show up as a false alarm in the flash scan. |
| `highlight` | Lines appear with a highlighter bar swiping in behind them. Dark text on a coloured bar. | Bold statements, facts, the offer. Reads over busy backgrounds. | `color` = bar (use a light colour: the letters are dark), `accent` = text. Case kept. |
| `marker` | Handwritten words write on, then a wobbly underline. | A casual label, a name, an aside. | `color` = text, `accent` = underline. Thin: not over busy texture. |
| `typewriter` | Letters type onto a paper strip with a block cursor; optional coloured tab above. | A tease that ends in "...", a dated note, a place. | `label` = the tab text, `color` = paper, `accent` = tab and cursor. Types about 24 letters a second: keep it short or give it time. Too slow for a hook. |
| `reveal` | Tall words rise one by one out of an invisible line, with a coloured rule under them; they sink away at the end. | A reveal, a product name, a turn. | Capitals. `accent` = rule. |
| `strike` | A word is crossed out by a red marker line, then a handwritten replacement (`sub`) lands under it. | Old → new, myth → truth, "I don't need anything" → "HE NEEDS THIS". | `turn` = seconds after the title appears when the cross and `sub` come in (default 0.23). Set it so the turn lands on the turning word, never before. `color` = the `sub` (white can't be read on light wood; pick a strong colour). The crossed word is always white. One line only: keep it short ("TAKES IT OFF", not a sentence). Use sparingly. |
| `neon` | A glowing sign that flickers on twice, then hums. | Night, a vibe, a single punchy word. | Capitals. `color` = glow. |
| `bubble` | A comment-reply card: generic avatar, grey header line, the question in dark text. | A question the speaker asks out loud ("Why not just use a zip bag?"). | `label` = the header line (default "Reply to a comment"). `size` = text size (about 0.058-0.075), not width. **Never a fake commenter**: no usernames, likes or invented viewers. |
| `tape` | A label-maker strip slides in; embossed letters punch in one by one. | Facts and names: "NO TAG", "XS-5XL", "COVER INCLUDED". Reads over busy backgrounds. | Capitals. `color` = tape (dark tapes read best; a white tape can't be read), `accent` = letters. Types about 1.1 frames a letter: needs 0.7 s for 14 letters. Too slow for a hook. |
| `pass` | A boarding pass slides up: coloured header, the title big, fields, a barcode stub. | A trip, a destination, "from → to". | `sub` = fields, `KEY:VALUE` separated by `·` ("FROM:HOME · TO:GATE"). `label` = header (default BOARDING PASS). `color` = header colour. `accent` is **text** here (the stub label, default "ZONE 1"). |
| `ink` | A passport stamp thuds down with rough edges and missing ink. | A verdict (PASSED, APPROVED), a date, a place. | `size` = the stamp's **width** (default 0.62). `sub` = a date line. Translucent: can't be read over wood, dark fabric or a busy shirt. Only for what the video shows. |
| `echo` | A word filled in the middle, outline copies sliding out above and below. | One punchy figure or short phrase ("98%"). | One line, sized to its text: give it a short phrase or it renders too small. |
| `sticker` | A die-cut word sticker (chunky colour, thick white edge) that slaps on with a wobble. | A playful fact, a joke label. | `color` = fill, `accent` = edge. Outlined: can't be read over skin or a grey stripe. |
| `counter` | Digits roll up like an odometer in a dark box, with a label under them. | The number that is the point: "100 / DAYS TO TRY", "4.7 / 5,000+ REVIEWS". | `sub` = the label (`\n` breaks it). `color` colours the **label**, not the digits. Needs about 0.8 s to finish rolling: start it a word early. A "/" (3/10) shows odd digits mid-roll: use `burst` for those. The box is as wide as its `sub`. |
| `burst` | A comic starburst spinning behind a punchy word. | A small loud fact, a "NEW!". | `size` = the burst's **radius** (use 0.17-0.2; at 0.15 the word is hard to read). `color` = burst, `accent` = text. Shrinks long words: put them on two lines ("RFID\nBLOCKING"). Place it in a corner clear of the product and faces. |
| `cutout` | A full-frame colour panel with the word knocked out, so the footage plays inside the letters. | A big chapter word over strong footage. | Always centred across. `color` = panel, `sub` = a line under it. |
| `gifttag` | A kraft gift tag on a candy-striped twine loop that drops from above and swings. | Gifts: "FOR DAD", "TO: YOU". | `size` = tag width (default 0.62). `color` = tag, `accent` = twine. It sweeps down from a quarter of the frame above, so **on a selfie it crosses the face**: use it on B-roll or where the face is off to one side. A hook title in the same spot must end before it drops. `sub` over about 18 characters wraps. |
| `ribbon` | A satin ribbon band unrolls across the frame with words on it and a bow on its left end. | (Avoid.) | Runs edge to edge, which reads as cut off in a 4:5 crop. Use `typewriter` or `marker` instead. |
| `stackbox` | Two short stacked lines, each on its own box: white box with black text, or a red box (line starting `!`) with white text. `*word*` makes one word red. | A brand whose own text guide asks for this look. | `accent` = the red. About 20 letters a line. No rotation. |

Matching style to the line's job:
- **Hooks:** slam (a shock), highlight or tape (a bold statement), strike (a belief turned around), bubble (a question you ask). Typewriter and tape type too slowly for the first second.
- **Reveals and twists:** reveal, slam, neon, strike.
- **Facts and names:** tape, highlight, marker, sticker, a `lower` accent.
- **Numbers:** counter, echo, slam.
- **Proof:** ink (PASSED), confetti, a punch zoom.
- **Gifts and holidays:** gifttag, bow, snow, lights, sparkle.

---

## 4. Accents (`look.accents[]`)

Each accent: `{type, word | at, after | nth, dur, x, y, r, dir, rotate, text, sub, color, stops, icon, ticks, strike, under}`. `dur` defaults to 2 s.

| Type | What it looks like | Use it for | Settings |
|---|---|---|---|
| `arrow` | A hand-drawn curved arrow draws itself toward a point, with a handwritten label at its tail. | Pointing at a part ("THIS", "2 WHEELS"). | `x`, `y` = the point. `dir` = where the tail sits: `left`, `right`, `up`, `down`, `upleft` (default), `upright`, `downleft`, `downright`. `r` = length (default 0.24). `text` = label (short: a long label runs off the edge). |
| `spotlight` | Everything dims except a soft circle. | Drawing the eye to the product at the open. | `x`, `y`, `r` (default 0.2). Add `under: true` to draw it below the titles, so it dims the picture and not the words. |
| `confetti` | A small burst of paper bits that falls away. | A real win moment. | `x`, `y` = origin. `color` = a comma list of colours. |
| `lower` | A lower third: a colour bar, a name block, a line under it. | Naming a person, place or the product's full name. | `text` = name, `sub` = line. `x`, `y` = top-left corner (default 0.07, 0.6). Must sit above the captions' end-cue position if still up when the end cue starts. |
| `chapter` | A tilted colour strip slides across with a chapter name. | "PART 2 · THE FIX", numbered chapters. | `text`, `sub`, `y` (top edge, default 0.22), `color`. |
| `callout` | A pulsing dot on a product part, a line out at 45°, then a label card. | Specs: "LOCK · built into the shell". | `x`, `y` = the part. `dir`: `upright`, `upleft`, `downright`, `downleft`. `text`, `sub`. It crams its label when the dot is mid-frame: then use an arrow plus a title. |
| `route` | A dark glass card: pins for places, a dashed path drawing itself while a vehicle travels it. | A trip, a run of places. | `stops` (up to 4), `text` (header), `y`, `icon`: `plane`, `train`, `car`, `ship`. |
| `bow` | A ribbon bow pops onto a point. | Gifts. | `x`, `y`, `r` (size), `color`. |
| `giftlist` | A paper list whose lines get ticked off one by one. | A checklist, a gift list, what's included. | `stops` = items (up to 6), `text` = heading (keep it short, about 12 letters, or it wraps), `ticks` = seconds after it appears for each tick (negative = already ticked), `strike: false` = ticks without a line through each item (for what's included: a line through "Lifetime warranty" reads as cancelled). |
| `snow` | Soft flakes over the whole frame. | Holiday footage. | `r` = amount (default 1). |
| `lights` | A string of holiday bulbs swagged across the top of the 4:5 area. | Holiday footage. | Not over a face. |
| `sparkle` | Four-point stars twinkling around a point. | A gift, a shine, a reveal. | `x`, `y`, `r`, `color` (one colour). Not across a face. |
| `circle` | A hand-drawn ring. | **Never.** | Banned. The name check warns on it: treat that as an error. Point with a callout, arrow, spotlight, punch zoom or title instead. |

---

## 5. Caption styles (`look.captionStyle`)

| Style | What it looks like | Groups | Notes |
|---|---|---|---|
| `pop` (default) | Big white capitals, black outline, 1-3 words at a time. | Words | Display face. |
| `bold` | One big word at a time. | Words | Very punchy; tiring over a long video. |
| `wordbox` | Up to three words, the word being said sits in a coloured box. | Words, lit as said | Box colour = `look.captionColor`. |
| `fill` | Outlined words that fill with colour as they're said. | Words, lit as said | Unsaid words are a thin white outline, **invisible over white** (cards, paper, white products): use wordbox, boxed or karaoke there. |
| `sentence` | Plain sentence subtitles on a translucent dark box. | Sentences | Body face. Quiet and readable. |
| `boxed` | Sentence lines on a solid colour block, slightly tilted. | Sentences | `look.captionText` sets the **box** colour here (letters are always dark). |
| `karaoke` | Sentence subtitles on a dark box; words light up as spoken. | Sentences, lit as said | Lit colour = `look.captionText`. |
| `minimal` | Clean, doc-style white text with a soft shadow, no box. | Sentences | Can't be read over white screens. |
| `brandbox` | A brand's own subtitle box: white text on a rounded box in the brand's colour. | Sentences | Box = `look.captionColor`, text = `look.captionText`. Use `captionMax: 24` for one-line boxes. |
| `outline` | White text with a thick black outline, no box, 1-2 balanced lines. | Sentences | For brands whose guide asks for it. |

Caption settings (in the plan, next to `look`): `captions`, `captionY`, `captionYAt`, `captionReplace`, `captionKeep`, `captionMax`. In `look`: `captionStyle`, `captionText` (text colour, or box colour for boxed), `captionColor` (box or highlight colour for wordbox, fill, brandbox), `captionScale` (e.g. 0.65 to shrink, 1.35-1.45 for narrow fonts).

Rules:
- **Captions follow what was said**, not the script, and must be complete (see the workflow spec).
- **Word styles force capitals.** A brand with a mixed-case name ("eSIM", "iPhone") needs a sentence style.
- **One caption colour per video**, taken from the product (the label's colour, a colour in the print). No colours by speaker or gender, no speaker name tags.
- A hyphenated word ("Carry-On") stays on one line.
- A low title (y 0.57-0.66) means captions at `captionY` 0.78-0.79. Word captions can't go lower than about y 0.79, sentence captions 0.803.
- Where the thing to look at is low in the frame, move captions for that stretch only with `captionYAt`.

---

## 6. Colour grades (`look.grade`, or `grade` on one shot)

| Grade | Look |
|---|---|
| `natural` (default) | No change. |
| `warm` | A little warmer, a touch of sepia, slightly brighter. |
| `cool` | Cooler, bluer, crisp. |
| `neon` | Saturated, contrasty, a violet tint. Also switches boxed captions to a pink box. |
| `bright` | More saturation and brightness. Clean daylight. |
| `film` | Softer contrast, muted colour, a warm film tint. |
| `teal` | Contrasty with a teal tint. |
| `pastel` | Soft, light, low contrast, a pink tint. |
| `punch` | Strong saturation and contrast. Careful on food: it can look garish (use natural there). |
| `mono` | Black and white, on one shot. |
| `screen` | More contrast, a touch darker: for a phone filming a bright laptop or TV screen (flat, grey blacks). |

Related settings in `look`:
- `before: {grade: "mono" | "sepia", word | at}` plays everything before that word in black and white (or old-film sepia); colour returns at the first cut on or after the word. The classic before → after device.
- `grain` (0.04-0.1 reads as film) and `vignette` (0-0.6).
- A grade on the whole video always applies on top of a shot's own grade. A dark night shot can get crushed: keep the video grade natural and grade only the bright shots.

---

## 7. Phone frames (for screen recordings)

Set on a shot that has a `phone` layer (B-roll ads) or on a `phone` insert (talking heads): `frame`, `frameColor` ("#first,#second"), `frameLabel`, `device` (`iphone` default, or `android`).

| Frame | What it looks like |
|---|---|
| `tilt` | The original: a floating, slightly tilted phone over the dimmed footage, rising in and bobbing. |
| `flat` | The phone swings in from the right, straight, with one glare sweep across the glass. |
| `pip` | The recording full screen, the speaker in a round bubble at the top left of the 4:5 area. Needs footage underneath. |
| `duo` | The footage squeezes into the left half while the phone rises in a coloured right half. Needs footage underneath. |
| `stage` | The phone on a colour gradient with a drifting dot grid and an optional label chip (`frameLabel`). Works without footage. A blank label (`" "`) draws no chip. |
| `pair` | An iPhone and an Android phone side by side. Needs a real Android recording in `pair`. |
| `xmas-ornament` | The phone hangs from a pine garland on a ribbon and swings like an ornament. |
| `xmas-lights` | A string of lights wrapped around the phone, twinkling, with snow. |
| `xmas-candy` | A candy-cane phone case on a knitted Christmas-sweater background, with a bow. |
| `xmas-unwrap` | A wrapped present tears open and the phone grows out of it. |
| `xmas-stocking` | The phone rises out of a knitted stocking; the label is embroidered on the cuff. Move captions up for that stretch (`captionYAt`, y about 0.69). |

Rules:
- Only `flat`, `stage` and the `xmas-*` frames look right without footage behind them. `tilt`, `pip` and `duo` need a footage shot under the phone.
- **The Android body and `pair` need a recording made on an Android phone.** The build refuses an iPhone recording there: it would show iOS inside an Android phone.
- The recording itself is never changed; only the phone's surroundings are.
- Screen recordings often show addresses, names and notifications: mask them, or use the stretches without them.

## 8. Shot moves and entrances

- `zoom`, `focus` on any shot (see the workflow spec).
- `enter` on a shot: `zoom` (punches in from big and blurred), `whip` (slides in sideways with motion blur), `whipup` (slides up), `spin` (turns in from a tilt). Only the first 8 frames.
- `look.punch: [{word | at, dur, amount}]`: a quick zoom bump of the whole picture on a word (amount 0.06-0.12). Put it on the turn or the joke, not on a timer.
- `split` with `slide: false` for a split screen that's there from the cut.

---

## 9. End cue (`look.cta`)

`{word | at, dur, variant, text, color, y, capY}`. It runs from its word to the end and draws the eye to the link under the ad.

| Variant | What it looks like | Position |
|---|---|---|
| `pill` (default) | One pill in the colour, the text, then a bobbing down-arrow in a circle. | Centred at y 0.79. Captions move to `capY` (use about 0.68). |
| `arrow` | A dark label, then a big block arrow pointing down, bobbing. | Stacked: bottom edge at about y 0.835. Captions move to `capY` (default 0.6). |
| `chevrons` | A coloured label, then three chevrons pulsing downward. | Stacked, as arrow. |
| `ring` | A dark label, then an expanding ring around a solid dot. | Stacked, as arrow. |

Rules:
- **Short words**: LINK BELOW, TAP BELOW, SHOP NOW, SEE IT UP CLOSE, FIND YOURS. Never prices, percentages, sale names, "free", scarcity or urgency unless the brief allows it; banned words are refused here too.
- **Pill text colour:** the pill writes dark text only on colours starting `#f` (except saturated reds and pinks). Any other colour gets white text, so a pale colour that doesn't start with `#f` ends up white on pale. Use a dark colour, or a `#f…` colour.
- Wide fonts overflow with long labels: about 12 characters.
- **A stacked cue lands on a chin** when the person is seated low or the product sits low: use the pill there, with the last caption moved above the head (`capY` about 0.3-0.36).
- With a stacked cue, set its `y` to about 0.815 and put the fine print at 0.826.
- When the voice never says the brand name, the end cue can ("ACME · LINK BELOW").

---

## 10. Other layers

| Setting | What it does |
|---|---|
| `look.disclaimer` `{text, word | at, y}` | Fine print from that word to the end: the brief's disclaimer, "Results vary.", "Not included.", coverage terms. Top edge at y 0.822 (0.826 under a stacked cue). Starts on the claim's own word. Can't be read over printed packaging: start it after a box-back shot. |
| `look.features` `[{text, word | at, dur, y, color}]` | A white chip with a green check, for a feature on screen. Chips all sit at y 0.2 unless each gets its own `y`: stack them 0.065 apart (0.2, 0.265, 0.33). About 21 letters fit on one line. |
| `look.progress` `{word | at, dur, color, marks: [{text, word | at}]}` | A story bar along the top of the 4:5 area with chapter marks. Give it a `dur` that ends before the call to action, or it runs across the end card and faces. Nothing else at the top while it shows. |
| `look.headline` `{text, word | at, dur, y, style}` | A big opening line; `style: "board"` makes departures-board letters that flip in. |
| `look.stamps` `[{text, word | at, dur, x, y, color}]` | A small place name in a dashed postcard box at the top left. |
| `look.timer` `{word | at, dur, seconds, hold, x, y, style}` | A stopwatch for a timed claim: `pill`, `ring`, `bar` or `steps` (a checklist that ticks off). It shows the real elapsed time even over a sped-up setup, and turns green only when the setup has really finished. |
| `look.rec` | A camcorder REC dot and timecode over the opening (`true`, or until a word). |
| `stickers` (plan) | A transparent PNG from `assets/stickers/` (or your own drawing with `file`). At most one per video, upper part of the 4:5 box. |
| `mask` with `label` (shot) | A label-maker strip over something the brand can't show (another brand's logo, a printed price): reads as a deliberate graphic. |

Don't use (they exist but were turned down): `look.window` (the footage in a framed 4:5 window), `freezeAt` (a freeze frame with a white flash), `look.speakers` (speaker name tags and caption colour by speaker), the `circle` accent, and `ribbon` edge to edge.

---

## 11. One video's mix

Every video gets one mix, written into the plan's `look`:
- 1 font;
- 1 grade;
- 1 caption style, with one caption colour from the product;
- 2-4 titles: one hero title for the hook, on screen from 0.1 s; one or two label titles for facts and names; at most one more for the payoff;
- 0-2 accents;
- 1 end cue with short words;
- fine print when the brand or a claim needs it;
- at most one sticker, and not in every video;
- at most one structural device (a progress bar, numbered tags, a before/after grade split): see [intent-editing.md](intent-editing.md).

**Rotation rule: neighbouring videos never share a font, title style or frame.** A batch of five uses five different fonts, grades and caption styles. Brands run duplicate checkers, and a batch where every video opens the same way looks like a template.

An example batch for a dress brand:

| Video | Font | Grade | Captions | Titles | Accents | End cue |
|---|---|---|---|---|---|---|
| 1 Pocket comedy | lilita | bright | wordbox, coral | slam hook, tape fact, sticker fact | punch zoom on the joke | pill SHOP THE DRESS |
| 2 Look closer | fraunces | film | karaoke, yellow | typewriter hook, reveal, highlight | none | arrow SEE IT UP CLOSE |
| 3 Not a dress person | anton | warm | boxed on near-black | slam twist, tape fact | confetti on the twirl; fine print | chevrons 30-DAY RETURNS |
| 4 One dress, three places | grotesk | teal | sentence, white | echo hook, marker label | progress bar HOME/ROAD/PATIO; lower third | ring FIND YOURS |
| 5 Four tests | bebas | punch | pop | tape hook, ink PASSED, counter 4/4 | progress bar of the four tests | pill TAKE THE TEST |

**Restraint wins.** Given clean, story and bold versions of the same cut, creators pick clean. When unsure, leave it out.

**A brand's own text guide replaces the mix** for that brand (its font, its subtitle box, no other text if it says so).

---

## 12. Layout lessons (each one cost a revision)

Placement:
- **Never cover** a face, the product's label in its opening shot, the brand's packaging, or an object someone is holding up to the camera.
- **Faces decide where titles go.** Look at the stills for each title's time:
  - over the shirt or body (y 0.55-0.7) when the face is high;
  - over a wall, sky or curtain to the side (x 0.17-0.3 or 0.66-0.72) when the person is centred;
  - over the product or a close-up when there's no face (never over its label in its first shot);
  - in selfie takes, y 0.22-0.28 usually clears the face.
- **A title above y 0.5 ends with its B-roll shot.** A talking-head take can swing back to the face mid-piece, and a title fading out over a forehead still shows.
- **Titles and captions never touch.**
- A lower third or title still up when the end cue starts must sit above the cue's caption position.
- **Nothing may read as cut off** at the frame edge: no edge-to-edge bands; keep `x` so half the title's width fits.
- **Don't repeat the caption** in a title at the same moment. Show a fact the voice doesn't say instead ("IT TWIRLS" over the caption "it twirls" became "FULL CIRCLE SKIRT").
- A title must end by the next cut unless the shot continues.
- A sticker near the bottom collides with the end cue's captions.

What reads over what:
- **Over busy texture** (a mesh, a frosted Christmas tree, a striped shirt, wood): solid styles only: highlight, tape, bubble, slam, counter. Thin strikes, white slams, marker, ink stamps and outlined stickers can't be read there.
- **Over white** (walls, app screens, white products): no white slam, no `fill` captions, no `minimal` captions, no white highlight bars. Use a dark or saturated colour.
- **Over skin or grey stripes:** no outlined stickers.
- **Highlight titles have dark letters**, so they need a light bar.
- **Coloured captions vanish on a backdrop of the same colour** (green fill captions on a green stage): change one.

Timing:
- **Hook title on screen from 0.1 s** (or the first spoken word), never later than 0.5 s.
- **A two-part title turns on its turning word**, never before (`strike` with `turn`).
- **Typed styles need time** (tape and typewriter, about 1.1 frames a letter).
- **A counter needs about 0.8 s** to finish rolling.
- **Anchor on the right occurrence.** A word said earlier fires early ("One" fires on "I found the one"; "This" fires on an earlier "this dress"). Use `after` or `nth`, then check where every overlay lands in the built `edit.json`.
- Every piece needs about a second on screen before its shot ends, or it reads as a flicker.

---

## 13. New looks: preview first

New title styles, accents, frames or effects go into a **labelled preview reel** over real footage (each piece named at the top of the frame while it plays). You approve the reel, and only then does the piece join the kit and the name list. Rejected pieces are written down as banned, the way the circle accent was.

```bash
node scripts/kit-showcase.mjs
node scripts/kit-motion-showcase.mjs
node scripts/kit-holiday-showcase.mjs
```

These write the preview edits for the main kit, the motion pieces and the holiday pieces.

For a new seasonal pack, the recipe that worked for the holiday frames: a background that says the season at a glance; a container for the phone or product that is itself a seasonal object; one arrival move that settles in 0.3-1 s, then a gentle idle motion; seeded particles where they fit; a 1-3 word label; two colours as settings; everything inside 4:5, with a free slot for a stopwatch or label.
