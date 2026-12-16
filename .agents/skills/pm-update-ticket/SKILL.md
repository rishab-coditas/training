---
name: pm-update-ticket
description: Bring a change's PM-tool ticket up to date with the repository - stage, progress, blockers and links. Use after a change advances or a task is ticked, or when someone asks to update a ticket.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Update a ticket

1. `npm run factory:status -- F-<n>`. The ticket link is **PM-tool ticket** in `ticket.md`; if there is none, offer to find or create the ticket and record its link there.
2. Map the change's state to the tool's stage with the PROC-6 answer.
3. Draft the update: the stage move, and one comment with tasks done of total, gates passed, open blockers and links to the pull request or commits.
4. Show it; apply on a yes. Leave estimates, assignees and priority alone unless asked.
