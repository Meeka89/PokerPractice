import { lazy, Suspense, useEffect, useState } from 'react';
import { HandEditor } from './HandEditor.tsx';
import { Library, PresetsPage } from './Library.tsx';
import { ReplayView } from './ReplayView.tsx';
import { ChartsPage, useChartBrowserState } from './ChartsPage.tsx';
import { ChartEditorPage } from './ChartEditor.tsx';
import { PostflopCharts } from './PostflopCharts.tsx';
import { DrillPage } from './DrillPage.tsx';
import { DrillHistory } from './DrillHistory.tsx';
import { ObservedPage } from './ObservedPage.tsx';
import { TrendsPage } from './TrendsPage.tsx';
import { PlayPage } from './PlayPage.tsx';
import { PracticeResultsPage } from './PracticeResultsPage.tsx';
import { OpponentsPage } from './OpponentsPage.tsx';

const IcmPracticePage = lazy(() => import('./IcmPracticePage.tsx'));
const TournamentPage = lazy(() => import('./TournamentPage.tsx'));

export function navigate(path: string, replace = false) {
  const url = `#${path}`;
  if (replace) {
    history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = path;
}

function useRoute(): string[] {
  // Query parameters (after '?') are read by the pages themselves.
  const read = () => location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      if (window.dispatchEvent(new Event('poker-route-change', { cancelable: true }))) setRoute(read());
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  const [chartBrowser, setChartBrowser] = useChartBrowserState();
  let page;
  if (route[0] === 'new') page = <HandEditor key={`new-${route[1]}`} presetId={route[1]} />;
  else if (route[0] === 'hand' && route[2] === 'edit') page = <HandEditor key={`edit-${route[1]}`} handId={route[1]} />;
  else if (route[0] === 'hand' && route[1]) page = <ReplayView key={location.hash} handId={route[1]} />;
  else if (route[0] === 'presets') page = <PresetsPage />;
  else if (route[0] === 'charts' && route[1] === 'postflop') page = <PostflopCharts />;
  else if (route[0] === 'charts' && route[1]) page = <ChartEditorPage routeKey={location.hash} chartId={route[1]} />;
  else if (route[0] === 'charts') page = <ChartsPage browser={chartBrowser} setBrowser={setChartBrowser} />;
  else if (route[0] === 'drill' && route[1]) page = <DrillPage key={location.hash} chartId={route[1]} />;
  else if (route[0] === 'drills') page = <DrillHistory />;
  else if (route[0] === 'observed') page = <ObservedPage />;
  else if (route[0] === 'trends') page = <TrendsPage />;
  else if (route[0] === 'practice-results') page = <PracticeResultsPage />;
  else if (route[0] === 'play' && route[1] === 'icm') page = <Suspense fallback={<p>Loading payout practice…</p>}><IcmPracticePage /></Suspense>;
  else if (route[0] === 'play' && route[1] === 'tournaments') page = <Suspense fallback={<p>Loading tournaments…</p>}>
    <TournamentPage key={route[2] ?? 'lobby'} id={route[2]} />
  </Suspense>;
  else if (route[0] === 'play') page = <PlayPage key={location.hash} />;
  else if (route[0] === 'opponents') page = <OpponentsPage />;
  else page = <Library />;
  return (
    <>
      <header className="app-header">
        <a href="#/" className="brand">♠ Poker Practice</a>
        <nav>
          <a href="#/">Hands</a>
          <a href="#/charts">Charts</a>
          <a href="#/drills">Drills</a>
          <a href="#/observed">Observed play</a>
          <a href="#/trends">Trends</a>
          <a href="#/play">Play</a>
          <a href="#/opponents">Opponents</a>
          <a href="#/presets">Presets</a>
        </nav>
      </header>
      <main>{page}</main>
    </>
  );
}
