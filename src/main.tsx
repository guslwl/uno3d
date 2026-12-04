import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { useGameStore } from './state/store';
import './ui/styles.css';

if (import.meta.env.DEV) {
  (window as unknown as { __unoStore?: typeof useGameStore }).__unoStore = useGameStore;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
