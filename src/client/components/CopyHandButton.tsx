import { useState } from 'react';
import { exportHandForReview } from '../../engine/handExport.ts';
import type { HandRecord, PracticeDecisionReview } from '../../engine/types.ts';
import { api } from '../api.ts';

export function CopyHandButton({ id, hand, reviews }: { id: string; hand?: HandRecord; reviews?: PracticeDecisionReview[] }) {
  return <CopyTextButton label="Copy hand" loadText={async () => {
    const record = hand ?? (await api.getHand(id)).hand;
    const decisions = reviews ?? (await api.getHandDecisionReviews(id).catch(() => null))?.reviews ??
      record.decisionReviews?.filter((review) => review.kind);
    return exportHandForReview({ ...record, decisionReviews: decisions });
  }} />;
}

export function CopyTextButton({ label, loadText, disabled = false }: { label: string; loadText: () => Promise<string>; disabled?: boolean }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState('');

  const copy = async () => {
    setBusy(true);
    setStatus('');
    setFallback('');
    let text = '';
    try {
      text = await loadText();
      await navigator.clipboard.writeText(text);
      setStatus('Copied');
    } catch {
      if (text) {
        setFallback(text);
        setStatus('Select and copy the hand history below.');
      } else setStatus('Could not load the hand history for copying.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="copy-hand">
      <button type="button" disabled={busy || disabled} onClick={copy}>{busy ? 'Copying…' : label}</button>
      {status && <span className="muted small" role="status">{status}</span>}
      {fallback && <textarea readOnly value={fallback} aria-label="Hand history to copy" rows={6} onFocus={(e) => e.currentTarget.select()} />}
    </span>
  );
}
