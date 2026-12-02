# Poker Practice features

The first release lets you record a real No-Limit Texas Hold’em hand, mark a difficult decision, and return to the exact pot, stacks, and price you faced. This inventory covers the app in commit `a32ca66`.

## Set up a game

| Game | Available settings |
| --- | --- |
| Cash | Start six-handed at 100 BB. Choose stakes from $0.01/$0.02 through $0.25/$0.50 or enter custom stakes whose small blind can be represented to 0.01 BB. The small blind adjusts to the selected stakes. |
| Tournament | Start six-handed at 25 BB with a big-blind ante. Choose a $1, $2, $3, or custom buy-in. Record the tournament name, hyper or other format, blind level, and players remaining. Set the small blind and choose a big-blind ante, individual antes, or no ante. |

Choose 2–10 seats, move the button, select your seat, name opponents, and enter each starting stack or mark it unknown. Save a named settings preset, use it to start another hand, or delete a custom preset.

## Record and correct a hand

- Add a label, played date, and notes. Use the card picker for hole cards and board cards, including unknown cards. The editor checks for duplicates.
- Record folds, checks, calls, bets, and raises in turn. Use keyboard shortcuts or buttons, fold around to your seat preflop, and choose legal sizing shortcuts such as a minimum raise, a fraction of the pot, or all-in. Confirm the size before recording a bet or raise.
- Mark the point where you faced a decision. Save there or continue through later streets. A partial hand preserves what you remember and identifies where the recording stops.
- Undo the last action, change a previous action, or remove the sequence from a chosen action onward. Changing a raise recalculates later calls, stacks, and pots. The editor flags the first impossible action and the later actions that depend on it.
- Cancel navigation to keep unsaved edits. The local API validates the structure of saved records and accepts incomplete hands for later editing.

## Replay and inspect a decision

- Step through the hand on a felt table using buttons or arrow keys. Jump to the beginning, the end, or the marked decision.
- See the acting position, bet faced, amount to call, pot, effective stack when known, and chips behind. Board cards and action history appear as you advance. Recorded opponent cards can be revealed manually and appear at showdown. Hand notes appear at the last step.
- The rules engine handles heads-up action order, blind and ante posting, minimum raises, stack-capped calls, all-ins, side-pot eligibility, uncalled-chip returns, uncontested pots, and all-in board runouts.
- Short all-ins can cumulatively reopen raising for a player facing a full raise since their last action. When a short big blind is all-in and only one opponent can act, the replay shows the actual chips still owed.

## Keep a local hand library

- Browse hands by played date with stakes or tournament details, hero position and cards, action count, decision marker, and status. Open a hand to replay or edit it.
- **Copy hand** on the library row or replay puts a review prompt and the recorded hand history on your clipboard, including stacks, action sizes, the board, known cards, results, and notes.
- Hands, settings presets, and save revisions persist in SQLite on the PC. Each save adds a revision. Deleting a hand hides it from the library and preserves its saved history.
- Amounts use integer hundredths of a big blind. Older records stored in cents or chips are converted when loaded, with a note on hands that required rounding.
- Launch from the Windows `start.cmd` file or with `npm start`. The app serves a desktop browser on localhost. The port and database location are configurable. A backup command takes a consistent SQLite snapshot while the app is running. [Launch, backup, and restore instructions](README.md)

## Reference charts

- **Look up a spot** by game type, table size, situation (opening, facing an open, or facing a 3-bet), hero and opponent positions, effective stack, and raise sizes. The lookup opens the matching chart or explains why the spot is uncovered.
- **Coverage table:** a matrix for each configuration that shows which position pairs have charts and lets you create one for any uncovered spot.
- **Starter charts:** illustrative ranges for cash 6-max at 100 BB and tournament 6-max at 25 BB with a big-blind ante. Every one is labeled as an approximation, not solver output. Editing a starter chart changes its source label to your own edit.
- **The 13×13 editor:** shows each hand's action mix as a colored bar plus letters (F, C/L, R, A), with a legend that stays visible.
  - Select or paint hands, set any whole-percent mix, or select hands from range text such as `TT+, AQs+, A5s-A4s`.
  - Add or remove raise sizes, including all-in.
  - Every save is a revision with a note. Older revisions can be viewed or restored, and a stale save is refused.

## Observed play

- See VPIP, PFR, 3-bet, fold-to-3-bet, and flop c-bet for real hands, fresh practice deals, or targeted practice. Filter by game, position, effective depth, and date. Open any rate to inspect the counted and missed opportunities in replay.
- See how often you folded in the big blind against button opens, compared with the current chart's fold mix for your cards. Open the comparison to inspect the decisions, coverage gaps, and a drill for hands you folded.
- Filter the preflop hand grid by action faced and opponent. Each cell lists the recorded decisions with replay, chart, and drill links. Decisions without recorded hero cards appear below the grid.

## Preflop drills

- **Dealing:** fully random by default. You can instead deal only the chart's mixed-strategy hands or the hands you selected in the editor.
- **The table:** the spot is built by the rules engine, so pot, amount to call, and effective stack are always shown.
- **Actions:** fold, call or limp, the chart's raise sizes, or a custom size, with keyboard shortcuts.
- **Feedback:** after you act, you see every action's frequency for that hand, the sizing, the chart revision, and its source. Both sides of a mixed strategy are supported.
- **What gets saved:**
  - A departure is saved as a full attempt with that revision's frequencies: an action the chart gives 0%, or a raise at a size the chart doesn't use.
  - Supported actions only add to per-spot counts, and a fold the chart supports deals the next hand immediately.
- **History and retries:** the drill history lists departures with the revision they were graded on, and lets you retry the same cards.
- **Drill progress:** see the share of decisions supported by the reference chart, the number of decisions, and separate action and sizing departure counts. Review progress overall or by spot and chart revision, then filter the saved departures and retry a hand.
- **Review archive:** mark a departure reviewed to move it out of the review list. The archive keeps the original grade and supports restoring the entry to review. Archived departures still count toward progress.
- **Start a drill:** compare hands played and departures for each chart across all its revisions. Use **Start random drill** to pick a playable chart at random.
- **Random departure drill:** practice a random unreviewed departure with its original cards and the current chart. A supported retry archives the departure you retried. Use **Next random departure** to keep working through the queue.

## Play against simulated opponents

- **Three ways to start:** a fresh deal (game, table size, your position, stacks), a chart spot, or **Practice from here** on any replay step where you act. A practice copy of a logged decision keeps everything before it as recorded, including your cards and the board so far, and deals the rest again.
- **Random Cash and Random Tournament:** each deal picks 2–6 players, your position, and a stack for every seat. Cash stacks run from 40 to 150 BB and tournament stacks from 5 to 35 BB. Use a random mix of opponent profiles or choose one type for every seat. Deal another random table from the result screen.
- **Opponent types:** choose all Regular, all Unknown, or all Rookie, or (for logged hands) the types recorded for each seat. Mark each opponent seat's type in the hand editor; it defaults to Unknown.
- **Heads-up preflop:** at two-player tables, the opponent uses the matching mixed cash ranges near 100 BB, tournament push/fold ranges at 5–10 BB, or tournament limp, min-raise and shove lines at 15, 20 and 25 BB. Play offers a toggle to use the selected profile for every decision. Replays name the chart revision when its action appears.
- **7-max tournament preflop:** browse or drill 5, 10, 15, 20, 25, 35, 50 and 100 BB at every position, including LJ. Seven-handed custom play uses matching charts for opponent actions and their revisions appear in replay.
- **Playing:**
  - Opponents act automatically and their cards stay hidden until showdown.
  - You act with buttons or keys (F, X, C, R/B), and enter raise and bet sizes in BB with a confirm step.
  - Pot, amount to call, and effective stack are always shown.
  - After you act, see your action’s reference frequency and alternatives. A matching preflop chart supplies its exact frequencies and sizes. Other decisions use the Regular practice model’s tendencies. Saved practice hands retain the feedback street by street.
- **When the hand ends:** you see who won each pot, every shown hand, and your net result in BB. The hand is saved as a practice hand linked to where it started. You can play the same spot again against another type with one click.
- **Opponents page:** view and edit each type's assumptions, including opening ranges by position (with a grid preview), 3-bet and call ranges, fold to 3-bet, 4-bet, c-bet, bet size, and bet, continue, and raise rates by hand strength. Every save is a revision, and each practice hand records the revision it was played against.

## Trends

- **The Trends page:** compares how often you fold, check, call and raise preflop with how often the reference chart would, for the exact hands you held. Real cash hands, real tournament hands, simulated hands and drills are separate samples.
- **Flagged trends:** a spot is flagged only with enough decisions and a gap too large to be chance, such as "Possible overfolding: Cash 6-max, 100 BB · BB facing an open". Each flag explains why in plain numbers and lists every contributing decision, linked to its replay step.
- **Each flag also shows:**
  - a per-hand table of your actions against the chart's mix;
  - a link to drill exactly the hands behind the gap.
- **Coverage and dates:** each sample shows the date range and lists the decisions that could not be compared, with the reason (no recorded cards, or no matching chart).

## Showdowns and results

- Replays award every pot at showdown (side pots and split pots included), name the winning hands, and show each seat's net result.
- When a live hand or the board was not recorded, the winner is left unknown and the replay says why.
- The library shows practice hands with the opponent types faced and your result.

Real-hand leak analysis, historical drill trends, and ICM review are planned in later milestones. [Project roadmap](roadmap.md)
