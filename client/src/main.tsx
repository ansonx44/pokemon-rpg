import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/themes.css';
import { isMobileStandaloneMode } from './utils/mobile-runtime';

const rootEl = document.getElementById('root')!;

function dismissBootSplash() {
  const splash = document.getElementById('app-boot-splash');
  if (!splash) return;
  splash.classList.add('is-hidden');
  window.setTimeout(() => {
    splash.remove();
  }, 420);
}

function renderApp() {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
  requestAnimationFrame(() => dismissBootSplash());
}

if (isMobileStandaloneMode()) {
  const msgEl = document.getElementById('boot-splash-msg');
  if (msgEl) msgEl.textContent = '离线移动版 · 正在初始化内置游戏引擎……';
  import('../../mobile/bootstrap')
    .then(mod =>
      mod.bootstrapMobileStandalone(msg => {
        if (msgEl) msgEl.textContent = msg;
      }),
    )
    .then(() => renderApp())
    .catch(err => {
      if (msgEl) {
        msgEl.style.color = '#f87171';
        msgEl.textContent = `启动失败：${err?.message || String(err)}`;
      }
      console.error('[MobileBoot]', err);
    });
} else {
  renderApp();
}
