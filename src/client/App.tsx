import { useEffect, useState } from 'react';
import { HandEditor } from './HandEditor.tsx';
import { Library, PresetsPage } from './Library.tsx';
import { ReplayView } from './ReplayView.tsx';
import { ChartsPage } from './ChartsPage.tsx';
import { ChartEditor } from './ChartEditor.tsx';
import { DrillPage } from './DrillPage.tsx';
import { DrillHistory } from './DrillHistory.tsx';
import { ObservedPage } from './ObservedPage.tsx';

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
  let page;
  if (route[0] === 'new') page = <HandEditor key={`new-${route[1]}`} presetId={route[1]} />;
  else if (route[0] === 'hand' && route[2] === 'edit') page = <HandEditor key={`edit-${route[1]}`} handId={route[1]} />;
  else if (route[0] === 'hand' && route[1]) page = <ReplayView key={route[1]} handId={route[1]} />;
  else if (route[0] === 'presets') page = <PresetsPage />;
  else if (route[0] === 'charts' && route[1]) page = <ChartEditor key={`chart-${route[1]}-${location.hash}`} chartId={route[1]} />;
  else if (route[0] === 'charts') page = <ChartsPage />;
  else if (route[0] === 'drill' && route[1]) page = <DrillPage key={location.hash} chartId={route[1]} />;
  else if (route[0] === 'drills') page = <DrillHistory />;
  else if (route[0] === 'observed') page = <ObservedPage />;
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
          <a href="#/presets">Presets</a>
        </nav>
      </header>
      <main>{page}</main>
    </>
  );
}
