import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { initPlatformBridge } from './platform/bridge';
import App from './App';

initPlatformBridge();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
