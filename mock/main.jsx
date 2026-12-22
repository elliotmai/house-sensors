// Mock entry: the real App with synthetic data (see api.mock.js).
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import '../src/index.css';
import App from '../src/App';
import { C, muiComponents } from '../src/config/theme.js';

const theme = createTheme({
  palette: { primary: { main: C.accent }, background: { default: C.page } },
  components: muiComponents,
  typography: { fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>,
);
