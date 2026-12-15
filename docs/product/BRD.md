# Business requirements

## Problem
Reception has **30 visitor cards**. Without a card a visitor can't get past the biometric gate. Two kinds of people arrive:

- **Interview candidates**, whom Talent Acquisition (TA) has scheduled in a Google Sheet or Excel file.
- **Other visitors**: couriers, water supply, inventory and so on.

A candidate sits up to **4 rounds** (Lvl1, Lvl2 and Managerial take 1 h each, HR takes 30 min), so they can hold a card for 6–7 h.

## Requirements

- **BR-1** Tell interview candidates apart from other visitors.
- **BR-2** Confirm a candidate is the person TA scheduled.
- **BR-3** Hand out cards by priority, so a candidate due soon never finds the pool empty.
- **BR-4** Tell TA how many interviews the card pool can support per hour.

## Success measures
Not agreed yet. To set with the business before the pilot, for example: candidates who waited for a card, cards unreturned at close, TA bookings over the cap. The tunable numbers behind the rules are in [`OPEN-ASSUMPTIONS.md`](OPEN-ASSUMPTIONS.md).
