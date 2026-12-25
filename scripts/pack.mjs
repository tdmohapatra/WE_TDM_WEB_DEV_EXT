import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const zipBase = String(manifest.version_name || `tdm-web-dev-ext-${manifest.version}`).replace(/[^A-Za-z0-9._-]+/g, '_');
const distDir = path.join(root, 'dist');
const stageDir = path.join(distDir, 'stage');
const zipPath = path.join(distDir, `${zipBase}.zip`);

const INCLUDE = [
  'manifest.json',
  'popup.html', 'popup.css', 'popup.js',
  'workspace.js', 'workspace.css',
  'ws-api.js', 'ws-automation.js', 'ws-console.js', 'ws-insights.js', 'ws-tools.js',
  'chatbot.html', 'chatbot-widget.js',
  'devtools.html', 'devtools.js',
  'background.js', 'content.js', 'injected.js',
  'tdm-lib.js', 'ai-operator.js',
  'styles.css', 'STAR_AGENT.svg', 'anime_icon.ico',
  'icons',
];

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

for (const item of INCLUDE) {
  const src = path.join(root, item);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(stageDir, item), { recursive: true });
}

if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
if (process.platform === 'win32') {
  execFileSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `\$ProgressPreference='SilentlyContinue'; Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${zipPath}' -Force`,
  ], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', zipPath, '.'], { cwd: stageDir, stdio: 'inherit' });
}
fs.rmSync(stageDir, { recursive: true, force: true });
console.log('Packaged extension ->', zipPath);
