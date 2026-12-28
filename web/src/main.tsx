import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root mount element "#root" was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <main>
      <h1>Tara Yantra</h1>
      <p>Workspace bootstrap ready.</p>
    </main>
  </StrictMode>
);
