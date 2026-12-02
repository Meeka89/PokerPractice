import { useEffect, useState } from 'react';
import type { TournamentReview } from '../../engine/tournamentReview.ts';
import { api } from '../api.ts';
import { CopyTextButton } from './CopyHandButton.tsx';

export function TournamentReviewPanel({ id }: { id: string }) {
  const [report, setReport] = useState<TournamentReview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.getTournamentReview(id).then((data) => { if (active) setReport(data); })
      .catch((problem: Error) => { if (active) setError(problem.message); });
    return () => { active = false; };
  }, [id]);

  return <section className="panel">
    <h2>Tournament review</h2>
    {error && <p role="alert" className="field-error">Could not load the review. {error}</p>}
    {!report && !error && <p role="status">Loading the saved decisions…</p>}
    {report && <>
      <div className="row wrap">
        <CopyTextButton label={`Copy winning hands (${report.won})`} disabled={report.won === 0}
          loadText={async () => (await api.getTournamentHandExport(id, 'won')).text} />
        <CopyTextButton label={`Copy losing hands (${report.lost})`} disabled={report.lost === 0}
          loadText={async () => (await api.getTournamentHandExport(id, 'lost')).text} />
      </div>
      {report.missing > 0 && <p className="muted">{report.missing} saved replays are unavailable.</p>}
      <h3>Decisions to revisit</h3>
      {!report.preflop.length && !report.postflop.length && <p className="muted">The recorded evidence flagged no decisions.</p>}
      {report.preflop.length > 0 && <ReviewList title="Preflop chart departures" entries={report.preflop} />}
      {report.postflop.length > 0 && <ReviewList title="Postflop calls with negative modeled chip EV" entries={report.postflop} />}
    </>}
  </section>;
}

function ReviewList({ title, entries }: { title: string; entries: TournamentReview['preflop'] | TournamentReview['postflop'] }) {
  return <details className="observed-report" open>
    <summary>{title} ({entries.length})</summary>
    <ol className="tournament-review-list">
      {entries.map(({ handId, handNumber, review }) => <li key={`${handId}-${review.actionIndex}`}>
        <strong><a href={`#/hand/${encodeURIComponent(handId)}?action=${review.actionIndex}`}>Hand {handNumber} · {review.street} {review.chosen}</a></strong>
        <div className="small">{review.frequency === 0 ? '0% in the reference chart' : review.facts?.find(({ label }) => label === 'Modeled call EV vs fold')?.value} · {review.reference}</div>
        <p className="small muted">{review.explanation}</p>
      </li>)}
    </ol>
  </details>;
}
