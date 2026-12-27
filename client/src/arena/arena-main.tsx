import React from 'react';
import ReactDOM from 'react-dom/client';
import '../styles/themes.css';
import { ArenaApp } from './ArenaApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ArenaApp />
  </React.StrictMode>,
);
