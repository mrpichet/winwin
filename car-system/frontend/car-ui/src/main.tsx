import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './app/App';
import { SessionProvider } from './app/session';
import { ToastProvider } from './app/toast';
import './styles/tokens.css';
import './styles/app.css';
import './styles/flow-step6.css';
import './styles/flow-steps.css';

/**
 * จุดเริ่มต้นของ SPA: ประกอบ Router, Session และ Toast.
 */
function bootstrap(): void {
  // Step 1: หา root element
  const root = document.getElementById('root');
  if (!root) {
    throw new Error('ไม่พบ #root');
  }
  // Step 2: render
  createRoot(root).render(
    <StrictMode>
      <BrowserRouter>
        <ToastProvider>
          <SessionProvider>
            <App />
          </SessionProvider>
        </ToastProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}

bootstrap();
