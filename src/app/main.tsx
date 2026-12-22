import { render } from 'preact';
import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/400-italic.css';
import '@fontsource/alegreya/500.css';
import '@fontsource/alegreya/700.css';
import '@fontsource/alegreya-sc/500.css';
import './style.css';
import { App } from './app.tsx';

render(<App />, document.getElementById('app') as HTMLElement);
