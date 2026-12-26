// Bundles the overlay into ui/dist, which Tauri embeds in the app.
import { build } from 'esbuild';
import { copyFileSync, cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = p => fileURLToPath(new URL(p, import.meta.url));
await build({ entryPoints: [at('src/app.js')], bundle: true, minify: true, format: 'iife', outfile: at('dist/app.js') });
copyFileSync(at('src/page.html'), at('dist/index.html'));
if (existsSync(at('voices'))) cpSync(at('voices'), at('dist/voices'), { recursive: true });
