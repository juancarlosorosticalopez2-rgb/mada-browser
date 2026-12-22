// Genera assets/mada-icon.png a partir del logotipo SVG.
// Uso: npm run icon
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'assets/mada-mark.svg'), 'utf8');
const scaled = svg.replace('<svg ', '<svg width="340" height="340" ');

const html = `<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 50% 38%,#111a26,#080b10 72%)">${scaled}</body></html>`;

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    backgroundColor: '#080b10',
    webPreferences: { offscreen: true },
  });
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const image = await window.webContents.capturePage();
  fs.writeFileSync(path.join(root, 'assets/mada-icon.png'), image.toPNG());
  console.log('assets/mada-icon.png generado');
  app.quit();
});
