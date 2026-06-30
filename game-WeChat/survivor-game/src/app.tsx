import { PropsWithChildren, useEffect } from 'react';
import { usePlayerStore } from './store/playerStore';
import './app.scss';

function App({ children }: PropsWithChildren) {
  useEffect(() => {
    usePlayerStore.getState().loadFromStorage();
  }, []);

  return children;
}

export default App;
