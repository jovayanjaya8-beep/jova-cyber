const root = document.getElementById('root');
let me, sessions = [], sid = 0, data = [], stream, timer;
const raw = s => ({ __h: s });
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const val = v => Array.isArray(v) ? v.map(val).join('') : v && v.__h !== undefined ? v.__h : esc(v);
const h = (s, ...v) => raw(s.reduce((a, x, i) => a + x + (i < v.length ? val(v[i]) : ''), ''));
const put = (el, t) => el.innerHTML = val(t);
const $ = s => document.querySelector(s);
const time = v => v ? new Date(v).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'medium' }) : '-';
function toast(msg) { let t = $('#toast'); if (!t) document.body.append(t = Object.assign(document.createElement('div'), { id: 'toast' })); t.textContent = msg; clearTimeout(t.x); t.x = setTimeout(() => t.remove(), 5000); }
async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') { me = null; stream?.close(); login(); }
  if (!r.ok) throw new Error(j.error || 'Gagal');
  return j;
}
const L = {
  not_started:'Belum mulai', working:'Mengerjakan', finished:'Selesai',
  OFFICIAL_APP:'OFFICIAL APP', UNVERIFIED:'UNVERIFIED ACCESS', UNKNOWN:'UNKNOWN',
  official:'Official (terverifikasi)', unverified:'Belum terverifikasi', modified:'Indikasi modifikasi', unknown:'Unknown',
  NORMAL:'NORMAL', LOW:'LOW RISK', MEDIUM:'MEDIUM RISK', HIGH:'HIGH RISK', NEEDS_REVIEW:'NEEDS MANUAL REVIEW',
  login:'Peserta login', exam_start:'Ujian dimulai', exam_finish:'Ujian diselesaikan', page_hidden:'Keluar dari halaman ujian', page_visible:'Kembali ke halaman ujian',
  focus_lost:'Aplikasi kehilangan fokus', focus_gained:'Fokus kembali', fullscreen_enter:'Masuk fullscreen', fullscreen_exit:'Keluar fullscreen', orientation_change:'Orientasi berubah',
  offline:'Koneksi terputus', online:'Koneksi tersambung', possible_multiwindow:'POSSIBLE MULTI-WINDOW', page_leave:'Halaman ditutup/berpindah',
  split_screen:'Split-screen terdeteksi', split_screen_end:'Split-screen berakhir', screenshot:'Screenshot terdeteksi', verification_failed:'Verifikasi aplikasi gagal',
  open:'Dugaan (belum diperiksa)', confirmed:'VERIFIED: dikonfirmasi petugas', dismissed:'Ditolak petugas', draft:'Draf', active:'Aktif', ended:'Berakhir'
};
const t = k => L[k] || k;
const tone = k => ({ official:'ok', OFFICIAL_APP:'ok', NORMAL:'ok', active:'ok', working:'info', LOW:'info', MEDIUM:'warn', NEEDS_REVIEW:'warn', SUSPECTED:'warn', unverified:'warn', UNVERIFIED:'warn', open:'warn', modified:'bad', HIGH:'bad', confirmed:'bad', DETECTED:'info' }[k] || '');
const tag = k => h`<span class="tag ${tone(k)}">${t(k)}</span>`;
const person = r => raw(val(h`<a href="#/participant/${r.participant_id || r.id}">${r.name}</a>`));
const manage = () => ['SUPER_ADMIN','EXAM_ADMIN'].includes(me.role);
const review = () => me.role !== 'VIEW_ONLY';

// tabel dengan cari, filter, urut, halaman
const state = {};
function table(el, key, cols, rows, filters = []) {
  const s = state[key] ||= { q: '', page: 0, sort: null, dir: 1, f: {} };
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    put(el, h`<div class="row noprint"><input type="search" placeholder="Cari nama, kelas, nomor..." value="${s.q}">
      ${filters.map(([k, label]) => h`<select data-f="${k}" aria-label="${label}"><option value="">${label}: semua</option></select>`)}</div><div class="body"></div>`);
    el.oninput = e => { if (e.target.type === 'search') s.q = e.target.value; else if (e.target.dataset.f) s.f[e.target.dataset.f] = e.target.value; else return; s.page = 0; el.draw(); };
  }
  el.draw = () => {
    for (const [k, label, get] of filters) {
      const sel = el.querySelector(`[data-f="${k}"]`), opts = [...new Set(rows.map(get || (r => r[k])))].filter(Boolean).sort();
      if (document.activeElement !== sel) { put(sel, h`<option value="">${label}: semua</option>${opts.map(o => h`<option value="${o}">${t(o)}</option>`)}`); sel.value = s.f[k] || ''; }
    }
    let list = rows.filter(r => (!s.q || `${r.name} ${r.class} ${r.exam_no}`.toLowerCase().includes(s.q.toLowerCase())) && filters.every(([k, , get]) => !s.f[k] || String(get ? get(r) : r[k]) === s.f[k]));
    if (s.sort !== null) { const g = cols[s.sort][2]; list = [...list].sort((a, b) => String(g(a) ?? '').localeCompare(String(g(b) ?? ''), 'id', { numeric: true }) * s.dir); }
    const pages = Math.max(1, Math.ceil(list.length / 25)); s.page = Math.min(s.page, pages - 1);
    const body = el.querySelector('.body');
    put(body, list.length ? h`<div class="scroll"><table><thead><tr>${cols.map(([n], i) => h`<th data-i="${i}">${n}</th>`)}</tr></thead>
      <tbody>${list.slice(s.page * 25, s.page * 25 + 25).map((r, i) => h`<tr>${cols.map(c => h`<td class="${c[3] || ''}">${c[1](r, s.page * 25 + i)}</td>`)}</tr>`)}</tbody></table></div>
      <div class="row noprint" style="margin-top:10px"><button class="ghost" data-p="-1">Sebelumnya</button><span>${s.page + 1}/${pages} · ${list.length} baris</span><button class="ghost" data-p="1">Berikutnya</button></div>`
      : h`<div class="empty">Belum ada data nyata untuk ditampilkan.</div>`);
    body.onclick = e => {
      const th = e.target.closest('th'), p = e.target.dataset.p;
      if (th && cols[th.dataset.i][2]) { s.dir = s.sort === +th.dataset.i ? -s.dir : 1; s.sort = +th.dataset.i; el.draw(); }
      if (p) { s.page = Math.max(0, s.page + +p); el.draw(); }
    };
  };
  el.draw();
}
const bars = (items) => { const max = Math.max(1, ...items.map(i => i[1])); return items.length ? items.map(([n, v]) => h`<div class="bar"><span>${n}</span><span><i style="width:${v / max * 100}%"></i></span><b>${v}</b></div>`) : h`<div class="empty">Belum ada data.</div>`; };
const group = (list, key) => Object.entries(list.reduce((m, r) => (m[key(r)] = (m[key(r)] || 0) + 1, m), {}));

const col = {
  name: ['Nama', person, r => r.name], cls: ['Kelas', r => r.class, r => r.class], no: ['No. peserta', r => r.exam_no, r => r.exam_no],
  status: ['Status ujian', r => tag(r.status), r => r.status], access: ['Metode akses', r => tag(r.access), r => r.access],
  app: ['Status aplikasi', r => tag(r.app_status), r => r.app_status], risk: ['Risiko', r => tag(r.risk), r => r.risk],
  conn: ['Koneksi', r => h`<span class="dot ${r.online ? 'on' : ''}"></span>${r.online ? 'Online' : r.last_seen ? 'Offline' : '-'}`, r => r.online],
  env: ['Browser/OS (dilaporkan)', r => r.browser ? `${r.browser} · ${r.os}` : 'UNKNOWN', r => r.browser],
  split: ['Split-screen', r => r.native ? r.split : h`<span class="tag">NOT SUPPORTED</span>`, r => r.split],
  shot: ['Screenshot', r => r.native ? r.shot : h`<span class="tag">NOT SUPPORTED</span>`, r => r.shot],
  focus: ['Focus loss', r => r.focus, r => r.focus], last: ['Aktivitas terakhir', r => time(r.last_seen), r => r.last_seen]
};
const rowFilters = [['class','Kelas'],['status','Status ujian'],['app_status','Aplikasi'],['risk','Risiko']];

const MENU = [['overview','Overview'],['live','Live Monitoring'],['participants','Participants'],['verification','App Verification'],['split','Split-Screen Events'],['screenshot','Screenshot Events'],['logs','Activity Logs'],['alerts','Risk Alerts'],['sessions','Exam Sessions'],['reports','Reports'],['config','Configuration'],['admin','Admin Settings']];
const need = el => { if (sid) return true; put(el, h`<div class="box empty">Belum ada sesi ujian. Buat di menu <a href="#/sessions">Exam Sessions</a>.</div>`); return false; };

const views = {
  async overview(el) {
    if (!need(el)) return;
    const [rows, events, alerts] = await Promise.all([api('/api/monitor?session=' + sid), api('/api/events?session=' + sid), api('/api/alerts?session=' + sid)]);
    const n = f => rows.filter(f).length, native = rows.some(r => r.native), sum = k => rows.reduce((a, r) => a + r[k], 0);
    const cards = [['Total peserta', rows.length], ['Sedang mengerjakan', n(r => r.status === 'working')], ['Belum memulai', n(r => r.status === 'not_started')], ['Sudah selesai', n(r => r.status === 'finished')],
      ['Online sekarang', n(r => r.online)], ['Aplikasi resmi', n(r => r.app_status === 'official')], ['Belum terverifikasi', n(r => r.app_status === 'unverified')], ['Indikasi modifikasi', n(r => r.app_status === 'modified')],
      ['Akses tanpa bukti aplikasi', n(r => r.access === 'UNVERIFIED')], ['Possible multi-window', n(r => r.multi > 0)], ['Peserta split-screen', native ? n(r => r.split > 0) : null], ['Aktivitas screenshot', native ? sum('shot') : null],
      ['Peringatan aktif', alerts.filter(a => a.status !== 'dismissed').length], ['Peserta ada indikasi', n(r => !['NORMAL','UNKNOWN'].includes(r.risk))], ['High risk', n(r => r.risk === 'HIGH')]];
    const perMin = group([...events].reverse(), e => new Date(e.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })).slice(-12);
    put(el, h`<div class="cards">${cards.map(([k, v]) => h`<div class="card"><small>${k}</small>${v === null ? h`<b class="ns">NOT SUPPORTED</b>` : h`<b>${v}</b>`}</div>`)}</div>
      <div class="grid2"><div class="box"><h3>Aktivitas per menit (12 menit terakhir yang ada data)</h3>${bars(perMin)}</div>
      <div class="box"><h3>Peringatan per jenis</h3>${bars(group(alerts, a => a.rule))}</div>
      <div class="box"><h3>Peserta per kelas</h3>${bars(group(rows, r => r.class))}</div>
      <div class="box"><h3>Peserta berindikasi per kelas</h3>${bars(group(rows.filter(r => !['NORMAL','UNKNOWN'].includes(r.risk)), r => r.class))}</div></div>`);
  },
  async live(el) { if (need(el)) table(el, 'live', [['#', (r, i) => i + 1], col.name, col.cls, col.status, col.conn, col.access, col.app, col.split, col.shot, col.focus, col.risk, col.last, ['Aksi', r => h`<a href="#/participant/${r.id}">Detail</a>`]], await api('/api/monitor?session=' + sid), rowFilters); },
  async participants(el) {
    if (!need(el)) return;
    if (!el.querySelector('#list')) {
      put(el, h`${manage() ? h`<details class="box"><summary>Impor peserta ke sesi ini</summary><form class="col" id="imp"><label>Satu baris per peserta: nomor,nama,kelas<textarea name="csv" required></textarea></label><button>Impor</button></form></details>` : ''}<div id="list" class="box"></div>`);
      const f = el.querySelector('#imp');
      if (f) f.onsubmit = async e => { e.preventDefault(); try {
        const rows = f.csv.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const p = l.split(/[;,\t]/).map(x => x.trim()); return { exam_no: p[0], name: p[1], class: p[2] }; });
        const r = await api(`/api/sessions/${sid}/participants`, { rows }); toast(r.count + ' peserta diimpor'); f.reset(); refresh();
      } catch (x) { toast(x.message); } };
    }
    table(el.querySelector('#list'), 'participants', [col.no, col.name, col.cls, col.status, col.env, col.conn, col.risk], await api('/api/monitor?session=' + sid), rowFilters);
  },
  async verification(el) { if (need(el)) table(el, 'verification', [col.name, col.cls, col.access, col.app, col.env, ['Pemeriksaan terakhir', r => time(r.app_checked_at), r => r.app_checked_at]], await api('/api/monitor?session=' + sid), [['class','Kelas'],['app_status','Aplikasi'],['access','Akses']]); },
  async split(el) { await nativeView(el, 'split', 'split_screen,split_screen_end,possible_multiwindow', 'Split-screen pasti hanya dari aplikasi Android yang lolos Play Integrity. Baris POSSIBLE MULTI-WINDOW hanyalah dugaan dari perubahan ukuran layar. OTHER APP: NOT AVAILABLE.'); },
  async screenshot(el) { await nativeView(el, 'shot', 'screenshot', 'Screenshot hanya dapat dilaporkan aplikasi native terverifikasi (Android 14+). Browser dan Safe Exam Browser: NOT SUPPORTED. Gambar layar tidak pernah diambil.'); },
  async logs(el) { if (need(el)) eventTable(el, 'logs', await api('/api/events?session=' + sid)); },
  async alerts(el) { if (need(el)) alertTable(el, 'alerts', await api('/api/alerts?session=' + sid)); },
  async sessions(el) {
    const local = d => d ? new Date(new Date(d) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const form = s => h`<form class="col" data-id="${s.id || ''}"><label>Nama sesi<input name="name" required value="${s.name}"></label>
      <label>Mulai<input name="starts_at" type="datetime-local" required value="${local(s.starts_at)}"></label><label>Selesai<input name="ends_at" type="datetime-local" required value="${local(s.ends_at)}"></label>
      <label>URL CBT (https)<input name="cbt_url" required value="${s.cbt_url}"></label><label>SEB Config Key (64 hex, opsional${s.has_seb_key ? ', sudah tersimpan' : ''})<input name="seb_config_key" autocomplete="off"></label><button>${s.id ? 'Simpan perubahan' : 'Buat sesi'}</button></form>`;
    put(el, h`${manage() ? h`<details class="box"><summary>Buat sesi baru</summary>${form({})}</details>` : ''}
      ${sessions.length ? sessions.map(s => h`<div class="box"><div class="row"><b>${s.name}</b> ${tag(s.status)} <span class="tag">${s.participants} peserta</span></div>
        <div>${time(s.starts_at)} sampai ${time(s.ends_at)} · ${s.cbt_url}</div>
        ${manage() ? h`<div class="row" style="margin-top:10px">${s.status === 'active' ? h`<button data-a="stop" data-id="${s.id}">Hentikan</button>` : h`<button data-a="start" data-id="${s.id}">Aktifkan monitoring</button>`}
          <button class="ghost" data-a="secret" data-id="${s.id}">Lihat secret integrasi</button>${me.role === 'SUPER_ADMIN' ? h`<button class="ghost" data-a="delete" data-id="${s.id}">Hapus</button>` : ''}</div>
          <details><summary>Ubah sesi</summary>${form(s)}</details><div id="sec${s.id}"></div>` : ''}</div>`) : h`<div class="empty">Belum ada sesi.</div>`}`);
    el.onsubmit = async e => { e.preventDefault(); const f = e.target, b = Object.fromEntries(new FormData(f));
      try { b.starts_at = new Date(b.starts_at).toISOString(); b.ends_at = new Date(b.ends_at).toISOString();
        const r = await api(f.dataset.id ? '/api/sessions/' + f.dataset.id : '/api/sessions', f.dataset.id ? { ...b, action: 'update' } : b); if (r.id) sid = r.id; toast('Tersimpan'); await shell(); } catch (x) { toast(x.message); } };
    el.onclick = async e => { const { a, id } = e.target.dataset; if (!a) return; if ((a === 'delete' || a === 'stop') && !confirm('Yakin?')) return;
      try { const r = await api('/api/sessions/' + id, { action: a }); if (a === 'secret') put($('#sec' + id), h`<p>ID sesi: ${id}. Simpan hanya di server CBT.</p><pre>${r.secret}</pre>`); else await shell(); } catch (x) { toast(x.message); } };
  },
  async reports(el) {
    sessions = await api('/api/sessions');
    put(el, h`<div class="box"><h3>Perbandingan antarsesi</h3>${sessions.length ? h`<div class="scroll"><table><thead><tr><th>Sesi</th><th>Status</th><th>Peserta</th><th>Event</th><th>Peringatan</th></tr></thead><tbody>
      ${sessions.map(s => h`<tr><td>${s.name}</td><td>${tag(s.status)}</td><td>${s.participants}</td><td>${s.events}</td><td>${s.alerts}</td></tr>`)}</tbody></table></div>` : h`<div class="empty">Belum ada sesi.</div>`}</div>
      ${sid && review() ? h`<div class="row noprint"><a href="/api/export?session=${sid}"><button>Unduh CSV sesi terpilih</button></a><button id="pdf">Cetak / simpan PDF</button></div>` : ''}<div id="rep" class="box"></div>`);
    if (sid) table($('#rep'), 'reports', [col.no, col.name, col.cls, col.status, col.app, col.split, col.shot, col.focus, col.risk], await api('/api/monitor?session=' + sid), rowFilters);
    if ($('#pdf')) $('#pdf').onclick = () => print();
  },
  async config(el) {
    const c = await api('/api/config');
    put(el, h`<div class="box"><h3>Status integrasi</h3><p>Play Integrity (Android): ${c.play_integrity ? h`<span class="tag ok">Terkonfigurasi: ${c.package}</span>` : h`<span class="tag">NOT SUPPORTED: belum dikonfigurasi</span>`}</p>
      <p>App Attest (iOS): <span class="tag">NOT SUPPORTED: perlu aplikasi iOS milik sendiri</span></p><p>Safe Exam Browser: isi Config Key pada tiap sesi.</p><p>Retensi data sesi berakhir: ${c.retention_days} hari.</p></div>
      <div class="box"><h3>Pasang di halaman ujian CBT</h3><pre>&lt;script src="${location.origin}/agent.js" data-token="TOKEN_DARI_SERVER_CBT" data-auto-start="1"&gt;&lt;/script&gt;</pre>
      <p>Token dibuat server CBT memakai secret sesi (lihat <code>cbt-token.php</code> di repo). Panggil <code>CBTMonitor.finish()</code> saat peserta mengumpulkan.</p></div>
      <div class="box"><h3>Yang tidak bisa dideteksi</h3><p>Nama aplikasi lain, isi layar, screenshot dari browser/SEB, dan perangkat kedua. Perubahan fokus bisa berasal dari notifikasi dan bukan bukti kecurangan.</p></div>`);
  },
  async admin(el) {
    const isSuper = me.role === 'SUPER_ADMIN';
    const [admins, logs] = isSuper ? await Promise.all([api('/api/admins'), api('/api/audit')]) : [[], []];
    const roles = ['VIEW_ONLY','EXAM_SUPERVISOR','EXAM_ADMIN','SUPER_ADMIN'];
    put(el, h`<div class="box"><h3>Ganti password saya</h3><form class="col" data-url="/api/password"><label>Password lama<input name="current" type="password" required></label><label>Password baru (min 10)<input name="next" type="password" minlength="10" required></label><button>Ganti</button></form></div>
      ${isSuper ? h`<div class="box"><h3>Tambah petugas</h3><form class="col" data-url="/api/admins"><label>Username<input name="username" required minlength="3"></label><label>Nama<input name="name" required></label><label>Password (min 10)<input name="password" type="password" required minlength="10"></label>
        <label>Peran<select name="role">${roles.map(r => h`<option>${r}</option>`)}</select></label><label>Kelas yang boleh dilihat (pisahkan koma; untuk Pengawas / Hanya Lihat)<input name="classes"></label><button>Tambah</button></form></div>
      <div class="box"><h3>Akun</h3>${admins.map(a => h`<form class="row" data-url="/api/admins/${a.id}"><span style="min-width:160px">${a.username} (${a.name})</span>
        <select name="role">${roles.map(r => h`<option ${raw(r === a.role ? 'selected' : '')}>${r}</option>`)}</select><input name="classes" value="${a.classes}" placeholder="Kelas">
        <select name="active"><option value="1">Aktif</option><option value="0" ${raw(a.active ? '' : 'selected')}>Nonaktif</option></select>${a.id !== me.id ? h`<button>Simpan</button>` : h`<span class="tag">akun Anda</span>`}</form>`)}</div>
      <div class="box"><h3>Audit log</h3><div class="scroll"><table><tbody>${logs.slice(0, 100).map(l => h`<tr><td>${time(l.at)}</td><td>${l.username || '-'}</td><td>${l.action}</td><td>${JSON.stringify(l.detail)}</td><td>${l.ip}</td></tr>`)}</tbody></table></div></div>` : ''}`);
    el.onsubmit = async e => { e.preventDefault(); const b = Object.fromEntries(new FormData(e.target)); if ('active' in b) b.active = b.active === '1';
      try { await api(e.target.dataset.url, b); toast('Tersimpan'); refresh(); } catch (x) { toast(x.message); } };
  },
  async participant(el, id) {
    if (!need(el)) return;
    if (el.contains(document.activeElement) && /TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if ([...el.querySelectorAll('textarea')].some(x => x.value !== x.defaultValue)) return;
    const d = await api(`/api/participant?session=${sid}&id=${id}`), r = d.row;
    const count = k => d.events.filter(e => e.type === k).length;
    const dur = r.started_at ? Math.round((new Date(r.finished_at || Date.now()) - new Date(r.started_at)) / 60000) + ' menit' : '-';
    put(el, h`<div class="grid2"><div class="box"><h3>Identitas</h3><b>${r.name}</b><p>No. ${r.exam_no} · ${r.class}</p><p>${col.env[1](r)}</p><p>${tag(r.status)} ${tag(r.risk)} ${col.conn[1](r)}</p></div>
      <div class="box"><h3>Application integrity</h3><p>${tag(r.app_status)} ${tag(r.access)}</p><p>Signature / attestation: ${d.verifications[0] ? `${d.verifications[0].method}: ${t(d.verifications[0].result)}` : 'UNKNOWN'}</p><p>Verifikasi terakhir: ${time(r.app_checked_at)}</p>
      ${manage() ? h`<button id="link">Buat tautan uji integrasi</button><div id="linkout"></div>` : ''}</div>
      <div class="box"><h3>Statistik</h3><p>Split-screen: ${col.split[1](r)}</p><p>Screenshot: ${col.shot[1](r)}</p><p>Kehilangan fokus: ${r.focus} · Keluar halaman: ${r.exits}</p><p>Verifikasi gagal: ${count('verification_failed')} · Koneksi terputus: ${count('offline')}</p><p>Durasi ujian: ${dur}</p></div></div>
      <div class="box"><h3>Peringatan dan pemeriksaan petugas</h3>${d.alerts.length ? d.alerts.map(alertForm) : h`<div class="empty">Tidak ada peringatan.</div>`}</div>
      <div class="grid2"><div class="box"><h3>Timeline</h3><div class="timeline">${d.events.map(e => h`<div>${time(e.at)} · ${t(e.type)} <span class="tag ${tone(e.confidence)}">${e.confidence}</span> <span class="tag">${e.source}</span></div>`)}</div>${d.events.length ? '' : h`<div class="empty">Belum ada aktivitas.</div>`}</div>
      <div class="box"><h3>Bukti teknis: perangkat & verifikasi</h3>${d.devices.map(x => h`<pre>${time(x.created_at)} · ${x.os} · ${x.browser} · layar ${x.screen}\n${x.user_agent}\nPersetujuan: ${time(x.consent_at)}</pre>`)}${d.verifications.map(v => h`<pre>${time(v.checked_at)} · ${v.method} · ${v.result}\n${JSON.stringify(v.detail)}</pre>`)}</div></div>`);
    el.onsubmit = reviewSubmit;
    if ($('#link')) $('#link').onclick = async () => { try { const x = await api('/api/token', { session: sid, participant: +id }); put($('#linkout'), h`<pre>${location.origin}/ujian#token=${x.token}</pre>`); } catch (x) { toast(x.message); } };
  }
};
const alertForm = a => h`<form data-alert="${a.id}" class="box"><div class="row">${tag(a.level)} ${tag(a.status)} <b>${a.rule}</b></div><p>${a.reason}</p>
  ${a.reviewer ? h`<p>Diperiksa ${a.reviewer}, ${time(a.reviewed_at)}: ${a.note}</p>` : ''}
  ${review() ? h`<div class="row"><textarea name="note" placeholder="Catatan pemeriksaan (wajib)" required></textarea><button value="confirmed">Konfirmasi pelanggaran</button><button class="ghost" value="dismissed">Bukan pelanggaran</button></div>` : ''}</form>`;
async function reviewSubmit(e) {
  const f = e.target; if (!f.dataset.alert) return; e.preventDefault();
  try { await api('/api/alerts/' + f.dataset.alert, { status: e.submitter.value, note: f.note.value }); f.reset(); toast('Pemeriksaan disimpan'); refresh(); } catch (x) { toast(x.message); }
}
const day = e => new Date(e.at || e.created_at).toLocaleDateString('id-ID');
function eventTable(el, key, rows) {
  table(el, key, [['Waktu', e => time(e.at), e => e.at], col.name, col.cls, ['Kejadian', e => t(e.type), e => e.type], ['Sumber', e => e.source, e => e.source], ['Kepercayaan', e => tag(e.confidence), e => e.confidence], ['Perangkat', e => e.os ? `${e.browser} · ${e.os}` : '-'], ['Keterangan', e => Object.entries(e.detail).map(x => x.join(': ')).join(', '), null, 'wrap']], rows,
    [['class','Kelas'],['name','Peserta'],['type','Kejadian'],['day','Tanggal', day]]);
}
function alertTable(el, key, rows) {
  table(el, key, [['Waktu', a => time(a.created_at), a => a.created_at], col.name, col.cls, ['Level', a => tag(a.level), a => a.level], ['Alasan', a => a.reason, null, 'wrap'], ['Status', a => tag(a.status), a => a.status], ['Periksa', a => h`<a href="#/participant/${a.participant_id}">Buka</a>`]], rows, [['class','Kelas'],['level','Level'],['status','Status'],['day','Tanggal', day]]);
}
async function nativeView(el, k, types, note) {
  if (!need(el)) return;
  if (!el.querySelector('#sum')) put(el, h`<div class="box">${note}</div><div id="sum" class="box"></div><h3>Riwayat</h3><div id="hist" class="box"></div>`);
  const [rows, events] = await Promise.all([api('/api/monitor?session=' + sid), api(`/api/events?session=${sid}&type=${types}`)]);
  const last = r => events.find(e => e.participant_id === r.id)?.at;
  table(el.querySelector('#sum'), k + 'sum', [col.name, col.cls, col.env, col[k], ...(k === 'split' ? [['Possible multi-window', r => r.multi, r => r.multi]] : []), ['Kejadian terakhir', r => time(last(r)), last], col.risk], rows.filter(r => r.native || last(r)), [['class','Kelas']]);
  eventTable(el.querySelector('#hist'), k + 'hist', events);
}

const AUTO = ['overview','live','participants','verification','split','screenshot','logs','alerts','participant'];
const current = () => { const [, v, id] = location.hash.split('/'); return [views[v] ? v : 'overview', id]; };
let busy = false;
async function refresh() {
  if (!me || busy) return; busy = true;
  const [v, id] = current(), el = $('#view');
  try { await views[v](el, id); } catch (x) { toast(x.message); } finally { busy = false; }
  if (el !== $('#view')) refresh();
}
function route() {
  if (!me) return;
  const [v] = current(), old = $('#view'), el = Object.assign(document.createElement('div'), { id: 'view' });
  old.replaceWith(el);
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#/' + v));
  $('#title').textContent = MENU.find(m => m[0] === v)?.[1] || 'Detail Peserta';
  refresh();
}
async function shell() {
  sessions = await api('/api/sessions');
  if (!sessions.some(s => s.id === sid)) sid = (sessions.find(s => s.status === 'active') || sessions[0])?.id || 0;
  put(root, h`<div class="layout"><aside><div class="brand">CBT <span>Integrity</span></div><nav>${MENU.map(([k, n]) => h`<a href="#/${k}">${n}</a>`)}</nav></aside>
    <main><div class="top"><h1 id="title"></h1><span id="left" class="tag info"></span><select id="sess" aria-label="Sesi ujian">${sessions.map(s => h`<option value="${s.id}">${s.name} (${t(s.status)})</option>`)}</select>
    <span class="tag">${me.name} · ${me.role}</span><button id="out" class="ghost">Logout</button></div><div id="view"></div></main></div>`);
  $('#sess').value = sid; $('#sess').onchange = e => { sid = +e.target.value; route(); };
  $('#out').onclick = async () => { await api('/api/logout', {}); me = null; stream?.close(); login(); };
  stream?.close(); stream = new EventSource('/api/stream'); stream.onmessage = () => { if (AUTO.includes(current()[0])) refresh(); };
  clearInterval(timer); let n = 0;
  timer = setInterval(() => {
    const s = sessions.find(s => s.id === sid), left = s ? Math.max(0, new Date(s.ends_at) - Date.now()) : 0;
    if ($('#left')) $('#left').textContent = s?.status === 'active' ? 'Sisa waktu ' + new Date(left).toISOString().slice(11, 19) : 'Sesi tidak aktif';
    if (++n % 15 === 0 && AUTO.includes(current()[0])) refresh();
  }, 1000);
  route();
}
function login() {
  clearInterval(timer);
  put(root, h`<div class="box login"><div class="brand">CBT <span>Integrity</span> Monitor</div><form class="col" id="lf"><label>Username<input name="u" autocomplete="username" required></label><label>Password<input name="p" type="password" autocomplete="current-password" required></label><button>Masuk</button></form></div>`);
  $('#lf').onsubmit = async e => { e.preventDefault(); try { await api('/api/login', { username: e.target.u.value, password: e.target.p.value }); me = await api('/api/me'); await shell(); } catch (x) { toast(x.message); } };
}
addEventListener('hashchange', route);
(async () => { try { me = await api('/api/me'); await shell(); } catch { login(); } })();
