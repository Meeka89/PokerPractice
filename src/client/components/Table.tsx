import { formatBB } from '../../engine/money.ts';
import type { Pot, TableState } from '../../engine/replay.ts';
import type { GameSettings, MaybeCard } from '../../engine/types.ts';
import { CardFace } from './CardPicker.tsx';

interface Props {
  state: TableState;
  settings: GameSettings;
  buttonSeat: number;
  heroSeat: number;
  board: MaybeCard[];
  boardVisible: number;
  holeCards: Record<string, [MaybeCard, MaybeCard]>;
  revealOpponents: boolean;
  pots: Pot[];
  potTotal: number;
}

/** Dark felt table. The hero sits at the bottom; positions are always labeled. */
export function Table({ state, settings, buttonSeat, heroSeat, board, boardVisible, holeCards, revealOpponents, pots, potTotal }: Props) {
  const size = state.seats.length;
  const bb = settings.blinds.bb;
  const money = (u: number) => formatBB(u, bb);
  return (
    <div className="felt-wrap">
      <div className="felt">
        <div className="felt-center">
          <div className="board" aria-label="Board">
            {[0, 1, 2, 3, 4].map((i) =>
              i < boardVisible ? <CardFace key={i} card={i < board.length ? board[i] : undefined} /> : <span key={i} className="card card-slot-empty" />,
            )}
          </div>
          <div className="pot">
            Pot {money(potTotal)}
          </div>
          {pots.length > 1 && (
            <div className="side-pots">
              {pots.map((p, i) => (
                <span key={i}>
                  {i === 0 ? 'Main' : `Side ${i}`}: {money(p.amount)}
                </span>
              ))}
            </div>
          )}
        </div>
        {state.seats.map((s) => {
          const offset = (s.seat - heroSeat + size) % size;
          const angle = Math.PI / 2 + (offset / size) * Math.PI * 2;
          const x = 50 + 44 * Math.cos(angle);
          const y = 50 + 40 * Math.sin(angle);
          const bx = 50 + 26 * Math.cos(angle);
          const by = 50 + 22 * Math.sin(angle);
          const isHero = s.seat === heroSeat;
          const cards = holeCards[String(s.seat)];
          const showCards = isHero || revealOpponents;
          const toAct = state.toAct === s.seat;
          return (
            <div key={s.seat}>
              <div
                className={`seat ${isHero ? 'hero' : ''} ${s.folded ? 'folded' : ''} ${toAct ? 'to-act' : ''}`}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <div className="seat-head">
                  <span className="pos-badge">{s.position}</span>
                  {s.seat === buttonSeat && <span className="dealer" title="Dealer button">D</span>}
                  <span className="seat-name">{isHero ? 'Hero' : s.name || `Seat ${s.seat}`}</span>
                </div>
                <div className="seat-cards">
                  {s.folded ? (
                    <span className="tag">Folded</span>
                  ) : (
                    <>
                      <CardFace small card={cards?.[0] ?? null} hidden={!showCards} />
                      <CardFace small card={cards?.[1] ?? null} hidden={!showCards} />
                    </>
                  )}
                </div>
                <div className="seat-stack">
                  {s.stack === null ? <span title="Stack not recorded">Stack unknown</span> : money(s.stack)}
                </div>
                {s.allIn && <span className="tag tag-allin">All-in</span>}
                {toAct && <span className="tag tag-act">To act</span>}
              </div>
              {s.street > 0 && (
                <div className="chips" style={{ left: `${bx}%`, top: `${by}%` }} title="Committed this street">
                  {money(s.street)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
