import { useState } from 'react';

const cBet = { title: 'The Mechanics of C-Bet Sizing', url: 'https://blog.gtowizard.com/the-mechanics-of-c-bet-sizing/' };
const multiway = { title: '10 Tips for Multiway Pots', url: 'https://blog.gtowizard.com/10-tips-multiway-pots-in-poker/' };
const checkRaise = { title: 'The Check-Raise', url: 'https://upswingpoker.com/podcast/ep1-check-raise/' };
const threeBetPot = { title: 'C-Betting IP in 3-Bet Pots', url: 'https://blog.gtowizard.com/c-betting-ip-in-3-bet-pots/' };
const barrel = { title: 'Turn Barreling in 3-Bet Pots', url: 'https://blog.gtowizard.com/turn-barreling-in-3-bet-pots/' };
const probe = { title: 'The Turn Probe Bet', url: 'https://blog.gtowizard.com/the-turn-probe-bet/' };
const station = { title: 'Exploiting the Calling Station', url: 'https://blog.gtowizard.com/exploiting-profiles-episode-i-the-calling-station/' };

interface PostflopRow {
  spot: string;
  board: string;
  action: string;
  hands: string;
  source?: { title: string; url: string };
}

const FLOP: PostflopRow[] = [
  {
    spot: 'BTN vs BB · Single-raised, BB checks, dry paired board', board: 'Q♥ Q♣ 6♦',
    action: 'Use a small bet around 33% pot with part of your range.',
    hands: 'Bet Qx, overpairs and some backdoors. Mix in checks with medium showdown value and hands that rarely improve.', source: cBet,
  },
  {
    spot: 'BTN vs BB · Single-raised, BB checks, connected high board', board: 'K♥ J♥ 7♦',
    action: 'Check more often. Start around 75% pot when betting a strong or polarized range.',
    hands: 'Bet sets, strong top pairs that can get called by worse, and selected high-equity draws such as Q♥T♥. Check vulnerable medium pairs and weak air.', source: cBet,
  },
  {
    spot: 'BTN vs BB · Single-raised, BB checks, low connected board', board: '8♠ 7♠ 6♦',
    action: 'Check back often. Bet selectively when worse hands can call or a draw can improve to a strong hand.',
    hands: 'BB can have straights and two pair. Check many one-pair hands and missed broadways. As stacks get deeper, keep enough strong hands in your check-back range.', source: checkRaise,
  },
  {
    spot: 'BTN vs BB · Single-raised, BB checks, monotone board', board: 'Q♦ J♦ T♦',
    action: 'Check often. A small bet around 25–33% pot can be enough on this texture.',
    hands: 'Bet some strong flushes and hands with a high diamond. Check many pairs and weak hands without a diamond. Respect large raises from passive players.', source: cBet,
  },
  {
    spot: 'BB vs BTN · Facing a small c-bet', board: 'A♦ K♦ 7♣',
    action: 'Call with useful equity and raise selectively. The opener has many of the strongest hands.',
    hands: 'Keep many Ax hands in the call range. Consider raising 77 for value and a strong draw such as Q♦J♦ as a semi-bluff if you called preflop with it. Release weak pairs and air as the bet gets larger.', source: checkRaise,
  },
  {
    spot: 'BTN vs CO · 3-bet pot, CO checks, low dry board', board: '8♠ 3♦ 2♣',
    action: 'Consider 25–33% pot. Compare the remaining effective stack with the pot before committing.',
    hands: 'Bet some overpairs for value and mix checks with medium pairs and ace-high. The 3-bettor can have more overpairs, and the caller still has sets.', source: threeBetPot,
  },
  {
    spot: 'BTN vs both blinds · Single-raised, both opponents check', board: 'J♠ 8♠ 6♦',
    action: 'Check much of your range. Bet for value or with draws that retain equity when called.',
    hands: 'Sets and some strong draws are candidates. Check many weak top pairs, middle pairs and hands without a useful draw. A caller can still have a player behind.', source: multiway,
  },
];

const TURN: PostflopRow[] = [
  {
    spot: 'BTN vs UTG · 3-bet pot, flop c-bet called, blank turn', board: '5♠ 5♥ 2♣ · 9♦',
    action: 'Barrel selectively, often with a medium or large bet as stacks allow.',
    hands: 'Bet strong overpairs when worse pairs can keep calling. Mix in draws and hands with relevant blockers. Check some medium-strength hands and give up many airballs.', source: barrel,
  },
  {
    spot: 'BTN vs BB · Single-raised, flop c-bet called, draw completes', board: 'Q♥ T♦ 5♦ · 7♦',
    action: 'Reassess the caller’s range before betting again.',
    hands: 'Bet strong flushes for value. Check back many one-pair hands without a diamond. Consider a high-diamond semi-bluff when it can improve and the opponent folds enough.', source: cBet,
  },
  {
    spot: 'BB vs BTN · Single-raised, flop checks through', board: 'T♠ 8♥ 4♣ · 7♦',
    action: 'Consider a turn lead when the new card improves more of the BB range.',
    hands: 'Bet some straights, two pairs and draws. Check weak hands without equity. Probe less if the same line goes three ways or the opener checks back many strong hands.', source: probe,
  },
];

const RIVER: PostflopRow[] = [
  {
    spot: 'Heads-up · Opponent often calls with weaker pairs', board: 'Q♥ J♦ 5♣ · 2♠ · 7♦',
    action: 'Consider a smaller value bet around ⅓–½ pot when worse pairs will call.',
    hands: 'Think through the pairs that pay off AQ. Strong hands can bet bigger if worse holdings still call. Check marginal hands against a range that reaches the river with many traps.', source: station,
  },
  {
    spot: 'Heads-up · Missed draw and a chance to bluff', board: 'Q♥ T♦ 5♦ · 7♣ · 2♠',
    action: 'Pick a target that can fold. Bluff less when the opponent repeatedly calls this line.',
    hands: 'Prefer hands with little showdown value that block strong calls and leave missed draws unblocked. A half-pot pure bluff needs more than 33⅓% folds to profit over giving up, before rake.', source: station,
  },
  {
    spot: 'Heads-up · Facing a river bet with a bluff catcher', board: 'Any board with a known pot and bet size',
    action: 'Break-even equity = cost to call ÷ (current pot including the bet + cost to call), before rake.',
    hands: 'If the pot starts at 12 BB and your opponent bets 6 BB, calling needs 6 ÷ 24 = 25% equity. A 12 BB bet needs 12 ÷ 36 ≈ 33%. Estimate how many bluffs and worse hands reach this line.',
  },
];

const STREET_CHARTS = { Flop: FLOP, Turn: TURN, River: RIVER };

export function PostflopCharts() {
  const [street, setStreet] = useState<keyof typeof STREET_CHARTS>('Flop');
  return (
    <div>
      <div className="toolbar">
        <h1>Postflop study charts</h1>
        <span className="spacer" />
        <a href="#/charts">Preflop charts</a>
      </div>
      <section className="panel">
        <div className="row">
          <h2>{street}</h2>
          <select aria-label="Postflop street" value={street} onChange={(e) => setStreet(e.target.value as keyof typeof STREET_CHARTS)}>
            <option>Flop</option><option>Turn</option><option>River</option>
          </select>
        </div>
        <p className="muted">Study examples for low-stakes cash and chip-EV tournament play. Use the shown positions, betting line and board texture, then adjust for effective stacks and reads. Sizes are percentages of the pot before betting. These charts are for study; practice feedback uses its own reference.</p>
        <div className="coverage-wrap">
          <table className="library postflop-study">
            <thead><tr><th scope="col">Situation</th><th scope="col">Example board</th><th scope="col">Default</th><th scope="col">Hands and adjustments</th></tr></thead>
            <tbody>
              {STREET_CHARTS[street].map((row) => (
                <tr key={row.spot}>
                  <th scope="row">{row.spot}</th>
                  <td>{row.board}</td>
                  <td>{row.action}</td>
                  <td>{row.hands}{row.source && <div className="small"><a href={row.source.url} target="_blank" rel="noreferrer">{row.source.title}</a></div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
