---
name: pm-collect-dsr
description: Collect the team's daily status reports and send a roll-up to each audience. Use when the PM or scrum master asks for the team's DSRs, a stand-up summary, or who hasn't reported.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Collect DSRs

1. Setup: PROC-9 (reply window, audiences), INT-3 (email), TEAM-3 (roster). If one is missing, name its session and stop.
2. Find today's `DSR:` messages in the mailbox and match each sender to the roster.
3. Per person: since, today and blockers as they wrote them. No reply means "no update"; never infer one from activity.
4. Roll-up per audience: who reported, blockers with owner and age, risks. Never rank people.
5. Offer `pm-raise-blocker` for each blocker not yet on a ticket.
6. Show the roll-up and recipients; send on a yes, or create drafts.
