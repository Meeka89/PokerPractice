# No-Limit Hold’em practice trainer

Build a desktop browser app for one player who practices on a PC and sometimes connects to it via remote desktop. A five-minute session should let the player drill a difficult preflop decision, play a hand from that same spot, or review a hand from a real game. Keep the hand library, chart revisions, and practice history on the PC.

## Game presets

There are two game types, **Cash** and **Tournament**. Every hand is recorded in big blinds. The stakes or tournament played are a label on the hand, not a separate preset.

| Setting | Cash | Tournament |
| --- | --- | --- |
| Starting preset | 6-max, 100 BB stacks, blinds 0.4/1 BB | 6-max, 25 BB stacks, blinds 0.5/1 BB, 1 BB big-blind ante |
| What was played | Stakes label: $0.01/$0.02, $0.02/$0.05, $0.05/$0.10, $0.10/$0.25, $0.25/$0.50, or other. The stakes set the small blind in BB. | Buy-in label ($1, $2, $3, or other), format (hyper/other), optional tournament name |
| Spot controls | Table size, position, stacks, prior action, raise sizing, optional rake | Same controls plus small blind and ante in BB, blind level, players remaining, payout structure, and tournament stage |
| Review units | Big blinds. Dollars can be derived from the stakes where useful. | Big blinds for chip EV, payout units for ICM |

Start with a six-handed preset and editable table size. Store each seat’s actual stack so the same hand can have different effective stacks against different opponents. Allow settings to be saved as presets.

## Technical decisions

- **Storage:** a local Node server stores everything in one SQLite file (`data/pokerpractice.sqlite`), with numbered schema migrations and a revision history for each hand. The browser connects at `http://localhost:5317`, which also works over remote desktop. [README.md](README.md) covers launch, backup, and restore.
- **Stack:** React + TypeScript + Vite for the client. A single TypeScript rules engine in `src/engine/` is shared by the client and server.
- **Amounts:** every hand is normalized to big blinds and stored as exact integers in hundredths of a big blind (2.5 BB = 250). Amounts are entered and shown in BB. Cash stakes and tournament buy-ins are kept with each hand. Hands saved in the earlier cents/chips format are converted automatically when loaded, and any rounding is noted on the hand.
- **Antes:** both big-blind antes and per-player antes are supported, and hyper presets default to the big-blind ante. With a big-blind ante, a short big blind posts the blind before the ante. Per-player antes are posted before the blinds.
- **Partial hands:** a hand can stop at a marked hero **decision point**. Recording the hero's action there is optional, and play after the last recorded action is explicitly not recorded.

## Milestone 1 — Log a real hand and replay it ✅ Complete (verified 2026-11-28)

Build the local data store, game settings, and a guided manual hand-entry screen. Capture game type, stakes or buy-in, positions, blinds and antes, starting stacks, known cards, and street-by-street actions and amounts. Accept a partial hand that ends at the decision the player remembers. Mark unknown details explicitly. Validate turn order, cards, and chip commitments as the hand is entered.

**Done when** the player can enter a $0.02/$0.05 cash hand and a $2 hyper hand, close the browser, reopen either hand, and step through the action with the correct pot, stacks, and amount to call. Editing a mistaken raise size recalculates the replay and flags any later action that has become impossible.

**Verification:**
- The acceptance scenario was walked through in the browser. A $0.02/$0.05 hand: HJ opens, BTN 3-bets, HJ calls, then a flop check-raise at a marked decision point (pot $2.57, $0.80 to call). A $2 hyper hand: BTN shoves 420 into the BB ante, with the BB decision marked (pot 470, 400 to call, effective 420).
- The server was restarted and the page reloaded. Both hands were reopened and stepped through, with the correct pot, stacks, and amount to call.
- Editing the HJ open to $0.50 flagged the BTN 3-bet to $0.45 as impossible and marked every later action as blocked. Fixing the 3-bet to $1.50 re-derived the HJ call as $1.00 and the pot as $4.67.
- Unit tests cover min-raise, incomplete all-in reopening, side pots, uncalled-bet returns, heads-up order, short-stacked big-blind antes, and persistence across reopening.
- Follow-up review verified cumulative short all-ins and calls against an underposted big blind. The API tests cover rejected updates and editable invalid action sequences. The backup test reopens a snapshot taken while the source database is live and checks revisions and presets.
- A desktop Edge smoke check entered and saved $0.02/$0.05 cash and $2 hyper hands, canceled navigation from each dirty editor, and reloaded each replay. After a 2 BB open, the pots were 3.4 BB and 4.5 BB respectively, with 2 BB to call in both. The replay history revealed actions as the player stepped forward.

**Known limits:**
- Straddles, dead blinds, and missed blinds are not modeled.
- An action amount the player doesn't remember can't be entered: every recorded bet needs an exact size.
- Showdown winners and hand results are not recorded yet.
- Amounts are precise to 0.01 BB. A custom cash stake whose small blind isn't a whole 0.01 BB (for example $1/$3) is rejected.

## Milestone 2 — Look up ranges and drill hard preflop spots

Create a standalone chart library with an editable 13×13 hand grid. Key a chart by game type, table configuration, hero and opponent positions, stack depth, and action faced, including raise sizes. Support opening, facing an open, and facing a 3-bet. Provide clearly labeled illustrative starter ranges, editable action frequencies, and saved revisions. Show uncovered spots explicitly.

Let the player filter logged decisions into an **observed play** grid. Selecting a cell should reveal the underlying hands, action counts, positions, and stack depths. Keep this separate from the editable **reference range** used to grade drills. A logged fold is evidence of what the player did.

Deal targeted fold/call/raise drills from a selected chart, including hands with mixed actions. After the player acts, reveal the reference frequencies, sizing, and chart revision. Support retries from saved spots.

**Done when** the player can look up button versus cutoff at 100 BB, edit a hand to mix calls and 3-bets, practice that spot, and see both supported actions in feedback. Earlier attempts retain the chart revision used when they were played.

## Milestone 3 — Play a difficult spot through the river

Allow a fresh deal, a curated starting spot, or a practice copy of a logged decision. Run full betting rounds with legal actions, all-ins, side pots, and showdown. Keep opponents’ private cards hidden during decisions. Offer selectable simulated opponents, initially tight-passive, loose-passive, and aggressive. Give each profile inspectable assumptions such as opening range, fold-to-3-bet tendency, and continuation-bet frequency.

**Done when** the player can start the same preflop spot against two profiles, finish both hands, then replay each decision. Keep simulated continuations linked to the original decision and store them as practice hands.

## Milestone 4 — Explain decisions and surface recurring leaks

Review real and simulated hands using only information available at each decision. Each review should identify the action, alternatives considered, comparison method, assumptions, and any missing inputs.

| Evidence | Feedback the trainer can give |
| --- | --- |
| Verifiable calculation | Show pot odds or a demonstrably lower-EV action under fully specified inputs, with the arithmetic and units. |
| Matching reference chart | Show position, depth, sizing, and recommended frequencies. Identify departures from that chart. |
| Opponent model | Explain how an alternative performs under the selected range or tendency and whether the conclusion changes under another plausible profile. |
| Incomplete evidence | Identify which missing stack, sizing, range, or payout prevents a verdict. Leave the decision available for later review. |

Build a progress view with separate filters for real cash hands, real tournaments, drills, and simulated hands. Compare observed action rates with applicable references by position, effective depth, and action faced. Display opportunity counts, chart coverage, and sample dates. Make potential overfolding actionable by linking a trend to its decisions and a retry drill. Manually selected hands describe the sample the player entered. Broader claims about the player’s overall game require representative history. Track mixed-strategy frequencies across attempts.

**Done when** the player can open a possible overfolding trend, inspect every contributing decision, see why it was flagged, and practice comparable spots. Winning and losing the same recorded runout-independent decision yields the same strategic assessment.

## Milestone 5 — Add payout-aware hyper practice

Offer short-stack shove/fold and call-off spots with editable stacks, blinds, and antes. Add money-bubble and final-table scenarios. For supported all-in comparisons, calculate chip EV and independent chip model (ICM) payout equity from remaining stacks, payouts, and explicit range/equity assumptions. Show fold, win, lose, and tie outcomes as applicable. Label the supported scope of each calculation.

**Done when** the player can keep cards, ranges, and stacks fixed, change payouts, and see how the payout-EV comparison changes while chip EV stays fixed. Missing payout or remaining-stack data leaves ICM review pending.

## Interface and release checks

Use a dark felt table for play, a high-contrast chart grid with a persistent action legend, and plain-language review text beside the replay. Pair colors with labels or patterns. Keep facing action, position, effective depth, pot, and amount to call visible while deciding. Support keyboard actions and deliberate confirmation of entered bet sizes.

Before relying on the tracker for ongoing use, verify local backup/export and restore of hands, settings, chart revisions, and attempts. Walk through a cash hand, a partial hyper hand, a mixed-frequency drill, and a simulated full hand in the desktop browser. Confirm that reopening the app preserves each result.
