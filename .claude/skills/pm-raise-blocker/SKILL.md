---
name: pm-raise-blocker
description: Raise a blocker so it reaches whoever can clear it - logged on the change, flagged on the PM ticket and sent to the owner. Use when work can't go on because of another person, team, decision, access or dependency.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Raise a blocker

1. Pin it down: what is blocked (change, task), on what or whom, since when, what would clear it, and the impact if it stays.
2. `npm run factory:blocker -- F-<n> "<blocked on what>" --task <task>`. Name a team, role or ticket in this text, never a person: it goes into the committed audit log. Note the `B<n>` it prints.
3. PM tool: comment on the ticket and mark it blocked the way the tool does (stage, flag or label); link the blocking ticket if there is one.
4. Tell whoever can clear it (the person's name belongs here and in the PM-tool comment only), by chat (INT-4) or email (INT-3): what, the impact, and the ask. Show the message first.
5. When it clears: `npm run factory:blocker -- F-<n> --resolve B<n>`, unmark the ticket, and tell the people you notified.
