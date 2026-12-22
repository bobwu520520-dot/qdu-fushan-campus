/**
 * 无依赖截图 / 页面验证脚本（Node 22 内置 WebSocket + 本机 Chrome DevTools Protocol）。
 * 用法：
 *   node scripts/shot.mjs --url "http://127.0.0.1:5173/" --out shots/axis.png --w 1600 --h 1000 --wait 3500
 *   --eval "window.__QDU__.setPreset('aerial', {duration:0})" --eval-after 1200
 *   --mobile  (390x844, DPR 2, touch, mobile UA)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) {
    const key = a.slice(2);
    const next = process.argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = 'true';
    }
  }
}

const url = args.url || 'http://127.0.0.1:5173/';
const out = args.out || 'shots/shot.png';
const width = Number(args.w || 1600);
const height = Number(args.h || 1000);
const dpr = Number(args.dpr || 1);
const mobile = args.mobile === 'true';
const wait = Number(args.wait || 3500);
const evalExpr = args.eval || '';
const evalAfter = Number(args['eval-after'] || 1500);
const eval2 = args.eval2 || '';
const eval2After = Number(args['eval2-after'] || 1200);
const port = Number(args.port || 9333);
const chromePath = args.chrome || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = join(tmpdir(), `qdu-cdp-${Date.now()}`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForJson(endpoint, timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const res = await fetch(endpoint);
      if (res.ok) return await res.json();
    } catch (e) {
      // retry
    }
    await sleep(200);
  }
  throw new Error('Chrome DevTools endpoint not ready: ' + endpoint);
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    this.ready = new Promise((resolveReady, rejectReady) => {
      this.ws.addEventListener('open', () => resolveReady());
      this.ws.addEventListener('error', (e) => rejectReady(new Error('WS error')));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method) {
        const arr = this.handlers.get(msg.method) || [];
        for (const fn of arr) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolveSend, rejectSend) => {
      this.pending.set(id, { resolve: resolveSend, reject: rejectSend });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try {
      this.ws.close();
    } catch (e) {
      // ignore
    }
  }
}

async function main() {
  mkdirSync(dirname(resolve(out)), { recursive: true });
  const gpu = args.gpu === 'true';
  const chromeArgs = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    ...(gpu ? ['--use-angle=default', '--enable-gpu-rasterization'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
    '--disable-dev-shm-usage',
    `--window-size=${width},${height}`,
    'about:blank'
  ];
  const chrome = spawn(chromePath, chromeArgs, { stdio: 'ignore' });
  const errors = [];
  const consoleMsgs = [];
  let cdp;
  try {
    const version = await waitForJson(`http://127.0.0.1:${port}/json/version`);
    const browserWs = version.webSocketDebuggerUrl;
    const browser = new CDP(browserWs);
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const target = targets.find((t) => t.id === targetId);
    browser.close();
    cdp = new CDP(target.webSocketDebuggerUrl);
    cdp.on('Runtime.exceptionThrown', (p) => {
      const d = p.exceptionDetails;
      errors.push(`[exception] ${d.text} ${d.exception && d.exception.description ? d.exception.description : ''}`);
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      const text = p.args.map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
      consoleMsgs.push(`[${p.type}] ${text}`);
      if (p.type === 'error') errors.push(`[console.error] ${text}`);
    });
    cdp.on('Log.entryAdded', (p) => {
      const e = p.entry;
      consoleMsgs.push(`[log:${e.level}] ${e.text}`);
      if (e.level === 'error') errors.push(`[log.error] ${e.text} ${e.url || ''}`);
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');
    if (mobile) {
      await cdp.send('Network.setUserAgentOverride', {
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      });
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: dpr,
        mobile: true,
        screenWidth: width,
        screenHeight: height
      });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    } else {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: dpr,
        mobile: false
      });
    }

    await cdp.send('Page.navigate', { url });
    // 等待场景初始化
    const t0 = Date.now();
    let ready = false;
    while (Date.now() - t0 < 30000) {
      const r = await cdp.send('Runtime.evaluate', {
        expression: 'Boolean(window.__QDU__ && window.__QDU__.renderer && document.getElementById("loader") && document.getElementById("loader").classList.contains("is-done"))',
        returnByValue: true
      });
      if (r.result && r.result.value) {
        ready = true;
        break;
      }
      await sleep(250);
    }
    if (!ready) errors.push('[timeout] scene not ready in 30s');
    await sleep(wait);

    if (evalExpr) {
      const r = await cdp.send('Runtime.evaluate', { expression: evalExpr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) errors.push(`[eval] ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`);
      if (r.result && r.result.value !== undefined) console.error('EVAL_RESULT', JSON.stringify(r.result.value));
      await sleep(evalAfter);
    }
    if (eval2) {
      const r = await cdp.send('Runtime.evaluate', { expression: eval2, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) errors.push(`[eval2] ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`);
      await sleep(eval2After);
    }

    const info = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const q = window.__QDU__;
        if (!q) return { ok: false };
        const info = q.renderer.info;
        const gl = q.renderer.getContext();
        return {
          ok: true,
          state: q.getState(),
          low: q.quality.low,
          quality: { targetFps: q.quality.targetFps, pixelRatioCap: q.quality.pixelRatioCap, treeFactor: q.quality.treeFactor },
          render: { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures },
          pixelRatio: q.renderer.getPixelRatio(),
          size: { w: q.renderer.domElement.width, h: q.renderer.domElement.height, cw: innerWidth, ch: innerHeight },
          fps: Math.round(q.perf.emaFps),
          camera: q.camera.position.toArray().map(v => Math.round(v * 10) / 10),
          target: q.rig.controls.target.toArray().map(v => Math.round(v * 10) / 10),
          rendererInfo: (() => { try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { return gl.getParameter(gl.RENDERER); } })(),
          glVersion: gl.getParameter(gl.VERSION),
          shadow: { enabled: q.env.sun.castShadow, map: q.env.sun.shadow.mapSize.toArray(), extent: q.env.sun.shadow.camera.right, normalBias: q.env.sun.shadow.normalBias },
          treeStats: q.nature.trees.stats,
          carCount: q.world.props.carCount,
          lights: q.scene.children.filter(o => o.isLight).map(l => l.type + ':' + l.intensity.toFixed(2))
        };
      })()`,
      returnByValue: true
    });

    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(resolve(out), Buffer.from(shot.data, 'base64'));

    console.log(
      JSON.stringify(
        {
          out,
          errors,
          warnings: consoleMsgs.filter((m) => !m.startsWith('[error]')).slice(-12),
          info: info.result && info.result.value
        },
        null,
        2
      )
    );
  } finally {
    if (cdp) cdp.close();
    try {
      chrome.kill();
    } catch (e) {
      // ignore
    }
    await sleep(300);
    if (existsSync(userDir)) {
      try {
        rmSync(userDir, { recursive: true, force: true });
      } catch (e) {
        // ignore
      }
    }
  }
}

main().catch((err) => {
  console.error('SHOT_FAILED', err);
  process.exit(1);
});
