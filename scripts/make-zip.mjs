// Crée dist/1v1maths-netlify.zip : le projet complet (front + Functions + config),
// prêt pour Netlify (dépôt Git, CLI `netlify deploy`, ou glisser-déposer du dossier public/).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';

const out = 'dist/1v1maths-netlify.zip';
mkdirSync('dist', { recursive: true });
if (existsSync(out)) rmSync(out);
const files = ['netlify.toml', 'package.json', 'package-lock.json', 'README.md', 'public', 'netlify', 'tests', 'scripts'].filter(existsSync);
execFileSync('zip', ['-r', '-q', '-X', out, ...files, '-x', '*.DS_Store', '-x', 'node_modules/*'], { stdio: 'inherit' });
console.log('Zip créé :', out);
