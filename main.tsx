import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './sponsor_welcome_bigger_name_line';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);