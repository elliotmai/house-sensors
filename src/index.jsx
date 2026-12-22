import React from 'react';
import './index.css';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import App from './App';
import { C, muiComponents } from './config/theme.js';

const theme = createTheme({
  palette: {
    primary: {
      main: C.accent,
    },
    background: {
      default: C.page,
    },
  },
  components: muiComponents,
  typography: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>
);

// Service Worker registration with update handling
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js')
      .then(registration => {
        console.log('SW registered:', registration);

        // Check for updates every hour
        setInterval(() => {
          // update() rejects with InvalidStateError when the worker is mid-install;
          // that is harmless, so catch it (and log) instead of leaving a rejection.
          registration.update().catch(err => console.warn('SW update check skipped:', err && err.name));
        }, 60 * 60 * 1000);

        // Listen for updates
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;

          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              // Automatically update without prompting
              newWorker.postMessage({ type: 'SKIP_WAITING' });
              // Page will reload automatically via controllerchange event
            }
          });
        });
      })
      .catch(error => {
        console.log('SW registration failed:', error);
      });

    // Reload page when new service worker takes control
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  });
}