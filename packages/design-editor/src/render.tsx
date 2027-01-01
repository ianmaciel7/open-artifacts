import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { adoptSystemTextSize, Toaster, TooltipProvider } from '@openhandoff/ui';
import { App } from './App.tsx';
import './styles.css';

// Dev server, or a local build with VITE_AGENTATION=1: mark an element and copy it to the agent.
// Agentation is PolyForm Shield, so a normal build leaves it out.
const Agentation = import.meta.env.DEV || import.meta.env.VITE_AGENTATION
  ? lazy(() => import('agentation').then((m) => ({ default: m.Agentation })))
  : null;

adoptSystemTextSize(document);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <App />
      <Toaster />
      {Agentation && <Agentation />}
    </TooltipProvider>
  </StrictMode>,
);
