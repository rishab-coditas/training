# Open assumptions

The planning session left these questions unanswered. Each one is a **setting** (see `server/src/modules/settings`), so the business can change it later without a code change. The defaults below are what the specs and tests assume.

| # | Question | Default used | Setting key | Affects |
|---|---|---|---|---|
| A1 | Pass rate per round? | Lvl1 40%, Lvl2 50%, Managerial 70% | `passRates` | allocation (expected stay, returns, booking cap) |
| A2 | Time inside if the candidate leaves after each round (rounds plus waiting)? | Lvl1 1.75 h, Lvl2 3.5 h, Managerial 5.25 h, HR 6.5 h | `timeInsideIfLeavingAfterHours` | allocation |
| A3 | Are all 4 rounds on the same day? | Yes. Each round row carries its own date, so split days still import correctly. | — | ta-import, interviews |
| A4 | Office hours (first arrival to last exit)? | 09:00–19:00 | `officeHours` | allocation booking cap, ta-import validation (warning only) |
| A5 | Is 60 candidates a day a target or just today's volume? | Treated as today's volume. The booking cap **warns**, it doesn't block. | `bookingCapMode` = `WARN` | allocation, ta-portal |
| A6 | Cards kept for other visitors (planning split) | 6 (so 24 for candidates) | `otherVisitorBuffer` | booking cap |
| A7 | Minimum free cards always left for other visitors at live time | 3 | `minOtherVisitorCards` | allocation |
| A8 | How far ahead to hold cards for candidates | 60 min | `holdBackWindowMinutes` | allocation |
| A9 | Candidate show-up rate | 0.85 | `showUpRate` | allocation |
| A10 | Late by how long before a hold is released (no-show) | 30 min. Replaces the "t − 15 min" from the first draft, so that hold and release use the same number. | `noShowReleaseMinutes` | allocation, interviews, jobs |
| A11 | After a REJECT, card expected back within | 15 min | `rejectReturnMinutes` | allocation, interviews |
| A12 | Maximum stay before an overdue alert | Candidate 420 min, vendor 30 min, other 60 min | `maxStayMinutes` | cards, jobs |
| A13 | Personal-data retention | 90 days (confirm with HR or legal) | `retentionDays` | jobs, audit |
| A14 | Timezone | Asia/Kolkata | `timezone` | ta-import, allocation |
| A15 | TA sheet source | Excel/CSV upload and a watched folder. Google Sheets pull is optional and off by default (needs outbound internet). | `googleSheets.enabled` | ta-import, jobs |
| A16 | TA sheet columns (one row **per round**) | `candidate_id, full_name, phone, email, interview_date, round, start_time, end_time, panel` | — | ta-import |

**Arithmetic these defaults produce.** The expected stay is ≈ 2.975 h. With 24 candidate cards, the cap is 8 new candidates an hour, so 60 a day needs arrivals spread over about 7.5 h. A peak of 20 an hour cannot fit in 30 cards.
