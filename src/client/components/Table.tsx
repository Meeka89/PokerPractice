import { useRef } from 'react';
import { formatBB } from '../../engine/money.ts';
import { seatAfter } from '../../engine/positions.ts';
import type { Pot, TableState } from '../../engine/replay.ts';
import type { GameSettings, MaybeCard } from '../../engine/types.ts';
import { AnimationSpeedControl, TableCard, tablePlaces, useAnimationRate, useTableMotion } from './TableMotion.tsx';

interface Props {
  state: TableState;
  settings: GameSettings;
  buttonSeat: number;
  deadButton?: boolean;
  heroSeat: number;
  board: MaybeCard[];
  boardVisible: number;
  holeCards: Record<string, [MaybeCard, MaybeCard]>;
  revealOpponents: boolean;
  pots: Pot[];
  potTotal: number;
  motion?: { id: string; step: number };
  awards?: Record<number, number> | null;
  /** Converts the hand's seat to the seat shown at the table, such as a tournament table's physical seat. */
  seatNumber?: (seat: number) => number;
}

/** Dark felt table. The hero sits at the bottom; positions are always labeled. */
export function Table({ state, settings, buttonSeat, deadButton, heroSeat, board, boardVisible, holeCards, revealOpponents, pots, potTotal,
  motion, awards = null, seatNumber = (seat) => seat }: Props) {
  const size = state.seats.length;
  const bb = settings.blinds.bb;
  const money = (u: number) => formatBB(u, bb);
  const root = useRef<HTMLDivElement>(null);
  const places = tablePlaces(size, heroSeat);
  const anchor = places[buttonSeat].dealer;
  const next = places[seatAfter(buttonSeat, 1, size)].dealer;
  const dealer = deadButton ? { x: (anchor.x + next.x) / 2, y: (anchor.y + next.y) / 2 } : anchor;
  const rate = useAnimationRate();
  useTableMotion(root, motion ? { ...motion, state, button: buttonSeat, places, awards } : undefined);
  return (
    <div className="felt-wrap">
      {motion && <div className="felt-controls"><AnimationSpeedControl /></div>}
      <div className="felt" ref={root}>
        {motion && <span className="table-deck" aria-hidden="true" />}
        <span className="dealer table-dealer" title={deadButton ? 'Dead button' : 'Dealer button'}
          aria-label={deadButton ? 'Dead button at a vacant seat' : `Dealer button at seat ${seatNumber(buttonSeat)}`}
          style={{ left: `${dealer.x}%`, top: `${dealer.y}%`, transitionDuration: motion && rate ? `${220 / rate}ms` : '0ms' }}>D</span>
        <div className="felt-center">
          <div className="board" aria-label="Board">
            {[0, 1, 2, 3, 4].map((i) =>
              i < boardVisible ? <TableCard key={i} slot={`board-${i}`} card={board[i]} /> : <span key={i} className="card card-slot-empty" />,
            )}
          </div>
          <div className="pot">
            <span className="chip-stack" aria-hidden="true" /> Pot {money(potTotal)}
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
          const { player, bet } = places[s.seat];
          const isHero = s.seat === heroSeat;
          const cards = holeCards[String(s.seat)];
          const showCards = isHero || revealOpponents;
          const toAct = state.toAct === s.seat;
          const won = awards?.[s.seat] ?? 0;
          return (
            <div key={s.seat}>
              <div
                className={`seat ${isHero ? 'hero' : ''} ${s.folded ? 'folded' : ''} ${toAct ? 'to-act' : ''} ${won > 0 ? 'seat-winner' : ''}`}
                data-table-seat={s.seat}
                style={{ left: `${player.x}%`, top: `${player.y}%` }}
              >
                <div className="seat-head">
                  <span className="pos-badge">{s.position}</span>
                  <span className="seat-name">{isHero ? 'Hero' : s.name || `Seat ${s.seat}`}</span>
                </div>
                <div className="seat-cards">
                  {s.folded ? (
                    <span className="tag">Folded</span>
                  ) : (
                    <>
                      <TableCard slot={`${s.seat}-0`} small card={cards?.[0] ?? null} hidden={!showCards} />
                      <TableCard slot={`${s.seat}-1`} small card={cards?.[1] ?? null} hidden={!showCards} />
                    </>
                  )}
                </div>
                <div className="seat-stack">
                  {s.stack === null ? <span title="Stack not recorded">Stack unknown</span>
                    : <><span className="chip-stack" aria-hidden="true" /> {money(s.stack + won)}</>}
                </div>
                <div className="seat-status">
                  {won > 0 ? <span className="tag tag-won" title="Pot awarded">+{money(won)}</span> : <>
                    {s.allIn && !awards && <span className="tag tag-allin">All-in</span>}
                    {toAct && <span className="tag tag-act">To act</span>}
                  </>}
                </div>
              </div>
              {s.street > 0 && !awards && (
                <div className="chips" style={{ left: `${bet.x}%`, top: `${bet.y}%` }} title="Committed this street">
                  <span className="chip-stack" aria-hidden="true" /> {money(s.street)}
                </div>
              )}
            </div>
          );
        })}
        {motion && <div className="table-motion-layer" aria-hidden="true" />}
      </div>
    </div>
  );
}
