---
name: pm-leave
description: Record leave and send the out-of-office notice - log it in the team's leave register, email the people who need to know, and hand back started tasks. Use when someone says they will be away, or asks to add leave, PTO, a sick day, WFH or a half day.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Record leave

1. Get the start, end, type, and half or full day; resolve "tomorrow" or "next Monday" against today. Ask one question only if a date or the type is unclear.
2. Setup: TEAM-7 (where the register and recipient list live), TEAM-5 or INT-6 (leave source). If missing, name session 2 and stop.
3. Register: read the header and last rows first. Match its columns, date format and wording; check no entry already covers these dates; append at the first empty row; read it back.
4. Recipients come from the register's recipient list (or the HR tool). Propose them and wait for a yes; save changes back there, never in git.
5. Email `OOO: <name>, <dates>`: dates away, return date, backup contact. Never the reason unless told to. Show it; send or draft.
6. For each started task the person hands back: `npm run factory:next -- --release <task>`. Tell the PM that capacity changed.
