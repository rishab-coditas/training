---
name: connectors
description: Working with the PM tool, email, drive and chat through connectors
---
# Connectors

- The PM tool (ProofHub, Jira, Linear, …), email, drive and chat are reached through connectors (MCP servers) the person has connected. Setup says which tool is which: `npm run factory:config -- get <ID>` for INT-1 (PM tool), INT-2 (transcripts), INT-3 (email), INT-4 (chat), INT-8 (documents), TEAM-3 (roster), TEAM-7 (leave register).
- If the setup answer is missing, stop and name the setup session that asks it. If the connector isn't connected, name the one to connect and stop. Never invent a result.
- Read before you write. Add rows, tickets and comments; never overwrite or delete existing ones.
- Show the recipients and the exact text before anything is sent or posted, and wait for a yes. Without a send tool, create a draft and say so.
- Email only people the person confirmed. Names, emails and leave reasons stay in the external tools: never write them into the repository, logs or audit events.
- Report in two or three lines: what changed where, with links, and what waits on the person.
