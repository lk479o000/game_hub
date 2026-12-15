import { PropsWithChildren, useEffect } from 'react';
import { AdService } from './ads/AdService';
import { attachDebugBridge } from './debug/bridge';
import './app.scss';

function App({ children }: PropsWithChildren) {
  useEffect(() => {
    attachDebugBridge();
    AdService.preload();
  }, []);

  return children;
}

export default App;
