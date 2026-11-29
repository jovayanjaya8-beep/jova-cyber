/* Agen integritas ujian. Hanya mencatat kejadian pada halaman ujian ini, setelah peserta menyetujui.
   Tidak mengambil gambar layar, file, atau data aplikasi lain. */
(() => {
  const me = document.currentScript, base = new URL(me.src).origin, token = me.dataset.token;
  if (!token) return;
  const KEY = 'cbtm:' + token.slice(-24);
  const read = k => { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch {} };
  let device = read('d'), queue = read('q') || [], sending = false, leaving = false;
  const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  const post = async (path, body) => {
    const r = await fetch(base + path, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', ...(device ? { authorization: 'Bearer ' + device } : {}) }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'gagal'), { status: r.status }); return j;
  };
  async function flush() {
    if (!device || sending) return; sending = true;
    const batch = queue.slice(0, 50);
    try { await post('/api/agent/events', { events: batch }); queue = queue.slice(batch.length); write('q', queue); }
    catch (e) { if (e.status === 401) { device = null; write('d', null); ask(); } else if (e.status === 400) { queue = queue.slice(batch.length); write('q', queue); } }
    sending = false;
  }
  function log(type, detail) { if (!device) return; queue.push({ id: uid(), type, at: new Date().toISOString(), detail }); queue = queue.slice(-500); write('q', queue); flush(); }

  function watch() {
    let hidden = false, blurred = false, blurTimer, multi = false, orient = innerWidth > innerHeight, resizeTimer;
    addEventListener('pagehide', () => { leaving = true; });
    // navigasi antarhalaman CBT tidak dihitung sebagai keluar
    document.addEventListener('visibilitychange', () => setTimeout(() => {
      if (leaving) return;
      if (document.hidden && !hidden) { hidden = true; log('page_hidden'); }
      else if (!document.hidden && hidden) { hidden = false; log('page_visible'); }
    }, 150));
    addEventListener('blur', () => { blurTimer = setTimeout(() => { if (!leaving && !document.hasFocus()) { blurred = true; log('focus_lost'); } }, 400); });
    addEventListener('focus', () => { clearTimeout(blurTimer); if (blurred) { blurred = false; log('focus_gained'); } });
    document.addEventListener('fullscreenchange', () => log(document.fullscreenElement ? 'fullscreen_enter' : 'fullscreen_exit'));
    addEventListener('offline', () => log('offline'));
    addEventListener('online', () => log('online'));
    addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => {
      const land = innerWidth > innerHeight, typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if (typing) return;
      const w = land ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
      const hgt = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
      const small = innerWidth < w * 0.85 || innerHeight < hgt * 0.55;
      if (small && !multi) log('possible_multiwindow', { width: innerWidth, height: innerHeight });
      else if (!small && land !== orient) log('orientation_change', { orientation: land ? 'landscape' : 'portrait' });
      multi = small; orient = land;
    }, 700); });
    setInterval(() => { if (queue.length) flush(); else post('/api/agent/events', { events: [] }).catch(() => {}); }, 15000);
  }
  function seb() {
    const api = window.SafeExamBrowser?.security; if (!api) return;
    const send = () => api.configKey && post('/api/agent/seb', { url: location.href.split('#')[0], config_key_hash: api.configKey }).catch(() => {});
    if (api.updateKeys) api.updateKeys(send); else send();
  }
  function ready() {
    watch(); seb(); flush();
    if (me.dataset.autoStart === '1') log('exam_start');
    window.CBTMonitor = {
      start: () => log('exam_start'), finish: () => log('exam_finish'),
      // jembatan untuk aplikasi Android resmi (server menolak jika belum lolos Play Integrity)
      integrityNonce: () => post('/api/agent/integrity/nonce', {}),
      submitIntegrity: t => post('/api/agent/integrity', { integrity_token: t }),
      reportNative: type => log(type)
    };
    dispatchEvent(new Event('cbtmonitor:ready'));
  }
  let box;
  function ask(message) {
    box?.remove(); box = document.createElement('div');
    box.setAttribute('role', 'dialog');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0a1020f2;color:#eaf0fb;display:flex;align-items:center;justify-content:center;padding:20px;font:15px/1.6 system-ui';
    box.innerHTML = '<div style="max-width:440px"><h2>Pemantauan integritas ujian</h2><p>Selama ujian, sekolah mencatat: waktu login/mulai/selesai, keluar dari halaman ujian, hilang fokus, fullscreen, orientasi, perubahan ukuran layar, koneksi, jenis browser dan sistem operasi. Aplikasi ujian resmi dapat pula melaporkan screenshot atau split-screen.</p><p>Layar, file, pesan, foto, dan aplikasi lain tidak diambil.</p><p id="cbtm-msg" style="color:#e8b04b"></p><button style="padding:10px 18px;border-radius:9px;border:0;background:#2b67b5;color:#fff">Saya mengerti dan setuju</button></div>';
    box.querySelector('#cbtm-msg').textContent = message || '';
    box.querySelector('button').onclick = async () => {
      try { device = null; const r = await post('/api/agent/enroll', { token, consent: true, screen: screen.width + 'x' + screen.height }); device = r.device_token; write('d', device); box.remove(); if (!window.CBTMonitor) ready(); else seb(); }
      catch (e) { box.querySelector('#cbtm-msg').textContent = 'Gagal: ' + e.message + '. Hubungi pengawas.'; }
    };
    document.body.append(box);
  }
  const init = () => device ? ready() : ask();
  document.body ? init() : document.addEventListener('DOMContentLoaded', init);
})();
