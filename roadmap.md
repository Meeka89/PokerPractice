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

## Hand generation decisions (for Milestones 2–3)

- **Spots:** generated hands start from a spot. A spot is an ordinary hand record (setup, prior action, and a marked hero decision), so the same rules engine runs drills, simulated play, and replays. Each deal stores its random seed, so a hand can be retried with the same cards.
- **Drill dealing is fully random,** like a real table. Folding is a single keystroke and the next hand is dealt immediately.
- **Storing drill decisions:** the same rule applies to every preflop action: fold, limp, call, or raise. A full attempt record is saved only when the chosen action departs from the reference chart, meaning the chart gives that action a 0% frequency for the hand. Examples: folding a hand the chart always plays, limping where the chart never limps, calling a hand the chart only folds or 3-bets, or raising a hand the chart folds. A raise in a size the chart doesn't use for that hand is also a departure, even when the chart does raise that hand (for example, 4 BB where the chart raises to 2.5 BB). The record stores the size chosen and the chart's sizes. Actions the chart supports, including one side of a mixed strategy, are saved only as a per-spot count of hand class, action, and chart revision. That way the observed action rates, mixed-strategy frequencies, and opportunity counts in Milestone 4 include every decision, and the leak checks aren't biased.
- **Practice copies of real hands:** the board and the opponents' unknown cards are re-dealt for each run, so practice is about the decision, not one result. Cards that were known in the real hand stay fixed.
- **Simulated opponents:** opponents make decisions through one interface. It receives only what that opponent could see (its own cards, the board, and the action so far) and returns an action, which the rules engine validates. The first opponents are profiles you can inspect, built from tendencies (Milestone 3). Stronger opponents backed by a language model, through an API or running locally, can be added later behind the same interface. They are not in scope yet.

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

## Milestone 2 — Look up ranges and drill hard preflop spots ✅ Complete (verified 2026-11-28)

Create a standalone chart library with an editable 13×13 hand grid. Key a chart by game type, table configuration, hero and opponent positions, stack depth, and action faced, including raise sizes. Support opening, facing an open, and facing a 3-bet. Provide clearly labeled illustrative starter ranges, editable action frequencies, and saved revisions. Show uncovered spots explicitly.

Let the player filter logged decisions into an **observed play** grid. Selecting a cell should reveal the underlying hands, action counts, positions, and stack depths. Keep this separate from the editable **reference range** used to grade drills. A logged fold is evidence of what the player did.

Deal targeted fold/call/raise drills from a selected chart, including hands with mixed actions. After the player acts, reveal the reference frequencies, sizing, and chart revision. Support retries from saved spots.

**Done when** the player can look up button versus cutoff at 100 BB, edit a hand to mix calls and 3-bets, practice that spot, and see both supported actions in feedback. Earlier attempts retain the chart revision used when they were played.

**Verification:**
- The acceptance scenario was walked through in the browser against an isolated SQLite file.
  - Looking up Cash 6-max, BTN facing a CO 2.5 BB open at 100 BB found the "BTN vs CO open" starter chart.
  - Before any edits, folding KQo in a drill was saved as a departure against revision 1 (the chart calls KQo 100%).
  - In the chart editor, KQo was changed to call 50% and 3-bet to 8 BB 50%, and saved as revision 2 with a note.
  - Drilling KQo showed "Supported (mixed strategy)" for both the call and the 3-bet. The feedback listed both actions at 50%, with the sizing and "revision 2".
  - A 3-bet to 10 BB was graded as a sizing departure.
  - After a reload, the drill history still showed the first fold as revision 1 ("now rev 2", chart said call 100%). Retrying it dealt the same K♦Q♣ and explained the revision change.
- **Fully random dealing:** folds the chart supports dealt the next hand immediately and were stored only as counts. A fold of 66, which the chart calls, was saved for review.
- **Unsaved-changes guard:** leaving the chart editor with unsaved changes asked for confirmation, and canceling kept the edit.
- **Observed play:** two logged hands appeared in the observed-play grid. Selecting a cell showed each hand, its action, position, situation, and depth.
- **Replay regression:** a saved hand replay reloaded and stepped through correctly.
- **Follow-up Edge check:** an observed AJo hand opened a targeted drill, and both the call and the 8 BB 3-bet were counted. The big-blind tournament drill rejected a raise to 25 BB and accepted the 24 BB shove after the ante. With a delayed save, advancing and retrying waited for the result, and retrying a departure kept its link to the original attempt.
- **Drill progress follow-up:** the Drills page shows chart agreement and decision counts across all saved drills and by spot and chart revision. Action and sizing departures have separate counts, with filters and links to retry saved hands. The Edge check confirmed a 60% overall rate from five decisions across two revisions and retried a filtered sizing departure.
- **Departure archive and drill selection:** the Edge check confirmed that archiving and restoring a departure preserves chart agreement and per-chart totals across revisions and reloads. Random drill opened different active charts with different random draws. The SQLite tests cover the archive upgrade, persistence, and backup restore.
- **Random departure review:** the Edge check retried unreviewed departures, kept an incorrect retry's original departure pending, archived it after a supported answer, and returned to Drills when the queue was clear.
- **Automated tests:** 59 tests pass. The type check and production build pass. The suite covers
  - range notation, chart validation, and every starter chart;
  - mixed, action, and sizing grading, and chart matching within ±10% depth;
  - classifying logged decisions;
  - reproducible seeded deals, and building every starter spot through the rules engine;
  - upgrading a Milestone 1 database (hands kept, starter charts seeded once);
  - stale-save conflicts and departure-only attempt storage that keeps its revision;
  - invalid chart spots, illegal drill actions, and observed decisions with invalid hero cards;
  - correcting the tournament shove in a new revision while retaining earlier grades, and restoring chart revisions, attempts, and counts from a live SQLite backup.

**Known limits:**
- Starter charts are hand-written illustrative ranges, not solver output. They cover cash 6-max at 100 BB and tournament 6-max at 25 BB with a big-blind ante. Other configurations are listed as uncovered until you create charts for them.
- A chart matches a spot when positions and raise sizes are exactly equal and the effective stack is within ±10% of the chart's depth. Raise sizing in drills must also match exactly; there is no tolerance (see the hand generation decisions above).
- Observed play classifies first-in, single-raised, and 3-bet-pot decisions. Limped pots, multiway pots, and 4-bet-or-more decisions are listed as "Other" without a chart.
- Retrying a saved attempt is graded on the chart's current revision. The original attempt keeps its own revision.
- Charts don't record the small-blind size, so cash drill tables use the 0.4 BB small blind from the default cash preset.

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

Extend the Milestone 2 drill dashboard into a progress view with separate filters for real cash hands, real tournaments, drills, and simulated hands. Compare observed action rates with applicable references by position, effective depth, and action faced. Display opportunity counts, chart coverage, and sample dates. Make potential overfolding actionable by linking a trend to its decisions and a retry drill. Manually selected hands describe the sample the player entered. Broader claims about the player’s overall game require representative history. Track mixed-strategy frequencies across attempts.

**Done when** the player can open a possible overfolding trend, inspect every contributing decision, see why it was flagged, and practice comparable spots. Winning and losing the same recorded runout-independent decision yields the same strategic assessment.

## Milestone 5 — Add payout-aware hyper practice

Offer short-stack shove/fold and call-off spots with editable stacks, blinds, and antes. Add money-bubble and final-table scenarios. For supported all-in comparisons, calculate chip EV and independent chip model (ICM) payout equity from remaining stacks, payouts, and explicit range/equity assumptions. Show fold, win, lose, and tie outcomes as applicable. Label the supported scope of each calculation.

**Done when** the player can keep cards, ranges, and stacks fixed, change payouts, and see how the payout-EV comparison changes while chip EV stays fixed. Missing payout or remaining-stack data leaves ICM review pending.

## Interface and release checks

Use a dark felt table for play, a high-contrast chart grid with a persistent action legend, and plain-language review text beside the replay. Pair colors with labels or patterns. Keep facing action, position, effective depth, pot, and amount to call visible while deciding. Support keyboard actions and deliberate confirmation of entered bet sizes.

Before relying on the tracker for ongoing use, verify local backup/export and restore of hands, settings, chart revisions, and attempts. Walk through a cash hand, a partial hyper hand, a mixed-frequency drill, and a simulated full hand in the desktop browser. Confirm that reopening the app preserves each result.
