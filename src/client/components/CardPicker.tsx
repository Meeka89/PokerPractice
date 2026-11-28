import { useState } from 'react';
import { RANKS, SUITS, SUIT_NAME, cardLabel } from '../../engine/cards.ts';
import type { MaybeCard } from '../../engine/types.ts';

export function CardFace({ card, hidden = false, small = false }: { card: MaybeCard | undefined; hidden?: boolean; small?: boolean }) {
  const cls = `card ${small ? 'card-small' : ''}`;
  if (hidden) return <span className={`${cls} card-back`} title="Hidden">▒</span>;
  if (card === undefined) return <span className={`${cls} card-empty`} title="Not entered">·</span>;
  if (card === null) return <span className={`${cls} card-unknown`} title="Unknown card">??</span>;
  return (
    <span className={`${cls} suit-${card[1]}`} title={`${card[0]} of ${SUIT_NAME[card[1]]}`}>
      {cardLabel(card)}
    </span>
  );
}

interface SlotProps {
  value: MaybeCard | undefined;
  used: Set<string>;
  onChange: (card: MaybeCard | undefined) => void;
  label: string;
  allowClear?: boolean;
}

/** A clickable card slot that opens a 13×4 picker. Cards in use elsewhere are disabled. */
export function CardSlot({ value, used, onChange, label, allowClear = true }: SlotProps) {
  const [open, setOpen] = useState(false);
  const pick = (c: MaybeCard | undefined) => {
    onChange(c);
    setOpen(false);
  };
  return (
    <span className="card-slot">
      <button type="button" className="card-slot-btn" aria-label={`${label}: ${value === undefined ? 'not entered' : value ?? 'unknown'}`} onClick={() => setOpen(true)}>
        <CardFace card={value} small />
      </button>
      {open && (
        <>
          <div className="backdrop" onClick={() => setOpen(false)} />
          <div className="picker" role="dialog" aria-label={`Pick ${label}`}>
            <div className="picker-title">{label}</div>
            <div className="picker-grid">
              {SUITS.map((s) =>
                RANKS.map((r) => {
                  const c = `${r}${s}`;
                  const disabled = used.has(c) && c !== value;
                  return (
                    <button key={c} type="button" disabled={disabled} className={`pick suit-${s} ${c === value ? 'selected' : ''}`} onClick={() => pick(c)} title={disabled ? 'Already used' : c}>
                      {cardLabel(c)}
                    </button>
                  );
                }),
              )}
            </div>
            <div className="picker-actions">
              <button type="button" onClick={() => pick(null)}>Unknown card</button>
              {allowClear && <button type="button" onClick={() => pick(undefined)}>Clear</button>}
              <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </div>
        </>
      )}
    </span>
  );
}
