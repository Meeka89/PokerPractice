# Project instructions

Read [roadmap.md](roadmap.md) before implementing a milestone. It defines the player’s goals, default game settings, and acceptance scenarios. Keep the roadmap current when scope or milestone status changes. Mark a milestone complete only after verifying its acceptance scenario.

## Implementation conventions

The current client uses React and Vite. Both the client and the local Node server use the rules in `src/engine/`. SQLite stores hands, revisions, and presets. Format 2 uses integer hundredths of a big blind. Consult [README.md](README.md) for the runtime, launch, and backup procedures.

- Target a desktop browser and local persistence on one PC. Preserve saved hands, chart revisions, and practice attempts across upgrades. Document the launch and backup procedures when the implementation exists.
- Use one rules engine for hand entry, replay, and simulated play. Derive legal actions, street transitions, committed chips, pot sizes, and stacks from the same action history. Represent chip and currency amounts exactly and convert to big blinds for display.
- Preserve the origin of every hand and attempt. A practice continuation of a real hand gets its own record linked to its starting decision. Keep unknown cards and unrecorded actions explicit.
- Store reference ranges with their context, provenance, and revision. Keep observed player actions in separate records. Grade against the reference and opponent assumptions that applied to that attempt.
- Explain every strategic verdict with its evidence and units. Reserve claims of a mathematical mistake for comparisons supported by the available inputs. Hide future cards, later actions, and unknown opponent holdings when evaluating an earlier decision.
- Keep chip EV and payout EV explicit in calculations, interfaces, and tests. Use the selected tournament’s payouts and remaining stacks for ICM.

## Verification

Run `npm test`, `npm run typecheck`, and `npm run build`. For browser acceptance checks, use an isolated SQLite file via `POKER_DATA_FILE` or an in-memory Store. Verify dirty-editor navigation and step through a saved hand after reloading the page.

Exercise each changed workflow through its normal user entry point. For rules changes, verify the affected betting and payout edge cases with reproducible hands. For review changes, include a mixed strategy, missing information, and a decision with an unfavorable runout. For persistence changes, reopen saved data and check existing records. Report which checks ran and any remaining validation limits.
