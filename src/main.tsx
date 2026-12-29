import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installPromptwInterceptors} from './lib/promptwLogger';

installPromptwInterceptors();

createRoot(document.getElementById('root')!).render(<App />);
