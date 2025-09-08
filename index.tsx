
import React from 'react';
import ReactDOM from 'react-dom/client';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);

(async () => {
  try {
    const mod = await import('./App');
    const App = mod.default;
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (err) {
    console.error('Failed to load App module:', err);
    rootElement.innerHTML = '<div style="padding:16px;font-family:system-ui,sans-serif;color:#334155">应用加载失败，请刷新页面或检查控制台错误。</div>';
  }
})();
