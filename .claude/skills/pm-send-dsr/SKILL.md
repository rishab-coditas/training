---
name: pm-send-dsr
description: Send a person's daily status report - drafted from repository records, confirmed by the person, emailed to their audience. Use when someone asks to send their DSR or stand-up update.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Send a DSR

1. Setup: PROC-9 (times, audience per role), INT-3 (email), TEAM-3 (roster). If one is missing, name its session and stop.
2. `npm run factory:dsr` (or `-- --author "<git name>"`). Add work recorded in the PM tool (stage changes, time entries) if it is connected.
3. Show the draft. The person edits and confirms it. Never add work they didn't do; an empty section stays "none".
4. Recipients: the audience for the person's role (PROC-9), with addresses from the roster (TEAM-3), never from git. Show them.
5. Send with the subject `DSR: <name>, <date>`, or create a draft when there is no send tool.
6. Any blocker in it that isn't raised yet goes through `pm-raise-blocker`.
