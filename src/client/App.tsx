import { useEffect, useState } from 'react';
import { HandEditor } from './HandEditor.tsx';
import { Library, PresetsPage } from './Library.tsx';
import { ReplayView } from './ReplayView.tsx';

export function navigate(path: string, replace = false) {
  const url = `#${path}`;
  if (replace) {
    history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = path;
}

function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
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
  else page = <Library />;
  return (
    <>
      <header className="app-header">
        <a href="#/" className="brand">♠ Poker Practice</a>
        <nav>
          <a href="#/">Hands</a>
          <a href="#/presets">Presets</a>
        </nav>
      </header>
      <main>{page}</main>
    </>
  );
}
