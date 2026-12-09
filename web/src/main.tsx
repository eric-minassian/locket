import { ThemeProvider } from '@eric-minassian/design/theme';
import { Toaster } from '@eric-minassian/design/toast';
import { TooltipProvider } from '@eric-minassian/design/tooltip';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('No #root element');

createRoot(root).render(
  <StrictMode>
    <ThemeProvider defaultAccent="iris">
      <TooltipProvider>
        <Toaster>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </Toaster>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
