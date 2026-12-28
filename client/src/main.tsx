import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/themes.css';
import { isMobileStandaloneMode } from './utils/mobile-runtime';

const rootEl = document.getElementById('root')!;

function renderApp() {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

if (isMobileStandaloneMode()) {
  rootEl.innerHTML = `
    <div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#090e1c;color:#f1f5f9;font-family:-apple-system,'Noto Sans SC',sans-serif;padding:24px;text-align:center;">
      <svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="29" fill="#fff" stroke="#111827" stroke-width="4.5"/>
        <path d="M3 32 A29 29 0 0 1 61 32 Z" fill="#ef4444" stroke="#111827" stroke-width="4.5"/>
        <line x1="3" y1="32" x2="61" y2="32" stroke="#111827" stroke-width="4.5"/>
        <circle cx="32" cy="32" r="9.5" fill="#fff" stroke="#111827" stroke-width="4.5"/>
      </svg>
      <div style="font-size:20px;font-weight:900;letter-spacing:1px;">宝可梦RPG · 离线移动版</div>
      <div id="mobile-boot-msg" style="font-size:13px;color:#94a3b8;">正在初始化内置游戏引擎……</div>
    </div>
  `;
  const msgEl = document.getElementById('mobile-boot-msg');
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
