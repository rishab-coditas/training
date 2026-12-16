---
name: pm-meeting-to-tickets
description: Turn a meeting transcript or notes into PM-tool tickets - action items, decisions and blockers with owners - after the PM confirms. Use when someone shares a transcript or meeting notes and wants tickets from it.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Meeting to tickets

1. Source: the transcript connector (INT-2), or a pasted or uploaded transcript.
2. Extract action items (what, owner as said, due date if said), decisions, blockers and open questions. If the owner is unclear, write "owner: unclear"; never guess.
3. Check open tickets for duplicates by title and keywords.
4. Show the proposed tickets: title, description with the decision behind it, type, owner, due date, labels. The PM edits and confirms.
5. Create the confirmed ones and link related tickets. A feature request becomes a ticket for the product role; its change folder comes later through `start-change`.
6. Report the tickets created, with links, and anything left out and why.
