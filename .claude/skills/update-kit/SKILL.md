---
name: update-kit
description: Update the MVP Video Kit to its newest version from GitHub without touching the creator's footage, brands, edits, videos or CLAUDE.md, or undo the last update. Use when they say "update the kit", "is there a new version", "undo the update", or after /setup-check says one is out.
---

# Update the kit

1. **Look first:** `node scripts/update-kit.mjs`. It changes nothing. Tell the creator in a few plain sentences what's new,
   and which of their own changes to kit files it found. If they only asked whether there's a new version, stop there and
   ask if they want it. If a render or an edit is running, let it finish first.
2. **Update:** `node scripts/update-kit.mjs --apply`. It backs up every file it replaces in `.kit-backup/`.
3. **Their changes to kit files** (a style they had you add to the look kit, a script you adapted):
   - "merged" and "kept as they were": nothing to do.
   - "You and the kit both changed the same lines": the new version is in place and theirs is in the backup folder it names.
     Compare the two and put their change back into the new file, unless the update already does the same thing. Tell them.
4. **Only if it says the CLAUDE.md is from kit 1.0** (the kit's rules are written in it): show the creator what will change,
   then replace the sections "How we work" to "Rules learned the hard way" with the sections "The kit's rules" (the line
   `@docs/kit-rules.md` on its own) and "My own rules". Move anything they added or changed in those sections to "My own
   rules". Keep "About me" and "Brands" word for word. Copy CLAUDE.md to the backup folder before you change it.
5. **Check:** `node scripts/setup-check.mjs` (with its test render). If something is missing, the fix is usually the
   installer again (`/setup-check` says how). If the check fails because of the update and you can't fix it, undo it.
6. Tell them it's done: the old and new version, what's new for them, and that the new commands work from the next session.

**Undo:** `node scripts/update-kit.mjs --undo` puts back the files the last update replaced. Run it only when they ask, or
when step 5 fails.

If the kit is a git clone, the script says so: use `git pull` instead, and ask before anything that could lose changes.
