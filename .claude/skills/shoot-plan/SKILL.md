---
name: shoot-plan
description: Write shoot cards for the shots a batch needs but the footage doesn't have (lines marked "missing"), or for a fresh shoot - each shot with the line it serves, framing, light, length and the spoken slate to start the clip with - as a PDF the creator takes to the shoot.
---

# Shoot plan

1. Gather what's missing: the `"missing"` lines of the batch file (script-check lists them), plus anything thin in the
   catalog report. Group them into cards by place (kitchen, car, outdoors...) so one setup films several shots.
2. For each shot: what happens on screen, start and end (so the action is complete and nothing re-enters), framing for
   9:16 with the important part inside the centred 4:5 area, light (daylight by a window beats overhead light), how
   long (8-12 s each, hold 2 s still before and after), and the line it will play under.
3. Brand rules on the card: what must be shown (the brief's must-shows), what never (other brands' logos, prices,
   a demo done wrong, kids if the creator said so).
4. Slates: each clip starts with the creator saying "card <N>, shot <N>", so `/catalog-footage` can match it.
5. Write `brands/<brand>/shoot-cards-<batch>.md` with a short intro, one table per card, then
   `python3 scripts/doc-pdf.py` on it. Send the PDF. Talking-head scripts in the same batch get their teleprompter text
   from `script-check.py --doc`.
