import { PropsWithChildren, useEffect } from 'react';
import { usePlayerStore } from './store/playerStore';
import './app.scss';

function App({ children }: PropsWithChildren) {
  const load = usePlayerStore((s) => s.load);

  useEffect(() => {
    load();
  }, [load]);

  return children;
}

export default App;
