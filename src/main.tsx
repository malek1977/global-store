import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

/**
 * Safety net: the pre-hydration shell lives in index.html so the user never
 * sees a blank page. We remove it once React mounts. If boot fails before
 * mount we surface the real error instead of a white screen.
 */
const boot = document.getElementById('gs-boot');
const bootErr = document.getElementById('gs-boot-err');

function ensureBootVisible() {
  let el = document.getElementById('gs-boot') || boot;
  if (!el) return null;
  if (!el.isConnected) document.body.appendChild(el);
  (el as HTMLElement).style.display = 'grid';
  return el as HTMLElement;
}

function fatal(message: string) {
  const el = ensureBootVisible();
  if (el) {
    const p = el.querySelector('p');
    const h = el.querySelector('h1');
    const bar = el.querySelector('.bar') as HTMLElement | null;
    if (h) h.textContent = 'حدث خطأ أثناء التشغيل';
    if (p) p.textContent = 'حاول تحديث الصفحة (Ctrl+F5). إذا استمرت المشكلة انسخ الخطأ أدناه.';
    if (bar) bar.style.display = 'none';
    const err = el.querySelector('#gs-boot-err') as HTMLElement | null;
    if (err) {
      err.style.display = 'block';
      err.textContent = String(message).slice(0, 500);
    }
  }
  console.error('[global-store]', message);
}

function showRuntimeError(message: string) {
  // Do not replace a mounted app with the boot screen; show an overlay instead.
  if (!document.querySelector('#root')?.hasChildNodes()) {
    fatal(message);
    return;
  }
  let box = document.getElementById('gs-runtime-err');
  if (!box) {
    box = document.createElement('div');
    box.id = 'gs-runtime-err';
    box.style.cssText = 'position:fixed;inset-inline:12px;bottom:12px;z-index:10000;background:#7f1d1d;color:#fff;padding:10px 12px;border-radius:10px;font:12px/1.5 ui-monospace,monospace;max-height:40vh;overflow:auto;direction:ltr;white-space:pre-wrap';
    document.body.appendChild(box);
  }
  box.textContent = String(message).slice(0, 800);
}

window.addEventListener('error', (e) => {
  const msg = e?.message || String((e as any)?.error || e);
  showRuntimeError(msg);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = (e as PromiseRejectionEvent).reason as any;
  const msg = r?.message ? `${r.message}${r.stack ? '\n' + String(r.stack).slice(0, 400) : ''}` : String(r);
  showRuntimeError(msg);
});

// If the app never mounts (stuck boot), reveal a hint.
setTimeout(() => {
  const rootEl = document.getElementById('root');
  const bootEl = document.getElementById('gs-boot');
  if (bootEl && (!rootEl || !rootEl.hasChildNodes())) {
    const err = bootEl.querySelector('#gs-boot-err') as HTMLElement | null;
    if (err && !err.textContent) {
      err.style.display = 'block';
      err.style.direction = 'rtl';
      err.textContent = 'يستغرق التحميل وقتاً أطول من المعتاد. اضغط Ctrl+F5. إذا استمرت المشكلة افتح Console (F12) وأرسل رسالة الخطأ.';
    }
  }
}, 12000);

const root = document.getElementById('root')!;
try {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  // give React a tick to mount, then drop the shell
  setTimeout(() => {
    if (document.getElementById('root')?.hasChildNodes()) boot?.remove();
  }, 400);
} catch (e: any) {
  fatal(e?.message ?? String(e));
}
