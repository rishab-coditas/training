---
name: proc-pick-task
description: Find the next piece of work for a role and start it - ready tasks and due documents in the repository, and Ready tickets in the PM tool. Use when someone asks what to do next or for a new ticket, or an agent has finished a task.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Pick the next task

1. Repository: `npm run factory:next -- --role <role>`. Developers get ready tasks in dependency order; other roles get the documents they own that are due soonest.
2. PM tool (INT-1), if connected: Ready tickets in the current sprint for this persona, unassigned or assigned to the person, and for agents only those labelled `agent-ok`. Skip tickets already linked to a change listed in step 1.
3. Show the top three with a reason each: priority, what it unblocks, when it is due. The person picks; an agent takes the first.
4. Start it. A task: `npm run factory:next -- --start <task>`. A PM ticket: assign it and move it to the in-progress stage, after a yes. A ticket with no change folder yet: the `start-change` skill.
5. Stop at the WIP limit the command reports; finish or release a task first.
