// Local DevTools driver. Node 22+ supplies fetch and WebSocket; no extra dependencies.
import { writeFile } from 'node:fs/promises';
const [port, url, widthText, heightText, screenshot] = process.argv.slice(2);
const width = Number(widthText), height = Number(heightText);
const noScript = new URL(url).searchParams.has('no-js');
const version = await (await fetch(`http://127.0.0.1:${Number(port)}/json/version`)).json();
const socket = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let next = 0;
const pending = new Map();
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  const task = pending.get(message.id);
  if (!task) return;
  pending.delete(message.id);
  if (message.error) task.reject(new Error(message.error.message));
  else task.resolve(message.result);
});
function send(method, params = {}, sessionId) {
  const id = ++next;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params) => send(method, params, sessionId);
  await command('Page.enable');
  if (noScript) await command('Emulation.setScriptExecutionDisabled', { value: true });
  await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 761 });
  if (new URL(url).searchParams.has('reduce')) {
    await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  }
  await command('Page.navigate', { url });
  let state;
  for (let attempt = 0; attempt < 300; attempt++) {
    state = await command('Runtime.evaluate', {
      expression: noScript
        ? `JSON.stringify({ status: document.readyState === 'complete' && !document.documentElement.dataset.status && document.querySelector('#balance-visual')?.textContent.includes('$') && !document.querySelector('#login-form') ? 'passed' : null, width: innerWidth })`
        : `JSON.stringify({ status: document.documentElement.dataset.status, width: innerWidth, failure: document.querySelector('#browser-failure')?.textContent })`,
      returnByValue: true,
    });
    state = JSON.parse(state.result.value || '{}');
    if (state.status) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const expected = screenshot ? 'preview' : 'passed';
  if (state.status !== expected || state.width !== width) {
    throw new Error(`Browser verification failed: ${JSON.stringify(state)}; expected ${expected} at ${width}px.`);
  }
  if (screenshot) {
    await command('Runtime.evaluate', {
      expression: `Promise.all([...document.querySelectorAll('#gift-screen img')].map(image => image.decode()))`,
      awaitPromise: true,
    });
    const { cssContentSize } = await command('Page.getLayoutMetrics');
    const image = await command('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: Math.ceil(cssContentSize.height), scale: 1 },
    });
    await writeFile(screenshot, Buffer.from(image.data, 'base64'));
  }
  console.log(`Verified actual browser viewport: ${state.width}px.`);
  await send('Target.closeTarget', { targetId });
} finally {
  socket.close();
}
