/* DD หลอมทอง — ระบบหน้าร้าน เฟส 1
 * เข้าระบบพนักงาน · รับซื้อ · อ่านบัตรประชาชน · พิมพ์ใบรับซื้อ · ใช้งานออฟไลน์
 */
'use strict';
const CFG = window.DD_CONFIG || {};
const DEMO = !CFG.SUPABASE_URL;
const APP_VERSION = '1.25.0';

// ---------------------------------------------------------------- utils
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const money = (n, d = 0) => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: 2 });
const gram = (n) => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const load = (k, d = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const store = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const deepCopy = (o) => JSON.parse(JSON.stringify(o));

let clockOffset = load('dd_clock_offset', 0);           // เวลาเซิร์ฟเวอร์ - เวลาเครื่อง
const now = () => new Date(Date.now() + clockOffset);
const bkkDate = (d = now()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
const thDateTime = (d) => new Date(d).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const thTime = (d) => new Date(d).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
const thDateLong = (d) => new Date(d).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dueTh = (d) => { const p = String(d || '').split('-'); return p.length === 3 ? `${+p[2]}/${+p[1]}/${+p[0] + 543}` : d; };
const maskId = (id) => id && id.length === 13 ? `${id[0]}-${id.slice(1, 5)}-xxxxx-${id.slice(10, 12)}-${id[12]}` : (id || '');
const fmtId = (id) => id && id.length === 13 ? `${id[0]}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10, 12)}-${id[12]}` : (id || '');

async function sha(text) {
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0; return 'w' + (h >>> 0).toString(16);
}

const ERR = {
  BAD_SLIP: 'รูปสลิปใช้ไม่ได้ ลองเลือกรูปอื่น', SLIP_EXISTS: 'บิลนี้มีสลิปแล้ว — เปลี่ยนได้เฉพาะเจ้าของ', NO_TRANSFER: 'บิลนี้ไม่มียอดโอน',
  BAD_SIGNATURE: 'รูปลายเซ็นใช้ไม่ได้ ลองเซ็นใหม่หรือเลือกรูปอื่น',
  PIN_WRONG: 'PIN ไม่ถูกต้อง', DEVICE_INVALID: 'เครื่องนี้ยังไม่ได้ลงทะเบียน หรือถูกยกเลิกแล้ว', SESSION_INVALID: 'หมดเวลาเข้าระบบ กรุณาเข้าระบบใหม่',
  OWNER_ONLY: 'เฉพาะเจ้าของเท่านั้น', NAME_REQUIRED: 'กรอกทั้งชื่อจริงและนามสกุล', PIN_WEAK: 'PIN ง่ายเกินไป เลือกตัวเลขอื่น', PIN_FORMAT: 'PIN ต้องเป็นตัวเลข 4 หลัก (เจ้าของ 6 หลัก)', PIN_FORMAT_6: 'PIN เจ้าของต้องเป็นตัวเลข 6 หลัก',
  ALREADY_SETUP: 'ร้านนี้ตั้งค่าเจ้าของไปแล้ว', CUSTOMER_REQUIRED: 'ต้องมีเลขบัตรประชาชนผู้ขาย', WRONG_BRANCH: 'พนักงานไม่ได้อยู่สาขานี้', CANNOT_SELF: 'ปิดบัญชีตัวเองไม่ได้',
  NOT_FOUND: 'ไม่พบบิล หรือบิลถูกยกเลิกไปแล้ว', REASON_REQUIRED: 'ต้องใส่เหตุผลที่ยกเลิก', STAFF_CANCEL_OFF: 'เจ้าของปิดฟังก์ชันให้พนักงานยกเลิกบิลไว้', BILL_NOT_TODAY: 'พนักงานยกเลิกได้เฉพาะบิลของวันนี้', NEED_OWNER: 'บิลนี้เกินวงเงิน ต้องให้เจ้าของอนุมัติ', REQUEST_DONE: 'คำขอนี้ถูกตัดสินไปแล้ว', ITEMS_USED: 'ของในบิลนี้ถูกนำไปหลอม/ขายแล้ว ยกเลิกบิลไม่ได้ (ยกเลิกการหลอมก่อน)', ITEMS_CHANGED: 'รายการที่เลือกมีการเปลี่ยนแปลง กรุณาโหลดใหม่', MIXED_METAL: 'หลอมรวมได้เฉพาะโลหะชนิดเดียวกัน', OUT_HEAVIER: 'น้ำหนักหลังหลอมมากกว่าก่อนหลอม — ตรวจตัวเลขอีกครั้ง', BAD_WEIGHT: 'ใส่น้ำหนักหลังหลอม', BAD_PCT: 'ใส่ % ที่วัดได้ (0-100)', MELT_LOCKED: 'ก้อนนี้ถูกขาย/ยกเลิกไปแล้ว', SELL_NOT_ALLOWED: 'ไม่มีสิทธิ์บันทึกการขาย (เจ้าของเปิดได้ที่ ตั้งค่า → ขาย)', BUYER_REQUIRED: 'ใส่ชื่อผู้ซื้อ', NO_LINES: 'เลือกของที่ขาย', LINE_AMOUNT: 'ใส่ยอดขายให้ครบทุกรายการ', STOCK_CHANGED: 'ของบางรายการถูกขายหรือเปลี่ยนสถานะไปแล้ว กรุณาโหลดใหม่', SALE_LOCKED: 'รายการขายนี้ถูกปิดไปแล้ว', DOC_TOO_BIG: 'รูปใหญ่เกินไป', DOC_LIMIT: 'แนบได้สูงสุด 10 ไฟล์', NOTE_REQUIRED: 'พิมพ์หมายเหตุ', MERGE_NEED_2: 'เลือกอย่างน้อย 2 ก้อนเพื่อรวม', LOT_LOCKED: 'ล็อตนี้ปิดไปแล้ว', SILVER_USED: 'แร่เงินที่รับคืนถูกขายไปแล้ว ยกเลิกไม่ได้', DEMO_ONLY_SUPABASE: 'ฟังก์ชันนี้ใช้ได้เมื่อเชื่อม Supabase แล้ว', NO_VIEW: 'เจ้าของไม่ได้เปิดให้พนักงานดูข้อมูลการขาย', NET: 'ไม่มีอินเทอร์เน็ต', OFFLINE_LOGIN: 'เครื่องนี้ยังไม่เคยเข้าระบบด้วยรหัสนี้ตอนออนไลน์ จึงเข้าแบบออฟไลน์ไม่ได้'
};
const errText = (e) => { const m = (e && e.message) || String(e); if (m.startsWith('LOCKED:')) return `ใส่ PIN ผิดหลายครั้ง ล็อกไว้ ${m.split(':')[1]} นาที`; return ERR[m] || m; };
const isNet = (e) => e && (e.net || e.name === 'TypeError' || e.name === 'AbortError');

// ---------------------------------------------------------------- API
async function api(fn, params = {}) {
  if (DEMO) {   // โหมดทดลองจำลองอาการเน็ตหลุดด้วย
    if (!navigator.onLine) { const e = new Error('NET'); e.net = true; setOnline(false); throw e; }
    return window.DD_DEMO.rpc(fn, params);
  }
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  const headers = { 'Content-Type': 'application/json', apikey: CFG.SUPABASE_KEY };
  if (String(CFG.SUPABASE_KEY).startsWith('eyJ')) headers.Authorization = 'Bearer ' + CFG.SUPABASE_KEY;
  let r;
  try {
    r = await fetch(`${CFG.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(params), signal: ctrl.signal });
  } catch (e) { e.net = true; setOnline(false); throw e; } finally { clearTimeout(t); }
  setOnline(true);
  const txt = await r.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { /* ignore */ }
  if (!r.ok) throw new Error((data && data.message) || ('HTTP_' + r.status));
  if (data && data.error) throw new Error(data.error);
  return data;
}

// ---------------------------------------------------------------- local DB (IndexedDB)
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('dd_shop', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('bills', { keyPath: 'id' }); d.createObjectStore('customers', { keyPath: 'id_card' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = async (st, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(st, mode); const req = fn(t.objectStore(st)); let out; if (req) req.onsuccess = () => { out = req.result; }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }); };
  return { put: (s, v) => run(s, 'readwrite', o => o.put(v)), get: (s, k) => run(s, 'readonly', o => o.get(k)), all: (s) => run(s, 'readonly', o => o.getAll()), del: (s, k) => run(s, 'readwrite', o => o.delete(k)) };
})();

// ---------------------------------------------------------------- เปลี่ยนจากโหมดทดลองเป็นฐานข้อมูลจริง → ล้างข้อมูลทดลองในเครื่อง
(function resetIfBackendChanged() {
  const cur = DEMO ? 'demo' : CFG.SUPABASE_URL;
  let prev = null; try { prev = localStorage.getItem('dd_backend'); } catch (e) { /* ignore */ }
  if ((prev !== null && prev !== cur) || (prev === null && !DEMO)) {
    try { Object.keys(localStorage).filter(k => k.startsWith('dd_') && k !== 'dd_demo_db').forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
    try { indexedDB.deleteDatabase('dd_shop'); } catch (e) { /* ignore */ }
  }
  try { localStorage.setItem('dd_backend', cur); } catch (e) { /* ignore */ }
})();

// ---------------------------------------------------------------- state
const S = {
  device: load('dd_device'),
  session: load('dd_session'),
  settings: load('dd_settings'),
  staffList: load('dd_staff_list', []),
  verifiers: load('dd_verifiers', {}),   // ใช้ตรวจ PIN ตอนออฟไลน์ / ยืนยันบิล
  online: navigator.onLine,
  pending: 0,
  screen: null,
  buy: null,
  buyStep: 1,
  billsDate: bkkDate(),
  loginTab: 'staff',
  loginCode: null,
  pinBuf: ''
};

function saveSession(s) { S.session = s; store('dd_session', s); }
function sessionValid() { return S.session && (Date.now() - S.session.login_at) < (CFG.SESSION_HOURS || 12) * 3600e3; }
const me = () => S.session && S.session.staff;
// ชื่อจริง-นามสกุล (ใช้พิมพ์ในใบรับซื้อ)
const fullNameOf = (st) => !st ? '' : (st.full_name || [st.first_name, st.last_name].filter(Boolean).join(' ')).trim();
const staffFull = (code) => { if (me() && code === me().code && fullNameOf(me())) return fullNameOf(me()); return fullNameOf((S.staffList || []).find(x => x.code === code)); };
const needName = () => !DEMO && S.session && S.session.token && !fullNameOf(me()) && !staffFull(me().code);
const isOwner = () => me() && me().role === 'owner';

async function setVerifier(code, pin) { S.verifiers[code] = await sha(`dd|${S.device ? S.device.secret : ''}|${code}|${pin}`); store('dd_verifiers', S.verifiers); }
async function verifyLocal(code, pin) { const v = S.verifiers[code]; return !!v && v === await sha(`dd|${S.device ? S.device.secret : ''}|${code}|${pin}`); }

// ---------------------------------------------------------------- online status & sync
function setOnline(v) { if (S.online !== v) { S.online = v; renderStatus(); if (v) setTimeout(syncNow, 300); } }
window.addEventListener('online', () => { setOnline(true); });
window.addEventListener('offline', () => setOnline(false));

let syncing = false;
async function updatePending() { let all = []; try { all = await idb.all('bills'); } catch (e) { console.warn('idb', e); } S.pending = all.filter(b => !b.synced || b.xfer).length; renderStatus(); }
async function syncNow() {
  if (syncing) return;
  const tok = S.session && S.session.token;
  if (!tok) { await updatePending(); return; }
  syncing = true;
  try {
    const all = (await idb.all('bills')).filter(b => !b.synced).sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const b of all) {
      try {
        const r = await api('create_bill', { p_token: tok, p_bill: b.payload });
        const cur = await idb.get('bills', b.id) || b;   // อ่านใหม่ เผื่อมีการกด "โอนแล้ว" ระหว่างส่ง
        cur.synced = true; cur.error = null; cur.bill_no = r.bill_no; cur.payload.bill_no = r.bill_no;
        await idb.put('bills', cur);
      } catch (e) {
        if (isNet(e)) break;
        if (e.message === 'SESSION_INVALID') { sessionExpired(); break; }
        b.error = errText(e); await idb.put('bills', b);
      }
    }
    await pushTransfers(tok);
    await pushJobs();
  } finally { syncing = false; await updatePending(); if (S.screen === 'bills') renderBills(); }
}
setInterval(() => { if (S.pending) syncNow(); }, 20000);

// "โอนแล้ว" ที่กดตอนบิลยังไม่ขึ้นระบบ/เน็ตหลุด: เก็บไว้กับบิลในเครื่องแล้วส่งตาม
async function pushTransfers(tok) {
  for (const b of (await idb.all('bills')).filter(b => b.synced && b.xfer)) {
    const x = b.xfer;
    try { await api('mark_bill_transferred', { p_token: tok, p_id: b.id, p_at: x.at, p_slip: x.slip || null, p_by: x.by }); }
    catch (e) { if (isNet(e)) break; if (e.message === 'SESSION_INVALID') { sessionExpired(); break; } toast(`บันทึกการโอนบิล ${b.bill_no} ไม่ได้: ${errText(e)}`, 'err'); }
    const cur = await idb.get('bills', b.id); if (cur) { delete cur.xfer; await idb.put('bills', cur); }
  }
}

function sessionExpired() {
  if (S.session) S.session.token = null;
  saveSession(S.session);
  toast('หมดเวลาเข้าระบบออนไลน์ — บิลยังอยู่ในเครื่อง จะส่งเมื่อเข้าระบบใหม่', 'warn');
  renderStatus();
}

// ---------------------------------------------------------------- UI helpers
function toast(msg, kind = 'ok') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, kind === 'err' ? 5000 : 3000);
}
function modal(html, opts = {}) {
  closeModal();
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.id = 'modal';
  wrap.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  if (!opts.sticky) wrap.addEventListener('click', e => { if (e.target === wrap) closeModal(); });
  document.body.appendChild(wrap);
  const f = wrap.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 30);
  return wrap;
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); }
function busy(btn, on) { if (!btn) return; btn.disabled = on; if (on) { btn.dataset.t = btn.innerHTML; btn.innerHTML = '<span class="spin"></span>'; } else if (btn.dataset.t) btn.innerHTML = btn.dataset.t; }

function renderStatus() {
  const el = $('#status'); if (!el) return;
  const on = S.online;
  el.className = 'status ' + (on ? (S.pending ? 'warn' : 'on') : 'off');
  el.innerHTML = `<span class="dot"></span>${on ? 'ออนไลน์' : 'ออฟไลน์'}${S.pending ? ` · รอส่ง ${S.pending} บิล` : ''}${S.session && !S.session.token && S.screen !== 'login' ? ' · <u>เข้าระบบออนไลน์</u>' : ''}`;
}

// ---------------------------------------------------------------- shell
const NAV = [
  { id: 'buy', label: 'รับซื้อ', icon: 'M12 3v18M5 10l7-7 7 7' },
  { id: 'stock', label: 'สต๊อก/หลอม', icon: 'M3 7l9-4 9 4-9 4-9-4zM3 12l9 4 9-4M3 17l9 4 9-4' },
  { id: 'bills', label: 'สรุปวันนี้', icon: 'M4 19V9M10 19V5M16 19v-7M22 19H2' },
  { id: 'sell', label: 'ขาย', icon: 'M12 21V3M5 14l7 7 7-7' },
  { id: 'pawn', label: 'ตั๋วจำนำ', icon: 'M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM9 7v10' },
  { id: 'more', label: 'เพิ่มเติม', icon: 'M4 6h16M4 12h16M4 18h16' }
];
const icon = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

function shell(title, body) {
  const shop = (S.settings && S.settings.shop) || {};
  const badge = (id) => id === 'more' && isOwner() && S.pendingReq ? `<i class="badge">${S.pendingReq}</i>` : '';
  const tabs = NAV.map(n => `<button class="tab ${S.screen === n.id || (n.id === 'more' && ['more', 'settings', 'staff', 'audit', 'pin', 'requests', 'customers'].includes(S.screen)) ? 'active' : ''}" data-go="${n.id}">${icon(n.icon)}<span>${n.label}</span>${badge(n.id)}</button>`).join('');
  const reqBanner = isOwner() && S.pendingReq && S.screen !== 'requests' ? `<div class="banner warn">⚠️ มีคำขอยกเลิกบิลรออนุมัติ ${S.pendingReq} รายการ <button class="btn sm" data-go="requests">ดู / อนุมัติ</button></div>` : '';
  $('#app').innerHTML = `
  <header class="appbar">
    <div class="brand">${shop.logo ? `<img src="${shop.logo}" alt="">` : '<span class="logo">DD</span>'}<div><b>${esc(shop.name || 'DD หลอมทอง')}</b><small>${esc(shop.branch || '')}${DEMO ? ' · <em>โหมดทดลอง</em>' : ''}</small></div></div>
    <nav class="topnav">${tabs}</nav>
    <div class="who"><button class="bellbtn" id="bellBtn" title="แจ้งเตือน" aria-label="แจ้งเตือน"><svg viewBox="0 0 24 24"><path d="M6 16v-5a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/></svg>${S.notif && S.notif.unread ? `<i class="badge">${S.notif.unread}</i>` : ''}</button><button id="status" class="status"></button><span class="chip">${esc(me().code)} · ${esc(me().nickname)}</span><button class="btn ghost sm" id="logoutBtn">ออก</button></div>
  </header>
  <main class="main">${reqBanner}<h1 class="screen-title">${title}</h1>${body}</main>
  <nav class="bottomnav">${tabs}</nav>`;
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  $('#logoutBtn').onclick = logout;
  $('#bellBtn').onclick = bellPanel;
  $('#status').onclick = () => { if (S.session && !S.session.token) reLoginModal(); else syncNow(); };
  renderStatus();
}

function go(screen) {
  if (!sessionValid()) { S.session = null; store('dd_session', null); return renderLogin(); }
  if (me().must_change_pin && screen !== 'pin') screen = 'pin';
  S.screen = screen;
  window.scrollTo(0, 0);
  ({ buy: renderBuy, bills: renderBills, customers: renderCustomers, more: renderMore, settings: renderSettings, staff: renderStaff, audit: renderAudit, pin: renderPin, requests: renderRequests, stock: renderStock, sell: renderSell, pawn: renderPawn }[screen] || renderBuy)();
  if (screen !== 'pin' && needName()) { setTimeout(nameModal, 100); return; }
  if (screen !== 'pin' && needSig()) { setTimeout(sigGate, 100); return; }
  // เจ้าของเข้าระบบวันแรกของวัน และยังไม่ได้ตั้งราคาวันนี้ → ถามว่าจะใช้ราคาแบบไหน
  if (isOwner() && S.session.token && screen !== 'pin' && S.settings && S.settings.prices && S.settings.prices.date !== bkkDate() && S.priceAsked !== bkkDate()) {
    S.priceAsked = bkkDate(); setTimeout(dailyPriceModal, 200);
  }
}

// ---------------------------------------------------------------- ราคาประจำวัน
function dailyPriceModal() {
  const P = S.settings.prices, last = P.date ? P.date.split('-').reverse().join('/') : 'ยังไม่เคยตั้ง';
  modal(`<h2>ตั้งราคารับซื้อวันนี้</h2>
    <p class="muted">${esc(thDateLong(now()))} · ราคาล่าสุดตั้งเมื่อ ${esc(last)}</p>
    <p><b>วันนี้จะใช้ราคาแบบไหน?</b></p>
    <div class="choice-list">
      <button class="choice" data-pc="assoc"><b>ใช้ราคาสมาคมค้าทองคำ</b><span>ใส่ราคารับซื้อทองรูปพรรณ 96.5% (บาทละ) แล้วระบบคำนวณราคาต่อกรัมให้</span></button>
      <button class="choice" data-pc="manual"><b>ตั้งราคาเองทุกขั้น %</b><span>ไปหน้าตั้งราคา ใส่ราคาต่อกรัมเองทีละขั้น</span></button>
      <button class="choice" data-pc="same"><b>ใช้ราคาเดิมต่อ</b><span>ราคาเหมือนครั้งล่าสุด ไม่เปลี่ยนแปลง</span></button>
    </div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ไว้ทีหลัง</button></div>`, { sticky: true });
  $$('[data-pc]').forEach(b => b.onclick = async () => {
    const c = b.dataset.pc;
    if (c === 'manual') { closeModal(); setTab = 'prices'; go('settings'); return; }
    if (c === 'same') { await savePrices({ ...deepCopy(P), date: bkkDate() }); closeModal(); go(S.screen); return; }
    assocPriceModal();
  });
}
// ดึงราคาประกาศล่าสุดของสมาคมค้าทองคำ: ผ่านเซิร์ฟเวอร์ก่อน ถ้าไม่ได้ใช้โปรแกรมในคอมร้าน
async function fetchAssoc() {
  let err = null;
  if (!DEMO && S.session.token && S.online) {
    try { return { ...(await api('fetch_gold_assoc', { p_token: S.session.token })), via: 'เซิร์ฟเวอร์' }; } catch (e) { err = e; }
  }
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch((CFG.HELPER_URL || 'http://127.0.0.1:8765') + '/goldprice', { signal: ctrl.signal }).then(x => x.json()).finally(() => clearTimeout(t));
    if (r.ok) return { ...r.data, via: 'คอมร้าน' };
    err = new Error(r.error || 'FETCH_FAIL');
  } catch (e) { err = err || new Error('NO_HELPER'); }
  throw err;
}
function assocAsOf(d) {
  if (!d) return '';
  if (d.as_time && /^\d{4}-\d{2}-\d{2}T/.test(d.as_time)) return thDateTime(d.as_time) + (d.seq ? ` (ครั้งที่ ${d.seq})` : '');
  return d.as_of || '';
}
const ASSOC_ERR = { FETCH_FAIL: 'เชื่อมต่อเว็บสมาคมไม่ได้', PARSE_FAIL: 'อ่านราคาจากเว็บสมาคมไม่ได้ (เว็บอาจเปลี่ยนรูปแบบ)', NO_HELPER: 'ดึงราคาไม่ได้ — เปิดโปรแกรมเครื่องอ่านบัตรเวอร์ชันใหม่ในคอมก่อน' };

function assocPriceModal() {
  const P = deepCopy(S.settings.prices), gold = P.metals.gold;
  let data = null, base = (P.assoc && P.assoc.base) || 'orn_buy';
  modal(`<h2>ราคาสมาคมค้าทองคำ</h2>
    <div id="asBox"><div class="center" style="min-height:120px"><span class="spin big"></span></div><p class="muted center-t">กำลังดึงราคาล่าสุดจากเว็บสมาคม...</p></div>
    <label>ใช้ราคาไหนเป็นราคาทอง 96.5%<select id="abase"><option value="orn_buy">รับซื้อทองรูปพรรณ (แนะนำ)</option><option value="bar_buy">รับซื้อทองคำแท่ง</option></select></label>
    <label>ราคาฐาน 96.5% (บาทละ) — แก้เองได้<input id="ap" inputmode="decimal" value="${esc(P.assoc_buy_per_baht || '')}"></label>
    <p id="apg" class="big"></p>
    <label class="switch" ${P.auto && P.auto.on ? 'hidden' : ''}><input type="checkbox" id="aprop"> ปรับราคาขั้น % อื่นของทองตามสัดส่วนด้วย</label>
    <div id="aprev" class="muted sm"></div>
    <div class="row end"><button class="btn ghost" id="apBack">ย้อนกลับ</button><button class="btn ghost" id="apRe">ดึงใหม่</button><button class="btn gold" id="apSave">ใช้ราคานี้</button></div>`, { sticky: true });
  $('#abase').value = base;
  const calcTiers = (p965) => (gold.tiers || []).map(t => ({ pct: t.pct, price: t.pct === 96.5 ? p965 : Math.floor(p965 * t.pct / 96.5 / 10) * 10 }));
  const draw = () => {
    const v = num($('#ap').value), p965 = Math.round(v / 15.244);
    if (autoOn({ ...P, assoc_buy_per_baht: v })) { $('#apg').innerHTML = ''; $('#aprev').innerHTML = 'ราคาตามสูตรอัตโนมัติ: ' + (gold.tiers || []).map(t => `${t.pct}% = <b>${money(autoPrice({ ...P, assoc_buy_per_baht: v }, t.pct))}</b>`).join(' · '); return; }
    $('#apg').innerHTML = v ? `96.5% = <b>${money(p965)}</b> บาท/กรัม` : '';
    $('#aprev').innerHTML = v && $('#aprop').checked ? 'ราคาที่จะใช้: ' + calcTiers(p965).map(t => `${t.pct}% = ${money(t.price)}`).join(' · ') : (v ? 'ขั้น % อื่นใช้ราคาเดิม: ' + (gold.tiers || []).filter(t => t.pct !== 96.5).map(t => `${t.pct}% = ${money(t.price)}`).join(' · ') : '');
  };
  const load = async () => {
    $('#asBox').innerHTML = '<div class="center" style="min-height:120px"><span class="spin big"></span></div><p class="muted center-t">กำลังดึงราคาล่าสุดจากเว็บสมาคม...</p>';
    try {
      data = await fetchAssoc();
      $('#asBox').innerHTML = `<table class="assoc"><thead><tr><th></th><th>รับซื้อ</th><th>ขายออก</th></tr></thead><tbody>
        <tr><td>ทองคำแท่ง 96.5%</td><td>${money(data.bar_buy, 2)}</td><td>${money(data.bar_sell, 2)}</td></tr>
        <tr><td>ทองรูปพรรณ 96.5%</td><td><b>${money(data.orn_buy, 2)}</b></td><td>${money(data.orn_sell, 2)}</td></tr></tbody></table>
        <p class="muted sm">ประกาศ ${esc(assocAsOf(data) || '-')} · ดึงผ่าน${esc(data.via)} · goldtraders.or.th</p>`;
      $('#ap').value = data[$('#abase').value]; draw();
    } catch (e) {
      $('#asBox').innerHTML = `<div class="banner warn">${esc(ASSOC_ERR[e.message] || errText(e))} — ใส่ราคาเองในช่องด้านล่างได้</div>`;
    }
  };
  $('#abase').onchange = () => { if (data) { $('#ap').value = data[$('#abase').value]; } draw(); };
  $('#ap').oninput = draw; $('#aprop').onchange = draw; draw(); load();
  $('#apRe').onclick = load;
  $('#apBack').onclick = dailyPriceModal;
  $('#apSave').onclick = async (ev) => {
    const v = num($('#ap').value); if (!v) return toast('ใส่ราคาสมาคม', 'err');
    const p965 = Math.round(v / 15.244);
    P.assoc_mode = true; P.assoc_buy_per_baht = v; P.date = bkkDate();
    P.assoc = data ? { bar_buy: data.bar_buy, bar_sell: data.bar_sell, orn_buy: data.orn_buy, orn_sell: data.orn_sell, as_of: assocAsOf(data), base: $('#abase').value } : { base: $('#abase').value, manual: true };
    if ($('#aprop').checked) gold.tiers = calcTiers(p965);
    if (!gold.tiers.some(t => t.pct === 96.5)) gold.tiers.push({ pct: 96.5, price: p965 });
    gold.tiers.forEach(t => { if (t.pct === 96.5) t.price = p965; });
    applyAuto(P); const bad = badTiers(P);
    if (bad.length) { $('#aprev').innerHTML = `<div class="banner warn" style="background:var(--bad-l);color:var(--bad)">⚠️ ${esc(bad.join(' · '))} — ติ๊ก "ปรับราคาขั้น % อื่น" หรือแก้ราคาในหน้าตั้งค่าก่อน</div>`; return toast('ราคาตั้งผิดขั้น ยังไม่บันทึก', 'err'); }
    busy(ev.target, true);
    if (await savePrices(P)) { closeModal(); go(S.screen); } else busy(ev.target, false);
  };
}
async function savePrices(P) {
  try { await api('save_setting', { p_token: S.session.token, p_key: 'prices', p_value: P }); S.settings.prices = P; store('dd_settings', S.settings); toast('ตั้งราคาวันนี้แล้ว'); return true; }
  catch (e) { toast(errText(e), 'err'); return false; }
}

// ---------------------------------------------------------------- boot
async function boot() {
  $('#app').innerHTML = '<div class="center"><span class="spin big"></span></div>';
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  await updatePending();
  if (!S.device) {
    try { const st = await api('setup_status'); return st.has_owner ? renderRegister() : renderSetup(); }
    catch (e) { return renderFatal(isNet(e) ? 'ครั้งแรกต้องต่ออินเทอร์เน็ตเพื่อลงทะเบียนเครื่อง' : errText(e)); }
  }
  if (sessionValid()) {
    if (S.session.token) api('get_settings', { p_token: S.session.token }).then(r => { applySettings(r.settings, r.server_time); if (!me().must_change_pin && !needName() && needSig()) sigGate(); }).catch(e => { if (e.message === 'SESSION_INVALID') sessionExpired(); });
    setTimeout(pollPending, 1500);
    return go(isOwner() && location.hash === '#requests' ? 'requests' : (isOwner() ? 'bills' : 'buy'));
  }
  renderLogin();
}
function applySettings(st, serverTime) {
  if (st) { S.settings = st; S.setFresh = true; store('dd_settings', st); setTimeout(restoreSigs, 3000); }
  if (serverTime) { clockOffset = new Date(serverTime).getTime() - Date.now(); store('dd_clock_offset', clockOffset); }
}
function renderFatal(msg) { $('#app').innerHTML = `<div class="center col"><div class="logo xl">DD</div><p class="muted">${esc(msg)}</p><button class="btn" onclick="location.reload()">ลองใหม่</button></div>`; }

// ---------------------------------------------------------------- first-time setup
function renderSetup() {
  $('#app').innerHTML = `<div class="auth"><div class="auth-card">
    <div class="auth-head"><span class="logo">DD</span><div><h1>ตั้งค่าร้านครั้งแรก</h1><p class="muted">สร้างบัญชีเจ้าของ OWN01</p></div></div>
    ${DEMO ? '<p class="note">โหมดทดลอง: ข้อมูลเก็บในเครื่องนี้เท่านั้น ใส่ค่า Supabase ใน config.js เมื่อพร้อมใช้จริง</p>' : ''}
    <label>ชื่อเล่นเจ้าของ<input id="nick" value="นาย" maxlength="20"></label>
    <label>ตั้ง PIN เจ้าของ (ตัวเลข 6 หลัก)<input id="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label>
    <label>ใส่ PIN อีกครั้ง<input id="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label>
    <button class="btn gold block" id="go">สร้างบัญชีเจ้าของ</button></div></div>`;
  $('#go').onclick = async (ev) => {
    const nick = $('#nick').value.trim(), p1 = $('#p1').value, p2 = $('#p2').value;
    if (!nick) return toast('ใส่ชื่อเล่น', 'err');
    if (!/^\d{6}$/.test(p1)) return toast(ERR.PIN_FORMAT_6, 'err');
    if (p1 !== p2) return toast('PIN สองช่องไม่ตรงกัน', 'err');
    busy(ev.target, true);
    try { await api('setup_owner', { p_nickname: nick, p_pin: p1 }); toast('สร้างบัญชีเจ้าของแล้ว'); renderRegister('OWN01'); }
    catch (e) { toast(errText(e), 'err'); busy(ev.target, false); }
  };
}

function renderRegister(code) {
  $('#app').innerHTML = `<div class="auth"><div class="auth-card">
    <div class="auth-head"><span class="logo">DD</span><div><h1>ลงทะเบียนเครื่องนี้</h1><p class="muted">ทำครั้งเดียวต่อเครื่อง ต้องใช้ PIN เจ้าของ</p></div></div>
    <label>ชื่อเครื่อง<input id="dname" placeholder="เช่น คอมเคาน์เตอร์ / มือถือนาย" value="${/Mobi/.test(navigator.userAgent) ? 'มือถือ' : 'คอมเคาน์เตอร์'}"></label>
    <label>รหัสเจ้าของ<input id="ocode" value="${esc(code || 'OWN01')}" style="text-transform:uppercase"></label>
    <label>PIN เจ้าของ<input id="opin" type="password" inputmode="numeric" maxlength="6"></label>
    <button class="btn gold block" id="go">ลงทะเบียนเครื่อง</button></div></div>`;
  $('#go').onclick = async (ev) => {
    busy(ev.target, true);
    try {
      const r = await api('register_device', { p_owner_code: $('#ocode').value.trim().toUpperCase(), p_pin: $('#opin').value, p_name: $('#dname').value.trim() || 'เครื่อง' });
      S.device = { device_id: r.device_id, secret: r.secret, name: r.name }; store('dd_device', S.device);
      toast(`ลงทะเบียนแล้ว เครื่อง ${r.device_id}`); renderLogin();
    } catch (e) { toast(errText(e), 'err'); busy(ev.target, false); }
  };
}

// ---------------------------------------------------------------- login
async function renderLogin() {
  S.screen = 'login'; S.pinBuf = '';
  try { const l = await api('staff_list', { p_device: S.device.device_id, p_secret: S.device.secret }); S.staffList = l; store('dd_staff_list', l); }
  catch (e) {
    if (e.message === 'DEVICE_INVALID') { store('dd_device', null); S.device = null; return boot(); }
  }
  const shop = (S.settings && S.settings.shop) || {};
  const staff = S.staffList.filter(s => s.role === 'staff'), owners = S.staffList.filter(s => s.role === 'owner');
  const list = S.loginTab === 'owner' ? owners : staff;
  if (!list.some(s => s.code === S.loginCode)) S.loginCode = (list[0] || {}).code || null;
  const len = S.loginTab === 'owner' ? 6 : 4;
  $('#app').innerHTML = `<div class="auth"><div class="auth-card ${S.loginTab === 'owner' ? 'dark' : ''}">
    <div class="auth-head">${shop.logo ? `<img class="logo-img" src="${shop.logo}" alt="">` : '<span class="logo">DD</span>'}<div><h1>${esc(shop.name || 'DD หลอมทอง')}</h1><p class="muted">${esc(shop.name2 || '')} · ${esc(shop.branch || '')} · เครื่อง ${esc(S.device.device_id)}</p></div></div>
    <div class="seg"><button data-tab="staff" class="${S.loginTab === 'staff' ? 'on' : ''}">พนักงาน (DD)</button><button data-tab="owner" class="${S.loginTab === 'owner' ? 'on' : ''}">เจ้าของ (OWN)</button></div>
    <label>เลือกรหัส<select id="code">${list.map(s => `<option value="${esc(s.code)}" ${s.code === S.loginCode ? 'selected' : ''}>${esc(s.code)}-${esc(s.nickname)}</option>`).join('') || '<option value="">— ยังไม่มีพนักงาน —</option>'}</select></label>
    <div class="pin-dots" aria-label="PIN">${Array.from({ length: len }, (_, i) => `<span class="${i < S.pinBuf.length ? 'f' : ''}"></span>`).join('')}</div>
    <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="del" class="soft">ลบ</button><button data-k="0">0</button><button data-k="ok" class="go">เข้า</button></div>
    ${S.online ? '' : '<p class="note warn">ออฟไลน์ — เข้าได้เฉพาะรหัสที่เคยเข้าในเครื่องนี้</p>'}
    ${DEMO ? '<p class="note">โหมดทดลอง</p>' : ''}
  </div></div>`;
  $$('[data-tab]').forEach(b => b.onclick = () => { S.loginTab = b.dataset.tab; S.loginCode = null; renderLogin(); });
  $('#code').onchange = (e) => { S.loginCode = e.target.value; S.pinBuf = ''; drawDots(); };
  const drawDots = () => $$('.pin-dots span').forEach((d, i) => d.classList.toggle('f', i < S.pinBuf.length));
  const press = (k) => {
    if (k === 'del') S.pinBuf = S.pinBuf.slice(0, -1);
    else if (k === 'ok') return doLogin();
    else if (S.pinBuf.length < len) S.pinBuf += k;
    drawDots(); if (S.pinBuf.length === len) doLogin();
  };
  $$('.pinpad button').forEach(b => b.onclick = () => press(b.dataset.k));
  document.onkeydown = (e) => { if (S.screen !== 'login') return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter') press('ok'); };
}

let loggingIn = false;
async function doLogin() {
  const code = S.loginCode, pin = S.pinBuf;
  if (!code || loggingIn) return;
  loggingIn = true;
  try {
    const r = await api('login', { p_device: S.device.device_id, p_secret: S.device.secret, p_code: code, p_pin: pin });
    applySettings(r.settings, r.server_time);
    await setVerifier(code, pin);
    saveSession({ token: r.token, staff: r.staff, login_at: Date.now() });
    toast(`สวัสดี ${r.staff.nickname}`);
    syncNow();
    setTimeout(pollPending, 800);
    go(r.staff.must_change_pin ? 'pin' : (r.staff.role === 'owner' ? (location.hash === '#requests' ? 'requests' : 'bills') : 'buy'));
  } catch (e) {
    if (isNet(e)) {
      if (await verifyLocal(code, pin)) {
        const st = S.staffList.find(s => s.code === code) || { code, nickname: code, role: 'staff' };
        saveSession({ token: null, staff: { ...st, must_change_pin: false }, login_at: Date.now(), offline: true });
        toast('เข้าระบบแบบออฟไลน์ — บิลจะส่งขึ้นระบบเมื่อมีเน็ต', 'warn');
        go(st.role === 'owner' ? 'bills' : 'buy');
      } else { toast(S.verifiers[code] ? ERR.PIN_WRONG : ERR.OFFLINE_LOGIN, 'err'); S.pinBuf = ''; $$('.pin-dots span').forEach(d => d.classList.remove('f')); }
    } else {
      toast(errText(e), 'err'); S.pinBuf = ''; $$('.pin-dots span').forEach(d => d.classList.remove('f'));
    }
  } finally { loggingIn = false; }
}

async function logout() {
  if (S.buy && S.buy.items.length && !confirm('มีบิลที่ยังไม่บันทึก ออกจากระบบเลยไหม?')) return;
  const tok = S.session && S.session.token;
  if (tok && !S.pending) api('logout', { p_token: tok }).catch(() => { });
  saveSession(null); S.buy = null; S.loginTab = 'staff'; S.notif = null; S.notifOk = undefined; const sg = $('#sigGate'); if (sg) sg.remove(); const am = $('#ackModal'); if (am) am.remove();
  renderLogin();
}

function reLoginModal() {
  const st = me();
  modal(`<h2>เข้าระบบออนไลน์</h2><p class="muted">ใส่ PIN ของ ${esc(st.code)}-${esc(st.nickname)} เพื่อส่งบิลที่ค้างขึ้นระบบ</p>
    <input id="rp" type="password" inputmode="numeric" maxlength="6" autofocus class="pin-input">
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ไว้ก่อน</button><button class="btn" id="rgo">ยืนยัน</button></div>`);
  $('#rgo').onclick = async (ev) => {
    busy(ev.target, true);
    try {
      const r = await api('login', { p_device: S.device.device_id, p_secret: S.device.secret, p_code: st.code, p_pin: $('#rp').value });
      applySettings(r.settings, r.server_time); await setVerifier(st.code, $('#rp').value);
      saveSession({ token: r.token, staff: r.staff, login_at: S.session.login_at });
      closeModal(); toast('เชื่อมต่อแล้ว กำลังส่งบิล'); syncNow();
    } catch (e) { toast(errText(e), 'err'); busy(ev.target, false); }
  };
}

// ---------------------------------------------------------------- pricing
function metals() { return (S.settings && S.settings.prices && S.settings.prices.metals) || {}; }
// ฐานข้อมูลไม่รักษาลำดับ key จึงเรียงเอง: ทอง เงิน นาก แพลทินัม แล้วตามด้วยอื่นๆ
const METAL_ORDER = ['gold', 'silver', 'nak', 'platinum'];
// โลหะที่ลบแล้ว (off) ซ่อนจากหน้าจอ แต่ยังเก็บชื่อไว้ให้บิล/สต๊อกเก่า — all = true คือเอาที่ซ่อนด้วย
function metalEntries(obj, all) { obj = obj || metals(); return Object.entries(obj).filter(x => all || !x[1].off).sort((a, b) => { const ia = METAL_ORDER.indexOf(a[0]), ib = METAL_ORDER.indexOf(b[0]); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0]); }); }
// ราคาทองอัตโนมัติ: คิดย้อนจากราคาที่ร้านขายต่อได้
const autoOn = (P) => !!(P && P.auto && P.auto.on && num(P.auto.pay) > 0 && num(P.assoc_buy_per_baht) > 0);
function autoPrice(P, pct) {
  const pure = num(P.assoc_buy_per_baht) / 15.244 / 0.965, a = P.auto;
  return Math.max(0, Math.floor((pure * num(pct) / 100 * num(a.pay) / 100 * (1 - num(a.profit) / 100) - num(a.melt)) / 10 + 1e-9) * 10);
}
const applyAuto = (P) => { if (autoOn(P) && P.metals.gold) P.metals.gold.tiers = (P.metals.gold.tiers || []).map(t => ({ ...t, price: autoPrice(P, t.pct) })); return P; };
// หาขั้นที่ % ต่ำกว่าแต่ราคาแพงกว่า (ตั้งผิด = ร้านจ่ายเกิน)
function badTiers(P) {
  const out = [];
  metalEntries(P.metals).forEach(([k, m]) => { const t = tiersFor(k, P).filter(x => x.price > 0); for (let i = 1; i < t.length; i++) if (t[i - 1].price > t[i].price) out.push(`${m.label} ${t[i - 1].pct}% (${money(t[i - 1].price)}) แพงกว่า ${t[i].pct}% (${money(t[i].price)})`); });
  return out;
}
function tiersFor(metal, P) {
  P = P || S.settings.prices; const m = (P.metals || {})[metal]; if (!m) return [];
  if (metal === 'gold' && autoOn(P)) return (m.tiers || []).map(x => ({ pct: num(x.pct), price: autoPrice(P, x.pct) })).filter(x => x.pct > 0).sort((a, b) => a.pct - b.pct);
  let t = (m.tiers || []).map(x => ({ pct: num(x.pct), price: num(x.price) })).filter(x => x.pct > 0);
  if (metal === 'gold' && P.assoc_mode && num(P.assoc_buy_per_baht) > 0) {
    const p965 = Math.round(num(P.assoc_buy_per_baht) / 15.244);
    t = t.filter(x => x.pct !== 96.5).concat([{ pct: 96.5, price: p965 }]);
  }
  return t.sort((a, b) => a.pct - b.pct);
}
// ขาดจากขั้นบนไม่เกินค่านี้ (%) ให้ใช้ราคาขั้นบน เช่น 96.43 → ราคาขั้น 96.5
const snapTol = () => { const v = S.settings && S.settings.prices && S.settings.prices.snap_tol; return v == null || v === '' ? 0.2 : Math.max(0, num(v)); };
function snapNote(metal, pct) {
  pct = num(pct); const t = tiersFor(metal); if (!pct || S.settings.prices.rule === 'avg' || t.some(x => x.pct === pct)) return '';
  const up = t.find(x => x.pct > pct); if (!up || up.pct - pct > snapTol() + 1e-9) return '';
  return `${pct}% ขาดขั้น ${up.pct}% แค่ ${+(up.pct - pct).toFixed(2)} → คิดราคาขั้น ${up.pct}% (${money(up.price)}/ก.)`;
}
function priceFor(metal, pct) {
  pct = num(pct); const t = tiersFor(metal); if (!t.length || !pct) return 0;
  const exact = t.find(x => x.pct === pct); if (exact) return exact.price;
  const lower = t.filter(x => x.pct < pct).pop(), upper = t.find(x => x.pct > pct);
  if (upper && S.settings.prices.rule !== 'avg' && upper.pct - pct <= snapTol() + 1e-9) return upper.price;   // ขาดนิดเดียว → ใช้ราคาขั้นบน
  if (!lower) return 0;                     // ต่ำกว่าขั้นต่ำสุด → ให้พนักงานใส่ราคาเอง
  if (!upper) return lower.price;
  if (S.settings.prices.rule === 'avg') return Math.round(lower.price + (upper.price - lower.price) * (pct - lower.pct) / (upper.pct - lower.pct));
  return lower.price;
}
function roundAmt(v) { const r = num(S.settings.prices.round) || 1; return Math.floor(v / r) * r; }

const DEST_LABEL = { lump: 'หลอมแล้ว (ก้อนย่อย)', melt: 'ยังไม่หลอม', whole: 'ขายทั้งชิ้น' };
const JOB_DEST = { lump: '🔥 หลอมก่อนซื้อ', melt: 'ซื้อเลย (ยังไม่หลอม)', whole: 'ขายทั้งชิ้น' };
// ---------------------------------------------------------------- BUY
function newBuy() {
  const first = (metalEntries()[0] || ['gold'])[0];
  return { id: uuid(), opened_at: now().toISOString(), job_no: null, status: 'quoted', isNew: true, customer: null, items: [], cash: null, note: '', acct: null, fee: 0, entry: newEntry(first) };
}
function newEntry(first) {
  first = first || (metalEntries()[0] || ['gold'])[0];
  return { metal: first, kind: (metals()[first] || {}).kinds ? metals()[first].kinds[0] : '', pct: '', weight: '', price: '', amount: '', priceEdited: false, amountEdited: false, destination: 'lump', pre_weight: '' };
}
const buyTotal = () => S.buy.items.reduce((s, i) => s + num(i.amount), 0);

function renderBuy() {
  if (!S.buy || S.buyView === 'board') return renderBoard();
  if (S.buy.status !== 'quoted') return renderJobStage();
  const B = S.buy, c = B.customer, M = metals(), e = B.entry, total = buyTotal();
  const cash = B.cash == null ? total : Math.min(num(B.cash), total), transfer = total - cash;
  const pricesDate = S.settings.prices.date;
  const stale = pricesDate !== bkkDate();
  const tiers = tiersFor(e.metal);
  shell('รับซื้อ', `
  ${!stale && isOwner() ? `<div class="banner info"><span>ราคาวันนี้ตั้งแล้ว${assocLine()}</span> <button class="btn sm ghost" id="setTodayPrice">เปลี่ยนราคา</button></div>` : ''}
  ${stale && isOwner() ? `<div class="banner warn">ราคายังไม่ได้อัปเดตวันนี้ <button class="btn sm" id="setTodayPrice">ตั้งราคาวันนี้</button></div>` : stale ? '<div class="banner warn">ราคายังไม่ได้อัปเดตวันนี้ — แจ้งเจ้าของ</div>' : ''}
  ${badTiers(S.settings.prices).map(x => `<div class="banner warn" style="background:var(--bad-l);color:var(--bad)">⚠️ ราคาตั้งผิดขั้น: ${esc(x)} — ${isOwner() ? 'แก้ก่อนรับซื้อ <button class="btn sm" data-fixprice>ไปแก้ราคา</button>' : 'แจ้งเจ้าของก่อนรับซื้อ'}</div>`).join('')}
  ${jobHead(B)}
  <div class="stepper"><button data-step="1" class="${S.buyStep === 1 ? 'on' : ''} ${c ? 'done' : ''}">1 ผู้ขาย</button><button data-step="2" class="${S.buyStep === 2 ? 'on' : ''} ${B.items.length ? 'done' : ''}">2 รายการ</button><button data-step="3" class="${S.buyStep === 3 ? 'on' : ''}">3 ตีราคา</button></div>
  <div class="buy-grid" data-step="${S.buyStep}">
    <section class="card" data-card="1">
      <div class="card-h"><h2>ผู้ขาย</h2><span class="muted sm">${esc(thDateLong(now()))} · <span id="clock">${thTime(now())}</span></span></div>
      ${c ? `
        <div class="seller">
          ${c.photo ? `<img src="data:image/jpeg;base64,${c.photo}" alt="รูปจากบัตร">` : '<div class="nophoto">ไม่มีรูป</div>'}
          <div class="seller-info"><b class="big">${esc(c.name)}</b>
            <span>เลขบัตร ${esc(fmtId(c.id_card))}</span>
            ${c.birth ? `<span>เกิด ${esc(c.birth)}${c.gender ? ' · ' + esc(c.gender) : ''}</span>` : ''}
            ${c.address ? `<span class="muted sm">${esc(c.address)}</span>` : ''}
            ${c.card_expire ? `<span class="${cardExpired(c.card_expire) ? 'bad' : 'muted sm'}">บัตรหมดอายุ ${esc(c.card_expire)}${cardExpired(c.card_expire) ? ' — บัตรหมดอายุแล้ว!' : ''}</span>` : ''}
            ${c.bill_count ? `<span class="pill">ลูกค้าเก่า · ขายแล้ว ${c.bill_count} ครั้ง</span>` : '<span class="pill new">ลูกค้าใหม่</span>'}
          </div>
        </div>
        <label>เบอร์โทร<input id="phone" inputmode="tel" value="${esc(c.phone || '')}" placeholder="ไม่บังคับ"></label>
        <div class="row"><button class="btn ghost" id="readCard">อ่านบัตรใหม่</button><button class="btn ghost" id="clearCust">เปลี่ยนผู้ขาย</button></div>
      ` : `
        <button class="btn gold block xl" id="readCard">${icon('M3 5h18v14H3zM7 9h4M7 13h6M15 9h2v4h-2z')} อ่านบัตรประชาชน</button>
        <p class="muted center-t sm" id="cardHint">เสียบบัตรที่เครื่องอ่าน แล้วกดปุ่ม</p>
        <div class="row"><button class="btn ghost grow" id="findCust">ค้นหาลูกค้าเก่า</button><button class="btn ghost grow" id="manualCust">กรอกเอง</button></div>
      `}
      <button class="btn block next-step" data-next="2" ${c ? '' : 'disabled'}>ถัดไป: รายการ</button>
    </section>

    <section class="card" data-card="2">
      <div class="card-h"><h2>รายการ</h2><span class="muted sm">${B.items.length} รายการ</span></div>
      <div class="seg metal">${metalEntries(M).map(([k, m]) => `<button data-metal="${k}" class="${e.metal === k ? 'on' : ''}">${esc(m.label)}</button>`).join('')}</div>
      <div class="chips">${(M[e.metal] && M[e.metal].kinds || []).filter(k => k.trim() !== 'อื่นๆ').map(k => `<button data-kind="${esc(k)}" class="${e.kind === k ? 'on' : ''}">${esc(k)}</button>`).join('')}<button data-kind="__other" class="${e.kind === '__other' ? 'on' : ''}">อื่นๆ…</button></div>
      <div id="kindOtherRow" ${e.kind === '__other' ? '' : 'hidden'}><label>ระบุชื่อชิ้นงาน<input id="kindOther" maxlength="40" placeholder="เช่น พระทองคำ, ตะขอ, จี้เพชรหลุด" value="${esc(e.kindOther || '')}"></label></div>
      <div id="xrBox" data-xr="pre"></div>
      <div class="lbl">เปอร์เซ็นต์ (%) <span class="muted sm">${e.destination === 'lump' ? '· ก่อนหลอม' : ''}</span></div>
      <div class="chips pct">${tiers.map(t => `<button data-pct="${t.pct}" class="${num(e.pct) === t.pct ? 'on' : ''}">${t.pct}%<small>${money(t.price)}</small></button>`).join('')}
        <input id="pct" inputmode="decimal" placeholder="ใส่เอง" value="${esc(e.pct)}" class="pct-in"></div>
      <div class="snap-note" id="snapNote">${esc(snapNote(e.metal, e.pct))}</div>
      <div class="grid3">
        <label>น้ำหนัก (กรัม)${e.destination === 'lump' ? ' ก่อนหลอม' : ''}<input id="weight" inputmode="decimal" value="${esc(e.weight)}" placeholder="0.00"></label>
        <label>ราคา/กรัม<input id="price" inputmode="decimal" value="${esc(e.price)}" placeholder="0" class="${e.priceEdited ? 'edited' : ''}"></label>
        <label>เป็นเงิน<input id="amount" inputmode="decimal" value="${esc(e.amount)}" placeholder="0" class="${e.amountEdited ? 'edited' : ''}"></label>
      </div>
      <div class="seg dest">${['lump', 'melt', 'whole'].map(d => `<button data-dest="${d}" class="${e.destination === d ? 'on' : ''}">${JOB_DEST[d]}</button>`).join('')}</div>
      <button class="btn block" id="addItem">+ เพิ่มรายการ</button>
      <div class="items">${B.items.map((it, i) => `
        <div class="item"><div><b>${esc(M[it.metal] ? M[it.metal].label : it.metal)} ${esc(it.pct)}%</b> · ${esc(it.kind)}<br><span class="muted sm">${gram(it.weight)} ก. × ${money(it.price_per_g)} · ${JOB_DEST[it.destination] || ''}</span></div>
        <div class="right"><b>${money(it.amount)}</b><button class="x" data-del="${i}" aria-label="ลบ">✕</button></div></div>`).join('') || '<p class="muted center-t sm">ยังไม่มีรายการ</p>'}</div>
      <div class="sum"><span>รวม</span><b>${money(total)} บาท</b></div>
      <button class="btn block next-step" data-next="3" ${B.items.length ? '' : 'disabled'}>ถัดไป: ตีราคา</button>
    </section>

    <section class="card" data-card="3">
      <div class="card-h"><h2>ตีราคาเบื้องต้น</h2></div>
      <div class="total-box"><span>ราคาเบื้องต้น</span><b>${money(total)}</b><small>บาท</small></div>
      ${B.items.some(i => i.destination === 'lump') ? '<div class="banner info" style="display:block">ราคาเบื้องต้นยังไม่ใช่ราคาจริง — ของที่ "หลอมก่อนซื้อ" คิดราคาจริงจากน้ำหนักและ % หลังหลอม</div>' : ''}
      <label>หมายเหตุ<input id="note" value="${esc(B.note)}" placeholder="ไม่บังคับ"></label>
      <div class="row"><button class="btn ghost grow" id="jbQuote" ${B.items.length ? '' : 'disabled'}>🖨 ใบตีราคา</button><button class="btn ghost grow danger-t" id="jbDecline" ${B.isNew && !B.items.length ? 'disabled' : ''}>✕ ลูกค้าไม่ขาย</button></div>
      ${B.items.length && c ? `<button class="btn ghost block" id="jbFile" style="margin-bottom:8px">${consentOk(B, 'file') ? '✓ ลูกค้ายินยอมให้ฝนแล้ว · ดูใบ' : '✍️ ต้องฝนเปิดผิวก่อนตีราคา → ให้ลูกค้าเซ็นยินยอม'}</button>` : ''}
      <button class="btn gold block xl" id="jbAgree" ${c && B.items.length ? '' : 'disabled'}>${B.items.some(i => i.destination === 'lump') ? '✓ ลูกค้าตกลง → เซ็นยินยอมหลอม' : '✓ ลูกค้าตกลง → ไปขั้นราคา'}</button>
      <button class="btn ghost block" id="jbSave" ${c ? '' : 'disabled'}>💾 พักงานไว้ก่อน (กลับกระดาน)</button>
      ${!c ? '<p class="muted sm center-t">ยังไม่มีผู้ขาย</p>' : !B.items.length ? '<p class="muted sm center-t">ยังไม่มีรายการ</p>' : ''}
    </section>
  </div>`);
  bindBuy();
}
function assocLine() {
  const P = S.settings.prices, A = P.assoc;
  if (!P.assoc_mode) return ' · ตั้งราคาเอง';
  if (A && A.orn_buy) return ` · สมาคม${A.as_of ? ' (' + esc(A.as_of) + ')' : ''}: แท่ง รับ ${money(A.bar_buy)} / ขาย ${money(A.bar_sell)} · รูปพรรณ รับ ${money(A.orn_buy)} / ขาย ${money(A.orn_sell)}`;
  return ` · ฐาน 96.5% ${money(P.assoc_buy_per_baht)} บาท/บาททอง`;
}
function cardExpired(exp) { const m = String(exp).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (!m) return false; let y = +m[3]; if (y > 2400) y -= 543; return new Date(y, +m[2] - 1, +m[1]) < now(); }

function bindBuy() {
  const B = S.buy, e = B.entry;
  const stp = $('#setTodayPrice'); if (stp) stp.onclick = dailyPriceModal;
  $$('[data-fixprice]').forEach(b => b.onclick = () => { setTab = 'prices'; go('settings'); });
  $$('.stepper [data-step]').forEach(b => b.onclick = () => { S.buyStep = +b.dataset.step; renderBuy(); });
  $$('[data-next]').forEach(b => b.onclick = () => { S.buyStep = +b.dataset.next; renderBuy(); });
  const rc = $('#readCard'); if (rc) rc.onclick = () => readCard();
  const fc = $('#findCust'); if (fc) fc.onclick = () => customerSearchModal(c => { setCustomer(c); });
  const mc = $('#manualCust'); if (mc) mc.onclick = manualCustomerModal;
  const cc = $('#clearCust'); if (cc) cc.onclick = () => { B.customer = null; renderBuy(); };
  const ph = $('#phone'); if (ph) ph.oninput = () => { B.customer.phone = ph.value.trim(); };

  $$('[data-metal]').forEach(b => b.onclick = () => { e.metal = b.dataset.metal; e.kind = (metals()[e.metal].kinds || []).filter(k => k.trim() !== 'อื่นๆ')[0] || '__other'; e.pct = ''; e.xrf = null; e.priceEdited = false; e.amountEdited = false; e.price = ''; e.amount = ''; renderBuy(); });
  $$('[data-kind]').forEach(b => b.onclick = () => { e.kind = b.dataset.kind; $$('[data-kind]').forEach(x => x.classList.toggle('on', x === b));
    const row = $('#kindOtherRow'); if (row) { row.hidden = e.kind !== '__other'; if (e.kind === '__other') $('#kindOther').focus(); } });
  if ($('#kindOther')) $('#kindOther').oninput = (ev) => { e.kindOther = ev.target.value; };
  $$('[data-dest]').forEach(b => b.onclick = () => { e.destination = b.dataset.dest; renderBuy(); });
  $$('[data-pct]').forEach(b => b.onclick = () => { e.pct = b.dataset.pct; e.xrf = null; $('#pct').value = e.pct; $$('[data-pct]').forEach(x => x.classList.toggle('on', x === b)); e.priceEdited = false; recalc(); $('#weight').focus(); });
  $('#pct').oninput = (ev) => { e.pct = ev.target.value; e.xrf = null; $$('[data-pct]').forEach(x => x.classList.toggle('on', num(x.dataset.pct) === num(e.pct))); e.priceEdited = false; recalc(); };
  $('#weight').oninput = (ev) => { e.weight = ev.target.value; recalc(); };
  $('#price').oninput = (ev) => { e.price = ev.target.value; e.priceEdited = true; ev.target.classList.add('edited'); e.amountEdited = false; recalc(); };
  $('#amount').oninput = (ev) => { e.amount = ev.target.value; e.amountEdited = true; ev.target.classList.add('edited'); };
  $('#weight').onkeydown = (ev) => { if (ev.key === 'Enter') addItem(); };
  $('#addItem').onclick = addItem;
  $$('[data-del]').forEach(b => b.onclick = () => { B.items.splice(+b.dataset.del, 1); B.cash = null; renderBuy(); });

  $('#note').oninput = (ev) => { B.note = ev.target.value; };
  xrMount($('#xrBox'), () => e.metal, (pct, x) => {
    e.pct = String(pct); e.xrf = x; $('#pct').value = e.pct; $$('[data-pct]').forEach(b => b.classList.toggle('on', num(b.dataset.pct) === pct));
    e.priceEdited = false; e.amountEdited = false; recalc(); $('#weight').focus();
  }, null, () => ({ t: B.opened_at || B.created_at, msg: 'ผลนี้วัดก่อนเปิดงานนี้ — ถ้าเป็นของลูกค้าคนก่อน ให้วัดชิ้นนี้ใหม่', ask: `ผลนี้วัดก่อนเปิดงานนี้\nใช่ชิ้นงานของ ${B.customer ? B.customer.name : 'ลูกค้าคนนี้'} แน่ไหม?` }));
  bindJobHead();
  $('#jbQuote').onclick = () => printQuote(B);
  $('#jbDecline').onclick = () => declineJob(B);
  const cf = $('#jbFile'); if (cf) cf.onclick = async () => { if (B.consent && consentOk(B, 'file')) return consentView(B, 'file'); if (await askConsent(B, 'file')) { await saveJob(B, 'consent_file'); renderBuy(); } };
  $('#jbSave').onclick = async () => { await saveJob(B, B.isNew ? 'new' : ''); S.buyView = 'board'; renderBuy(); };
  $('#jbAgree').onclick = async () => {
    const melt = B.items.some(i => i.destination === 'lump');
    if (melt && !consentOk(B, 'melt') && !(await askConsent(B, 'melt'))) return;
    B.status = melt ? 'melting' : 'priced';
    if (!melt) B.items.forEach(it => { it.final = true; });
    await saveJob(B, melt ? 'agree_melt' : 'agree');
    toast(melt ? `ส่งหลอม ${B.job_no} แล้ว` : 'ไปขั้นราคาและวิธีรับเงิน'); renderBuy();
  };
}
function recalc() {
  const e = S.buy.entry;
  if ($('#snapNote')) $('#snapNote').textContent = snapNote(e.metal, e.pct);
  if (!e.priceEdited) { const p = priceFor(e.metal, e.pct); e.price = p ? String(p) : ''; $('#price').value = e.price; $('#price').classList.remove('edited'); }
  if (!e.amountEdited) { const a = roundAmt(num(e.weight) * num(e.price)); e.amount = a ? String(a) : ''; $('#amount').value = e.amount; $('#amount').classList.remove('edited'); }
}
function addItem() {
  const e = S.buy.entry;
  if (!num(e.pct) || num(e.pct) > 100) return toast('ใส่เปอร์เซ็นต์ให้ถูกต้อง', 'err');
  if (!num(e.weight)) return toast('ใส่น้ำหนัก', 'err');
  if (!num(e.amount)) return toast('ยังไม่มีราคา — ใส่ราคา/กรัมเอง หรือให้เจ้าของตั้งราคา %', 'err');
  const kind = e.kind === '__other' ? String(e.kindOther || '').trim() : e.kind;
  if (e.kind === '__other' && !kind) { toast('ระบุชื่อชิ้นงาน (เช่น พระทองคำ)', 'err'); const k = $('#kindOther'); if (k) k.focus(); return; }
  const lump = e.destination === 'lump';
  S.buy.items.push({ metal: e.metal, kind, pct: num(e.pct), weight: num(e.weight), price_per_g: num(e.price), amount: num(e.amount), destination: e.destination,
    pre_weight: lump ? num(e.weight) : null, pre_pct: lump ? num(e.pct) : null, pre_price: num(e.price), pre_amount: num(e.amount), price_edited: e.priceEdited || e.amountEdited, ...(e.xrf ? { xrf: e.xrf } : {}) });
  Object.assign(e, { xrf: null, pct: '', weight: '', price: '', amount: '', pre_weight: '', priceEdited: false, amountEdited: false, kindOther: '' });
  S.buy.cash = null; renderBuy();
}

// ----- ตัวช่วยบนคอมร้าน (DD Helper): X-ray · สแกนนิ้ว · อ่านบัตร
// เรียกเฉพาะเครื่องที่กด "เชื่อมอุปกรณ์" แล้ว มือถือจะได้ไม่ขึ้นถามสิทธิ์โดยไม่จำเป็น
const helperOn = () => !!load('dd_helper_on', false);
async function helperGet(path, ms = 5000) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch((CFG.HELPER_URL || 'http://127.0.0.1:8765') + path, { signal: ctrl.signal, cache: 'no-store' }).then(x => x.json()); } finally { clearTimeout(t); }
}
const EL_TH = { Au: 'ทอง', Ag: 'เงิน', Pt: 'แพลทินัม', Pd: 'แพลเลเดียม', Rh: 'โรเดียม', Cu: 'ทองแดง', Ir: 'อิริเดียม', Ru: 'รูทีเนียม', Os: 'ออสเมียม', Re: 'รีเนียม', W: 'ทังสเตน', Ni: 'นิกเกิล', Sn: 'ดีบุก', Zn: 'สังกะสี', Pb: 'ตะกั่ว', Co: 'โคบอลต์', Ti: 'ไทเทเนียม', Fe: 'เหล็ก', In: 'อินเดียม', Mo: 'โมลิบดีนัม', Bi: 'บิสมัท', Sb: 'พลวง', Ga: 'แกลเลียม', Mn: 'แมงกานีส', Cd: 'แคดเมียม', Hg: 'ปรอท' };
const XR_MAX_AGE = 15 * 60e3;   // ผลเก่ากว่านี้ไม่ให้ใช้ ต้องวัดใหม่
const metalEl = (k, m) => m && m.el != null ? m.el : ({ gold: 'Au', nak: 'Au', silver: 'Ag', platinum: 'Pt' }[k] || '');   // '' = ไม่ใช้ X-ray
const xrMain = (k) => metalEl(k, metals()[k]);
const xrUsed = () => load('dd_xr_used', []);
const xrMarkUsed = (id) => store('dd_xr_used', [...xrUsed().filter(x => x !== id), id].slice(-30));
function xrWarn(els, key) {
  const w = [];
  if (key !== 'W' && num(els.W) >= 0.5) w.push(`พบทังสเตน (W) ${num(els.W).toFixed(2)}% — อาจยัดไส้ ควรตรวจซ้ำหรือหลอมก่อนตีราคา`);
  const pgm = key !== 'Au' ? [] : ['Ir', 'Ru', 'Os'].filter(k => num(els[k]) >= 1);
  if (pgm.length) w.push(`พบ${pgm.map(k => `${EL_TH[k]} (${k}) ${num(els[k]).toFixed(2)}%`).join(', ')} — โลหะหนักผสม อาจไม่ละลายรวมกับทอง ควรตรวจซ้ำ`);
  return w;
}
const xrAgo = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + ' วินาทีที่แล้ว' : s < 3600 ? Math.floor(s / 60) + ' นาทีที่แล้ว' : 'เกิน 1 ชั่วโมงแล้ว'; };
let xrTimer = null, xrMounts = [];
// guard() → { t: เวลาที่ผลต้องวัดหลังจากนั้น, msg, ask } · ผลที่วัดก่อนหน้านั้นต้องกดยืนยันก่อนใช้ กันหยิบผลของลูกค้าคนก่อน
function xrMount(el, metal, onUse, label, guard) {
  if (!el || !helperOn()) return;
  xrMounts = xrMounts.filter(m => m.el.isConnected); xrMounts.push({ el, metal, onUse, label: label || 'ใช้ผลนี้', guard });
  clearTimeout(xrTimer); xrTimer = setTimeout(xrTick, 0);
}
async function xrTick(force) {
  clearTimeout(xrTimer);
  xrMounts = xrMounts.filter(m => m.el.isConnected); if (!xrMounts.length) return;
  let r = null; try { r = await helperGet('/xrf'); } catch (e) { r = { ok: false, error: 'NO_HELPER' }; }
  if (!(r.error === 'XRF_WRITING')) { S.xr = r; S.xrGot = Date.now(); }
  // โหลดรูปชิ้นงานเมื่อไฟล์รูปเปลี่ยน
  if (r.ok && r.data.photo && (S.xrPh || {}).id !== r.data.photo.id) { try { const p = await helperGet('/xrfphoto'); if (p.ok) S.xrPh = { id: p.data.id, at: p.data.at, img: await xrShrink(p.data.img) }; } catch (e) { } }
  xrMounts.filter(m => m.el.isConnected).forEach(m => xrDraw(m, force));
  clearTimeout(xrTimer); xrTimer = setTimeout(xrTick, r.error === 'NO_HELPER' ? 15000 : 3000);
}
// ย่อรูปให้เก็บติดบิลได้ (ไม่เกิน 400px)
async function xrShrink(src) {
  const im = await imgLoad(src); if (!im) throw new Error('IMG');
  const k = Math.min(1, 400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8);
}
// รูปเป็นของผลนี้ไหม: เครื่องบันทึกรูปตอนเริ่มวัด แล้วค่อยเขียนผลตอนวัดจบ (ปกติ 1-3 นาที แต่นานได้ถ้าเปิดหน้าใส่ชื่อชิ้นงานค้างไว้)
// รูปใหม่กว่าผล = กำลังวัดชิ้นถัดไป · รูปเก่ากว่าผลเกิน 1 ชม. หรือเคยใช้กับผลอื่น = ของชิ้นก่อน · สุดท้ายพนักงานดูรูปยืนยันเอง
function xrPhotoState(d) {
  if (!d.photo) return 'none';
  if (d.photo.id > d.id) return 'next';
  const p = S.xrPh, u = load('dd_xr_ph', {})[d.photo.id];
  if (d.photo.id < d.id - 60 * 60e3 || (u && u !== d.id)) return 'stale';
  return p && p.id === d.photo.id ? 'ok' : 'wait';
}
const xrPhotoUsed = (pid, rid) => { const l = Object.entries({ ...load('dd_xr_ph', {}), [pid]: rid }).slice(-40); store('dd_xr_ph', Object.fromEntries(l)); };
const XR_PH_TXT = { none: '📷 ยังไม่มีรูปชิ้นงาน — อัปเดต DD Helper เป็นรุ่น 2.1 ก่อน', stale: '📷 รูปยังเป็นของชิ้นก่อน — ถ้าต้องการรูป ให้วัดชิ้นนี้ใหม่', next: '⏳ เครื่องกำลังวัดชิ้นใหม่ — รอผลก่อน (% ด้านบนเป็นของครั้งก่อน)', wait: '📷 กำลังโหลดรูป…' };
const XR_ERR = { NO_HELPER: 'ไม่พบ DD Helper — เปิดโปรแกรมในคอมร้านก่อน', NO_XRF: 'ไม่พบไฟล์ผลของเครื่อง X-ray', XRF_BAD: 'อ่านผล X-ray ไม่ได้ ลองวัดใหม่', KARAT_MODE: 'เครื่อง X-ray ตั้งเป็นกะรัต — เปลี่ยนเป็น % ก่อน' };
function xrDraw(m, force) {
  const r = S.xr; if (!r) return;
  if (!r.ok) { const h = `<div class="xr off">⚡ X-ray: ${esc(XR_ERR[r.error] || r.error || '')}</div>`; if (m.last !== h) m.el.innerHTML = m.last = h; return; }
  const d = r.data, age = num(d.age_s) * 1000 + (Date.now() - S.xrGot), key = xrMain(m.metal()), v = num(d.els[key]);
  const warn = xrWarn(d.els, key), used = xrUsed().includes(d.id), old = age > XR_MAX_AGE;
  const els = Object.entries(d.els).filter(x => num(x[1]) > 0).sort((a, b) => b[1] - a[1]);
  const ph = xrPhotoState(d), gd = m.guard && m.guard(), early = !!(gd && gd.t && now().getTime() - age < new Date(gd.t).getTime());
  const head = `<div class="xr-h"><span>⚡ ผลจากเครื่อง X-ray</span><span class="muted sm">วัดเมื่อ ${esc(thTime(d.at))} · <span data-xrage>${xrAgo(age)}</span></span></div>`;
  let h;
  if (old) h = `<div class="xr off">⚡ X-ray: ผลล่าสุดวัดเมื่อ ${esc(thDateTime(d.at))} (เก่าเกิน 15 นาที) — วัดชิ้นนี้ใหม่ ผลจะขึ้นเอง</div>`;
  else {
    h = `<div class="xr ${warn.length || (key && !v) ? 'bad' : ''} ${used ? 'used' : ''}">${head}
      ${key ? `<div class="xr-au">${v.toFixed(2)}% <small>${EL_TH[key] || key} (${key})</small></div>` : '<p class="muted sm">โลหะนี้ไม่ได้ผูกกับ X-ray — ใส่ % เอง</p>'}
      <div class="xr-el">${els.map(([k, x]) => `<span class="${(k === 'W' && x >= .5) || (key === 'Au' && ['Ir', 'Ru', 'Os'].includes(k) && x >= 1) ? 'w' : ''}">${esc(k)} ${num(x).toFixed(2)}</span>`).join('')}</div>
      ${key && !v ? `<div class="xr-w">⚠️ ไม่พบ${EL_TH[key] || key}ในชิ้นนี้</div>` : ''}${warn.map(x => `<div class="xr-w">⚠️ ${esc(x)}</div>`).join('')}
      ${ph === 'ok' ? `<label class="xr-ph"><img src="${S.xrPh.img}" alt="รูปชิ้นงานจากเครื่อง X-ray"><span><input type="checkbox" data-xrph checked> แนบรูปนี้<br><small class="muted">ถ่ายเมื่อ ${esc(thTime(S.xrPh.at))} · ดูให้ตรงกับชิ้นที่วัด ถ้าไม่ใช่ให้เอาติ๊กออก</small></span></label>` : `<p class="xr-nph sm">${XR_PH_TXT[ph]}</p>`}
      ${early ? `<div class="xr-w">⚠️ ${esc(gd.msg)}</div>` : ''}
      ${used ? '<p class="muted sm">✓ ผลนี้ใช้ไปแล้ว — ถ้าเป็นชิ้นใหม่ให้วัดก่อน</p>' : ''}
      <div class="row"><button class="btn ${used || warn.length || early ? 'ghost' : 'gold'} grow" data-xruse ${v ? '' : 'disabled'}>${used ? 'ใช้ผลเดิมซ้ำ' : warn.length ? m.label + ' (มีคำเตือน)' : '✓ ' + m.label}</button><button class="btn ghost" data-xrre>↻ ดึงใหม่</button></div></div>`;
  }
  const sig = [d.id, key, used, old, ph, early, (d.photo || {}).id].join('|');
  if (m.sig === sig && m.last && !force) { const a = m.el.querySelector('[data-xrage]'); if (a) a.textContent = xrAgo(age); return; }
  m.sig = sig; m.last = h; m.el.innerHTML = h;
  const u = m.el.querySelector('[data-xruse]'), re = m.el.querySelector('[data-xrre]');
  if (u) u.onclick = () => { if (early && !confirm(`${gd.ask}\n\nผลที่กำลังจะใช้: ${v}% · วัดเมื่อ ${thTime(d.at)}`)) return;
    const cb = m.el.querySelector('[data-xrph]'), pic = cb && cb.checked && S.xrPh ? { photo: S.xrPh.img, photo_at: S.xrPh.at } : {};
    if (pic.photo) xrPhotoUsed(S.xrPh.id, d.id); xrMarkUsed(d.id); m.onUse(v, { at: d.at, els: Object.fromEntries(els), ...pic }); toast(`ใส่ ${v}%${pic.photo ? ' พร้อมรูป' : ''} จาก X-ray แล้ว`, warn.length ? 'warn' : 'ok'); xrMounts.forEach(x => xrDraw(x)); };
  if (re) re.onclick = () => xrTick(true);
}

// ----- ลายนิ้วมือแทนลายเซ็น: ทำเป็นภาพขนาดตายตัว 301×421 เก็บช่องเดียวกับลายเซ็น (ไม่ต้องแก้ฐานข้อมูล)
const FP_W = 301, FP_H = 421;
function isFinger(sig) {   // อ่านขนาดภาพจากหัวไฟล์ PNG
  try { const m = /^data:image\/png;base64,(.{32})/.exec(sig || ''); if (!m) return false; const b = atob(m[1]), n = (i) => (b.charCodeAt(i) << 24 | b.charCodeAt(i + 1) << 16 | b.charCodeAt(i + 2) << 8 | b.charCodeAt(i + 3)); return n(16) === FP_W && n(20) === FP_H; } catch (e) { return false; }
}
const sigWord = (sig) => isFinger(sig) ? 'พิมพ์ลายนิ้วมือ' : 'เซ็นอิเล็กทรอนิกส์';
const FP_ERR = { NO_DRIVER: 'คอมนี้ยังไม่ได้ลงไดรเวอร์ ZK9500', NO_DEVICE: 'ไม่พบเครื่องสแกนนิ้ว — เช็กสาย USB', DEVICE_IN_USE: 'เครื่องสแกนนิ้วถูกโปรแกรมอื่นใช้อยู่ — ปิดโปรแกรม Demo ก่อน', FINGER_TIMEOUT: 'ไม่พบนิ้ว หรือลายไม่ชัด — เช็ดนิ้วแล้วลองใหม่', BUSY: 'เครื่องกำลังสแกนอยู่ รอสักครู่', NO_HELPER: 'ไม่พบ DD Helper — เปิดโปรแกรมในคอมร้านก่อน' };
function fingerModal(onOk) {
  const w = document.createElement('div'); w.className = 'fp-m'; let img = null, run = 0;
  w.innerHTML = `<div class="fp-c" role="dialog" aria-modal="true"><h2>👆 พิมพ์ลายนิ้วมือแทนลายเซ็น</h2>
    <div class="fp-g"><div class="fp-i" id="fpI"></div><div class="grow"><div id="fpS"></div>
      <label>นิ้วที่ใช้<select id="fpF">${['นิ้วหัวแม่มือขวา', 'นิ้วหัวแม่มือซ้าย', 'นิ้วชี้ขวา', 'นิ้วชี้ซ้าย', 'นิ้วอื่น'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <p class="muted sm">วางนิ้วบนกระจกเครื่องสแกน กดเบาๆ ค้างไว้จนภาพขึ้น</p></div></div>
    <label class="chk-row"><input type="checkbox" id="fpC"> ลูกค้ายินยอมให้เก็บภาพลายนิ้วมือไว้กับเอกสารใบนี้</label>
    <div class="row"><button class="btn ghost" id="fpX">ยกเลิก</button><button class="btn ghost" id="fpR">↻ สแกนใหม่</button><button class="btn gold grow" id="fpOk" disabled>✓ ใช้ลายนิ้วมือนี้</button></div></div>`;
  document.body.appendChild(w);
  const q = (s) => w.querySelector(s), st = (t, k) => { q('#fpS').innerHTML = `<div class="banner ${k}">${esc(t)}</div>`; }, chk = () => { q('#fpOk').disabled = !(img && q('#fpC').checked); };
  const scan = async () => {
    const me_ = ++run; img = null; chk(); q('#fpI').innerHTML = '<span class="spin big"></span>'; q('#fpI').classList.remove('ok'); q('#fpR').disabled = true; st('กำลังรอนิ้ว... วางนิ้วได้เลย', 'info');
    let r; try { r = await helperGet('/finger', 25000); } catch (e) { r = { ok: false, error: 'NO_HELPER' }; }
    if (me_ !== run || !w.isConnected) return;
    q('#fpR').disabled = false;
    const im = r.ok ? await imgLoad(r.data.image) : null;
    if (!im) { q('#fpI').innerHTML = ''; return st(FP_ERR[r.error] || 'สแกนไม่สำเร็จ ลองใหม่', 'warn'); }
    img = im; q('#fpI').innerHTML = ''; q('#fpI').appendChild(im); q('#fpI').classList.add('ok'); st('✓ ได้ลายนิ้วมือชัดเจนแล้ว', 'ok'); chk();
  };
  q('#fpC').onchange = chk; q('#fpR').onclick = scan; q('#fpX').onclick = () => { run++; w.remove(); };
  q('#fpOk').onclick = () => {
    const c = document.createElement('canvas'); c.width = FP_W; c.height = FP_H; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, FP_W, FP_H);
    const k = Math.min((FP_W - 8) / img.naturalWidth, (FP_H - 48) / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
    g.drawImage(img, (FP_W - iw) / 2, 4, iw, ih);
    // ลดเหลือสีเทา 16 ระดับ ภาพเล็กลงมากแต่ลายนิ้วมือยังชัด
    const d = g.getImageData(0, 0, FP_W, FP_H), p = d.data; for (let i = 0; i < p.length; i += 4) { const v = Math.round((p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 17) * 17; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; } g.putImageData(d, 0, 0);
    g.fillStyle = '#000'; g.font = '600 25px "IBM Plex Sans Thai", sans-serif'; g.textAlign = 'center'; g.fillText(q('#fpF').value, FP_W / 2, FP_H - 13);
    w.remove(); onOk(c.toDataURL('image/png'));
  };
  scan();
}

// ----- card reader
async function readCard(onRead) {
  const btn = $('#readCard'); busy(btn, true);
  const hint = $('#cardHint'); if (hint) hint.textContent = 'กำลังอ่านบัตร...';
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch((CFG.HELPER_URL || 'http://127.0.0.1:8765') + '/card', { signal: ctrl.signal }).then(x => x.json()).finally(() => clearTimeout(t));
    if (!r.ok) throw new Error(r.error || 'อ่านบัตรไม่สำเร็จ');
    store('dd_helper_on', true);
    const d = r.data;
    let known = null;
    try { known = await idb.get('customers', d.cid); } catch (e) { /* ignore */ }
    if (S.online && S.session.token) { try { const g = await api('get_customer', { p_token: S.session.token, p_id: d.cid }); if (g) known = { ...g.customer, ...(known || {}) , bill_count: g.customer.bill_count }; } catch (e) { /* ignore */ } }
    (onRead || setCustomer)({ id_card: d.cid, name: d.name_th, name_en: d.name_en, birth: d.birth, gender: d.gender, address: d.address, card_issue: d.issue, card_expire: d.expire, photo: d.photo || null, phone: known ? known.phone : '', bill_count: known ? known.bill_count : 0, source: 'card' });
    toast('อ่านบัตรสำเร็จ');
  } catch (e) {
    busy(btn, false);
    const msg = (e.name === 'TypeError' || e.name === 'AbortError') ? 'ไม่พบโปรแกรมเครื่องอ่านบัตร — เปิด DD Helper ในคอมก่อน' :
      ({ NO_READER: 'ไม่พบเครื่องอ่านบัตร เช็กสาย USB', NO_CARD: 'ยังไม่ได้เสียบบัตร', READ_FAIL: 'อ่านบัตรไม่ได้ ลองถอดเสียบใหม่', NOT_THAI_ID: 'บัตรนี้ไม่ใช่บัตรประชาชนไทย', BUSY: 'กำลังอ่านบัตรอยู่ รอสักครู่' }[e.message] || e.message);
    if (hint) hint.textContent = msg; toast(msg, 'err');
  }
}
function setCustomer(c) {
  S.buy.customer = c;
  idb.put('customers', { ...c, last_seen: now().toISOString() }).catch(() => { });
  if (window.innerWidth < 900) S.buyStep = 2;
  renderBuy();
}
function manualCustomerModal() {
  modal(`<h2>กรอกข้อมูลผู้ขาย</h2>
    <label>เลขบัตรประชาชน 13 หลัก *<input id="m_id" inputmode="numeric" maxlength="13" autofocus></label>
    <label>ชื่อ-นามสกุล *<input id="m_name" placeholder="เช่น นายสมชาย ใจดี"></label>
    <label>เบอร์โทร<input id="m_phone" inputmode="tel"></label>
    <label>ที่อยู่<textarea id="m_addr" rows="2"></textarea></label>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn" id="m_ok">ใช้ข้อมูลนี้</button></div>`);
  $('#m_ok').onclick = () => {
    const id = $('#m_id').value.replace(/\D/g, ''), name = $('#m_name').value.trim();
    if (id.length !== 13) return toast('เลขบัตรต้องมี 13 หลัก', 'err');
    if (!validThaiId(id) && !confirm('เลขบัตรนี้ตรวจหลักสุดท้ายไม่ผ่าน ใช้ต่อไหม?')) return;
    if (!name) return toast('ใส่ชื่อ', 'err');
    const phone = $('#m_phone').value.trim(), address = $('#m_addr').value.trim();
    closeModal(); setCustomer({ id_card: id, name, phone, address, source: 'manual' });
  };
}
function validThaiId(id) { if (!/^\d{13}$/.test(id)) return false; let s = 0; for (let i = 0; i < 12; i++) s += +id[i] * (13 - i); return (11 - s % 11) % 10 === +id[12]; }

async function searchCustomers(q) {
  q = q.trim(); if (q.length < 2) return [];
  const local = (await idb.all('customers')).filter(c => [c.id_card, c.phone, c.name, c.name_en].some(v => v && String(v).toLowerCase().includes(q.toLowerCase())));
  if (S.online && S.session.token) {
    try {
      const r = await api('find_customers', { p_token: S.session.token, p_q: q });
      const map = new Map(local.map(c => [c.id_card, c])); r.forEach(c => map.set(c.id_card, { ...(map.get(c.id_card) || {}), ...c })); return Array.from(map.values());
    } catch (e) { /* fallback local */ }
  }
  return local;
}
function customerSearchModal(onPick) {
  modal(`<h2>ค้นหาลูกค้า</h2><input id="cq" placeholder="เลขบัตร / เบอร์ / ชื่อ / เลขบิล" autofocus><div id="cres" class="list"></div>`, { wide: true });
  let t; $('#cq').oninput = (ev) => { clearTimeout(t); t = setTimeout(async () => {
    const res = await searchCustomers(ev.target.value);
    $('#cres').innerHTML = res.map((c, i) => `<button class="list-row" data-i="${i}"><b>${esc(c.name)}</b><span class="muted sm">${esc(maskId(c.id_card))} · ${esc(c.phone || '-')} · ${c.bill_count || 0} บิล</span></button>`).join('') || '<p class="muted">ไม่พบ</p>';
    $$('#cres [data-i]').forEach(b => b.onclick = () => { closeModal(); onPick(res[+b.dataset.i]); });
  }, 250); };
}

// ----- confirm & save
function confirmBill() {
  const people = S.staffList.filter(s => S.verifiers[s.code]);
  if (!people.some(p => p.code === me().code)) people.unshift(me());
  const sm = signMode();
  modal(`<h2>ยืนยันบิล ${money(buyTotal())} บาท</h2>
    ${sm !== 'off' ? `<div id="cf_sig" class="cf-sig"></div>` : ''}
    <p class="muted">ใส่ PIN ของคนที่ทำรายการนี้</p>
    <label>รหัสพนักงาน<select id="cf_code">${people.map(p => `<option value="${esc(p.code)}" ${p.code === me().code ? 'selected' : ''}>${esc(p.code)}-${esc(p.nickname)}</option>`).join('')}</select></label>
    <input id="cf_pin" type="password" inputmode="numeric" maxlength="6" class="pin-input" autofocus autocomplete="off">
    <div id="cf_drawer"></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">กลับไปแก้</button><button class="btn gold" id="cf_ok">${buyTotal() - (S.buy.cash == null ? buyTotal() : num(S.buy.cash)) > 0 ? 'บันทึก → ไปโอนเงิน' : 'บันทึกและพิมพ์'}</button></div>`, { sticky: true });
  showDrawerInConfirm(); drawSigBox();
  $('#cf_pin').onkeydown = (e) => { if (e.key === 'Enter') $('#cf_ok').click(); };
  $('#cf_ok').onclick = async (ev) => {
    const code = $('#cf_code').value, pin = $('#cf_pin').value;
    if (sm === 'required' && !S.buy.signature) return toast('ต้องให้ลูกค้าเซ็นชื่อก่อนบันทึก', 'err');
    if (S.buy.signature && $('#cf_consent') && !$('#cf_consent').checked) return toast('ติ๊กยืนยันว่าลูกค้าตรวจรายการแล้ว', 'err');
    busy(ev.target, true);
    let ok = await verifyLocal(code, pin);
    if (!ok && S.online) {   // ยังไม่มีข้อมูล PIN ในเครื่อง → ตรวจกับเซิร์ฟเวอร์
      try { const r = await api('login', { p_device: S.device.device_id, p_secret: S.device.secret, p_code: code, p_pin: pin }); await setVerifier(code, pin); ok = true; if (code === me().code && !S.session.token) saveSession({ ...S.session, token: r.token }); else api('logout', { p_token: r.token }).catch(() => { }); }
      catch (e) { if (!isNet(e)) { toast(errText(e), 'err'); busy(ev.target, false); return; } }
    }
    if (!ok) { toast(ERR.PIN_WRONG, 'err'); busy(ev.target, false); $('#cf_pin').value = ''; return; }
    busy(ev.target, false);
    const sg = await staffSign(code, { doc: 'ใบรับซื้อ', desc: `ผู้ขาย: ${(S.buy.customer || {}).name || ''}`, amount: buyTotal() });
    if (!sg || !S.buy) return;
    busy(ev.target, true); await saveBill(code, sg);
  };
}
// เงินสดในลิ้นชัก: ดึงจากเซิร์ฟเวอร์ ถ้าออฟไลน์ใช้ค่าล่าสุดที่จำไว้ แล้วหักบิลเงินสดที่ยังไม่ส่งขึ้นระบบ
async function drawerBalance() {
  const today = bkkDate();
  if (S.online && S.session.token && !DEMO) {
    try { const r = await api('drawer_now', { p_token: S.session.token }); S.drawerCache = { date: today, balance: num(r.balance), float: num(r.float), at: Date.now() }; store('dd_drawer', S.drawerCache); } catch (e) { }
  }
  let c = S.drawerCache || load('dd_drawer', null);
  const fl = num(((S.settings && S.settings.drawer) || {}).float ?? 50000);
  if (!c || c.date !== today) c = { date: today, balance: fl, float: fl, at: 0, guess: true };
  const local = (await idb.all('bills').catch(() => [])).filter(b => !b.synced && bkkDate(b.created_at) === today);
  return { ...c, balance: c.balance - local.reduce((t, b) => t + num(b.payload.pay_cash), 0) };
}
async function showDrawerInConfirm() {
  const el = $('#modal #cf_drawer') || $('#cf_drawer'); if (!el) return;
  const B = S.buy, total = buyTotal(), cash = B.cash == null ? total : Math.min(num(B.cash), total);
  if (!cash) { el.innerHTML = `<p class="muted sm">จ่ายโอนทั้งหมด ${money(total)} บาท — ไม่ใช้เงินในลิ้นชัก</p>`; return; }
  el.innerHTML = '<p class="muted sm">กำลังเช็กเงินสดในลิ้นชัก…</p>';
  const d = await drawerBalance(); if (!document.body.contains(el)) return;
  const after = d.balance - cash;
  el.innerHTML = `<div class="banner ${after < 0 ? 'warn' : 'info'}" style="display:block">💵 เงินสดในลิ้นชัก ${money(d.balance)} − จ่ายบิลนี้ ${money(cash)} = <b class="${after < 0 ? 'bad' : ''}">${money(after)}</b> บาท
    ${after < 0 ? '<br><b>⚠️ เงินสดในลิ้นชักไม่พอ</b> — แบ่งจ่ายโอนบางส่วน หรือเติมเงินลิ้นชักก่อน' : ''}${d.guess ? '<br><span class="sm">(ออฟไลน์ — ประมาณจากเงินตั้งต้น)</span>' : ''}</div>`;
}
// ---------------------------------------------------------------- งานรับซื้อ (ตีราคา → หลอม → วัดใหม่ → ราคา → บิล)
const JOB_ST = { quoted: ['ตีราคาแล้ว', 'p1'], melting: ['🔥 กำลังหลอม', 'p3'], melted: ['⚖ หลอมเสร็จ รอวัด', 'p2'], priced: ['⏳ รอลูกค้าตกลง', 'p6'],
  done: ['✓ เสร็จ (ออกบิลแล้ว)', 'p4'], declined: ['ไม่ขาย', 'p5'], returned: ['คืนก้อนทอง', 'p5'] };
const jobPill = (st) => `<span class="jpill ${(JOB_ST[st] || ['', 'p5'])[1]}">${(JOB_ST[st] || [st])[0]}</span>`;
const jobClosed = (st) => ['done', 'declined', 'returned'].includes(st);
const loadLocalJobs = () => load('dd_jobs_local', {});
function nextJobNo() {
  const n = load('dd_job_seq', 0) + 1; store('dd_job_seq', n);
  return `Q-${S.device.device_id}${String(n).padStart(4, '0')}`;
}
function jobToServer(B, logStatus) {
  const est = B.items.reduce((t, i) => t + num(i.pre_amount != null ? i.pre_amount : i.amount), 0);
  return { id: B.id, job_no: B.job_no, status: B.status, customer: B.customer, est_total: est, final_total: ['priced', 'done'].includes(B.status) ? buyTotalOf(B) : null,
    fee: num(B.fee), created_at: B.created_at, updated_at: B.updated_at, log_status: logStatus || '',
    data: { ret_sign: B.ret_sign || undefined, consent: B.consent || undefined, items: B.items, cash: B.cash, note: B.note, acct: B.acct || undefined, melt_note: B.melt_note || '', measured_at: B.measured_at || null } };
}
function jobFromServer(j) {
  const d = j.data || {};
  return { ret_sign: d.ret_sign || null, consent: d.consent || null, id: j.id, job_no: j.job_no, status: j.status, customer: j.customer, items: d.items || [], cash: d.cash == null ? null : d.cash, note: d.note || '', acct: d.acct || null,
    melt_note: d.melt_note || '', measured_at: d.measured_at || null, fee: num(j.fee), created_at: j.created_at, updated_at: j.updated_at, bill_no: j.bill_no,
    updated_by: j.updated_by, created_by: j.created_by, entry: newEntry() };
}
const buyTotalOf = (B) => B.items.reduce((s, i) => s + num(i.amount), 0);
// บันทึกงาน: เก็บในเครื่องก่อน แล้วส่งขึ้นระบบ (ออฟไลน์ก็ทำงานต่อได้)
async function saveJob(B, logStatus) {
  if (!B.job_no) B.job_no = nextJobNo();
  if (!B.created_at) B.created_at = B.opened_at || now().toISOString();
  B.updated_at = now().toISOString(); B.isNew = false;
  const local = loadLocalJobs(); local[B.id] = jobToServer(B, logStatus); store('dd_jobs_local', local);
  upsertJobList(B);
  await pushJobs();
}
function upsertJobList(B) {
  S.jobs = S.jobs || [];
  const i = S.jobs.findIndex(x => x.id === B.id), copy = JSON.parse(JSON.stringify({ ...B, entry: undefined }));
  if (i >= 0) S.jobs[i] = { ...S.jobs[i], ...copy }; else S.jobs.unshift(copy);
}
async function pushJobs() {
  const tok = S.session && S.session.token; if (!tok || DEMO) return;
  const local = loadLocalJobs();
  for (const id of Object.keys(local)) {
    try { await api('save_job', { p_token: tok, p_job: local[id] }); const l2 = loadLocalJobs(); if (l2[id] && l2[id].updated_at === local[id].updated_at) { delete l2[id]; store('dd_jobs_local', l2); } }
    catch (e) { if (isNet(e)) break; if (/save_job|schema cache/.test(e.message || '')) { S.jobsUnavailable = true; break; } }
  }
}
async function loadJobs() {
  if (!S.online || !S.session || !S.session.token || DEMO) { mergeLocalJobs(); return; }
  try { const l = await api('list_jobs', { p_token: S.session.token }); S.jobs = l.map(jobFromServer); S.jobsUnavailable = false; store('dd_jobs_cache', S.jobs); }
  catch (e) { if (/list_jobs|schema cache/.test(e.message || '')) S.jobsUnavailable = true; S.jobs = S.jobs || load('dd_jobs_cache', []); }
  mergeLocalJobs();
}
function mergeLocalJobs() {
  S.jobs = S.jobs || load('dd_jobs_cache', []);
  Object.values(loadLocalJobs()).forEach(j => { const J = jobFromServer(j); const i = S.jobs.findIndex(x => x.id === J.id); if (i < 0) S.jobs.unshift(J); else if ((S.jobs[i].updated_at || '') <= J.updated_at && !jobClosed(S.jobs[i].status)) S.jobs[i] = J; });
}
setInterval(() => { if (S.screen === 'buy' && S.buyView === 'board' && !$('#modal')) loadJobs().then(() => { if (S.screen === 'buy' && S.buyView === 'board' && !$('#modal')) renderBoard(true); }); }, 20000);

function openJob(id) {
  const j = (S.jobs || []).find(x => x.id === id); if (!j) return;
  S.buy = JSON.parse(JSON.stringify(j)); S.buy.entry = newEntry(); S.buyView = 'job'; S.buyStep = S.buy.customer ? 2 : 1; renderBuy();
}
function newJob() { S.buy = newBuy(); S.buyView = 'job'; S.buyStep = 1; renderBuy(); }

async function renderBoard(quiet) {
  if (!quiet) { mergeLocalJobs(); }
  const jobs = S.jobs || [], open = jobs.filter(j => !jobClosed(j.status)), closed = jobs.filter(j => jobClosed(j.status));
  const pricesDate = S.settings.prices.date, stale = pricesDate !== bkkDate();
  const line = (j) => {
    const it = j.items || [], w = it.reduce((t, i) => t + num(i.pre_weight || i.weight), 0);
    const desc = j.status === 'done' ? `บิล ${esc(j.bill_no || '')} · ${money(buyTotalOf(j))}` : j.status === 'returned' ? `คืนก้อนทอง · ค่าหลอม ${money(j.fee)}` : j.status === 'declined' ? 'ไม่ขาย · คืนของแล้ว'
      : ['priced'].includes(j.status) ? `หลังหลอม ${it.filter(i => i.destination === 'lump').map(i => gram(i.weight) + ' ก. ' + i.pct + '%').join(', ') || '-'} · ${money(buyTotalOf(j))}`
      : `${esc(it.map(i => i.kind).filter(Boolean).join('+') || 'รายการ')} ${gram(w)} ก. · เบื้องต้น ${money(it.reduce((t, i) => t + num(i.pre_amount != null ? i.pre_amount : i.amount), 0))}`;
    return `<button class="jrow" data-job="${esc(j.id)}"><span class="jno">${esc(j.job_no || '')}</span><span class="jd"><b>${esc((j.customer || {}).name || 'ยังไม่มีผู้ขาย')}</b><small>${desc}</small></span>${jobPill(j.status)}${loadLocalJobs()[j.id] ? '<span class="jsync" title="ยังไม่ส่งขึ้นระบบ">⟳</span>' : ''}</button>`;
  };
  shell('รับซื้อ', `<div id="bkBan"></div><div id="xfTodo"></div>
    ${stale ? `<div class="banner warn">ราคายังไม่ได้อัปเดตวันนี้ ${isOwner() ? '<button class="btn sm" id="setTodayPrice">ตั้งราคาวันนี้</button>' : '— แจ้งเจ้าของ'}</div>` : ''}
    ${S.jobsUnavailable ? '<div class="banner warn">กระดานงานยังไม่พร้อม — รัน schema.sql ตัวใหม่ใน Supabase (ระหว่างนี้งานเก็บไว้ในเครื่องนี้)</div>' : ''}
    <div class="card"><div class="card-h"><h2>งานรับซื้อ</h2><button class="btn gold" id="jbNew">+ งานใหม่</button></div>
      <div class="jlist">${open.map(line).join('') || '<p class="muted center-t">ไม่มีงานค้าง · กด "+ งานใหม่" เมื่อลูกค้านำของมา</p>'}</div>
      <p class="muted sm" style="margin-top:8px">ขั้นตอน: ${['quoted', 'melting', 'melted', 'priced', 'done'].map(jobPill).join(' → ')}</p></div>
    ${closed.length ? `<div class="card"><div class="card-h"><h2>ปิดแล้ววันนี้</h2><span class="muted sm">${closed.length} งาน</span></div><div class="jlist">${closed.map(line).join('')}</div></div>` : ''}`);
  const stp = $('#setTodayPrice'); if (stp) stp.onclick = dailyPriceModal;
  $('#jbNew').onclick = newJob; loadXfTodo();
  $$('[data-job]').forEach(b => b.onclick = () => openJob(b.dataset.job));
  if (!quiet) loadJobs().then(() => { if (S.screen === 'buy' && S.buyView === 'board' && !$('#modal')) renderBoard(true); });
}
function jobHead(B) {
  return `<div class="jhead"><button class="btn ghost sm" id="jbBack">‹ กระดานงาน</button><b>${B.job_no ? 'งาน ' + esc(B.job_no) : 'งานใหม่'}</b>${jobPill(B.status)}<span class="muted sm grow">${B.customer ? esc(B.customer.name) : ''}</span></div>`;
}
function bindJobHead() {
  $('#jbBack').onclick = async () => {
    const B = S.buy;
    if (B.isNew && !B.customer && !B.items.length) { S.buy = null; S.buyView = 'board'; return renderBuy(); }
    if (!jobClosed(B.status) && B.customer) await saveJob(B, B.isNew ? 'new' : '');
    S.buyView = 'board'; renderBuy();
  };
}
const lossWarn = () => num(((S.settings && S.settings.melt) || {}).loss_warn_pct ?? 2) || 2;
const returnFee = () => { const v = ((S.settings && S.settings.melt) || {}).return_fee; return v == null || v === '' ? 100 : num(v); };
function compareRows(B, withPrice) {
  return B.items.filter(i => i.destination === 'lump').map((it, k) => {
    const dw = num(it.weight) - num(it.pre_weight), dp = num(it.pct) - num(it.pre_pct), lp = num(it.pre_weight) ? -dw / num(it.pre_weight) * 100 : 0;
    const measured = it.measured;
    return `<tr class="sec"><td colspan="4"><b>${k + 1}. ${esc((metals()[it.metal] || {}).label || it.metal)} ${esc(it.kind || '')}</b></td></tr>
      <tr><td>น้ำหนัก</td><td>${gram(it.pre_weight)} ก.</td><td><b>${measured ? gram(it.weight) + ' ก.' : '–'}</b></td><td class="${dw < 0 ? 'bad' : ''}">${measured ? `${dw < 0 ? '−' : '+'}${gram(Math.abs(dw))} (${lp > 0 ? '−' : '+'}${Math.abs(lp).toFixed(1)}%)` : ''}</td></tr>
      <tr><td>% ทอง</td><td>${esc(it.pre_pct)}%</td><td><b>${measured ? esc(it.pct) + '%' : '–'}</b></td><td class="${dp < 0 ? 'bad' : ''}">${measured && dp ? (dp < 0 ? '−' : '+') + Math.abs(dp).toFixed(2).replace(/\.?0+$/, '') : ''}</td></tr>
      ${withPrice ? `<tr><td>ราคา</td><td>${money(it.pre_amount)}</td><td><b>${money(it.amount)}</b></td><td></td></tr>` : ''}`;
  }).join('');
}
function renderJobStage() {
  const B = S.buy, M = metals(), lumps = B.items.filter(i => i.destination === 'lump'), others = B.items.filter(i => i.destination !== 'lump');
  const cust = B.customer ? `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(B.customer.name)}</b><span class="muted sm">${esc(fmtId(B.customer.id_card))}</span></div></div>` : '';
  let body = '';
  if (B.status === 'melting') {
    body = `<div class="card"><div class="card-h"><h2>🔥 กำลังหลอม</h2></div>
      ${lumps.map(it => `<div class="item"><div><b>${esc((M[it.metal] || {}).label)} ${esc(it.kind || '')}</b><br><span class="muted sm">ก่อนหลอม ${gram(it.pre_weight)} ก. · ${esc(it.pre_pct)}% · เบื้องต้น ${money(it.pre_amount)}</span></div></div>`).join('')}
      ${others.length ? `<p class="muted sm">ไม่ต้องหลอม: ${others.map(i => esc(i.kind) + ' ' + gram(i.weight) + ' ก.').join(', ')}</p>` : ''}
      ${consentOk(B, 'melt') ? `<div class="banner ok">✓ ลูกค้าเซ็นยินยอมให้ฝน/หลอมแล้ว ${esc(thTime(B.consent.melt.at))} <button class="btn ghost sm" id="jbCView">ดู / พิมพ์ใบยินยอม</button></div>` : '<div class="banner warn">⛔ ยังไม่มีลายเซ็นยินยอม — ห้ามเริ่มหลอม <button class="btn sm" id="jbCSign">ให้ลูกค้าเซ็นยินยอม</button></div>'}
      <button class="btn gold block xl" id="jbMelted" ${consentOk(B, 'melt') ? '' : 'disabled'}>หลอมเสร็จแล้ว → ชั่ง/วัด % ใหม่</button>
      <div class="row"><button class="btn ghost grow" id="jbQuote">🖨 ใบตีราคา</button><button class="btn ghost grow danger-t" id="jbDecline">✕ ลูกค้ายกเลิก (ยังไม่หลอม)</button></div></div>`;
  } else if (B.status === 'melted') {
    body = `<div class="card"><div class="card-h"><h2>⚖ ผลหลังหลอม</h2><span class="muted sm">ชั่ง + วัด % ก้อนที่หลอม</span></div>
      ${lumps.map((it, k) => `<div class="measure"><b>${k + 1}. ${esc((M[it.metal] || {}).label)} ${esc(it.kind || '')}</b> <span class="muted sm">ก่อนหลอม ${gram(it.pre_weight)} ก. · ${esc(it.pre_pct)}%</span>
        <div data-xrlump="${k}"></div>
        <div class="grid2"><label>น้ำหนักหลังหลอม (ก.)<input data-aw="${k}" inputmode="decimal" value="${it.measured ? esc(it.weight) : ''}" placeholder="0.00"></label>
        <label>% หลังหลอม<input data-ap="${k}" inputmode="decimal" value="${it.measured ? esc(it.pct) : ''}" placeholder="${esc(it.pre_pct)}"></label></div></div>`).join('')}
      <table class="cmp"><thead><tr><th></th><th>ก่อนหลอม</th><th>หลังหลอม</th><th>ต่าง</th></tr></thead><tbody id="cmpBody">${compareRows(B)}</tbody></table>
      <div id="lossBox"></div>
      <label>หมายเหตุสำหรับลูกค้า<input id="meltNote" value="${esc(B.melt_note || 'น้ำหนักลดจากน้ำประสานทอง/สิ่งเจือปนที่ไหม้ออกตอนหลอม')}"></label>
      <div class="row"><button class="btn ghost grow" id="jbShow">📺 แสดงให้ลูกค้าดู</button><button class="btn ghost grow danger-t" id="jbReturn">ลูกค้าไม่ตกลง → คืนก้อนทอง</button></div>
      <button class="btn gold block xl" id="jbMeasured">บันทึกผลหลังหลอม → คำนวณราคา ›</button></div>`;
  } else if (B.status === 'priced') {
    const total = buyTotalOf(B), cash = B.cash == null ? total : Math.min(num(B.cash), total), transfer = total - cash;
    body = `<div class="card"><div class="card-h"><h2>ราคารับซื้อ</h2>${lumps.length ? '<button class="btn ghost sm" id="jbRemeasure">‹ แก้ผลหลังหลอม</button>' : ''}</div>
      ${B.items.map((it, k) => `<div class="item"><div><b>${esc((M[it.metal] || {}).label)} ${esc(it.pct)}% · ${esc(it.kind || '')}</b>${it.destination === 'lump' ? ' <span class="pill">หลังหลอม</span>' : ''}<br>
        <span class="muted sm">${gram(it.weight)} ก. × <input class="ppg" data-ppg="${k}" inputmode="decimal" value="${esc(it.price_per_g)}"> บาท/ก.${it.destination === 'lump' ? ` · เบื้องต้น ${money(it.pre_amount)}` : ''}</span></div><div class="right"><b>${money(it.amount)}</b></div></div>`).join('')}
      <div class="total-box"><span>ยอดจ่ายลูกค้า</span><b>${money(total)}</b><small>บาท</small></div></div>
    <div class="card"><div class="card-h"><h2>ลูกค้ารับเงินแบบไหน</h2></div>
      <div class="row"><button class="btn ghost grow ${cash === total ? 'on' : ''}" data-pay="cash">เงินสดทั้งหมด</button><button class="btn ghost grow ${!cash ? 'on' : ''}" data-pay="transfer">โอนทั้งหมด</button></div>
      <div class="grid2"><label>เงินสด<input id="cash" inputmode="decimal" value="${cash ? cash : ''}" placeholder="0"></label><label>โอน<input id="transfer" inputmode="decimal" value="${transfer ? transfer : ''}" placeholder="0"></label></div>
      <div id="bankWrap" style="${transfer ? '' : 'display:none'}">${acctHtml(B)}</div>
      <label>หมายเหตุ<input id="note" value="${esc(B.note)}" placeholder="ไม่บังคับ"></label>
      <div id="cf_drawer"></div>
      <div class="row">${lumps.length ? '<button class="btn ghost grow danger-t" id="jbReturn">ลูกค้าไม่ตกลง → คืนก้อนทอง</button>' : '<button class="btn ghost grow danger-t" id="jbDecline">✕ ลูกค้าไม่ขาย</button>'}</div>
      <button class="btn gold block xl" id="jbReview">✓ ลูกค้าตกลง → ให้ลูกค้าตรวจ + เซ็น</button></div>`;
  } else {
    body = `<div class="card"><div class="card-h"><h2>${(JOB_ST[B.status] || [B.status])[0]}</h2></div>
      ${B.status === 'done' ? `<p>ออกบิล <b>${esc(B.bill_no || '')}</b> แล้ว · ${money(buyTotalOf(B))} บาท — พิมพ์ซ้ำได้ที่หน้า สรุปวันนี้</p>` : ''}
      ${B.status === 'returned' ? `<p>คืนก้อนทองให้ลูกค้าแล้ว · เก็บค่าหลอม ${money(B.fee)} บาท</p><button class="btn ghost" id="jbSlip">🖨 พิมพ์ใบคืนก้อนทองซ้ำ</button>` : ''}
      ${B.status === 'declined' ? '<p>ลูกค้าไม่ขาย · คืนของแล้ว</p>' : ''}</div>`;
  }
  shell('รับซื้อ', `${jobHead(B)}<div class="job-wrap">${cust}${body}</div>`);
  bindJobHead();
  const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
  on('jbQuote', () => printQuote(B));
  on('jbCView', () => consentView(B, 'melt'));
  on('jbCSign', async () => { if (await askConsent(B, 'melt')) { await saveJob(B, 'consent_melt'); renderBuy(); } });
  on('jbDecline', () => declineJob(B));
  on('jbReturn', () => returnJob(B));
  on('jbSlip', () => printReturnSlip(B));
  on('jbMelted', async () => { B.status = 'melted'; await saveJob(B, 'melted'); renderBuy(); });
  on('jbRemeasure', async () => { B.status = 'melted'; await saveJob(B, ''); renderBuy(); });
  if (B.status === 'melted') {
    const upd = () => {
      lumps.forEach((it, k) => { const w = $(`[data-aw="${k}"]`).value, p = $(`[data-ap="${k}"]`).value; it.measured = num(w) > 0 && num(p) > 0; if (it.measured) { it.weight = num(w); it.pct = num(p); } });
      $('#cmpBody').innerHTML = compareRows(B);
      const bad = lumps.filter(it => it.measured && num(it.pre_weight) && (num(it.pre_weight) - num(it.weight)) / num(it.pre_weight) * 100 > lossWarn());
      $('#lossBox').innerHTML = !lumps.some(i => i.measured) ? '' : bad.length ? `<div class="banner warn" style="display:block">⚠️ น้ำหนักหายเกิน ${lossWarn()}% — ตรวจชั่งซ้ำก่อนแจ้งลูกค้า</div>`
        : `<div class="banner ok" style="display:block">✓ น้ำหนักหายไม่เกินเกณฑ์ ${lossWarn()}%</div>`;
    };
    $$('[data-aw],[data-ap]').forEach(i => i.oninput = () => { if (i.dataset.ap != null) delete lumps[+i.dataset.ap].xrf_post; upd(); }); upd();
    lumps.forEach((it, k) => xrMount($(`[data-xrlump="${k}"]`), () => it.metal, (pct, x) => { $(`[data-ap="${k}"]`).value = pct; if (it.xrf && it.xrf.at === x.at) { delete x.photo; delete x.photo_at; toast('ผลนี้วัดก่อนหลอม — ควรวัดก้อนหลังหลอมใหม่', 'warn'); } it.xrf_post = x; upd(); const w = $(`[data-aw="${k}"]`); if (!num(w.value)) w.focus(); }, 'ใส่เป็น % หลังหลอม', () => ({ t: B.consent && B.consent.melt && B.consent.melt.at, msg: 'ผลนี้วัดก่อนลูกค้าเซ็นยินยอมหลอม — ให้วัดก้อนหลังหลอมใหม่', ask: 'ผลนี้วัดก่อนหลอม ไม่ใช่ผลของก้อนหลังหลอม\nยืนยันจะใช้เป็น % หลังหลอมไหม?' })));
    $('#meltNote').oninput = (e) => { B.melt_note = e.target.value; };
    on('jbShow', () => { upd(); customerCompare(B); });
    on('jbMeasured', async () => {
      upd(); if (lumps.some(i => !i.measured)) return toast('ใส่น้ำหนักและ % หลังหลอมให้ครบทุกก้อน', 'err');
      lumps.forEach(it => { it.price_per_g = priceFor(it.metal, it.pct) || it.pre_price; it.amount = roundAmt(num(it.weight) * num(it.price_per_g)); });
      B.melt_note = $('#meltNote').value.trim(); B.measured_at = now().toISOString(); B.status = 'priced'; B.cash = null;
      await saveJob(B, 'measured'); renderBuy();
    });
  }
  if (B.status === 'priced') {
    const total = () => buyTotalOf(B);
    $$('[data-ppg]').forEach(i => i.onchange = () => { const it = B.items[+i.dataset.ppg]; it.price_per_g = num(i.value); it.amount = roundAmt(num(it.weight) * it.price_per_g); it.price_edited = true; B.cash = null; renderBuy(); });
    $$('[data-pay]').forEach(b => b.onclick = () => { B.cash = b.dataset.pay === 'cash' ? total() : 0; renderBuy(); });
    $('#cash').oninput = (ev) => { B.cash = Math.min(num(ev.target.value), total()); $('#transfer').value = total() - B.cash || ''; $('#bankWrap').style.display = total() - B.cash ? '' : 'none'; showDrawerInConfirm(); };
    $('#transfer').oninput = (ev) => { const t = Math.min(num(ev.target.value), total()); B.cash = total() - t; $('#cash').value = B.cash || ''; $('#bankWrap').style.display = t ? '' : 'none'; showDrawerInConfirm(); };
    bindAcct(B);
    $('#note').oninput = (ev) => { B.note = ev.target.value; };
    showDrawerInConfirm();
    on('jbReview', async () => {
      if (!B.customer) return toast('ยังไม่มีผู้ขาย', 'err');
      const t = total(), cash = B.cash == null ? t : Math.min(num(B.cash), t);
      if (t - cash > 0) { const why = acctProblem(B); if (why) { showAcctCheck(B, true); return toast(why, 'err'); } }
      await saveJob(B, ''); reviewOverlay(B);
    });
  }
}
// ---------------------------------------------------------------- จ่ายแบบโอน: บัญชีผู้รับ · โอนแล้ว · สลิป
const BANKS = ['กสิกรไทย', 'ไทยพาณิชย์', 'กรุงเทพ', 'กรุงไทย', 'กรุงศรีอยุธยา', 'ทหารไทยธนชาต (ttb)', 'ออมสิน', 'ธ.ก.ส.', 'อาคารสงเคราะห์ (ธอส.)', 'ยูโอบี', 'ซีไอเอ็มบี ไทย', 'เกียรตินาคินภัทร', 'ทิสโก้', 'แลนด์ แอนด์ เฮ้าส์', 'ไทยเครดิต', 'อิสลามแห่งประเทศไทย', 'พร้อมเพย์'];
const acctDigits = (a) => String((a && a.no) || '').replace(/\D/g, '');
const acctNo = (a) => { const d = acctDigits(a); return a && a.bank !== 'พร้อมเพย์' && d.length === 10 ? `${d.slice(0, 3)}-${d[3]}-${d.slice(4, 9)}-${d[9]}` : d; };
const acctText = (a) => a ? [a.bank, acctNo(a), (a.name || '').trim()].filter(Boolean).join(' ') : '';
const xfLine = (b) => b.transferred_at ? `✓ โอนแล้ว ${thDateTime(b.transferred_at)}` : 'รอโอน (ยังไม่ได้ยืนยันการโอน)';
const xfPill = (b) => !b || !b.pay_account || b.status === 'void' ? '' : !b.transferred_at ? ' <span class="pill warn">รอโอน</span>' : b.has_slip ? ` <span class="pill ok">โอนแล้ว ${thTime(b.transferred_at)}</span>` : ' <span class="pill ok">โอนแล้ว</span> <span class="pill warn">ยังไม่มีสลิป</span>';
// เทียบชื่อบัญชีกับชื่อบนบัตร: ok = ตรง · part = ชื่อตรง นามสกุลย่อ (แอปธนาคารมักแสดงแค่นี้) · no = ไม่ตรง
function matchName(a, c) {
  const cl = (x) => String(x || '').toLowerCase().normalize('NFC').replace(/[*.,\-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const strip = (x) => String(x || '').trim().replace(/^(ว่าที่\s*ร\.?\s*[ตทอ]\.?|เด็กชาย|เด็กหญิง|นางสาว|นาง|นาย|น\.\s*ส\.|ด\.\s*[ชญ]\.|(?:mrs|miss|mr|ms)(?:\.|\s))\s*/i, '');
  const forms = (x) => Array.from(new Set([cl(strip(x)), cl(x)])).filter(Boolean);
  const A = forms(a), C = [...forms(c && c.name), ...forms(c && c.name_en)];
  if (!A.length || !C.length) return '';
  const j = (x) => x.replace(/ /g, '');
  if (A.some(x => C.some(y => j(x) === j(y)))) return 'ok';
  if (A.some(x => C.some(y => { const p = x.split(' '), q = y.split(' '); return p.length > 1 && q.length > 1 && p[0].length > 1 && p[0] === q[0] && [q.slice(1).join(''), q.slice(1).join('').replace(/^[เแโใไ]/, '')].some(z => z.startsWith(p.slice(1).join(''))); }))) return 'part';
  return 'no';
}
const acctKey = (B) => [acctDigits(B.acct), (B.acct.name || '').trim(), (B.customer || {}).id_card].join('|');
const acctApproved = (B) => !!(B.acct && B.acct.ok && B.acct.ok.key === acctKey(B));
function acctProblem(B) {
  const a = B.acct || {}, d = acctDigits(a);
  if (!a.bank) return 'เลือกธนาคารของลูกค้า';
  if (!d) return 'ใส่เลขบัญชีของลูกค้า';
  if (a.bank === 'พร้อมเพย์' ? ![10, 13, 15].includes(d.length) : d.length < 10 || d.length > 15) return a.bank === 'พร้อมเพย์' ? 'เลขพร้อมเพย์ต้องเป็นเบอร์โทร 10 หลัก หรือเลขบัตร 13 หลัก' : 'เลขบัญชีไม่ครบ ตรวจจำนวนหลักอีกครั้ง';
  if (!(a.name || '').trim()) return 'ใส่ชื่อบัญชีของลูกค้า';
  if (matchName(a.name, B.customer) === 'no' && !acctApproved(B)) return 'ชื่อบัญชีไม่ตรงกับผู้ขาย — ต้องให้เจ้าของยืนยันก่อน';
  return '';
}
function acctForBill(B) {
  const a = B.acct || {}, o = acctApproved(B) ? a.ok : null;
  return { bank: a.bank || '', no: acctNo(a), name: (a.name || '').trim(), match: matchName(a.name, B.customer), ...(o ? { ok_by: o.code, ok_at: o.at, reason: o.reason } : {}) };
}
function acctHtml(B) {
  const a = B.acct || {};
  return `<div class="grid2"><label>ธนาคาร *<select id="acBank"><option value="">— เลือก —</option>${BANKS.map(x => `<option ${a.bank === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>เลขบัญชี / พร้อมเพย์ *<input id="acNo" inputmode="numeric" maxlength="24" autocomplete="off" value="${esc(a.no || '')}"></label></div>
    <label>ชื่อบัญชี * <span class="muted sm">(ตามที่แอปธนาคารแสดง)</span><input id="acName" maxlength="100" autocomplete="off" value="${esc(a.name || '')}"></label>
    ${B.customer ? '<button class="btn ghost sm" id="acSame" type="button">ใช้ชื่อตามบัตร</button>' : ''}
    <div id="acChk"></div>`;
}
function showAcctCheck(B, force) {
  const el = $('#acChk'); if (!el) return;
  const a = B.acct || {}, m = matchName(a.name, B.customer), nm = esc((B.customer || {}).name || '');
  if (!m) { el.innerHTML = force && !(a.name || '').trim() ? '<div class="banner warn ac-b">ใส่ชื่อบัญชีก่อน</div>' : ''; return; }
  if (m === 'ok') { el.innerHTML = '<div class="banner ok ac-b">✓ ชื่อบัญชีตรงกับชื่อบนบัตรประชาชน</div>'; return; }
  if (m === 'part') { el.innerHTML = `<div class="banner ok ac-b">✓ ชื่อตรง นามสกุลขึ้นต้นตรงกัน — ดูในแอปธนาคารอีกครั้ง (บนบัตร: ${nm})</div>`; return; }
  if (acctApproved(B)) { el.innerHTML = `<div class="banner warn ac-b">ชื่อไม่ตรงกับผู้ขาย · ${esc(a.ok.code)} ยืนยันแล้ว: ${esc(a.ok.reason)}</div>`; return; }
  el.innerHTML = `<div class="banner ac-b ac-bad"><div><b>⚠️ ชื่อบัญชีไม่ตรงกับผู้ขาย</b><br>บนบัตร: ${nm}<br>ควรโอนเข้าบัญชีของผู้ขายเท่านั้น</div></div>
    <button class="btn ghost block" id="acOwner" type="button">จำเป็นต้องโอนบัญชีนี้ → ให้เจ้าของยืนยัน</button>`;
  $('#acOwner').onclick = () => acctApprove(B);
}
function bindAcct(B) {
  if (!$('#acBank')) return;
  let t; const set = (k, v) => { B.acct = { ...(B.acct || {}), [k]: v }; clearTimeout(t); t = setTimeout(() => showAcctCheck(B), 250); };
  $('#acBank').onchange = (e) => set('bank', e.target.value);
  $('#acNo').oninput = (e) => set('no', e.target.value);
  $('#acName').oninput = (e) => set('name', e.target.value);
  if ($('#acSame')) $('#acSame').onclick = () => { const v = (B.customer || {}).name || ''; $('#acName').value = v; set('name', v); };
  showAcctCheck(B);
}
function acctApprove(B) {
  if (!S.online || !S.session.token) return toast('ต้องออนไลน์เพื่อให้เจ้าของยืนยัน', 'err');
  const owners = S.staffList.filter(s => s.role === 'owner'), a = B.acct || {};
  modal(`<h2>โอนเข้าบัญชีที่ชื่อไม่ตรง</h2>
    <p>ผู้ขาย <b>${esc((B.customer || {}).name || '')}</b><br>ชื่อบัญชี <b>${esc(a.name || '')}</b><br><span class="muted">${esc(a.bank || '')} ${esc(acctNo(a))}</span></p>
    <label>เหตุผล *<input id="aaWhy" maxlength="200" placeholder="เช่น บัญชีลูกชาย ผู้ขายยินยอม" autofocus></label>
    <label>เจ้าของที่ยืนยัน<select id="aaCode">${owners.map(o => `<option value="${esc(o.code)}" ${o.code === me().code ? 'selected' : ''}>${esc(o.code)}-${esc(o.nickname)}</option>`).join('')}</select></label>
    <label>PIN เจ้าของ<input id="aaPin" type="password" inputmode="numeric" maxlength="6" class="pin-input" autocomplete="off"></label>
    <p class="muted sm">บันทึกชื่อผู้ยืนยันและเหตุผลไว้ในประวัติ · ถ้าแก้เลขบัญชีหรือชื่อ ต้องยืนยันใหม่</p>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">กลับ</button><button class="btn danger" id="aaOk">ยืนยันให้โอนบัญชีนี้</button></div>`, { sticky: true });
  $('#aaPin').onkeydown = (e) => { if (e.key === 'Enter') $('#aaOk').click(); };
  $('#aaOk').onclick = async (ev) => {
    const reason = $('#aaWhy').value.trim(); if (!reason) return toast('ใส่เหตุผล', 'err');
    if (!$('#aaPin').value) return toast('ให้เจ้าของใส่ PIN', 'err');
    const key = acctKey(B); busy(ev.target, true);
    try {
      const r = await api('approve_transfer_name', { p_token: S.session.token, p_code: $('#aaCode').value, p_pin: $('#aaPin').value, p_info: { job_no: B.job_no, seller: (B.customer || {}).name, account_name: a.name, reason } });
      B.acct = { ...B.acct, ok: { key, code: r.code, at: r.at, reason } }; closeModal(); showAcctCheck(B); toast('เจ้าของยืนยันแล้ว');
    } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); if ($('#aaPin')) $('#aaPin').value = ''; }
  };
}
// บันทึกโอนแล้ว/สลิป · คืน true ถ้าขึ้นระบบแล้ว, false ถ้าเก็บรอส่ง
async function sendTransfer(b, slip) {
  const at = b.transferred_at || now().toISOString(), rec = await idb.get('bills', b.id).catch(() => null);
  const queue = async () => { const cur = await idb.get('bills', b.id); cur.xfer = { at, by: me().code, slip: slip || (cur.xfer || {}).slip || null }; await idb.put('bills', cur); b.transferred_at = at; b.has_slip = !!cur.xfer.slip; await updatePending(); syncNow(); return false; };
  if (rec && !rec.synced) return queue();
  try {
    const r = await api('mark_bill_transferred', { p_token: S.session.token, p_id: b.id, p_at: at, p_slip: slip || null, p_by: me().code });
    b.transferred_at = r.transferred_at; b.has_slip = r.has_slip; return true;
  } catch (e) { if (rec && (isNet(e) || e.message === 'SESSION_INVALID')) return queue(); throw e; }
}
function transferModal(b, staff, first) {
  const a = b.pay_account || {}, done = !!b.transferred_at; let slip = null;
  const w = modal(`<div class="card-h"><h2>${done ? 'แนบสลิป' : 'โอนเงินให้ลูกค้า'}</h2><span>${xfPill(b)}</span></div>
    <div class="total-box"><span>ยอดโอน · บิล ${esc(b.bill_no)}</span><b>${money(b.pay_transfer)}</b><small>บาท</small></div>
    <div class="xf-r"><span>ธนาคาร</span><b>${esc(a.bank)}</b></div>
    <div class="xf-r"><span>เลขบัญชี</span><span><b>${esc(a.no)}</b> <button class="btn ghost sm" id="xfCopy">คัดลอก</button></span></div>
    <div class="xf-r"><span>ชื่อบัญชี</span><b>${esc(a.name)}</b></div>
    ${a.ok_by ? `<div class="banner warn ac-b">ชื่อไม่ตรงกับผู้ขาย (${esc((b.customer || {}).name || '')}) · ${esc(a.ok_by)} ยืนยัน: ${esc(a.reason || '')}</div>` : ''}
    ${done ? '' : '<p class="muted sm">โอนในแอปธนาคาร ตรวจชื่อผู้รับและยอดให้ตรงก่อนกดโอน แล้วค่อยกดปุ่มด้านล่าง</p>'}
    <label class="pw-ph xf-slip" id="xfBox"><span>📎 <b>แนบรูปสลิป</b><br><small>เลือกรูป หรือกด Ctrl+V วางรูป · ไม่มีตอนนี้ก็แนบทีหลังได้ จากคอมหรือมือถือ</small></span><input type="file" accept="image/*" id="xfFile" hidden></label>
    <button class="btn gold block xl" id="xfOk" ${done ? 'disabled' : ''}>${done ? 'บันทึกสลิป' : first ? '✓ โอนแล้ว → พิมพ์ใบรับซื้อ' : '✓ โอนแล้ว'}</button>
    <div class="row">${first ? '<button class="btn ghost grow" id="xfPrint">พิมพ์ใบก่อน (ขึ้นว่ารอโอน)</button>' : ''}<button class="btn ghost grow" id="xfLater">${done ? 'ปิด' : 'โอนทีหลัง'}</button></div>`, { sticky: true });
  const take = async (f) => {
    if (!f) return;
    try { slip = await compressImage(f, 1400, .8); } catch (e) { return toast(ERR.BAD_SLIP, 'err'); }
    const sp = $('#xfBox span'); if (!w.isConnected || !sp) return; sp.innerHTML = `<img src="${slip}" alt="สลิป">`; $('#xfOk').disabled = false;
  };
  const onPaste = (e) => { if (!w.isConnected) return document.removeEventListener('paste', onPaste); const f = Array.from((e.clipboardData || {}).files || []).find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } };
  document.addEventListener('paste', onPaste);
  $('#xfFile').onchange = (e) => take(e.target.files[0]);
  $('#xfCopy').onclick = async () => { try { await navigator.clipboard.writeText(acctDigits(a)); toast('คัดลอกเลขบัญชีแล้ว'); } catch (e) { toast('คัดลอกไม่ได้ — พิมพ์เลขเอง', 'err'); } };
  const refresh = () => { if (S.screen === 'bills') renderBills(); else if (S.screen === 'buy' && S.buyView === 'board') loadXfTodo(); };
  $('#xfLater').onclick = () => { closeModal(); if (first) toast('บิลนี้ขึ้นป้าย "รอโอน" ไว้ในหน้า สรุปวันนี้', 'warn'); refresh(); };
  if ($('#xfPrint')) $('#xfPrint').onclick = () => printReceipt(b, staff);
  $('#xfOk').onclick = async (ev) => {
    busy(ev.target, true);
    try {
      const ok = await sendTransfer(b, slip); closeModal();
      toast(ok ? (done ? 'แนบสลิปแล้ว' : slip ? 'บันทึกโอนแล้ว พร้อมสลิป' : 'บันทึกโอนแล้ว — อย่าลืมแนบสลิป') : 'บันทึกโอนแล้วในเครื่องนี้ จะส่งขึ้นระบบให้เอง');
      if (first) printReceipt(b, staff); refresh();
    } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); }
  };
}
async function slipView(b, staff) {
  let r; try { r = await api('get_bill_slip', { p_token: S.session.token, p_id: b.id }); } catch (e) { return toast(errText(e), 'err'); }
  if (!r || !r.img) return toast('บิลนี้ยังไม่มีสลิป', 'warn');
  modal(`<h2>สลิปโอนเงิน ${esc(b.bill_no)}</h2><p class="muted sm">โอน ${money(b.pay_transfer)} บาท · ${esc(acctText(b.pay_account))}<br>${esc(xfLine(b))}${b.transferred_by ? ' โดย ' + esc(b.transferred_by) : ''} · แนบ ${esc(thDateTime(r.at))} โดย ${esc(r.by || '')}</p>
    <img class="xf-img" src="${esc(r.img)}" alt="สลิปโอนเงิน">
    <div class="row end">${isOwner() ? '<label class="btn ghost">เปลี่ยนสลิป<input type="file" accept="image/*" id="svFile" hidden></label>' : ''}<button class="btn" onclick="closeModal()">ปิด</button></div>`);
  if ($('#svFile')) $('#svFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await sendTransfer(b, await compressImage(f, 1400, .8)); toast('เปลี่ยนสลิปแล้ว'); slipView(b, staff); } catch (x) { toast(x.message ? errText(x) : ERR.BAD_SLIP, 'err'); }
  };
}
// แถบเตือน: บิลที่รอโอน / โอนแล้วแต่ยังไม่มีสลิป (ทุกวัน)
async function loadXfTodo() {
  loadBkBan();
  const el = $('#xfTodo'); if (!el || !S.online || !S.session || !S.session.token) return;
  let l; try { l = await api('list_transfer_todo', { p_token: S.session.token }); } catch (e) { return; }
  if (!el.isConnected || !Array.isArray(l)) return;
  const q = (await idb.all('bills').catch(() => [])).filter(r => r.xfer).map(r => r.id); l = l.filter(x => !q.includes(x.id));
  const wait = l.filter(x => x.wait), ns = l.filter(x => !x.wait);
  el.innerHTML = l.length ? `<div class="banner warn"><span>${wait.length ? `⏳ รอโอนให้ลูกค้า ${wait.length} บิล · ${money(wait.reduce((t, x) => t + num(x.amount), 0))} บาท` : ''}${wait.length && ns.length ? '<br>' : ''}${ns.length ? `📎 ยังไม่มีสลิป ${ns.length} บิล` : ''}</span> <button class="btn sm" id="xfSee">ดู</button></div>` : '';
  if (l.length) $('#xfSee').onclick = () => {
    modal(`<h2>รอโอน / รอสลิป</h2><div class="list">${l.map((x, i) => `<button class="list-row" data-xf="${i}"><div><b>${esc(x.bill_no)}</b> <span class="muted sm">${esc(thDateTime(x.created_at))}</span><br><span class="sm">${esc(x.name || '')}</span></div><div class="right"><b>${money(x.amount)}</b><br><span class="pill warn">${x.wait ? 'รอโอน' : 'ยังไม่มีสลิป'}</span></div></button>`).join('')}</div>
      <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button></div>`);
    $$('[data-xf]').forEach(bt => bt.onclick = async () => {
      const x = l[+bt.dataset.xf], d = bkkDate(x.created_at);
      try { const b = (await api('list_bills', { p_token: S.session.token, p_from: d, p_to: d })).find(y => y.id === x.id); if (!b) return toast(ERR.NOT_FOUND, 'err'); transferModal(b, S.staffList.find(s => s.code === b.staff_code)); } catch (e) { toast(errText(e), 'err'); }
    });
  };
}
// จอเต็มให้ลูกค้าดูผลก่อน/หลังหลอม (ไม่มีราคา)
function customerCompare(B) {
  const w = document.createElement('div'); w.className = 'sigpad review';
  w.innerHTML = `<div class="sp-top"><span>ผลการหลอม · ${esc(B.job_no || '')}</span><b>${esc((B.customer || {}).name || '')}</b></div>
    <div class="rv-body"><table class="cmp big"><thead><tr><th></th><th>ก่อนหลอม</th><th>หลังหลอม</th><th>ต่าง</th></tr></thead><tbody>${compareRows(B)}</tbody></table>
    ${B.melt_note ? `<div class="rv-note">${esc(B.melt_note)}</div>` : ''}</div>
    <div class="sp-bar"><button class="btn gold grow" id="rvClose">ปิด</button></div>`;
  document.body.appendChild(w); $('#rvClose').onclick = () => w.remove();
}
// จอเต็มให้ลูกค้าตรวจก่อนเซ็น
// ---------------------------------------------------------------- ลูกค้าเซ็นยินยอมก่อนฝน / ก่อนหลอม
// B.consent = { file, melt } · แต่ละใบเก็บเงื่อนไข รายการ ราคาเบื้องต้น และลายเซ็น ณ ตอนเซ็น
const CONSENT_TITLE = { file: 'ใบยินยอมให้ฝนเปิดผิว', melt: 'ใบยินยอมให้ฝนเปิดผิวและหลอม' };
const CONSENT_FILE = 'ข้าพเจ้ายินยอมให้ร้านฝน/ขูดเปิดผิวชิ้นงานเพื่อตรวจเนื้อโลหะ และรับทราบว่าจะมีรอยถาวรบนชิ้นงาน';
const consentTerms = (kind, fee) => kind === 'file' ? ['ทรัพย์สินตามรายการนี้เป็นของข้าพเจ้าโดยชอบด้วยกฎหมาย', CONSENT_FILE] : [
  'ทรัพย์สินตามรายการนี้เป็นของข้าพเจ้าโดยชอบด้วยกฎหมาย', CONSENT_FILE,
  'ข้าพเจ้ายินยอมให้ร้านหลอมชิ้นงาน และรับทราบว่าหลอมแล้วจะกลายเป็นก้อน ไม่สามารถทำกลับเป็นรูปเดิมได้',
  'น้ำหนักและเปอร์เซ็นต์หลังหลอมอาจลดลง ราคาก่อนหลอมเป็นราคาเบื้องต้น ราคาจริงคิดจากผลหลังหลอม',
  'พลอย เพชร หรือส่วนที่ต้องการเก็บไว้ ข้าพเจ้าแจ้งให้ถอดออกก่อนหลอมแล้ว',
  `หลังหลอม ถ้าข้าพเจ้าไม่ตกลงขาย จะรับคืนเป็นก้อนทองตามน้ำหนักจริงหลังหลอม และจ่ายค่าหลอม ${money(fee)} บาท`];
const consentItems = (B) => B.items.filter(i => i.destination === 'lump').map(i => ({ metal: i.metal, kind: i.kind || '', weight: num(i.pre_weight || i.weight), pct: num(i.pre_pct || i.pct), amount: num(i.pre_amount != null ? i.pre_amount : i.amount) }));
// รายการที่จะหลอมต้องตรงกับที่ลูกค้าเซ็นไว้ ถ้าแก้น้ำหนัก/%/ราคาต้องเซ็นใหม่ · ใบฝนดูแค่ชิ้นงาน เพราะ % เปลี่ยนได้หลังฝน
function consentOk(B, kind) {
  const c = B.consent && B.consent[kind]; if (!c || !c.img) return false;
  const k = (l) => JSON.stringify(l.map(i => kind === 'melt' ? [i.metal, i.kind, i.weight, i.pct, i.amount] : [i.metal, i.kind]));
  return k(c.items) === k(kind === 'melt' ? consentItems(B) : fileItems(B)) && c.id_card === ((B.customer || {}).id_card || '');
}
const fileItems = (B) => B.items.map(i => ({ metal: i.metal, kind: i.kind || '', weight: num(i.pre_weight || i.weight), pct: num(i.pre_pct || i.pct), amount: num(i.pre_amount != null ? i.pre_amount : i.amount) }));
function askConsent(B, kind) {
  if (!B.customer) { toast('อ่านบัตรลูกค้าก่อน', 'err'); return Promise.resolve(false); }
  if (!B.items.length) { toast('ใส่รายการก่อน', 'err'); return Promise.resolve(false); }
  const items = kind === 'melt' ? consentItems(B) : fileItems(B), fee = returnFee(), terms = consentTerms(kind, fee), M = metals(), est = items.reduce((t, i) => t + i.amount, 0);
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'sigpad review'; w.id = 'consent';
    w.innerHTML = `<div class="sp-top"><span>${CONSENT_TITLE[kind]}</span><b>${esc(B.customer.name)}</b>${kind === 'melt' ? `<span class="sp-amt">เบื้องต้น ${money(est)} ฿</span>` : ''}</div>
      <div class="rv-body"><table class="cmp big"><thead><tr><th>ชิ้นงาน</th><th>น้ำหนัก</th><th>%</th>${kind === 'melt' ? '<th>ราคาเบื้องต้น</th>' : ''}</tr></thead><tbody>
        ${items.map(i => `<tr><td>${esc((M[i.metal] || {}).label || i.metal)} ${esc(i.kind)}</td><td>${gram(i.weight)} ก.</td><td>${i.pct}%</td>${kind === 'melt' ? `<td>${money(i.amount)}</td>` : ''}</tr>`).join('')}</tbody></table>
        <ol class="cs-terms">${terms.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
        <label class="chk-row cs-chk"><input type="checkbox" data-cs> ยินยอมให้<b>ฝนเปิดผิว</b></label>
        ${kind === 'melt' ? '<label class="chk-row cs-chk"><input type="checkbox" data-cs> ยินยอมให้<b>หลอม</b> และเข้าใจว่าหลอมแล้วเปลี่ยนกลับไม่ได้</label>' : ''}</div>
      <div class="sp-bar"><button class="btn ghost" id="csNo">ลูกค้ายังไม่ยินยอม</button><button class="btn gold grow" id="csOk" disabled>✍️ อ่านแล้ว เซ็นยินยอม</button></div>`;
    document.body.appendChild(w); const q = (x) => w.querySelector(x), ck = [...w.querySelectorAll('[data-cs]')];
    ck.forEach(c => c.onchange = () => { q('#csOk').disabled = !ck.every(x => x.checked); });
    q('#csNo').onclick = () => { w.remove(); res(false); };
    q('#csOk').onclick = () => { const o = { customer: B.customer };
      signaturePad(async () => {
        const sg = await staffSign(me().code, { doc: CONSENT_TITLE[kind], desc: `ลูกค้า: ${B.customer.name}` });
        if (!sg) return toast('ยังไม่ได้บันทึกใบยินยอม — ให้เซ็นใหม่', 'warn');
        if (!B.job_no) B.job_no = nextJobNo();
        B.consent = { ...(B.consent || {}), [kind]: { at: o.signed_at, img: o.signature, id_card: B.customer.id_card || '', name: B.customer.name, items, est, fee, terms, staff_code: me().code, staff_name: staffFull(me().code) || me().nickname, staff_img: sg.img, staff_at: sg.at } };
        w.remove(); toast('บันทึกใบยินยอมแล้ว'); res(true);
      }, { obj: o, title: CONSENT_TITLE[kind], desc: items.map(i => `${i.kind} ${gram(i.weight)} ก.`).join(' · '), amount: null }); };
  });
}
const prePhotos = (B) => (B.photos || []).filter(p => p.s === 'pre').concat((B.items || []).map((it, i) => it.xrf && it.xrf.photo ? { i, img: it.xrf.photo, at: it.xrf.photo_at } : null).filter(Boolean));
function consentA4(x, kind, jobNo, pics = []) {
  const shop = S.settings.shop || {}, M = metals();
  return `<section class="a4"><header>${shop.logo ? `<img src="${shop.logo}" alt="">` : ''}<div class="s"><h1>${esc(shop.name || '')}</h1><p>${[shop.name2, shop.branch].filter(Boolean).map(esc).join(' · ')}</p>${shop.address ? `<p>${esc(shop.address)}</p>` : ''}${shop.phone ? `<p>โทร ${esc(shop.phone)}</p>` : ''}</div><div class="n"><h2 class="cs-h">${kind === 'melt' ? 'ใบยินยอม<br>ให้ฝนเปิดผิวและหลอม' : 'ใบยินยอม<br>ให้ฝนเปิดผิว'}</h2></div></header>
    <div class="info"><div><h3>เจ้าของทรัพย์สิน</h3><p class="nm">${esc(x.name)}</p><p>เลขบัตรประชาชน ${esc(fmtId(x.id_card))}</p></div><table class="meta"><tr><td>งาน</td><td><b>${esc(jobNo || '')}</b></td></tr><tr><td>เซ็นเมื่อ</td><td>${esc(thDateTime(x.at))}</td></tr><tr><td>ผู้รับเรื่อง</td><td>${esc(x.staff_name || '')}</td></tr></table></div>
    <table class="it"><thead><tr><th>#</th><th class="l">รายการ</th><th>น้ำหนัก (กรัม)</th><th>%</th>${kind === 'melt' ? '<th>ราคาเบื้องต้น (บาท)</th>' : ''}</tr></thead><tbody>${x.items.map((i, n) => `<tr><td class="c">${n + 1}</td><td><b>${esc((M[i.metal] || {}).label || i.metal)} · ${esc(i.kind)}</b></td><td class="r">${gram(i.weight)}</td><td class="r">${num(i.pct).toFixed(2)}</td>${kind === 'melt' ? `<td class="r">${money(i.amount)}</td>` : ''}</tr>`).join('')}</tbody></table>
    ${pics.length ? `<div class="xb">${pics.map(p => `<figure><img src="${p.img}" alt=""><figcaption>รายการที่ ${p.i + 1} ก่อนหลอม ${p.at ? esc(thTime(p.at)) : ''}</figcaption></figure>`).join('')}</div>` : ''}
    <ol class="cs-terms">${x.terms.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
    <p class="cs-yes">☑ ยินยอมให้ฝนเปิดผิว${kind === 'melt' ? ' &nbsp; ☑ ยินยอมให้หลอม' : ''} — ลูกค้าเซ็น<b>ก่อน</b>เริ่มดำเนินการ</p>
    <div class="sg"><div><div class="im${isFinger(x.img) ? ' fp' : ''}"><img src="${x.img}" alt=""></div><hr><b>(${esc(x.name)})</b><span>ผู้ให้ความยินยอม · ${sigWord(x.img)} ${esc(thDateTime(x.at))}</span></div>
      <div><div class="im">${x.staff_img ? `<img src="${x.staff_img}" alt="">` : ''}</div><hr><b>(${esc(x.staff_name || '')})</b><span>ผู้รับเรื่อง${x.staff_at ? ` · ยืนยันเซ็น ${esc(thDateTime(x.staff_at))}` : ''}</span></div></div></section>`;
}
function consentView(B, kind) {
  const x = B.consent[kind];
  modal(`<div class="a4-view" id="a4v">${consentA4(x, kind, B.job_no, prePhotos(B))}</div><div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button><button class="btn" id="csPrint">พิมพ์ (A4)</button></div>`, { wide: true });
  $('#modal .modal').classList.add('a4m'); a4Fit($('#a4v'));
  $('#csPrint').onclick = () => { const t0 = document.title; document.title = `${B.job_no || ''} ใบยินยอม ${x.name}`.trim(); window.addEventListener('afterprint', () => { document.title = t0; }, { once: true }); $('#print').innerHTML = consentA4(x, kind, B.job_no, prePhotos(B)); printNow(); };
}
// ใบรับซื้อใบเดียว 2 จุดเซ็น: 1 ยินยอมฝน/หลอม (เซ็นก่อนหลอม) · 2 ยินยอมขาย (เซ็นหลังหลอม)
const meltConsent = (b) => { const x = b.consent && b.consent.melt; return x && x.img ? x : null; };
const consentBlock = (b) => { const x = meltConsent(b); if (!x) return '';
  return `<div class="cs-one"><div class="cs-t"><h3>1. ยินยอมให้ฝนเปิดผิวและหลอม <span>เซ็นก่อนหลอม</span></h3><p>ราคาเบื้องต้นก่อนหลอม ${money(x.est)} บาท (${x.items.map(i => `${esc(i.kind)} ${gram(i.weight)} ก. ${num(i.pct).toFixed(2)}%`).join(', ')})</p><ul>${x.terms.slice(1).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
    <div class="cs-s"><div class="im${isFinger(x.img) ? ' fp' : ''}"><img src="${x.img}" alt=""></div><hr><b>(${esc(x.name)})</b><span>ผู้ยินยอมให้หลอม<br>${sigWord(x.img)} ${esc(thDateTime(x.at))}</span></div></div>`; };
function reviewOverlay(B) {
  const t = buyTotalOf(B), cash = B.cash == null ? t : Math.min(num(B.cash), t), tr = t - cash, M = metals(), rc = S.settings.receipt || {};
  const w = document.createElement('div'); w.className = 'sigpad review'; w.id = 'review';
  w.innerHTML = `<div class="sp-top"><span>ตรวจรายละเอียดก่อนเซ็น</span><b>${esc(B.job_no || '')}</b><span class="sp-amt">${money(t)} ฿</span></div>
    <div class="rv-body">
      <div class="rv-row"><span>ผู้ขาย</span><b>${esc(B.customer.name)} · ${esc(fmtId(B.customer.id_card))}</b></div>
      <div class="rv-row"><span>ผู้รับซื้อ</span><b>${esc(staffFull(me().code) || me().nickname)} · ${esc((S.settings.shop || {}).name || '')} ${esc((S.settings.shop || {}).branch || '')}</b></div>
      <table class="cmp big"><thead><tr><th></th><th>ก่อนหลอม</th><th>หลังหลอม</th></tr></thead><tbody>
      ${B.items.map((it, k) => `<tr class="sec"><td colspan="3"><b>${k + 1}. ${esc((M[it.metal] || {}).label)} ${esc(it.kind || '')}</b></td></tr>
        ${it.destination === 'lump' ? `<tr><td>น้ำหนัก</td><td>${gram(it.pre_weight)} ก.</td><td><b>${gram(it.weight)} ก.</b></td></tr><tr><td>% ทอง</td><td>${esc(it.pre_pct)}%</td><td><b>${esc(it.pct)}%</b></td></tr>`
          : `<tr><td>น้ำหนัก · %</td><td></td><td><b>${gram(it.weight)} ก. · ${esc(it.pct)}%</b></td></tr>`}
        <tr><td>ราคา</td><td></td><td><b>${money(it.amount)}</b></td></tr>`).join('')}
      <tr class="tot"><td>ราคารับซื้อ</td><td></td><td>${money(t)} บาท</td></tr>
      ${cash ? `<tr><td>รับเงินสด</td><td></td><td>${money(cash)}</td></tr>` : ''}${tr ? `<tr><td>รับโอน (${esc(acctText(B.acct))})</td><td></td><td>${money(tr)}</td></tr>` : ''}</tbody></table>
      ${rc.consent ? `<div class="rv-note">${esc(rc.consent)}</div>` : ''}
    </div>
    <div class="sp-bar"><button class="btn ghost" id="rvNo">ยังไม่ตกลง</button><button class="btn gold grow" id="rvOk">✍️ ตรวจแล้ว ${signMode() === 'off' ? 'ยืนยัน' : 'เซ็นชื่อยืนยัน'}</button></div>`;
  document.body.appendChild(w);
  $('#rvNo').onclick = () => w.remove();
  $('#rvOk').onclick = () => { w.remove(); B.reviewed = true; if (signMode() === 'off') confirmBill(); else signaturePad(() => confirmBill()); };
}
async function declineJob(B) {
  if (!B.customer && B.isNew) { S.buy = null; S.buyView = 'board'; return renderBuy(); }
  if (!confirm(`ปิดงาน ${B.job_no || ''} — ลูกค้าไม่ขาย คืนของแล้ว?`)) return;
  B.status = 'declined'; await saveJob(B, 'declined'); toast('ปิดงานแล้ว'); S.buy = null; S.buyView = 'board'; renderBuy();
}
function returnJob(B) {
  modal(`<h2>คืนก้อนทองให้ลูกค้า</h2><p class="muted">${esc(B.job_no)} · ${esc((B.customer || {}).name || '')}</p>
    <label>ค่าหลอม (บาท)<input id="rtFee" inputmode="decimal" value="${returnFee()}"></label>
    <p class="muted sm">รับค่าหลอมเป็นเงินสด · นับเป็นเงินเข้าในสรุปวันนี้ · พิมพ์ใบคืนก้อนทองให้ลูกค้าเซ็นรับ</p>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">กลับ</button><button class="btn gold" id="rtOk">คืนก้อนทอง + พิมพ์ใบ</button></div>`);
  $('#rtOk').onclick = async () => {
    const sg = await staffSign(me().code, { doc: 'ใบคืนก้อนทอง', desc: `${B.job_no || ''} · ${(B.customer || {}).name || ''}`, role: 'ผู้คืน' }); if (!sg) return;
    B.ret_sign = { ...sg, name: staffFull(me().code) || me().nickname };
    B.fee = num($('#rtFee').value); B.status = 'returned'; closeModal();
    await saveJob(B, 'returned'); printReturnSlip(B); toast(`คืนก้อนทอง ${B.job_no} แล้ว`); S.buy = null; S.buyView = 'board'; renderBuy();
  };
}
function slipHead(title) {
  const shop = S.settings.shop || {};
  return `<div class="r-c r-b r-xl">${esc(shop.name || '')}</div><div class="r-c">${esc(shop.branch || '')}</div>${shop.phone ? `<div class="r-c r-s">โทร ${esc(shop.phone)}${shop.line ? ' · LINE ' + esc(shop.line) : ''}</div>` : ''}<div class="r-hr"></div><div class="r-c r-b r-l">${title}</div>`;
}
function printSlip(html, title) {
  const t0 = document.title; document.title = title; const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back);
  $('#print').innerHTML = `<div class="rcpt">${html}<div class="r-feed"></div></div>`; setTimeout(() => window.print(), 150);
}
function printQuote(B) {
  const M = metals(), c = B.customer || {};
  const est = B.items.reduce((t, i) => t + num(i.pre_amount != null ? i.pre_amount : i.amount), 0);
  slipPreview('quote', B, `${slipHead('ใบตีราคาเบื้องต้น')}<div class="r-c r-s">(ไม่ใช่ใบรับซื้อ)</div>
    <div class="r-row"><span>งาน</span><b>${esc(B.job_no || '')}</b></div><div class="r-row"><span>วันที่</span><span>${esc(thDateTime(now()))}</span></div>
    <div class="r-b">ลูกค้า: ${esc(c.name || '')}</div><div class="r-hr"></div>
    ${B.items.map((it, i) => `<div>${i + 1}. ${esc((M[it.metal] || {}).label || it.metal)} ${esc(it.kind || '')}</div><div class="r-row r-s"><span>${gram(it.pre_weight || it.weight)} ก. · ${esc(it.pre_pct || it.pct)}%</span><b>${money(it.pre_amount != null ? it.pre_amount : it.amount)}</b></div>`).join('')}
    <div class="r-hr"></div><div class="r-row r-b r-l"><span>ราคาเบื้องต้น</span><span>${money(est)}</span></div>
    <div class="r-s r-j">ราคาจริงคิดจากน้ำหนักและเปอร์เซ็นต์หลังหลอม ซึ่งอาจลดลงเล็กน้อยจากน้ำประสาน/สิ่งเจือปน</div>`, `${B.job_no || 'ใบตีราคา'} ใบตีราคา ${c.name || ''}`.trim());
}
// ช่องลงชื่อฝั่งร้านบนใบ 58 มม. (มีลายเซ็นที่ยืนยันแล้ว / มีแค่ชื่อ)
const staffSignHtml = (img, name, role) => img ? `<div class="r-sigimg"><img src="${img}" alt=""></div><div class="r-sign r-signed"><span>ลงชื่อ</span><i></i><span>${role}</span></div><div class="r-c r-s">(${esc(name)})</div>`
  : `<div class="r-sign"><span>ลงชื่อ</span><i><b class="r-bname">${esc(name)}</b></i><span>${role}</span></div>`;
const staffSignOps = (ops, im, name, role) => { if (im) ops.push({ k: 'sp', h: 10 }, { k: 'img', im, w: 230, maxh: 90 }, { k: 'sp', h: -26 }, { k: 'sign', a: 'ลงชื่อ', r: role }, { k: 't', t: `(${name})`, s: 18, c: 1, wrap: 1 }); else ops.push({ k: 'sp', h: 16 }, { k: 'sign', a: 'ลงชื่อ', r: role, mid: name }); };
function printReturnSlip(B) {
  const M = metals(), c = B.customer || {};
  slipPreview('return', B, `${slipHead('ใบคืนก้อนทอง')}
    <div class="r-row"><span>งาน</span><b>${esc(B.job_no || '')}</b></div><div class="r-row"><span>วันที่</span><span>${esc(thDateTime(now()))}</span></div>
    <div class="r-b">ลูกค้า: ${esc(c.name || '')}</div><div class="r-s">เลขบัตร ${esc(fmtId(c.id_card))}</div><div class="r-hr"></div>
    ${B.items.map((it, i) => `<div>${i + 1}. ${esc((M[it.metal] || {}).label || it.metal)} ${esc(it.kind || '')}</div><div class="r-row r-s"><span>ก่อนหลอม ${gram(it.pre_weight || it.weight)} ก. · ${esc(it.pre_pct || it.pct)}%</span></div>${it.measured ? `<div class="r-row r-s"><span>หลังหลอม ${gram(it.weight)} ก. · ${esc(it.pct)}%</span></div>` : ''}`).join('')}
    <div class="r-hr"></div><div class="r-row r-b"><span>ค่าหลอม</span><span>${money(B.fee)} บาท</span></div>
    ${B.consent && B.consent.melt ? `<div class="r-s r-j">ลูกค้าเซ็นยินยอมให้หลอมเมื่อ ${esc(thDateTime(B.consent.melt.at))}</div>` : ''}<div class="r-s r-j">ลูกค้าได้รับก้อนทองคืนครบถ้วนแล้ว</div>
    <div class="r-sign"><span>ลงชื่อ</span><i></i><span>ผู้รับคืน</span></div><div class="r-c r-s">(${esc(c.name || '')})</div>
    ${staffSignHtml(B.ret_sign && B.ret_sign.img, (B.ret_sign && B.ret_sign.name) || staffFull(me().code) || me().nickname, 'ผู้คืน')}`, `${B.job_no} คืนก้อนทอง ${c.name || ''}`.trim());
}

// ---------------------------------------------------------------- ลายเซ็นลูกค้า
const signMode = () => ((S.settings && S.settings.receipt) || {}).sign_mode || 'optional';
function drawSigBox() {
  const el = $('#cf_sig'); if (!el) return;
  const B = S.buy, sm = signMode();
  el.innerHTML = B.signature
    ? `<div class="sig-prev"><img src="${B.signature}" alt="ลายเซ็นลูกค้า"><span class="muted sm">${isFinger(B.signature) ? 'ลายนิ้วมือผู้ขาย' : 'ลายเซ็นผู้ขาย'} · ${thTime(B.signed_at)}</span></div>
       <div class="row" style="gap:8px"><button class="btn ghost sm" id="sigAgain">↺ ให้เซ็นใหม่</button><button class="btn ghost sm" id="sigDel">ลบลายเซ็น</button></div>
       <label class="chk-row"><input type="checkbox" id="cf_consent" ${B.reviewed ? 'checked' : ''}> ลูกค้าตรวจรายการ น้ำหนัก ราคา และยืนยันขายแล้ว</label>`
    : `<button class="btn block sig-btn" id="sigGo">✍️ ให้ลูกค้าเซ็นชื่อ${sm === 'required' ? ' <span class="pill bad">ต้องเซ็น</span>' : ''}</button>`;
  const go_ = () => signaturePad(); 
  if ($('#sigGo')) $('#sigGo').onclick = go_;
  if ($('#sigAgain')) $('#sigAgain').onclick = go_;
  if ($('#sigDel')) $('#sigDel').onclick = () => { B.signature = null; B.signed_at = null; drawSigBox(); };
}
// ----- ปากกาแผ่นเซ็นชื่อ: เซ็นได้อย่างเดียว กดปุ่มไม่ได้ (ต้องเปิด Windows Ink ในโปรแกรมปากกา เบราว์เซอร์จึงแยกปากกากับเมาส์ออก)
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const penOnly = () => load('dd_pen_only', !isMobile);
const onPaper = (t) => !!(t && t.closest && t.closest('#spc,#penTest'));
document.addEventListener('pointermove', (e) => { document.documentElement.classList.toggle('pen', e.pointerType === 'pen' && penOnly()); }, true);
document.addEventListener('pointerover', (e) => { if (e.pointerType === 'pen' && penOnly()) document.documentElement.classList.add('pen'); }, true);
['pointerdown', 'pointerup', 'click', 'auxclick', 'contextmenu'].forEach(n => document.addEventListener(n, (e) => {
  if (e.pointerType !== 'pen' || !penOnly() || onPaper(e.target)) return;
  document.documentElement.classList.add('pen'); e.preventDefault(); e.stopImmediatePropagation();
}, true));
// หน้ากระดาษขาวเต็มจอ ให้ลูกค้าเซ็นตรงไหนก็ได้ → ตัดเฉพาะส่วนที่มีลายเซ็น
function signaturePad(onDone, T) {
  const B = T ? T.obj : S.buy, c = B.customer || {}, M = metals();
  const desc = T ? T.desc : B.items.map(it => `${(M[it.metal] || {}).label || it.metal} ${it.pct}% ${gram(it.weight)} ก.`).join(' · ');
  const w = document.createElement('div'); w.className = 'sigpad'; w.id = 'sigpad';
  w.innerHTML = `<div class="sp-top"><span>✍️ ${T && T.title ? T.title : 'ลูกค้ายืนยันการขาย'}</span><b>${esc(c.name || '')}</b><span class="sp-desc">${esc(desc)}</span><span class="sp-amt">${T && T.amount == null ? '' : money(T ? T.amount : buyTotal()) + ' ฿'}</span></div>
    <div class="sp-paper"><div class="sp-hint">เซ็นชื่อตรงไหนก็ได้บนหน้านี้</div><canvas id="spc"></canvas></div>
    <div class="sp-bar"><button class="btn ghost" id="spCancel">✕ ยกเลิก</button><button class="btn ghost" id="spClear">↺ ล้าง เซ็นใหม่</button>${helperOn() && !(T && T.staff) ? '<button class="btn ghost fp-btn" id="spFinger">👆 เซ็นไม่ได้ → สแกนลายนิ้วมือ</button>' : ''}<button class="btn gold grow" id="spDone">✓ เซ็นเสร็จ</button></div>`;
  document.body.appendChild(w);
  const cv = $('#spc'), paper = w.querySelector('.sp-paper'), dpr = Math.max(1, window.devicePixelRatio || 1);
  let ctx, strokes = [], cur = null, len = 0, lastRaw = null;
  const size = () => { const r = paper.getBoundingClientRect(); cv.width = r.width * dpr; cv.height = r.height * dpr; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); redraw(); };
  // วาดเส้นแบบโค้งนุ่ม (ผ่านจุดกึ่งกลาง) แทนเส้นตรงหักมุม
  const seg = (g, st, i, minW) => { const p0 = st[i - 2] || st[i - 1], p1 = st[i - 1], p2 = st[i];
    const m1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }, m2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    g.lineWidth = Math.max(minW || 0, (p1.w + p2.w) / 2); g.beginPath(); g.moveTo(i < 2 ? p1.x : m1.x, i < 2 ? p1.y : m1.y); g.quadraticCurveTo(p1.x, p1.y, m2.x, m2.y); g.stroke(); };
  const tail = (g, st, minW) => { const n = st.length; if (n < 2) return; const a = st[n - 2], b = st[n - 1];
    g.lineWidth = Math.max(minW || 0, b.w); g.beginPath(); g.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); g.lineTo(b.x, b.y); g.stroke(); };
  const drawStroke = (g, st, minW) => { if (st.length === 1) { g.lineWidth = Math.max(minW || 0, st[0].w); g.beginPath(); g.moveTo(st[0].x, st[0].y); g.lineTo(st[0].x + .1, st[0].y); g.stroke(); return; }
    for (let i = 1; i < st.length; i++) seg(g, st, i, minW); tail(g, st, minW); };
  const redraw = () => { ctx.clearRect(0, 0, cv.width, cv.height); ctx.strokeStyle = '#111'; ctx.lineCap = ctx.lineJoin = 'round'; strokes.forEach(st => drawStroke(ctx, st)); };
  const pt = (e) => { const r = cv.getBoundingClientRect(); const pr = e.pressure && e.pointerType === 'pen' ? e.pressure : .5; return { x: e.clientX - r.left, y: e.clientY - r.top, w: 1.8 + pr * 3.2 }; };
  // กันเมนูคลิกขวา (ปุ่มข้างปากกา/กดค้าง) และการลากรูป
  w.addEventListener('contextmenu', (e) => e.preventDefault());
  w.addEventListener('dragstart', (e) => e.preventDefault());
  w.addEventListener('selectstart', (e) => e.preventDefault());
  cv.onpointerdown = (e) => { e.preventDefault(); if (e.button > 0) return;   // ปุ่มข้างปากกา/คลิกขวา ไม่นับเป็นเส้น
    try { cv.setPointerCapture(e.pointerId); } catch (_) {} cur = [pt(e)]; strokes.push(cur); w.querySelector('.sp-hint').style.opacity = 0; redraw(); };
  cv.onpointermove = (e) => { if (!cur) return; e.preventDefault();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];   // จุดละเอียดทุกจุดจากปากกา
    // กันเส้นดิ้น: ดึงจุดตามปากกาแบบหน่วงนิดหน่อย (ยิ่ง SMOOTH มาก เส้นยิ่งนิ่ง) + ข้ามจุดที่ขยับน้อยเกินไป
    const SMOOTH = .7;
    evs.forEach(ev => { const raw = pt(ev), p1 = cur[cur.length - 1];
      const p2 = { x: p1.x + (raw.x - p1.x) * (1 - SMOOTH), y: p1.y + (raw.y - p1.y) * (1 - SMOOTH), w: p1.w * .7 + raw.w * .3 };
      const d = Math.hypot(p2.x - p1.x, p2.y - p1.y); if (d < 1.2) return; len += d; cur.push(p2); if (cur.length > 2) seg(ctx, cur, cur.length - 1); }); lastRaw = pt(e); };
  cv.onpointerup = cv.onpointercancel = () => { if (cur) { if (lastRaw) { const p1 = cur[cur.length - 1]; if (Math.hypot(lastRaw.x - p1.x, lastRaw.y - p1.y) > 1) { cur.push(lastRaw); seg(ctx, cur, cur.length - 1); } } tail(ctx, cur); } cur = null; lastRaw = null; };
  let full = false;
  if (penOnly() && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().then(() => { if (w.isConnected) full = true; else document.exitFullscreen().catch(() => { }); }).catch(() => { });
  const close = () => { window.removeEventListener('resize', size); w.remove(); if (full && document.fullscreenElement) document.exitFullscreen().catch(() => { }); };
  window.addEventListener('resize', size); size();
  $('#spClear').onclick = () => { strokes = []; len = 0; redraw(); w.querySelector('.sp-hint').style.opacity = 1; };
  $('#spCancel').onclick = () => { close(); if (!T && onDone && S.buy && S.buy.reviewed) reviewOverlay(S.buy); };
  if ($('#spFinger')) $('#spFinger').onclick = () => fingerModal((im) => { B.signature = im; B.signed_at = now().toISOString(); close(); if (onDone) onDone(); else drawSigBox(); });
  $('#spDone').onclick = () => {
    if (!strokes.length || len < 60) return toast('ลายเซ็นสั้นเกินไป — เซ็นใหม่อีกครั้ง', 'err');
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    strokes.flat().forEach(p => { x0 = Math.min(x0, p.x - p.w); y0 = Math.min(y0, p.y - p.w); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.w); });
    const pad = 6, bw = x1 - x0 + pad * 2, bh = y1 - y0 + pad * 2;
    const k = Math.min(1, 600 / bw, 220 / bh), out = document.createElement('canvas');
    out.width = Math.ceil(bw * k); out.height = Math.ceil(bh * k);
    const o = out.getContext('2d'); o.scale(k, k); o.translate(pad - x0, pad - y0); o.strokeStyle = '#000'; o.lineCap = o.lineJoin = 'round';
    strokes.forEach(st => drawStroke(o, st, 2.6 / k));
    B.signature = out.toDataURL('image/png'); B.signed_at = now().toISOString();
    close(); if (onDone) onDone(); else drawSigBox();
  };
}
// ชื่อไฟล์ตอน "บันทึกเป็น PDF" = เลขที่ + ชื่อลูกค้า
const fileTitle = (b) => [b.bill_no, ((b.customer || {}).name || '').replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' ');
function nextBillNo() {
  const d = now(); const ymd = bkkDate(d).split('-'); const be = String(+ymd[0] + 543).slice(2);
  const key = 'dd_seq_' + ymd.join(''); const n = load(key, 0) + 1; store(key, n);
  return `${S.device.device_id}-${be}${ymd[1]}${ymd[2]}-${String(n).padStart(4, '0')}`;
}
// รูป X-ray เก็บแยกจากรายการ เพื่อให้หน้ารายการบิลโหลดเร็ว · photos = [{ i: ลำดับรายการ, s: pre/post, img, at }]
function splitPhotos(items) {
  const photos = [], cut = (x, i, s) => { if (!x) return x; const { photo, photo_at, ...o } = x; if (photo) photos.push({ i, s, img: photo, at: photo_at }); return o; };
  const out = items.map((it, i) => ({ ...it, ...(it.xrf ? { xrf: cut(it.xrf, i, it.pre_pct != null && it.pre_pct !== '' ? 'pre' : 'post') } : {}), ...(it.xrf_post ? { xrf_post: cut(it.xrf_post, i, 'post') } : {}) }));
  return { items: out, photos: photos.length ? photos : null };
}
// ภาพลายนิ้วมือที่เคยใหญ่เกินเพดานจนไม่ถูกบันทึก (ก่อน v1.21.2) เติมกลับจากเครื่องที่ออกบิล
const SIG_OLD_MAX = 200000;
async function restoreSig(rec) {
  const p = rec.payload; if (rec.sig_ok || !p.signature || p.signature.length < SIG_OLD_MAX || !S.online || !S.session || !S.session.token) return;
  try { await api('restore_bill_signature', { p_token: S.session.token, p_id: rec.id, p_signature: p.signature, p_signed_at: p.signed_at }); rec.sig_ok = true; await idb.put('bills', rec); } catch (e) { console.warn('restoreSig', e.message); }
}
async function restoreSigs() { try { for (const b of await idb.all('bills')) if (b.synced && !b.sig_ok && b.payload && (b.payload.signature || '').length >= SIG_OLD_MAX) await restoreSig(b); } catch (e) { } }
async function saveBill(staffCode, sg) {
  const B = S.buy, total = buyTotal(), cash = B.cash == null ? total : Math.min(num(B.cash), total);
  const created = now().toISOString();
  const payload = {
    id: B.id, bill_no: nextBillNo(), staff_code: staffCode, device_id: S.device.device_id, created_at: created,
    customer: { id_card: B.customer.id_card, name: B.customer.name, name_en: B.customer.name_en || null, birth: B.customer.birth || null, gender: B.customer.gender || null, address: B.customer.address || '', phone: B.customer.phone || '', photo: B.customer.photo || null, card_issue: B.customer.card_issue || null, card_expire: B.customer.card_expire || null, source: B.customer.source || null },
    ...splitPhotos(B.items), total, pay_cash: cash, pay_transfer: total - cash, note: B.note || null,
    signature: B.signature || null, signed_at: B.signed_at || null, staff_name: staffFull(staffCode) || null,
    staff_signature: sg ? sg.img : null, staff_signed_at: sg ? sg.at : null,
    consent: B.consent || null,
    job_id: B.job_no ? B.id : null, job_no: B.job_no || null, pay_bank: total - cash > 0 ? (acctText(B.acct) || null) : null, pay_account: total - cash > 0 ? acctForBill(B) : null
  };
  const rec = { id: B.id, bill_no: payload.bill_no, created_at: created, synced: false, payload };
  await idb.put('bills', rec);
  const staff = S.staffList.find(s => s.code === staffCode) || me();
  closeModal();
  if (!payload.pay_account) printReceipt(payload, staff);
  toast(`บันทึกบิล ${payload.bill_no} แล้ว`);
  if (B.job_no) { B.status = 'done'; B.bill_no = payload.bill_no; const l = loadLocalJobs(); delete l[B.id]; store('dd_jobs_local', l); upsertJobList(B); }
  S.buy = null; S.buyView = 'board'; S.buyStep = 1;
  await updatePending(); syncNow();
  renderBuy();
  if (payload.pay_account) transferModal(payload, staff, true);   // แบบโอน: โอนก่อน แล้วค่อยพิมพ์ใบ
}

// ---------------------------------------------------------------- receipt (58mm)
function receiptHtml(b, staff, copyLabel) {
  const shop = S.settings.shop || {}, rc = S.settings.receipt || {}, M = metals(), c = b.customer || {};
  return `<div class="rcpt">
    ${shop.logo ? `<img src="${shop.logo}" class="r-logo" alt="">` : ''}
    <div class="r-c r-b r-xl">${esc(shop.name || '')}</div>
    ${shop.name2 ? `<div class="r-c">${esc(shop.name2)}</div>` : ''}
    <div class="r-c">${esc(shop.branch || '')}</div>
    ${shop.address ? `<div class="r-c r-s">${esc(shop.address)}</div>` : ''}
    ${shop.phone ? `<div class="r-c r-s">โทร ${esc(shop.phone)}${shop.line ? ' · LINE ' + esc(shop.line) : ''}</div>` : ''}
    <div class="r-hr"></div>
    <div class="r-c r-b r-l">ใบรับซื้อ${copyLabel ? ` <span class="r-s">(${copyLabel})</span>` : ''}</div>
    ${b.status === 'void' ? '<div class="r-c r-b r-l">*** ยกเลิกแล้ว ***</div>' : ''}
    <div class="r-row"><span>เลขที่</span><b>${esc(b.bill_no)}</b></div>
    ${b.job_no ? `<div class="r-row"><span>งาน</span><span>${esc(b.job_no)}</span></div>` : ''}
    <div class="r-row"><span>วันที่</span><span>${esc(thDateTime(b.created_at))}</span></div>
    <div class="r-row"><span>ผู้รับซื้อ</span><span>${esc(buyerName(b, staff))}</span></div>
    <div class="r-hr"></div>
    <div class="r-b">ผู้ขาย: ${esc(c.name)}</div>
    <div class="r-s">เลขบัตร ${esc(fmtId(c.id_card))}</div>
    ${c.phone ? `<div class="r-s">โทร ${esc(c.phone)}</div>` : ''}
    ${c.address ? `<div class="r-s">${esc(c.address)}</div>` : ''}
    <div class="r-hr"></div>
    ${b.items.map((it, i) => (it.pre_pct != null && it.pre_pct !== '') ? `<div class="r-it"><div class="r-b">${i + 1}. ${esc(M[it.metal] ? M[it.metal].label : it.metal)} ${esc(it.kind || '')}</div>
      <table class="r-tbl"><tr><th></th><th>ก่อนหลอม</th><th>หลังหลอม</th></tr><tr><td>น้ำหนัก</td><td>${gram(it.pre_weight)}</td><td>${gram(it.weight)} ก.</td></tr><tr><td>% ทอง</td><td>${esc(it.pre_pct)}</td><td>${esc(it.pct)} %</td></tr></table>
      <div class="r-row r-s"><span>${gram(it.weight)} ก. × ${money(it.price_per_g)}</span><b>${money(it.amount)}</b></div></div>`
      : `<div class="r-it"><div>${i + 1}. ${esc(M[it.metal] ? M[it.metal].label : it.metal)} ${esc(it.pct)}% ${esc(it.kind || '')}</div>
      <div class="r-row r-s"><span>${gram(it.weight)} ก. × ${money(it.price_per_g)}</span><b>${money(it.amount)}</b></div>${it.pre_weight ? `<div class="r-s">หลอมแล้ว · ก่อนหลอม ${gram(it.pre_weight)} ก.</div>` : ''}</div>`).join('')}
    <div class="r-hr"></div>
    <div class="r-row r-b r-l"><span>รวมเงิน</span><span>${money(b.total)} บาท</span></div>
    <div class="r-row r-s"><span>น้ำหนักรวม</span><span>${gram(b.items.reduce((s, i) => s + num(i.weight), 0))} ก.</span></div>
    ${b.pay_cash ? `<div class="r-row"><span>รับเงินสด</span><span>${money(b.pay_cash)}</span></div>` : ''}
    ${b.pay_transfer ? `<div class="r-row"><span>รับโอน</span><span>${money(b.pay_transfer)}</span></div>${b.pay_bank ? `<div class="r-s">โอนเข้า ${esc(b.pay_bank)}</div>` : ''}${b.pay_account ? `<div class="r-s r-b">${esc(xfLine(b))}</div>` : ''}` : ''}
    ${b.note ? `<div class="r-s">หมายเหตุ: ${esc(b.note)}</div>` : ''}
    <div class="r-hr"></div>
    ${meltConsent(b) ? `<div class="r-b">1. ยินยอมให้ฝน/หลอม (ก่อนหลอม)</div><div class="r-sigimg${isFinger(b.consent.melt.img) ? ' fp' : ''}"><img src="${b.consent.melt.img}" alt=""></div><div class="r-sign r-signed"><span>ลงชื่อ</span><i></i><span>ลูกค้า</span></div><div class="r-c r-s">${esc(thDateTime(b.consent.melt.at))}</div><div class="r-hr"></div><div class="r-b">2. ยินยอมขาย (หลังหลอม)</div>` : ''}
    <div class="r-s r-j">${esc(rc.consent || '')}</div>
    ${b.signature ? `<div class="r-sigimg${isFinger(b.signature) ? ' fp' : ''}"><img src="${b.signature}" alt=""></div>` : ''}
    <div class="r-sign${b.signature ? ' r-signed' : ''}"><span>ลงชื่อ</span><i></i><span>ผู้ขาย</span></div>
    <div class="r-c r-s">(${esc(c.name)})${b.signature && b.signed_at ? ` · ${sigWord(b.signature)} ${esc(thTime(b.signed_at))}` : ''}</div>
    ${staffSig(b) ? `<div class="r-sigimg"><img src="${staffSig(b)}" alt=""></div><div class="r-sign r-signed"><span>ลงชื่อ</span><i></i><span>ผู้รับซื้อ</span></div><div class="r-c r-s">(${esc(buyerName(b, staff))})</div>`
      : `<div class="r-sign"><span>ลงชื่อ</span><i><b class="r-bname">${esc(buyerName(b, staff))}</b></i><span>ผู้รับซื้อ</span></div>`}
    <div class="r-hr"></div>
    <div class="r-c r-s">${esc(shop.footer || '')}</div>
    <div class="r-c r-s">${esc(b.bill_no)}</div>
    <div class="r-feed"></div>
  </div>`;
}
function buyerName(b, staff) {
  return b.staff_name || fullNameOf(staff) || staffFull(b.staff_code) || (staff ? staff.code + '-' + staff.nickname : b.staff_code) || '';
}
// ----- ใบรับซื้อ A4 (เลือกขนาดกระดาษแยกแต่ละเครื่อง: คอม = A4, มือถือ = 58 มม.)
const paperA4 = () => load('dd_paper', /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? '58' : 'a4') === 'a4';
function bahtText(v) {
  const D = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], P = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  const rd = (n) => { if (n >= 1e6) return rd(Math.floor(n / 1e6)) + 'ล้าน' + (n % 1e6 ? rd(n % 1e6) : ''); const q = String(n); let o = '';
    for (let i = 0; i < q.length; i++) { const d = +q[i], p = q.length - i - 1; if (!d) continue; o += p === 1 ? (d === 1 ? 'สิบ' : d === 2 ? 'ยี่สิบ' : D[d] + 'สิบ') : p === 0 && d === 1 && q.length > 1 ? 'เอ็ด' : D[d] + P[p]; } return o; };
  const c = Math.round(num(v) * 100), b = Math.floor(c / 100), st = c % 100;
  return (b ? rd(b) + 'บาท' : st ? '' : 'ศูนย์บาท') + (st ? rd(st) + 'สตางค์' : 'ถ้วน');
}
// ธาตุทั้ง 26 ตัวตามลำดับในไฟล์ผลของเครื่อง · ตารางขึ้นเฉพาะรายการที่ดึงผลจากเครื่องจริง (พิมพ์ % เองจะไม่มี)
const XR_ALL = 'Au Pt Ag Pd Cu Zn Ni Rh Ru Fe Co Ir Os W Pb Cd Re In Hg Ti Mn Sn Sb Bi Mo Ga'.split(' ');
const XR_DEVICE = 'XRF-024H · No. 1124B946';
// กรอบผล X-ray ต่อรายการ: รูปก่อน/หลังหลอม + ค่า K + ตารางทุกธาตุ
function xrayBlock(b, it, i) {
  const lump = it.pre_pct != null && it.pre_pct !== '', post = it.xrf_post || (lump ? null : it.xrf), x = post || it.xrf, pic = (b.photos || []).filter(p => p.i === i);
  if (!(x && x.els) && !pic.length) return '';
  const els = x && x.els ? Object.entries(x.els).filter(e => num(e[1]) > 0).sort((p, q) => q[1] - p[1]) : [], many = b.items.length > 1;
  return `<div class="xb">${pic.map(p => `<figure><img src="${p.img}" alt=""><figcaption>${lump ? (p.s === 'pre' ? 'ก่อนหลอม' : 'หลังหลอม') : 'ชิ้นงาน'} ${p.at ? esc(thTime(p.at)) : ''}</figcaption></figure>`).join('')}
    <div class="xt"><h3>ผลตรวจ X-ray${lump ? (post ? ' หลังหลอม' : ' ก่อนหลอม') : ''}${many && it.kind ? ` · ${esc(it.kind)}` : ''}${many || b.job_no ? ` · ${b.job_no ? 'งาน ' + esc(b.job_no) + '-' : 'รายการที่ '}${i + 1}` : ''}</h3>${x && x.at ? `<p>เครื่อง ${esc(XR_DEVICE)} · วัดเมื่อ ${esc(thDateTime(x.at))}</p>` : ''}
      ${els.length ? `<div class="xm">${esc(EL_TH[els[0][0]] || els[0][0])} (${esc(els[0][0])}) <b>${num(els[0][1]).toFixed(2)}%</b>${num(x.els.Au) > 0 ? ` <span>${els[0][0] === 'Au' ? '' : `ทอง (Au) ${num(x.els.Au).toFixed(2)}% · `}ค่า K <b>${(num(x.els.Au) * .24).toFixed(2)}K</b></span>` : ''}</div>
      <table class="xe">${[0, 13].map(k => `<tr>${XR_ALL.slice(k, k + 13).map(e => `<td class="${num(x.els[e]) > 0 ? 'on' : ''}"><i>${e}</i>${num(x.els[e]).toFixed(2)}</td>`).join('')}</tr>`).join('')}</table>` : ''}</div></div>`;
}
function receiptA4(b, staff, copyLabel) {
  const shop = S.settings.shop || {}, rc = S.settings.receipt || {}, M = metals(), c = b.customer || {}, who = buyerName(b, staff);
  const hasPre = b.items.some(i => i.pre_pct != null && i.pre_pct !== ''), pc = (v) => v == null || v === '' ? '–' : num(v).toFixed(2), gold = b.items.every(i => ['gold', 'nak'].includes(i.metal));
  const row = (it, i) => { const lump = it.pre_pct != null && it.pre_pct !== '';
    return `<tr><td class="c">${i + 1}</td><td><b>${esc(M[it.metal] ? M[it.metal].label : it.metal)} · ${esc(it.kind || '')}</b></td>
      ${hasPre ? `<td class="r">${lump ? gram(it.pre_weight) : '–'}</td>` : ''}<td class="r"><b>${gram(it.weight)}</b></td>${hasPre ? `<td class="r">${lump ? pc(it.pre_pct) : '–'}</td>` : ''}<td class="r"><b>${pc(it.pct)}</b></td>
      <td class="r">${money(it.price_per_g)}</td><td class="r"><b>${money(it.amount)}</b></td></tr>`; };
  return `<section class="a4${meltConsent(b) ? ' dense' : ''}">
    <header>${shop.logo ? `<img src="${shop.logo}" alt="">` : ''}<div class="s"><h1>${esc(shop.name || '')}</h1><p>${[shop.name2, shop.branch].filter(Boolean).map(esc).join(' · ')}</p>${shop.address ? `<p>${esc(shop.address)}</p>` : ''}${shop.phone || shop.line ? `<p>${[shop.phone && 'โทร ' + shop.phone, shop.line && 'LINE ' + shop.line].filter(Boolean).map(esc).join(' · ')}</p>` : ''}</div>
      <div class="n"><h2>ใบรับซื้อ</h2>${copyLabel ? `<span class="cp">${esc(copyLabel)}</span>` : ''}</div></header>
    ${b.status === 'void' ? '<div class="void">*** ยกเลิกแล้ว ***</div>' : ''}
    <div class="info"><div><h3>ผู้ขาย</h3><p class="nm">${esc(c.name)}</p><p>เลขบัตรประชาชน ${esc(fmtId(c.id_card))}</p>${c.address ? `<p>${esc(c.address)}</p>` : ''}${c.phone ? `<p>โทร ${esc(c.phone)}</p>` : ''}</div>
      <table class="meta"><tr><td>เลขที่</td><td><b>${esc(b.bill_no)}</b></td></tr><tr><td>วันที่</td><td>${esc(thDateTime(b.created_at))}</td></tr>${b.job_no ? `<tr><td>งาน</td><td>${esc(b.job_no)}</td></tr>` : ''}<tr><td>ผู้รับซื้อ</td><td>${esc(who)}</td></tr></table></div>
    <table class="it"><thead>${hasPre ? `<tr><th rowspan="2">#</th><th rowspan="2" class="l">รายการ</th><th colspan="2">น้ำหนัก (กรัม)</th><th colspan="2">${gold ? '% ทอง' : '%'}</th><th rowspan="2">บาท/กรัม</th><th rowspan="2">เป็นเงิน (บาท)</th></tr><tr><th>ก่อนหลอม</th><th>หลังหลอม</th><th>ก่อนหลอม</th><th>หลังหลอม</th></tr>`
      : `<tr><th>#</th><th class="l">รายการ</th><th>น้ำหนัก (กรัม)</th><th>${gold ? '% ทอง' : '%'}</th><th>บาท/กรัม</th><th>เป็นเงิน (บาท)</th></tr>`}</thead><tbody>${b.items.map(row).join('')}</tbody></table>
    ${b.items.map((it, i) => xrayBlock(b, it, i)).join('')}
    <div class="sum"><div><p>น้ำหนักรวม <b>${gram(b.items.reduce((t, i) => t + num(i.weight), 0))} กรัม</b></p>${b.pay_cash ? `<p>รับเงินสด <b>${money(b.pay_cash)}</b> บาท</p>` : ''}${b.pay_transfer ? `<p>รับโอน <b>${money(b.pay_transfer)}</b> บาท</p>${b.pay_account ? `<p>${esc(b.pay_account.bank)} ${esc(b.pay_account.no)}</p><p>ชื่อบัญชี ${esc(b.pay_account.name)}</p><p><b>${esc(xfLine(b))}</b></p>` : b.pay_bank ? `<p>โอนเข้า ${esc(b.pay_bank)}</p>` : ''}` : ''}${b.note ? `<p>หมายเหตุ: ${esc(b.note)}</p>` : ''}</div>
      <div class="tt"><span>รวมเงินที่จ่ายลูกค้า</span><b>${money(b.total, 2)}</b><i>(${bahtText(b.total)})</i></div></div>
    <div class="keep">${b.items.length > 1 ? `<p class="ref">ใบรับซื้อเลขที่ <b>${esc(b.bill_no)}</b> · ผู้ขาย <b>${esc(c.name)}</b> · ${b.items.length} รายการ รวม <b>${money(b.total, 2)}</b> บาท</p>` : ''}
    ${consentBlock(b)}${meltConsent(b) ? '<h3 class="cs-two">2. ยินยอมขาย <span>เซ็นหลังหลอมและตกลงราคา</span></h3>' : ''}${rc.consent ? `<p class="cons">${esc(rc.consent)}</p>` : ''}
    <div class="sg${meltConsent(b) ? ' two' : ''}"><div><div class="im${isFinger(b.signature) ? ' fp' : ''}">${b.signature ? `<img src="${b.signature}" alt="">` : ''}</div><hr><b>(${esc(c.name)})</b><span>ผู้ขาย${b.signature && b.signed_at ? ` · ${sigWord(b.signature)} ${esc(thDateTime(b.signed_at))}` : ''}</span></div>
      <div><div class="im">${staffSig(b) ? `<img src="${staffSig(b)}" alt="">` : ''}</div><hr><b>(${esc(who)})</b><span>ผู้รับซื้อ${staffSig(b) && b.staff_signed_at ? ` · ยืนยันเซ็น ${esc(thDateTime(b.staff_signed_at))}` : ''}</span></div></div></div>
    <footer>${esc(shop.footer || '')}</footer></section>`;
}
// ลายเซ็นผู้รับซื้อ: ภาพถูกบันทึกติดบิลตอนกดยืนยันเซ็น เปลี่ยนลายเซ็นภายหลังบิลเก่าไม่เปลี่ยน
const staffSig = (b) => b.staff_signature || null;
function printReceipt(b, staff) {
  if (btOn() && navigator.bluetooth) return btPrintReceipt(b, staff);
  return chromePrint(b, staff);
}
// เอกสาร A4 ใช้ฟอนต์มีหัว: รอฟอนต์พร้อมก่อนพิมพ์ (ไม่เกิน 3 วินาที ถ้าออฟไลน์ใช้ฟอนต์สำรอง)
const DOC_FONT = 'Sarabun';
const docFont = () => Promise.race([Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 16px "${DOC_FONT}"`, 'กขAa1'))).catch(() => { }), new Promise(r => setTimeout(r, 3000))]);
setTimeout(docFont, 4000);
const printNow = () => docFont().then(() => setTimeout(() => window.print(), 150));
function chromePrint(b, staff) {
  const t0 = document.title, t = fileTitle(b);
  if (t) { document.title = t; const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(back, 60000); }
  const copies = Math.max(1, Math.min(3, num((S.settings.receipt || {}).copies) || 1));
  const labels = copies === 1 ? [''] : ['ลูกค้า', 'ร้าน', 'สำเนา'].slice(0, copies);
  $('#print').innerHTML = paperA4() ? labels.map(l => receiptA4(b, staff, l)).join('') : labels.map(l => receiptHtml(b, staff, l)).join('<div class="r-break"></div>');
  if (paperA4()) printNow(); else setTimeout(() => window.print(), 150);
}

// ---------------------------------------------------------------- เครื่องพิมพ์บลูทูธ (Y58 · ESC/POS ผ่าน Bluetooth LE)
// พิมพ์ใบรับซื้อเป็นภาพ (ภาษาไทยครบ ลายเซ็น โลโก้) ตรงจาก Chrome — ไม่ต้องลงไดรเวอร์
const BT = { dev: null, ch: null, busy: false };
const BT_SV = [0x18f0, 0xff00, 0xffe0, 0xfee7, 0xae30, 0xff80, '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'];
const btOn = () => !!load('dd_bt_print', false);
const RW = 384, RF = '"Thonburi","Sukhumvit Set","IBM Plex Sans Thai","Tahoma",sans-serif', R_TH = 150;   // 58 มม. = 384 จุด · ความเข้ม "บาง"
async function btAttach(dev) {
  const srv = await dev.gatt.connect(); let ch = null;
  for (const sv of await srv.getPrimaryServices()) { for (const c of await sv.getCharacteristics()) { if (!ch && (c.properties.writeWithoutResponse || c.properties.write)) ch = c; } }
  if (!ch) throw new Error('ไม่พบช่องส่งข้อมูลของเครื่องพิมพ์');
  if (BT.dev !== dev) dev.addEventListener('gattserverdisconnected', () => { BT.ch = null; });
  BT.dev = dev; BT.ch = ch; store('dd_bt_name', dev.name || ''); store('dd_bt_print', true);
}
async function btPick() { const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BT_SV }); await btAttach(dev); toast('เชื่อมเครื่องพิมพ์ ' + (dev.name || '') + ' แล้ว'); }
async function btReady() {
  if (BT.ch && BT.dev && BT.dev.gatt.connected) return true;
  if (BT.dev) { try { await btAttach(BT.dev); return true; } catch (e) {} }
  if (navigator.bluetooth && navigator.bluetooth.getDevices) {
    try { const ds = await navigator.bluetooth.getDevices(), nm = load('dd_bt_name', ''); const d = ds.find(x => x.name === nm) || null; if (d) { await btAttach(d); return true; } } catch (e) {}
  }
  return false;
}
const imgLoad = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const segWords = (t) => ('Segmenter' in Intl) ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(t)].map(x => x.segment) : String(t).split(/(\s+)/);
// โลโก้ → ขาวดำ: พื้นเข้ม (เช่นไอคอนพื้นเขียว) จะกลับสีให้อัตโนมัติ แล้วตัดขอบว่างออก
function monoLogo(im) {
  const W0 = Math.min(600, im.naturalWidth), H0 = Math.round(W0 * im.naturalHeight / im.naturalWidth);
  const c = document.createElement('canvas'); c.width = W0; c.height = H0; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W0, H0);
  const id = g.getImageData(0, 0, W0, H0), d = id.data, L = new Float32Array(W0 * H0);
  for (let i = 0; i < W0 * H0; i++) { const a = d[i * 4 + 3] / 255; L[i] = a * (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) + (1 - a) * 255; }
  let edge = 0, n = 0; for (let x = 0; x < W0; x++) { edge += L[x] + L[(H0 - 1) * W0 + x]; n += 2; } for (let y = 0; y < H0; y++) { edge += L[y * W0] + L[y * W0 + W0 - 1]; n += 2; }
  const inv = edge / n < 128; let x0 = W0, y0 = H0, x1 = -1, y1 = -1;
  for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) { const i = y * W0 + x, a = d[i * 4 + 3]; let v = inv ? (a < 40 ? 255 : 255 - L[i]) : L[i]; const blk = v < 128; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = blk ? 0 : 255; d[i * 4 + 3] = 255;
    if (blk) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return null;
  g.putImageData(id, 0, 0); const p = 4, cw = x1 - x0 + 1 + p * 2, ch = y1 - y0 + 1 + p * 2, o = document.createElement('canvas'); o.width = cw; o.height = ch;
  const og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, cw, ch); og.drawImage(c, x0 - p, y0 - p, cw, ch, 0, 0, cw, ch);
  o.naturalWidth = cw; o.naturalHeight = ch; return o;
}
async function receiptCanvas(b, staff, copyLabel) {
  const shop = S.settings.shop || {}, rc = S.settings.receipt || {}, M = metals(), c = b.customer || {};
  const [logo, sig, sig2] = await Promise.all([imgLoad(shop.logo), imgLoad(b.signature), imgLoad(staffSig(b))]);
  const ops = [], T = (t, o = {}) => t != null && t !== '' && ops.push({ k: 't', t: String(t), ...o }), LR = (a, r, o = {}) => ops.push({ k: 'lr', a: String(a), r: String(r), ...o }), HR = () => ops.push({ k: 'hr' }), SP = (h) => ops.push({ k: 'sp', h });
  const lg = logo && monoLogo(logo); if (lg) ops.push({ k: 'img', im: lg, w: 210, maxh: 120 });
  T(shop.name, { s: 30, b: 1, c: 1 }); T(shop.name2, { s: 20, c: 1 }); T(shop.branch, { s: 20, c: 1 });
  T(shop.address, { s: 18, c: 1, wrap: 1 }); if (shop.phone) T('โทร ' + shop.phone + (shop.line ? ' · LINE ' + shop.line : ''), { s: 18, c: 1 });
  HR(); T('ใบรับซื้อ' + (copyLabel ? ' (' + copyLabel + ')' : ''), { s: 28, b: 1, c: 1 });
  if (b.status === 'void') T('*** ยกเลิกแล้ว ***', { s: 26, b: 1, c: 1 });
  LR('เลขที่', b.bill_no, { b: 1 }); if (b.job_no) LR('งาน', b.job_no); LR('วันที่', thDateTime(b.created_at)); LR('ผู้รับซื้อ', buyerName(b, staff));
  HR(); T('ผู้ขาย: ' + (c.name || ''), { b: 1, wrap: 1 }); T('เลขบัตร ' + fmtId(c.id_card), { s: 20 }); if (c.phone) T('โทร ' + c.phone, { s: 20 }); T(c.address, { s: 18, wrap: 1 });
  HR();
  b.items.forEach((it, i) => {
    const lab = (M[it.metal] ? M[it.metal].label : it.metal);
    if (it.pre_pct != null && it.pre_pct !== '') {
      T((i + 1) + '. ' + lab + ' ' + (it.kind || ''), { b: 1 });
      ops.push({ k: 'c3', a: '', m: 'ก่อนหลอม', r: 'หลังหลอม', s: 18, b: 1 });
      ops.push({ k: 'c3', a: 'น้ำหนัก (ก.)', m: gram(it.pre_weight), r: gram(it.weight) });
      ops.push({ k: 'c3', a: '% ทอง', m: String(it.pre_pct), r: String(it.pct) });
    } else {
      T((i + 1) + '. ' + lab + ' ' + it.pct + '% ' + (it.kind || ''));
      if (it.pre_weight) T('หลอมแล้ว · ก่อนหลอม ' + gram(it.pre_weight) + ' ก.', { s: 18 });
    }
    LR(gram(it.weight) + ' ก. × ' + money(it.price_per_g), money(it.amount), { b: 1 });
  });
  HR(); LR('รวมเงิน', money(b.total) + ' บาท', { s: 28, b: 1 });
  LR('น้ำหนักรวม', gram(b.items.reduce((s, i) => s + num(i.weight), 0)) + ' ก.', { s: 20 });
  if (b.pay_cash) LR('รับเงินสด', money(b.pay_cash));
  if (b.pay_transfer) { LR('รับโอน', money(b.pay_transfer)); T(b.pay_bank ? 'โอนเข้า ' + b.pay_bank : '', { s: 18, wrap: 1 }); if (b.pay_account) T(xfLine(b), { s: 20, b: 1 }); }
  if (b.note) T('หมายเหตุ: ' + b.note, { s: 18, wrap: 1 });
  const mc = meltConsent(b), mcIm = mc ? await imgLoad(mc.img) : null;
  if (mc) { HR(); T('1. ยินยอมให้ฝน/หลอม (ก่อนหลอม)', { b: 1, s: 20 }); if (mcIm) { const fp = isFinger(mc.img); SP(6); ops.push({ k: 'img', im: mcIm, w: fp ? 200 : 230, maxh: fp ? 230 : 90 }); SP(fp ? 4 : -26); } ops.push({ k: 'sign', a: 'ลงชื่อ', r: 'ลูกค้า' }); T(thDateTime(mc.at), { s: 18, c: 1 }); }
  HR(); if (mc) T('2. ยินยอมขาย (หลังหลอม)', { b: 1, s: 20 }); T(rc.consent, { s: 18, wrap: 1 });
  if (sig && sig.naturalWidth === FP_W && sig.naturalHeight === FP_H) { SP(10); ops.push({ k: 'img', im: sig, w: 200, maxh: 230 }); SP(4); } else if (sig) { SP(10); ops.push({ k: 'img', im: sig, w: 230, maxh: 90 }); SP(-26); } else SP(34);
  ops.push({ k: 'sign', a: 'ลงชื่อ', r: 'ผู้ขาย' });
  T('(' + (c.name || '') + ')', { s: 18, c: 1, wrap: 1 }); if (b.signature && b.signed_at) T(sigWord(b.signature) + ' ' + thTime(b.signed_at), { s: 18, c: 1 });
  if (sig2) { SP(10); ops.push({ k: 'img', im: sig2, w: 230, maxh: 90 }); SP(-26); ops.push({ k: 'sign', a: 'ลงชื่อ', r: 'ผู้รับซื้อ' }); T('(' + buyerName(b, staff) + ')', { s: 18, c: 1, wrap: 1 }); }
  else { SP(16); ops.push({ k: 'sign', a: 'ลงชื่อ', r: 'ผู้รับซื้อ', mid: buyerName(b, staff) }); }
  HR(); T(shop.footer, { s: 20, c: 1, wrap: 1 }); T(b.bill_no, { s: 18, c: 1 }); SP(10);
  return opsCanvas(ops);
}
function opsCanvas(ops) {
  const cv = document.createElement('canvas'); cv.width = RW; cv.height = 4000; const g = cv.getContext('2d');
  const run = (dry) => {
    let y = 12; g.fillStyle = '#000'; g.textBaseline = 'top';
    for (const o of ops) {
      if (o.k === 'sp') { y += o.h; continue; }
      if (o.k === 'hr') { y += 6; if (!dry) for (let x = 0; x < RW; x += 8) g.fillRect(x, y, 5, 2); y += 10; continue; }
      if (o.k === 'img') { let w = Math.min(o.w, o.im.naturalWidth), h = w * o.im.naturalHeight / o.im.naturalWidth; if (o.maxh && h > o.maxh) { w = w * o.maxh / h; h = o.maxh; }
        if (!dry) { const t = document.createElement('canvas'); t.width = w; t.height = h; const tg = t.getContext('2d'); tg.fillStyle = '#fff'; tg.fillRect(0, 0, w, h); tg.drawImage(o.im, 0, 0, w, h); g.drawImage(t, (RW - w) / 2, y); }
        y += h + 4; continue; }
      const sz = (o.s || 22) + 2, lh = sz * 1.42; g.font = (o.b ? '700 ' : '400 ') + sz + 'px ' + RF;
      if (o.k === 'lr') { if (!dry) { g.textAlign = 'left'; g.fillText(o.a, 4, y); g.textAlign = 'right'; g.fillText(o.r, RW - 4, y); g.textAlign = 'left'; } y += lh; continue; }
      if (o.k === 'sign') { if (!dry) { g.textAlign = 'left'; g.fillText(o.a, 4, y); g.textAlign = 'right'; g.fillText(o.r, RW - 4, y); g.textAlign = 'left';
          const x0 = 4 + g.measureText(o.a).width + 6, x1 = RW - 4 - g.measureText(o.r).width - 6, ly = y + sz * 1.05;
          for (let x = x0; x < x1; x += 4) g.fillRect(x, ly, 2, 2);
          if (o.mid) { g.font = '700 ' + sz + 'px ' + RF; g.textAlign = 'center'; g.fillText(o.mid, (x0 + x1) / 2, y - 2); g.textAlign = 'left'; } }
        y += lh; continue; }
      if (o.k === 'c3') { if (!dry) { g.textAlign = 'left'; g.fillText(o.a, 4, y); g.textAlign = 'right'; g.fillText(o.m, RW * .7, y); g.fillText(o.r, RW - 4, y); g.textAlign = 'left'; } y += lh; continue; }
      const lines = []; if (o.wrap) { let ln = ''; for (const w of segWords(o.t)) { if (g.measureText(ln + w).width > RW - 8 && ln) { lines.push(ln); ln = w.trimStart(); } else ln += w; } if (ln) lines.push(ln); } else lines.push(o.t);
      for (const ln of lines) { if (!dry) { g.textAlign = o.c ? 'center' : 'left'; g.fillText(ln, o.c ? RW / 2 : 4, y); g.textAlign = 'left'; } y += lh; }
    }
    return Math.ceil(y);
  };
  const h = run(true); cv.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, RW, h); run(false);
  return cv;
}
// ใบตีราคา / ใบคืนก้อนทอง — ใช้ตัววาดเดียวกับใบรับซื้อ
async function slipOps(kind, B) {
  const shop = S.settings.shop || {}, M = metals(), c = B.customer || {};
  const logo = await imgLoad(shop.logo), lg = logo && monoLogo(logo);
  const ops = [], T = (t, o = {}) => t != null && t !== '' && ops.push({ k: 't', t: String(t), ...o }), LR = (a, r, o = {}) => ops.push({ k: 'lr', a: String(a), r: String(r), ...o }), HR = () => ops.push({ k: 'hr' }), SP = (h) => ops.push({ k: 'sp', h });
  if (lg) ops.push({ k: 'img', im: lg, w: 180, maxh: 100 });
  T(shop.name, { s: 30, b: 1, c: 1 }); T(shop.branch, { s: 20, c: 1 }); if (shop.phone) T('โทร ' + shop.phone + (shop.line ? ' · LINE ' + shop.line : ''), { s: 18, c: 1 });
  HR();
  if (kind === 'quote') {
    T('ใบตีราคาเบื้องต้น', { s: 28, b: 1, c: 1 }); T('(ไม่ใช่ใบรับซื้อ)', { s: 18, c: 1 });
    LR('งาน', B.job_no || '', { b: 1 }); LR('วันที่', thDateTime(now())); T('ลูกค้า: ' + (c.name || ''), { b: 1, wrap: 1 }); HR();
    let est = 0;
    B.items.forEach((it, i) => { const amt = num(it.pre_amount != null ? it.pre_amount : it.amount); est += amt;
      T((i + 1) + '. ' + ((M[it.metal] || {}).label || it.metal) + ' ' + (it.kind || ''), { b: 1, wrap: 1 });
      LR(gram(it.pre_weight || it.weight) + ' ก. · ' + (it.pre_pct || it.pct) + '%', money(amt)); });
    HR(); LR('ราคาเบื้องต้น', money(est) + ' บาท', { s: 28, b: 1 });
    T('ราคาจริงคิดจากน้ำหนักและเปอร์เซ็นต์หลังหลอม ซึ่งอาจลดลงเล็กน้อยจากน้ำประสาน/สิ่งเจือปน', { s: 18, wrap: 1 });
  } else {
    T('ใบคืนก้อนทอง', { s: 28, b: 1, c: 1 });
    LR('งาน', B.job_no || '', { b: 1 }); LR('วันที่', thDateTime(now())); T('ลูกค้า: ' + (c.name || ''), { b: 1, wrap: 1 }); T('เลขบัตร ' + fmtId(c.id_card), { s: 20 }); HR();
    B.items.forEach((it, i) => { T((i + 1) + '. ' + ((M[it.metal] || {}).label || it.metal) + ' ' + (it.kind || ''), { b: 1, wrap: 1 });
      LR('ก่อนหลอม', gram(it.pre_weight || it.weight) + ' ก. · ' + (it.pre_pct || it.pct) + '%', { s: 20 });
      if (it.measured) LR('หลังหลอม', gram(it.weight) + ' ก. · ' + it.pct + '%', { s: 20 }); });
    HR(); LR('ค่าหลอม', money(B.fee) + ' บาท', { b: 1 }); if (B.consent && B.consent.melt) T('ลูกค้าเซ็นยินยอมให้หลอมเมื่อ ' + thDateTime(B.consent.melt.at), { s: 18, wrap: 1 }); T('ลูกค้าได้รับก้อนทองคืนครบถ้วนแล้ว', { s: 18, wrap: 1 });
    SP(34); ops.push({ k: 'sign', a: 'ลงชื่อ', r: 'ผู้รับคืน' }); T('(' + (c.name || '') + ')', { s: 18, c: 1 });
    staffSignOps(ops, B.ret_sign && B.ret_sign.img ? await imgLoad(B.ret_sign.img) : null, (B.ret_sign && B.ret_sign.name) || staffFull(me().code) || me().nickname, 'ผู้คืน');
  }
  HR(); T(shop.footer, { s: 20, c: 1, wrap: 1 }); SP(10);
  return ops;
}
async function btPrintOps(getOps) {
  if (BT.busy) return toast('เครื่องพิมพ์กำลังพิมพ์อยู่ — รอสักครู่', 'warn');
  if (!(await btReady())) { try { await btPick(); } catch (e) { if (e.name !== 'NotFoundError') toast('เชื่อมไม่สำเร็จ: ' + e.message, 'err'); return false; } }
  BT.busy = true;
  try { toast('กำลังพิมพ์…'); await btSend(escposRaster(opsCanvas(await getOps()))); return true; }
  catch (e) { BT.ch = null; toast('พิมพ์ผ่านบลูทูธไม่สำเร็จ: ' + e.message, 'err'); return false; }
  finally { BT.busy = false; }
}
// ดูใบตัวใหญ่บนจอ แล้วค่อยเลือกพิมพ์
async function slipPreview(kind, B, html, title) {
  modal(`<div class="rcpt-preview big"><div class="rcpt">${html}</div></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button><button class="btn ghost" id="slipPdf">PDF / หน้าต่าง Chrome</button>${navigator.bluetooth ? '<button class="btn gold" id="slipBt">🖨️ พิมพ์บลูทูธ</button>' : ''}</div>`, { wide: true });
  $('#slipPdf').onclick = () => { closeModal(); printSlip(html, title); };
  if ($('#slipBt')) $('#slipBt').onclick = async (ev) => { busy(ev.target, true); const ok = await btPrintOps(() => slipOps(kind, B)); busy(ev.target, false); if (ok) closeModal(); };
}
function escposRaster(cv) {
  const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data, bw = w / 8, out = [new Uint8Array([0x1B, 0x40])];
  for (let y0 = 0; y0 < h; y0 += 128) { const rows = Math.min(128, h - y0), buf = new Uint8Array(8 + bw * rows); buf.set([0x1D, 0x76, 0x30, 0, bw & 255, bw >> 8, rows & 255, rows >> 8]);
    for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) { const i = ((y0 + y) * w + x) * 4; if (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 < R_TH) buf[8 + y * bw + (x >> 3)] |= 0x80 >> (x & 7); }
    out.push(buf); }
  out.push(new Uint8Array([0x1B, 0x4A, 200, 0x1B, 0x4A, 40]));   // ป้อนกระดาษ ~30 มม. ให้ท้ายใบพ้นใบมีดฉีก
  return out;
}
async function btSend(parts) {
  const ch = BT.ch, wr = ch.properties.writeWithoutResponse ? (v) => ch.writeValueWithoutResponse(v) : (v) => ch.writeValue(v);
  for (const p of parts) for (let i = 0; i < p.length; i += 100) { await wr(p.slice(i, i + 100)); await new Promise(r => setTimeout(r, 20)); }
}
async function btPrintReceipt(b, staff) {
  if (BT.busy) return toast('เครื่องพิมพ์กำลังพิมพ์อยู่ — รอสักครู่', 'warn');
  if (!(await btReady())) return btAsk(b, staff);
  BT.busy = true;
  try {
    const copies = Math.max(1, Math.min(3, num((S.settings.receipt || {}).copies) || 1));
    const labels = copies === 1 ? [''] : ['ลูกค้า', 'ร้าน', 'สำเนา'].slice(0, copies);
    toast('กำลังพิมพ์ใบรับซื้อ…');
    for (const l of labels) await btSend(escposRaster(await receiptCanvas(b, staff, l)));
  } catch (e) { BT.ch = null; BT.busy = false; toast('พิมพ์ผ่านบลูทูธไม่สำเร็จ: ' + e.message, 'err'); return btAsk(b, staff); }
  BT.busy = false;
}
function btAsk(b, staff) {
  modal(`<h2>🖨️ เชื่อมเครื่องพิมพ์บลูทูธ</h2><p class="muted">เปิดเครื่องพิมพ์ Y58 แล้วกด "เชื่อมแล้วพิมพ์" → เลือก <b>${esc(load('dd_bt_name', '') || 'Y58')}</b> ในหน้าต่างที่เด้งขึ้น</p>
    <div class="row end"><button class="btn ghost" id="btChrome">พิมพ์ผ่านหน้าต่าง Chrome</button><button class="btn gold" id="btGo">เชื่อมแล้วพิมพ์</button></div>`, { sticky: true });
  $('#btGo').onclick = async () => { try { await btPick(); closeModal(); btPrintReceipt(b, staff); } catch (e) { if (e.name !== 'NotFoundError') toast('เชื่อมไม่สำเร็จ: ' + e.message, 'err'); } };
  $('#btChrome').onclick = () => { closeModal(); chromePrint(b, staff); };
}

// ---------------------------------------------------------------- ตั๋วจำนำ (v1.17.0)
const PAWN_EV = { buy: 'รับซื้อตั๋ว', renew: 'ต่อดอก', redeem: 'ไถ่ทอง', sell: 'ขายตั๋ว' };
const PAWN_ST = { holding: ['รอไถ่', 's1'], redeemed: ['ไถ่แล้ว', 's3'], sold: ['ขายแล้ว', 's4'], void: ['ยกเลิก', 's5'] };
const BAHT_G = 15.16;   // ทองรูปพรรณ 1 บาท ≈ 15.16 กรัม
const pawnCfg = () => Object.assign({ margin_pct: 5, interest_pct: 1, shops: ['สถานธนานุบาล กทม.', 'สถานธนานุบาล (รัฐ)', 'โรงรับจำนำเอกชน'] }, (S.settings && S.settings.pawn) || {});
const isoDate = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
function newPawn() {
  const c = pawnCfg();
  return { id: uuid(), customer: null, pawnshop: c.shops[0] || '', ticket_no: '', pawn_date: '', due_date: '', principal: '', interest_pct: c.interest_pct,
    metal: 'gold', item_desc: '', weight: '', unit: 'baht', est_pct: '96.5', redeem_in: 3, pay: '', payEdited: false, pay_cash: '', pay_bank: '', photo_front: null, photo_back: null, note: '' };
}
function pawnCalc(P) {
  const grams = num(P.weight) * (P.unit === 'baht' ? BAHT_G : 1);
  const value = grams > 0 && num(P.est_pct) > 0 ? Math.floor(priceFor(P.metal, num(P.est_pct)) * grams) : 0;
  const until = isoDate(new Date(now().getTime() + num(P.redeem_in) * 864e5));
  const months = P.pawn_date ? Math.max(1, Math.ceil(daysBetween(P.pawn_date, until) / 30)) : 1;
  const interest = Math.ceil(num(P.principal) * num(P.interest_pct) / 100 * months);
  const margin = Math.ceil(value * num(pawnCfg().margin_pct) / 100);
  const suggest = Math.max(0, Math.floor((value - num(P.principal) - interest - margin) / 100) * 100);
  const pay = P.payEdited ? num(P.pay) : suggest;
  return { grams, value, months, interest, margin, suggest, pay, profit: value - num(P.principal) - interest - pay };
}
async function renderPawn() {
  if (S.pawnView === 'new') return renderPawnForm();
  shell('ตั๋วจำนำ', '<div class="center"><span class="spin big"></span></div>');
  let list = [];
  try { list = await api('pawn_list', { p_token: S.session.token, p_scope: 'all' }); }
  catch (e) { if (e.message === 'SESSION_INVALID') return sessionExpired(); $('.main').innerHTML = `<h1 class="screen-title">ตั๋วจำนำ</h1><div class="card"><p class="muted">ต้องออนไลน์เพื่อใช้เมนูตั๋วจำนำ (${esc(errText(e))})</p></div>`; return; }
  if (S.screen !== 'pawn') return;
  S.pawnList = list;
  const hold = list.filter(t => t.status === 'holding'), near = hold.filter(t => t.days_left != null && t.days_left <= 7);
  const f = S.pawnFilter || 'holding';
  const shown = list.filter(t => f === 'all' || (f === 'near' ? (t.status === 'holding' && t.days_left != null && t.days_left <= 7) : t.status === f));
  const dl = (t) => t.status !== 'holding' ? '' : t.days_left == null ? 'ไม่ระบุวันครบ' : t.days_left < 0 ? `⚠ เลยกำหนด ${-t.days_left} วัน` : t.days_left <= 7 ? `⚠ เหลือ ${t.days_left} วัน` : `เหลือ ${t.days_left} วัน`;
  $('.main').innerHTML = `<h1 class="screen-title">ตั๋วจำนำ <button class="btn gold" id="pwNew">+ รับซื้อตั๋วจำนำ</button></h1>
    <div class="flow"><div class="kpi"><span>ตั๋วในมือ</span><b>${hold.length} ใบ</b><small>รอไถ่ / รอขายต่อ</small></div>
      <div class="kpi out"><span>เงินจมในตั๋ว</span><b>${money(hold.reduce((t, x) => t + num(x.cost), 0))}</b><small>ยังไม่รวมเงินต้นที่ต้องไถ่ ${money(hold.reduce((t, x) => t + num(x.principal), 0))}</small></div>
      <div class="kpi ${near.length ? 'wait' : ''}"><span>ใกล้ครบกำหนด (≤7 วัน)</span><b class="${near.length ? 'bad' : ''}">${near.length} ใบ</b><small>แจ้งเตือน LINE เจ้าของอัตโนมัติ</small></div></div>
    <div class="card"><div class="filter">${[['holding', 'รอไถ่'], ['near', 'ใกล้ครบ'], ['redeemed', 'ไถ่แล้ว'], ['sold', 'ขายแล้ว'], ['all', 'ทั้งหมด']].map(([k, l]) => `<button data-pf="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${shown.map(t => `<button class="pw-row" data-pw="${t.id}"><div><b>${esc(t.ticket_no)} · ${esc(t.item_desc || '')}</b><br><span class="muted sm">${esc(t.pawnshop || '')} · ${esc(t.doc_no)} · ${esc((t.customer || {}).name || '')} · ครบ ${t.due_date ? esc(dueTh(t.due_date)) : '-'}</span></div>
      <div class="right"><span class="pwst ${(PAWN_ST[t.status] || ['', ''])[1]} ${t.status === 'holding' && t.days_left != null && t.days_left <= 7 ? 's2' : ''}">${(PAWN_ST[t.status] || [t.status])[0]}${dl(t) ? ' · ' + dl(t) : ''}</span><br><span class="sm">ต้น ${money(t.principal)} · ทุน ${money(t.cost)}</span></div></button>`).join('') || '<p class="muted center-t">ไม่มีรายการ</p>'}</div>`;
  $('#pwNew').onclick = () => { S.pawn = newPawn(); S.pawnView = 'new'; renderPawn(); };
  $$('[data-pf]').forEach(b => b.onclick = () => { S.pawnFilter = b.dataset.pf; renderPawn(); });
  $$('[data-pw]').forEach(b => b.onclick = () => pawnDetail(b.dataset.pw));
}
function renderPawnForm() {
  const P = S.pawn || (S.pawn = newPawn()), c = P.customer, K = pawnCfg();
  const opts = metalEntries().map(([k, m]) => `<option value="${k}" ${P.metal === k ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
  shell('รับซื้อตั๋วจำนำ', `<div class="pw-grid"><div>
    <div class="card"><div class="card-h"><h2>ผู้ขายตั๋ว</h2><button class="btn ghost sm" id="pwBack">← กลับรายการ</button></div>
      ${c ? `<div class="cust">${c.photo ? `<img class="cust-photo" src="data:image/jpeg;base64,${c.photo}" alt="">` : ''}<div><b>${esc(c.name)}</b><br><span class="muted sm">${esc(fmtId(c.id_card))}</span><br><span class="sm">⚠ ตรวจว่าชื่อตรงกับชื่อผู้จำนำในตั๋ว</span></div></div>
        <div class="row"><button class="btn ghost" id="readCard">อ่านบัตรใหม่</button><button class="btn ghost" id="pwManual">พิมพ์เอง</button></div>`
      : `<button class="btn gold block xl" id="readCard">${icon('M3 5h18v14H3zM7 9h4M7 13h6M15 9h2v4h-2z')} อ่านบัตรประชาชน</button><p class="muted sm" id="cardHint"></p><button class="btn ghost sm" id="pwManual">หรือพิมพ์ชื่อ/เลขบัตรเอง</button>`}</div>
    <div class="card"><h2>ข้อมูลตั๋ว</h2>
      <div class="pw-photos"><label class="pw-ph">${P.photo_front ? `<img src="${P.photo_front}">` : '📷 รูปตั๋ว (หน้า)'}<input type="file" accept="image/*" capture="environment" data-ph="photo_front" hidden></label>
        <label class="pw-ph">${P.photo_back ? `<img src="${P.photo_back}">` : '📷 รูปตั๋ว (หลัง)'}<input type="file" accept="image/*" capture="environment" data-ph="photo_back" hidden></label></div>
      <div class="f2"><label>โรงรับจำนำ<input id="pw_pawnshop" list="pwShops" value="${esc(P.pawnshop)}"><datalist id="pwShops">${K.shops.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        <label>เลขที่ตั๋ว *<input id="pw_ticket_no" value="${esc(P.ticket_no)}"></label></div>
      <div class="f3"><label>วันที่จำนำ<input type="date" id="pw_pawn_date" value="${esc(P.pawn_date)}"></label><label>ครบกำหนด<input type="date" id="pw_due_date" value="${esc(P.due_date)}"></label>
        <label>เงินต้น (บาท) *<input id="pw_principal" inputmode="decimal" value="${esc(P.principal)}"></label></div>
      <div class="f3"><label>ทรัพย์ในตั๋ว<input id="pw_item_desc" placeholder="เช่น สร้อยคอ 2 บาท" value="${esc(P.item_desc)}"></label><label>ชนิด<select id="pw_metal">${opts}</select></label>
        <label>ดอกเบี้ย/เดือน (%)<input id="pw_interest_pct" inputmode="decimal" value="${esc(P.interest_pct)}"></label></div>
      <div class="f3"><label>น้ำหนัก *<span class="row tight"><input id="pw_weight" inputmode="decimal" value="${esc(P.weight)}"><select id="pw_unit"><option value="baht" ${P.unit === 'baht' ? 'selected' : ''}>บาท</option><option value="g" ${P.unit === 'g' ? 'selected' : ''}>กรัม</option></select></span></label>
        <label>% ทอง (คาด) *<input id="pw_est_pct" inputmode="decimal" value="${esc(P.est_pct)}"></label><label>จะไถ่ภายใน (วัน)<input id="pw_redeem_in" inputmode="numeric" value="${esc(P.redeem_in)}"></label></div>
    </div></div>
    <div><div class="card pw-calc" id="pwCalc"></div></div></div>`);
  $('#pwBack').onclick = () => { S.pawnView = 'list'; renderPawn(); };
  const rc = $('#readCard'); if (rc) rc.onclick = () => readCard((cu) => { P.customer = cu; renderPawnForm(); });
  $('#pwManual').onclick = () => pawnManualCustomer(P);
  ['pawnshop', 'ticket_no', 'pawn_date', 'due_date', 'principal', 'item_desc', 'metal', 'interest_pct', 'weight', 'unit', 'est_pct', 'redeem_in'].forEach(k => {
    const el = $('#pw_' + k); el.oninput = el.onchange = () => { P[k] = el.value; drawPawnCalc(); }; });
  $$('[data-ph]').forEach(inp => inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { P[inp.dataset.ph] = await resizeImageJpeg(f, 1100); renderPawnForm(); } catch (e) { toast('เปิดรูปไม่ได้', 'err'); } });
  drawPawnCalc();
}
function resizeImageJpeg(file, max) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const r = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .72)); URL.revokeObjectURL(img.src); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
}
function drawPawnCalc() {
  const P = S.pawn, k = pawnCalc(P), el = $('#pwCalc'); if (!el) return;
  const cash = P.pay_cash === '' ? k.pay : Math.min(num(P.pay_cash), k.pay), tr = Math.max(0, k.pay - cash);
  el.innerHTML = `<h2>คำนวณ</h2>
    <div class="r"><span>มูลค่าทองตามราคาวันนี้ <span class="muted sm">(${gram(k.grams)} ก. @ ${esc(P.est_pct || '-')}%)</span></span><b>${money(k.value)}</b></div>
    <div class="r neg"><span>− เงินต้นที่ต้องไถ่</span><span>${money(P.principal)}</span></div>
    <div class="r neg"><span>− ดอกเบี้ยถึงวันไถ่ (${k.months} เดือน)</span><span>${money(k.interest)}</span></div>
    <div class="r neg"><span>− ส่วนต่างร้าน (${esc(pawnCfg().margin_pct)}%)</span><span>${money(k.margin)}</span></div>
    <div class="r tot"><span>แนะนำจ่ายลูกค้า</span><span>${money(k.suggest)}</span></div>
    <label>ยอดจ่ายลูกค้าจริง (บาท)<input id="pw_pay" inputmode="decimal" value="${P.payEdited ? esc(P.pay) : k.suggest}"></label>
    <div class="f2"><label>จ่ายเงินสด<input id="pw_pay_cash" inputmode="decimal" value="${esc(P.pay_cash === '' ? k.pay : P.pay_cash)}"></label><label>โอน<input value="${money(tr)}" disabled></label></div>
    ${tr ? `<label>โอนเข้าบัญชี (ธนาคาร · เลขที่ · ชื่อ)<input id="pw_pay_bank" value="${esc(P.pay_bank)}"></label>` : ''}
    <div class="gain ${k.profit < 0 ? 'bad' : ''}">กำไรคาดการณ์หลังไถ่ ≈ ${money(k.profit)} บาท</div>
    <button class="btn gold block xl" id="pwSave" ${k.pay > 0 ? '' : 'disabled'}>✓ ลูกค้าเซ็นยืนยัน → บันทึก & พิมพ์</button>
    <p class="muted sm">ต้องออนไลน์ · เงินสดหักจากลิ้นชักอัตโนมัติ</p>`;
  $('#pw_pay').oninput = (e) => { P.pay = e.target.value; P.payEdited = true; const p = $('#pw_pay_cash'); if (P.pay_cash === '') p.value = num(e.target.value); };
  $('#pw_pay').onchange = () => drawPawnCalc();
  $('#pw_pay_cash').onchange = (e) => { P.pay_cash = e.target.value; drawPawnCalc(); };
  if ($('#pw_pay_bank')) $('#pw_pay_bank').oninput = (e) => { P.pay_bank = e.target.value; };
  $('#pwSave').onclick = () => savePawn();
}
function pawnManualCustomer(P) {
  modal(`<h2>ข้อมูลผู้ขายตั๋ว</h2><label>ชื่อ-นามสกุล<input id="pmN" value="${esc((P.customer || {}).name || '')}" autofocus></label><label>เลขบัตรประชาชน 13 หลัก<input id="pmI" inputmode="numeric" maxlength="13" value="${esc((P.customer || {}).id_card || '')}"></label>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="pmOk">ตกลง</button></div>`);
  $('#pmOk').onclick = () => { const n = $('#pmN').value.trim(), i = $('#pmI').value.replace(/\D/g, ''); if (!n) return toast('ใส่ชื่อ', 'err'); if (i && !validThaiId(i)) return toast('เลขบัตรไม่ถูกต้อง', 'err');
    P.customer = { name: n, id_card: i, source: 'manual' }; closeModal(); renderPawnForm(); };
}
async function savePawn() {
  const P = S.pawn, k = pawnCalc(P);
  if (!P.customer || !P.customer.name) return toast('อ่านบัตรผู้ขายตั๋วก่อน', 'err');
  if (!String(P.ticket_no).trim()) return toast('ใส่เลขที่ตั๋ว', 'err');
  if (num(P.principal) <= 0) return toast('ใส่เงินต้นในตั๋ว', 'err');
  if (k.pay <= 0) return toast('ยอดจ่ายลูกค้าต้องมากกว่า 0', 'err');
  if (!S.online || !S.session.token) return toast('ต้องออนไลน์เพื่อบันทึกตั๋วจำนำ', 'err');
  const cash = P.pay_cash === '' ? k.pay : Math.min(num(P.pay_cash), k.pay);
  signaturePad(async () => {
    const sg = await staffSign(me().code, { doc: 'ใบรับซื้อตั๋วจำนำ', desc: `${P.customer.name} · ตั๋ว ${P.ticket_no}`, amount: k.pay }); if (!sg) return toast('ยังไม่ได้บันทึกตั๋ว', 'warn');
    const body = { id: P.id, customer: P.customer, pawnshop: P.pawnshop, ticket_no: String(P.ticket_no).trim(), pawn_date: P.pawn_date, due_date: P.due_date,
      principal: num(P.principal), interest_pct: num(P.interest_pct), metal: P.metal, item_desc: P.item_desc, est_weight: k.grams, est_pct: num(P.est_pct),
      gold_value: k.value, interest_est: k.interest, margin: k.margin, pay_amount: k.pay, pay_cash: cash, pay_transfer: k.pay - cash, pay_bank: P.pay_bank,
      photo_front: P.photo_front, photo_back: P.photo_back, signature: P.signature, signed_at: P.signed_at, staff_signature: sg.img, staff_signed_at: sg.at };
    try {
      const t = await api('pawn_create', { p_token: S.session.token, p_t: body });
      toast('บันทึกตั๋ว ' + t.doc_no + ' แล้ว');
      const full = { ...t, signature: P.signature, staff_signature: sg.img, customer: P.customer };
      S.pawn = null; S.pawnView = 'list'; S.pawnFilter = 'holding'; await renderPawn();
      pawnSlip('buy', full);
    } catch (e) { if (e.message === 'SESSION_INVALID') return sessionExpired(); toast('บันทึกไม่สำเร็จ: ' + errText(e), 'err'); }
  }, { obj: P, title: 'ยืนยันขายตั๋วจำนำ / โอนสิทธิ์ตั๋ว', desc: `${P.pawnshop || ''} เลขที่ ${P.ticket_no} · ${P.item_desc || ''}`, amount: k.pay });
}
async function pawnDetail(id) {
  let t; try { t = await api('pawn_get', { p_token: S.session.token, p_id: id }); } catch (e) { return toast(errText(e), 'err'); }
  const c = t.customer || {}, hold = t.status === 'holding';
  modal(`<h2>🎫 ${esc(t.ticket_no)} <span class="pwst ${(PAWN_ST[t.status] || ['', ''])[1]}">${(PAWN_ST[t.status] || [t.status])[0]}</span></h2>
    <p class="muted sm">${esc(t.doc_no)} · ${esc(t.pawnshop || '')} · รับซื้อ ${esc(thDateTime(t.created_at))} โดย ${esc(t.staff_name || t.staff_code)}</p>
    ${t.photo_front || t.photo_back ? `<div class="pw-photos">${[t.photo_front, t.photo_back].filter(Boolean).map(p => `<a href="${p}" target="_blank" class="pw-ph"><img src="${p}"></a>`).join('')}</div>` : ''}
    <table class="brk"><tr><td>ผู้ขายตั๋ว</td><td>${esc(c.name || '')} <span class="sub">${esc(fmtId(c.id_card))}</span></td></tr>
      <tr><td>ทรัพย์</td><td>${esc(t.item_desc || '')} · ${gram(t.est_weight)} ก. @ ${esc(t.est_pct)}%</td></tr>
      <tr><td>จำนำ / ครบกำหนด</td><td>${t.pawn_date ? dueTh(t.pawn_date) : '-'} → <b>${t.due_date ? dueTh(t.due_date) : '-'}</b>${hold && t.days_left != null ? ` (เหลือ ${t.days_left} วัน)` : ''}</td></tr>
      <tr><td>เงินต้น · ดอก/เดือน</td><td>${money(t.principal)} · ${esc(t.interest_pct)}%</td></tr>
      <tr><td>จ่ายลูกค้า</td><td>${money(t.pay_amount)} <span class="sub">สด ${money(t.pay_cash)} · โอน ${money(t.pay_transfer)}</span></td></tr>
      ${num(t.extra_cost) ? `<tr><td>ต่อดอกแล้ว</td><td>${money(t.extra_cost)}</td></tr>` : ''}
      ${t.status === 'redeemed' ? `<tr><td>ไถ่แล้ว</td><td>${esc(thDateTime(t.redeemed_at))} · จ่าย ${money(t.redeem_paid)} · ได้ ${gram(t.redeem_weight)} ก. @ ${esc(t.redeem_pct)}% → ทุนรวม ${money(num(t.cost) + num(t.redeem_paid))}</td></tr>` : ''}
      ${t.status === 'sold' ? `<tr><td>ขายแล้ว</td><td>${esc(thDateTime(t.sold_at))} · ${money(t.sold_price)} ให้ ${esc((t.buyer || {}).name || '')} · กำไร ${money(num(t.sold_price) - num(t.cost))}</td></tr>` : ''}
      ${t.status === 'void' ? `<tr><td>ยกเลิก</td><td>${esc(t.void_reason || '')}</td></tr>` : ''}</table>
    ${hold ? `<div class="act4"><button class="btn" id="pdRedeem">🏦 บันทึกไถ่ทอง</button><button class="btn gold" id="pdSell">💱 ขายตั๋วต่อ</button><button class="btn ghost" id="pdRenew">🔁 ต่อดอก</button>${isOwner() ? '<button class="btn ghost danger" id="pdVoid">ยกเลิกรายการ</button>' : ''}</div>` : ''}
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button><button class="btn ghost" id="pdPrint">🖨️ พิมพ์ใบรับซื้อตั๋วซ้ำ</button></div>`, { wide: true });
  $('#pdPrint').onclick = () => pawnSlip('buy', t);
  if (!hold) return;
  $('#pdRedeem').onclick = () => pawnRedeemModal(t);
  $('#pdSell').onclick = () => pawnSellModal(t);
  $('#pdRenew').onclick = () => pawnRenewModal(t);
  if ($('#pdVoid')) $('#pdVoid').onclick = async () => { const r = prompt('เหตุผลที่ยกเลิก (เช่น บันทึกผิด) — เงินสดจะคืนเข้าลิ้นชักในสรุป'); if (!r) return;
    try { await api('pawn_void', { p_token: S.session.token, p_id: t.id, p_reason: r }); toast('ยกเลิกแล้ว'); closeModal(); renderPawn(); } catch (e) { toast(errText(e), 'err'); } };
}
function pawnRedeemModal(t) {
  const months = t.pawn_date ? Math.max(1, Math.ceil(daysBetween(t.pawn_date, bkkDate()) / 30)) : 1;
  const est = num(t.principal) + Math.ceil(num(t.principal) * num(t.interest_pct) / 100 * months);
  modal(`<h2>🏦 บันทึกไถ่ทอง · ${esc(t.ticket_no)}</h2><p class="muted sm">ทองที่ได้จะเข้าสต๊อก "รอหลอม" พร้อมต้นทุนรวม (ค่าตั๋ว + ต่อดอก + ค่าไถ่)</p>
    <div class="f2"><label>จ่ายโรงรับจำนำ (ต้น+ดอก)<input id="rdPaid" inputmode="decimal" value="${est}"></label><label>จ่ายเป็นเงินสด<input id="rdCash" inputmode="decimal" value="${est}"></label></div>
    <div class="f3"><label>ชื่อชิ้นงาน<input id="rdKind" value="${esc(t.item_desc || '')}"></label><label>น้ำหนักที่ได้ (กรัม)<input id="rdW" inputmode="decimal" value="${esc(t.est_weight || '')}"></label><label>% วัดจริง<input id="rdP" inputmode="decimal" value="${esc(t.est_pct || '')}"></label></div>
    <div class="gain" id="rdCost"></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn" id="rdOk">บันทึกไถ่ + เข้าสต๊อก</button></div>`);
  const upd = () => { $('#rdCost').textContent = `ทุนรวม ${money(num(t.cost) + num($('#rdPaid').value))} บาท · ${num($('#rdW').value) ? money((num(t.cost) + num($('#rdPaid').value)) / num($('#rdW').value), 2) + ' บาท/กรัม' : ''}`; };
  $$('#rdPaid,#rdW').forEach(x => x.oninput = upd); upd();
  $('#rdOk').onclick = async (ev) => { if (num($('#rdW').value) <= 0) return toast('ใส่น้ำหนักที่ได้', 'err'); busy(ev.target, true);
    try { await api('pawn_redeem', { p_token: S.session.token, p_id: t.id, p_paid: num($('#rdPaid').value), p_cash: num($('#rdCash').value), p_weight: num($('#rdW').value), p_pct: num($('#rdP').value), p_kind: $('#rdKind').value });
      toast('ไถ่แล้ว · ทองเข้าสต๊อก'); closeModal(); renderPawn(); } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); } };
}
function pawnSellModal(t) {
  const B = { customer: null, price: Math.ceil((num(t.cost) * 1.05) / 100) * 100 };
  const draw = () => modal(`<h2>💱 ขายตั๋วต่อ · ${esc(t.ticket_no)}</h2><p class="muted sm">ทุนตั๋ว ${money(t.cost)} บาท</p>
    <div class="card">${B.customer ? `<b>${esc(B.customer.name)}</b> <span class="muted sm">${esc(fmtId(B.customer.id_card))}</span>` : `<button class="btn gold" id="readCard">อ่านบัตรผู้ซื้อ</button> <span class="muted sm" id="cardHint"></span>`} <button class="btn ghost sm" id="sbMan">พิมพ์เอง</button></div>
    <div class="f2"><label>ราคาขายตั๋ว<input id="sbP" inputmode="decimal" value="${B.price}"></label><label>รับเงิน<select id="sbM"><option value="cash">เงินสด</option><option value="transfer">โอน</option></select></label></div>
    <div class="gain" id="sbG"></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="sbOk">ขายตั๋ว → พิมพ์ใบขาย</button></div>`, { sticky: true });
  const bind = () => {
    const g = () => { $('#sbG').textContent = `กำไรจากการขายตั๋ว ${money(num($('#sbP').value) - num(t.cost))} บาท`; }; $('#sbP').oninput = (e) => { B.price = e.target.value; g(); }; g();
    const rc = $('#readCard'); if (rc) rc.onclick = () => readCard((cu) => { B.customer = cu; draw(); bind(); });
    $('#sbMan').onclick = () => { const n = prompt('ชื่อผู้ซื้อตั๋ว'); if (!n) return; const i = (prompt('เลขบัตร (ไม่บังคับ)') || '').replace(/\D/g, ''); B.customer = { name: n, id_card: i }; draw(); bind(); };
    $('#sbOk').onclick = async (ev) => { if (!B.customer) return toast('ใส่ข้อมูลผู้ซื้อ', 'err'); if (num(B.price) <= 0) return toast('ใส่ราคา', 'err'); const method = $('#sbM').value;
      const sg = await staffSign(me().code, { doc: 'ใบขายตั๋วจำนำ', desc: `ผู้ซื้อ: ${B.customer.name} · ตั๋ว ${t.ticket_no}`, amount: num(B.price), role: 'ผู้ขาย' }); if (!sg) return; busy(ev.target, true);
      try { const r = await api('pawn_sell', { p_token: S.session.token, p_id: t.id, p_price: num(B.price), p_method: method, p_buyer: B.customer, p_sign: { img: sg.img, at: sg.at } });
        toast('ขายตั๋วแล้ว'); closeModal(); await renderPawn(); pawnSlip('sell', { ...t, ...r, sell_signature: sg.img, buyer: B.customer }); } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); } };
  };
  draw(); bind();
}
function pawnRenewModal(t) {
  const months = t.pawn_date ? Math.max(1, Math.ceil(daysBetween(t.pawn_date, bkkDate()) / 30)) : 1, est = Math.ceil(num(t.principal) * num(t.interest_pct) / 100 * months);
  modal(`<h2>🔁 ต่อดอก · ${esc(t.ticket_no)}</h2><p class="muted sm">จ่ายดอกเบี้ยให้โรงรับจำนำ แล้วเลื่อนวันครบกำหนด · ค่าต่อดอกรวมเข้าทุนตั๋ว</p>
    <div class="f2"><label>ดอกเบี้ยที่จ่าย<input id="rnP" inputmode="decimal" value="${est}"></label><label>จ่ายเงินสด<input id="rnC" inputmode="decimal" value="${est}"></label></div>
    <div class="f2"><label>วันที่เริ่มนับใหม่<input type="date" id="rnD" value="${bkkDate()}"></label><label>ครบกำหนดใหม่<input type="date" id="rnDue" value="${esc(t.due_date || '')}"></label></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn" id="rnOk">บันทึกต่อดอก</button></div>`);
  $('#rnOk').onclick = async (ev) => { if (!$('#rnDue').value) return toast('ใส่วันครบกำหนดใหม่', 'err'); busy(ev.target, true);
    try { await api('pawn_renew', { p_token: S.session.token, p_id: t.id, p_paid: num($('#rnP').value), p_cash: num($('#rnC').value), p_pawn_date: $('#rnD').value || null, p_due: $('#rnDue').value });
      toast('บันทึกต่อดอกแล้ว'); closeModal(); renderPawn(); } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); } };
}
// ใบรับซื้อตั๋ว / ใบขายตั๋ว — ดูตัวใหญ่ แล้วพิมพ์บลูทูธหรือหน้าต่าง Chrome
function pawnSlip(kind, t) {
  const c = t.customer || {}, b = t.buyer || {}, sell = kind === 'sell', staff = (sell && t.sold_staff_name) || t.staff_name || staffFull(t.staff_code) || '', ssImg = sell ? t.sell_signature : t.staff_signature;
  const html = `${slipHead(sell ? 'ใบขายตั๋วจำนำ' : 'ใบรับซื้อตั๋วจำนำ')}
    <div class="r-row"><span>เลขที่</span><b>${esc(t.doc_no)}</b></div><div class="r-row"><span>วันที่</span><span>${esc(thDateTime(sell ? (t.sold_at || now()) : t.created_at))}</span></div><div class="r-hr"></div>
    <div class="r-b">${sell ? 'ผู้ซื้อ' : 'ผู้ขาย'}: ${esc(sell ? b.name || '' : c.name || '')}</div><div class="r-s">เลขบัตร ${esc(fmtId(sell ? b.id_card : c.id_card))}</div><div class="r-hr"></div>
    <div class="r-b">ตั๋ว ${esc(t.ticket_no)}</div><div class="r-s">${esc(t.pawnshop || '')}</div>
    <div class="r-row r-s"><span>จำนำ</span><span>${t.pawn_date ? dueTh(t.pawn_date) : '-'}</span></div><div class="r-row r-s"><span>ครบกำหนด</span><span>${t.due_date ? dueTh(t.due_date) : '-'}</span></div>
    <div class="r-row r-s"><span>เงินต้น</span><span>${money(t.principal)}</span></div><div class="r-s">${esc(t.item_desc || '')}</div><div class="r-hr"></div>
    ${sell ? `<div class="r-row r-b r-l"><span>ราคาขายตั๋ว</span><span>${money(t.sold_price)}</span></div>`
      : `<div class="r-row r-b r-l"><span>จ่ายผู้ขาย</span><span>${money(t.pay_amount)}</span></div>${num(t.pay_cash) ? `<div class="r-row r-s"><span>เงินสด</span><span>${money(t.pay_cash)}</span></div>` : ''}${num(t.pay_transfer) ? `<div class="r-row r-s"><span>โอน</span><span>${money(t.pay_transfer)}</span></div>` : ''}`}
    <div class="r-hr"></div><div class="r-s r-j">${sell ? 'ผู้ซื้อรับตั๋วจำนำข้างต้นไว้แล้ว และรับทราบเงื่อนไข/วันครบกำหนดของโรงรับจำนำ' : 'ข้าพเจ้าขอโอนสิทธิ์ในตั๋วจำนำข้างต้นให้ร้าน และยืนยันว่าเป็นผู้จำนำตัวจริง ทรัพย์ในตั๋วเป็นของข้าพเจ้าโดยชอบด้วยกฎหมาย'}</div>
    ${!sell && t.signature ? `<div class="r-sigimg${isFinger(t.signature) ? ' fp' : ''}"><img src="${t.signature}"></div>` : ''}
    <div class="r-sign"><span>ลงชื่อ</span><i></i><span>${sell ? 'ผู้ซื้อ' : 'ผู้ขาย'}</span></div><div class="r-c r-s">(${esc(sell ? b.name || '' : c.name || '')})</div>
    ${staffSignHtml(ssImg, staff, sell ? 'ผู้ขาย' : 'ผู้รับซื้อ')}`;
  const opsFn = async () => {
    const shop = S.settings.shop || {}, logo = await imgLoad(shop.logo), lg = logo && monoLogo(logo), sig = !sell && t.signature ? await imgLoad(t.signature) : null;
    const ops = [], T = (x, o = {}) => x != null && x !== '' && ops.push({ k: 't', t: String(x), ...o }), LR = (a, r, o = {}) => ops.push({ k: 'lr', a: String(a), r: String(r), ...o }), HR = () => ops.push({ k: 'hr' }), SP = (h) => ops.push({ k: 'sp', h });
    if (lg) ops.push({ k: 'img', im: lg, w: 180, maxh: 100 });
    T(shop.name, { s: 30, b: 1, c: 1 }); T(shop.branch, { s: 20, c: 1 }); if (shop.phone) T('โทร ' + shop.phone + (shop.line ? ' · LINE ' + shop.line : ''), { s: 18, c: 1 }); HR();
    T(sell ? 'ใบขายตั๋วจำนำ' : 'ใบรับซื้อตั๋วจำนำ', { s: 28, b: 1, c: 1 }); LR('เลขที่', t.doc_no, { b: 1 }); LR('วันที่', thDateTime(sell ? (t.sold_at || now()) : t.created_at)); HR();
    T((sell ? 'ผู้ซื้อ: ' : 'ผู้ขาย: ') + ((sell ? b.name : c.name) || ''), { b: 1, wrap: 1 }); T('เลขบัตร ' + fmtId(sell ? b.id_card : c.id_card), { s: 20 }); HR();
    T('ตั๋ว ' + t.ticket_no, { b: 1 }); T(t.pawnshop, { s: 20, wrap: 1 }); LR('จำนำ', t.pawn_date ? dueTh(t.pawn_date) : '-', { s: 20 }); LR('ครบกำหนด', t.due_date ? dueTh(t.due_date) : '-', { s: 20 }); LR('เงินต้น', money(t.principal), { s: 20 }); T(t.item_desc, { s: 20, wrap: 1 }); HR();
    if (sell) LR('ราคาขายตั๋ว', money(t.sold_price) + ' บาท', { s: 26, b: 1 });
    else { LR('จ่ายผู้ขาย', money(t.pay_amount) + ' บาท', { s: 26, b: 1 }); if (num(t.pay_cash)) LR('เงินสด', money(t.pay_cash)); if (num(t.pay_transfer)) LR('โอน', money(t.pay_transfer)); }
    HR(); T(sell ? 'ผู้ซื้อรับตั๋วจำนำข้างต้นไว้แล้ว และรับทราบเงื่อนไข/วันครบกำหนดของโรงรับจำนำ' : 'ข้าพเจ้าขอโอนสิทธิ์ในตั๋วจำนำข้างต้นให้ร้าน และยืนยันว่าเป็นผู้จำนำตัวจริง ทรัพย์ในตั๋วเป็นของข้าพเจ้าโดยชอบด้วยกฎหมาย', { s: 18, wrap: 1 });
    if (sig && sig.naturalWidth === FP_W && sig.naturalHeight === FP_H) { SP(10); ops.push({ k: 'img', im: sig, w: 200, maxh: 230 }); SP(4); } else if (sig) { SP(10); ops.push({ k: 'img', im: sig, w: 230, maxh: 90 }); SP(-26); } else SP(34);
    ops.push({ k: 'sign', a: 'ลงชื่อ', r: sell ? 'ผู้ซื้อ' : 'ผู้ขาย' }); T('(' + ((sell ? b.name : c.name) || '') + ')', { s: 18, c: 1 });
    staffSignOps(ops, ssImg ? await imgLoad(ssImg) : null, staff, sell ? 'ผู้ขาย' : 'ผู้รับซื้อ');
    HR(); T(shop.footer, { s: 20, c: 1, wrap: 1 }); T(t.doc_no, { s: 18, c: 1 }); SP(10);
    return ops;
  };
  const title = `${t.doc_no} ${sell ? 'ขายตั๋ว' : 'รับซื้อตั๋ว'} ${(sell ? b.name : c.name) || ''}`.trim();
  modal(`<div class="rcpt-preview big"><div class="rcpt">${html}</div></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button><button class="btn ghost" id="slipPdf">PDF / หน้าต่าง Chrome</button>${navigator.bluetooth ? '<button class="btn gold" id="slipBt">🖨️ พิมพ์บลูทูธ</button>' : ''}</div>`, { wide: true });
  $('#slipPdf').onclick = () => { closeModal(); printSlip(html, title); };
  if ($('#slipBt')) $('#slipBt').onclick = async (ev) => { busy(ev.target, true); const ok = await btPrintOps(opsFn); busy(ev.target, false); if (ok) closeModal(); };
}
// แจ้งเตือนตั๋วใกล้ครบ (เช็กทุก 30 นาทีขณะเปิดแอป)
async function pawnAlertTick() { if (!S.session || !S.session.token || !S.online) return; try { await api('pawn_alerts', { p_token: S.session.token }); } catch (e) { /* ignore */ } }
setInterval(pawnAlertTick, 30 * 60e3); setTimeout(pawnAlertTick, 20e3);

// ---------------------------------------------------------------- BILLS / summary
async function loadBills(date) {
  const local = (await idb.all('bills')).filter(b => bkkDate(b.created_at) === date);
  let server = [];
  let fromServer = false;
  if (S.online && S.session.token) {
    try { server = await api('list_bills', { p_token: S.session.token, p_from: date, p_to: date }); fromServer = true; } catch (e) { if (e.message === 'SESSION_INVALID') sessionExpired(); }
  }
  const map = new Map();
  server.forEach(b => map.set(b.id, { ...b, synced: true }));
  local.forEach(r => { if (!map.has(r.id)) map.set(r.id, { ...r.payload, bill_no: r.bill_no, synced: r.synced, error: r.error, status: 'ok', localOnly: true }); if (r.xfer) Object.assign(map.get(r.id), { transferred_at: map.get(r.id).transferred_at || r.xfer.at, has_slip: map.get(r.id).has_slip || !!r.xfer.slip }); });
  return { bills: Array.from(map.values()).sort((a, b) => b.created_at.localeCompare(a.created_at)), fromServer };
}
async function renderBillsLegacy() {
  shell('สรุปวันนี้', '<div class="center"><span class="spin big"></span></div>');
  const { bills, fromServer } = await loadBills(S.billsDate);
  if (S.screen !== 'bills') return;
  const ok = bills.filter(b => b.status !== 'void');
  const sum = (f) => ok.reduce((s, b) => s + num(f(b)), 0);
  const total = sum(b => b.total), cash = sum(b => b.pay_cash), tr = sum(b => b.pay_transfer);
  const byMetal = {}; ok.forEach(b => b.items.forEach(it => { const k = it.metal; byMetal[k] = byMetal[k] || { w: 0, a: 0 }; byMetal[k].w += num(it.weight); byMetal[k].a += num(it.amount); }));
  const byPct = {}; ok.forEach(b => b.items.filter(i => i.metal === 'gold').forEach(it => { byPct[it.pct] = (byPct[it.pct] || 0) + num(it.weight); }));
  const M = metals();
  $('.main').innerHTML = `${isOwner() && S.pendingReq ? `<div class="banner warn">⚠️ มีคำขอยกเลิกบิลรออนุมัติ ${S.pendingReq} รายการ <button class="btn sm" id="goReq">ดู / อนุมัติ</button></div>` : ''}<h1 class="screen-title">สรุป <input type="date" id="bdate" value="${S.billsDate}" max="${bkkDate()}"></h1><div id="bkBan"></div><div id="xfTodo"></div>
    ${!fromServer && S.session.token ? '' : ''}
    ${!fromServer ? '<div class="banner warn">ออฟไลน์ — แสดงเฉพาะบิลที่ทำในเครื่องนี้</div>' : ''}
    <div class="kpis">
      <div class="kpi"><span>รับซื้อ</span><b>${money(total)}</b><small>${ok.length} บิล</small></div>
      <div class="kpi"><span>จ่ายเงินสด</span><b>${money(cash)}</b><small>ออกจากลิ้นชัก</small></div>
      <div class="kpi"><span>จ่ายโอน</span><b>${money(tr)}</b><small>&nbsp;</small></div>
      ${Object.entries(byMetal).map(([k, v]) => `<div class="kpi"><span>${esc(M[k] ? M[k].label : k)}</span><b>${gram(v.w)} ก.</b><small>${money(v.a)} บาท</small></div>`).join('')}
    </div>
    ${Object.keys(byPct).length ? `<div class="card"><h2>ทองแยกตาม %</h2><div class="pct-bars">${Object.entries(byPct).sort((a, b) => b[0] - a[0]).map(([p, w]) => { const mx = Math.max(...Object.values(byPct)); return `<div class="pb"><span>${p}%</span><div><i style="width:${(w / mx * 100).toFixed(1)}%"></i></div><b>${gram(w)} ก.</b></div>`; }).join('')}</div></div>` : ''}
    <div class="card"><div class="card-h"><h2>บิลรับซื้อ</h2>${S.pending ? `<button class="btn sm" id="syncBtn">ส่งบิลค้าง ${S.pending}</button>` : ''}</div>
    <div class="list">${bills.map(b => `<button class="list-row bill ${b.status === 'void' ? 'void' : ''}" data-id="${b.id}">
      <div><b>${esc(b.bill_no)}</b>${xfPill(b)} <span class="muted sm">${thTime(b.created_at)} · ${esc(b.staff_code || '')}</span><br><span class="sm">${esc((b.customer || {}).name || '')}</span></div>
      <div class="right"><b>${money(b.total)}</b><br>${b.status === 'void' ? '<span class="pill bad">ยกเลิก</span>' : b.pending_cancel ? '<span class="pill warn">รออนุมัติยกเลิก</span>' : b.synced ? '<span class="pill ok">ส่งแล้ว</span>' : b.error ? `<span class="pill bad" title="${esc(b.error)}">ส่งไม่ได้</span>` : '<span class="pill warn">รอส่ง</span>'}</div></button>`).join('') || '<p class="muted center-t">ยังไม่มีบิล</p>'}</div></div>`;
  $('#bdate').onchange = (e) => { S.billsDate = e.target.value || bkkDate(); renderBills(); };
  const gr = $('#goReq'); if (gr) gr.onclick = () => go('requests');
  const sb = $('#syncBtn'); if (sb) sb.onclick = () => { if (!S.session.token) reLoginModal(); else syncNow(); };
  $$('.bill').forEach(r => r.onclick = () => billDetail(bills.find(b => b.id === r.dataset.id)));
  loadXfTodo();
}
function cancelCfg() { return Object.assign({ enabled: false, limit: 20000, today_only: true }, (S.settings && S.settings.cancel) || {}); }
function canCancel(b) {
  if (b.status === 'void' || !b.synced) return false;
  if (isOwner()) return true;
  const c = cancelCfg();
  if (!c.enabled) return false;
  if (c.today_only && bkkDate(b.created_at) !== bkkDate()) return false;
  return true;
}
// ย่อใบ A4 ให้พอดีความกว้างหน้าต่าง · แตะเพื่อขยาย (มือถือ)
function a4Fit(el) {
  let big = false;
  const fit = () => {
    if (!el.isConnected) { window.removeEventListener('resize', fit); return; }
    const a = el.querySelector('.a4'), z = Math.min(1, (el.clientWidth - 2) / (210 / 25.4 * 96));
    el.classList.toggle('can', z < 0.95); a.style.zoom = big && z < 0.95 ? 1 : z;
  };
  fit.el = el; el.onclick = () => { big = !big; fit(); }; window.addEventListener('resize', fit); fit(); return fit;
}
function billDetail(b) {
  const staff = S.staffList.find(s => s.code === b.staff_code);
  const can = canCancel(b) && !b.pending_cancel;
  modal(`<div class="a4-view" id="a4v" title="แตะเพื่อขยาย/ย่อ">${receiptA4(b, staff, '')}</div>
    ${paperA4() && !btOn() ? '' : '<p class="muted sm">กด “พิมพ์ซ้ำ” เครื่องนี้จะพิมพ์แบบ 58 มม.</p>'}
    ${b.status === 'void' ? `<p class="bad">ยกเลิกแล้ว: ${esc(b.void_reason || '')}</p>` : ''}
    ${b.pending_cancel ? `<div class="banner warn">บิลนี้มีคำขอยกเลิกรอเจ้าของอนุมัติ ${isOwner() ? '<button class="btn sm" id="toReq">ไปอนุมัติ</button>' : ''}</div>` : ''}
    ${!b.synced && b.status !== 'void' ? '<p class="muted sm">บิลยังไม่ถูกส่งขึ้นระบบ — ยกเลิกได้หลังส่งแล้ว</p>' : ''}
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button>
    ${can ? '<button class="btn danger" id="voidBtn">ยกเลิกบิล</button>' : ''}
    <button class="btn ghost" id="csBill" ${b.consent && b.consent.melt ? '' : 'hidden'}>ใบยินยอมหลอม</button>
    ${b.pay_account && b.status !== 'void' ? `${isOwner() && b.synced && b.transferred_at ? '<button class="btn ghost" id="xfUndo">ย้อนเป็นรอโอน</button>' : ''}<button class="btn ${b.transferred_at && b.has_slip ? 'ghost' : 'gold'}" id="xfBtn">${!b.transferred_at ? 'โอนแล้ว / แนบสลิป' : b.has_slip ? '📎 ดูสลิป' : '📎 แนบสลิป'}</button>` : ''}
    <button class="btn" id="reprint">พิมพ์ซ้ำ</button></div>`, { wide: true });
  if ($('#xfBtn')) $('#xfBtn').onclick = () => b.transferred_at && b.has_slip && b.synced ? slipView(b, staff) : transferModal(b, staff);
  if ($('#xfUndo')) $('#xfUndo').onclick = async () => {
    if (!confirm(`ย้อนบิล ${b.bill_no} กลับเป็น "รอโอน"?${b.has_slip ? '\nรูปสลิปที่แนบไว้จะถูกลบ' : ''}`)) return;
    try { await api('unmark_bill_transferred', { p_token: S.session.token, p_id: b.id }); toast('ย้อนเป็นรอโอนแล้ว'); closeModal(); renderBills(); } catch (e) { toast(errText(e), 'err'); }
  };
  $('#csBill').onclick = () => consentView(b, 'melt');
  $('#modal .modal').classList.add('a4m'); const fit = a4Fit($('#a4v'));
  let sigLoad = null;
  $('#reprint').onclick = async (ev) => { if (sigLoad) { busy(ev.target, true); await sigLoad; busy(ev.target, false); } printReceipt(b, staff); };
  if (b.synced && !b.localOnly && !(b.signature && b.staff_signature) && S.online && S.session.token) {
    sigLoad = api('get_bill_signature', { p_token: S.session.token, p_id: b.id }).then(async r => {
      // เซ็นแล้วแต่ภาพไม่อยู่ในระบบ: ใช้ภาพที่เครื่องนี้เก็บไว้ตอนออกบิล แล้วเติมกลับให้
      if (r && !r.signature && r.signed_at) { const l = await idb.get('bills', b.id).catch(() => null), sg = l && l.payload && l.payload.signature; if (sg && new Date(l.payload.signed_at) - new Date(r.signed_at) === 0) { r.signature = sg; restoreSig(l); } }
      if (!r || !(r.signature || r.staff_signature || r.consent || r.photos)) return; if (r.photos) b.photos = r.photos; if (r.consent && r.consent.melt) { b.consent = r.consent; const cb = $('#csBill'); if (cb) cb.hidden = false; } Object.assign(b, { signature: r.signature, signed_at: r.signed_at, staff_signature: r.staff_signature, staff_signed_at: r.staff_signed_at });
      const pv = $('#a4v'); if (pv && pv === fit.el) { pv.innerHTML = receiptA4(b, staff, ''); fit(); }
    }).catch(() => {});
  }
  const vb = $('#voidBtn'); if (vb) vb.onclick = () => voidModal(b);
  const tr = $('#toReq'); if (tr) tr.onclick = () => { closeModal(); go('requests'); };
}
function voidModal(b, mode) {
  if (!S.online || !S.session.token) return toast('ต้องออนไลน์และเข้าระบบออนไลน์ก่อนยกเลิกบิล', 'err');
  const c = cancelCfg();
  const needOwner = !isOwner() && num(b.total) > num(c.limit);
  mode = mode || 'request';
  const owners = S.staffList.filter(s => s.role === 'owner');
  const prevReason = ($('#vr') && $('#vr').value) || '';
  modal(`<h2>ยกเลิกบิล ${esc(b.bill_no)}</h2>
    <p class="muted">ยอด ${money(b.total)} บาท · ${esc((b.customer || {}).name || '')} · ${thDateTime(b.created_at)}</p>
    <label>เหตุผลที่ยกเลิก *<input id="vr" placeholder="เช่น ใส่น้ำหนักผิด / ลูกค้าเปลี่ยนใจ" maxlength="200" value="${esc(prevReason)}"></label>
    ${needOwner ? `<div class="banner warn">บิลเกิน ${money(c.limit)} บาท ต้องให้เจ้าของอนุมัติ</div>
      <div class="seg"><button data-vm="request" class="${mode === 'request' ? 'on' : ''}">ส่งขออนุมัติ (เจ้าของไม่อยู่)</button><button data-vm="here" class="${mode === 'here' ? 'on' : ''}">เจ้าของอยู่ตรงนี้</button></div>
      ${mode === 'here' ? `<label>เจ้าของที่อนุมัติ<select id="vo">${owners.map(o => `<option value="${esc(o.code)}">${esc(o.code)}-${esc(o.nickname)}</option>`).join('')}</select></label>
        <label>PIN เจ้าของ<input id="vp" type="password" inputmode="numeric" maxlength="6" class="pin-input" autocomplete="off"></label>`
      : `<p class="muted sm">ระบบจะส่งคำขอไปให้เจ้าของ เจ้าของกดอนุมัติจากมือถือได้แม้ไม่อยู่ร้าน ระหว่างรอ บิลยังไม่ถูกยกเลิก</p>`}` : ''}
    ${!isOwner() && !needOwner ? `<p class="muted sm">บิลไม่เกิน ${money(c.limit)} บาท พนักงานยกเลิกเองได้ ระบบบันทึกชื่อคุณและเหตุผลไว้ในประวัติ</p>` : ''}
    <div class="row end"><button class="btn ghost" id="vBack">กลับ</button><button class="btn danger" id="vOk">${needOwner && mode === 'request' ? 'ส่งขออนุมัติ' : 'ยืนยันยกเลิกบิล'}</button></div>`, { sticky: true });
  setTimeout(() => { const f = $('#vp') || $('#vr'); if (f) f.focus(); }, 30);
  $$('[data-vm]').forEach(x => x.onclick = () => voidModal(b, x.dataset.vm));
  $('#vBack').onclick = () => billDetail(b);
  $('#vOk').onclick = async (ev) => {
    const reason = $('#vr').value.trim(); if (!reason) return toast(ERR.REASON_REQUIRED, 'err');
    busy(ev.target, true);
    try {
      if (needOwner && mode === 'request') {
        const r = await api('request_cancel', { p_token: S.session.token, p_id: b.id, p_reason: reason });
        toast(r.existing ? 'บิลนี้ส่งขออนุมัติไว้แล้ว รอเจ้าของ' : 'ส่งคำขอยกเลิกแล้ว รอเจ้าของอนุมัติ');
        closeModal(); renderBills(); return;
      }
      const params = { p_token: S.session.token, p_id: b.id, p_reason: reason };
      if (needOwner) { params.p_approver_code = $('#vo').value; params.p_approver_pin = $('#vp').value; if (!params.p_approver_pin) { busy(ev.target, false); return toast('ให้เจ้าของใส่ PIN', 'err'); } }
      const r = await api('void_bill', params);
      toast(`ยกเลิกบิล ${b.bill_no} แล้ว${r && r.approved_by ? ' (อนุมัติโดย ' + r.approved_by + ')' : ''}`);
      closeModal(); renderBills();
    } catch (e) {
      busy(ev.target, false);
      toast(errText(e), 'err'); const vp = $('#vp'); if (vp) vp.value = '';
    }
  };
}

// ---------------------------------------------------------------- คำขอยกเลิกบิล (เจ้าของ)
async function renderRequests() {
  if (!isOwner()) return go('buy');
  shell('คำขอยกเลิกบิล', '<div class="center"><span class="spin big"></span></div>');
  if (!S.session.token || !S.online) { $('.main').innerHTML = '<h1 class="screen-title">คำขอยกเลิกบิล</h1><div class="banner warn">ต้องออนไลน์</div>'; return; }
  let pending = [], recent = [];
  try { [pending, recent] = await Promise.all([api('list_cancel_requests', { p_token: S.session.token, p_scope: 'pending' }), api('list_cancel_requests', { p_token: S.session.token, p_scope: 'recent' })]); }
  catch (e) { toast(errText(e), 'err'); }
  if (S.screen !== 'requests') return;
  S.pendingReq = pending.length; updateTitle();
  const M = metals();
  const itemsLine = (it) => (it || []).map(i => `${esc(M[i.metal] ? M[i.metal].label : i.metal)} ${esc(i.pct)}% ${gram(i.weight)}ก.`).join(' · ');
  const st = { approved: '<span class="pill ok">อนุมัติ</span>', rejected: '<span class="pill bad">ไม่อนุมัติ</span>', withdrawn: '<span class="pill">ถอนคำขอ</span>', pending: '<span class="pill warn">รออนุมัติ</span>' };
  const canNotify = 'Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied';
  $('.main').innerHTML = `<h1 class="screen-title">คำขอยกเลิกบิล</h1>
    ${canNotify ? '<div class="banner info">ให้เครื่องนี้เด้งแจ้งเตือนเมื่อมีคำขอใหม่ (ระหว่างเปิดระบบไว้) <button class="btn sm" id="askNotify">เปิดแจ้งเตือน</button></div>' : ''}
    <div class="card"><div class="card-h"><h2>รออนุมัติ (${pending.length})</h2><button class="btn sm ghost" id="reqRefresh">รีเฟรช</button></div>
    <div class="list">${pending.map((r, i) => `<div class="req">
      <div class="req-h"><b>${esc(r.bill_no)}</b><b class="big">${money(r.total)} บาท</b></div>
      <div class="sm">${esc(r.customer_name || '')} · บิลเวลา ${thDateTime(r.bill_created_at)}</div>
      <div class="sm muted">${itemsLine(r.items)}</div>
      <div class="req-reason">ขอโดย <b>${esc(r.requested_code)}${r.requested_name ? '-' + esc(r.requested_name) : ''}</b> · ${thTime(r.created_at)}<br>เหตุผล: ${esc(r.reason)}</div>
      <div class="row end"><button class="btn ghost" data-rej="${i}">ไม่อนุมัติ</button><button class="btn danger" data-app="${i}">อนุมัติยกเลิก</button></div>
    </div>`).join('') || '<p class="muted center-t">ไม่มีคำขอรออนุมัติ</p>'}</div></div>
    <div class="card"><h2>ล่าสุด 7 วัน</h2><div class="list">${recent.filter(r => r.status !== 'pending').map(r => `<div class="list-row"><div><b>${esc(r.bill_no)}</b> <span class="muted sm">${money(r.total)} บาท · ขอโดย ${esc(r.requested_code)}</span><br><span class="sm muted">${esc(r.reason)}${r.decide_note ? ' → ' + esc(r.decide_note) : ''}</span></div><div class="right">${st[r.status] || ''}<br><span class="muted sm">${r.decided_at ? thDateTime(r.decided_at) : ''} ${esc(r.decided_code || '')}</span></div></div>`).join('') || '<p class="muted">—</p>'}</div></div>`;
  $('#reqRefresh').onclick = () => renderRequests();
  const an = $('#askNotify'); if (an) an.onclick = async () => { try { await Notification.requestPermission(); } catch (e) { /* ignore */ } renderRequests(); };
  $$('[data-app]').forEach(x => x.onclick = () => decideModal(pending[+x.dataset.app], true));
  $$('[data-rej]').forEach(x => x.onclick = () => decideModal(pending[+x.dataset.rej], false));
}
function decideModal(r, approve, after) {
  modal(`<h2>${approve ? 'อนุมัติยกเลิกบิล' : 'ไม่อนุมัติ'} ${esc(r.bill_no)}</h2>
    <p class="muted">${money(r.total)} บาท · ขอโดย ${esc(r.requested_code)} · เหตุผล: ${esc(r.reason)}</p>
    ${approve ? '' : '<label>เหตุผลที่ไม่อนุมัติ (พนักงานจะเห็น)<input id="dn" maxlength="200" placeholder="ไม่บังคับ"></label>'}
    <label>PIN ของคุณ (${esc(me().code)})<input id="dp" type="password" inputmode="numeric" maxlength="6" class="pin-input" autofocus autocomplete="off"></label>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">กลับ</button><button class="btn ${approve ? 'danger' : ''}" id="dOk">${approve ? 'ยืนยันอนุมัติยกเลิก' : 'ยืนยันไม่อนุมัติ'}</button></div>`, { sticky: true });
  $('#dp').onkeydown = (e) => { if (e.key === 'Enter') $('#dOk').click(); };
  $('#dOk').onclick = async (ev) => {
    busy(ev.target, true);
    try {
      await api('decide_cancel', { p_token: S.session.token, p_req: r.id, p_approve: approve, p_pin: $('#dp').value, p_note: ($('#dn') && $('#dn').value.trim()) || null });
      toast(approve ? `ยกเลิกบิล ${r.bill_no} แล้ว` : `ไม่อนุมัติคำขอ ${r.bill_no}`); closeModal(); refreshNotif(); if (after) after(); else renderRequests();
    } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); $('#dp').value = ''; }
  };
}

// ---------------------------------------------------------------- ตรวจคำขอใหม่เป็นระยะ
let lastPendingSeen = null;
function updateTitle() { document.title = (isOwner() && S.pendingReq ? `(${S.pendingReq}) ` : '') + 'DD หลอมทอง'; }
async function pollPending() {
  if (!S.session || !S.session.token || !S.online || S.screen === 'login') return;
  try {
    const r = await api('pending_counts', { p_token: S.session.token });
    if (isOwner()) {
      const n = r.cancel_requests || 0, before = S.pendingReq || 0;
      S.pendingReq = n; updateTitle();
      if (n > before && lastPendingSeen !== null) {
        toast(`มีคำขอยกเลิกบิลใหม่ (${n} รายการรออนุมัติ)`, 'warn');
        try { if ('Notification' in window && Notification.permission === 'granted') { const nt = new Notification('DD หลอมทอง: มีคำขอยกเลิกบิล', { body: `รออนุมัติ ${n} รายการ`, icon: 'dd-icon-v2-192.png', tag: 'dd-cancel' }); nt.onclick = () => { window.focus(); go('requests'); }; } } catch (e) { /* ignore */ }
      }
      lastPendingSeen = n;
      if (n !== before && ['bills', 'more'].includes(S.screen) && !$('#modal')) { const sc = window.scrollY; go(S.screen); window.scrollTo(0, sc); }
      else if (n !== before) { $$('.tab[data-go=more]').forEach(t => { const old = t.querySelector('.badge'); if (old) old.remove(); if (n) t.insertAdjacentHTML('beforeend', `<i class="badge">${n}</i>`); }); }
    } else if (!S.notifOk) {
      const seen = load('dd_seen_decisions', []);
      const fresh = (r.my_decided || []).filter(d => !seen.includes(d.id));
      fresh.forEach(d => toast(d.status === 'approved' ? `เจ้าของ (${d.decided_code}) อนุมัติยกเลิกบิล ${d.bill_no} แล้ว` : `เจ้าของไม่อนุมัติยกเลิกบิล ${d.bill_no}${d.decide_note ? ': ' + d.decide_note : ''}`, d.status === 'approved' ? 'ok' : 'warn'));
      if (fresh.length) { store('dd_seen_decisions', seen.concat(fresh.map(d => d.id)).slice(-50)); if (S.screen === 'bills') renderBills(); }
    }
  } catch (e) { if (e.message === 'SESSION_INVALID') sessionExpired(); }
  refreshNotif();
}
setInterval(pollPending, 30000);

// ---------------------------------------------------------------- กระดิ่งแจ้งเตือน + ผลคำขอที่ต้องกดรับทราบ
async function refreshNotif() {
  if (!S.session || !S.session.token || !S.online || S.screen === 'login' || DEMO) return;
  try {
    const r = await api('my_notifications', { p_token: S.session.token });
    S.notif = r; S.notifOk = true; setBellBadge();
    if (isOwner()) { S.pendingReq = r.unread || 0; updateTitle(); if (!S.pendingReq) $$('.main > .banner.warn').forEach(x => { if (x.querySelector('[data-go=requests]')) x.remove(); }); }
    if ($('#bellList')) drawBellList();
    showAckModal();
  } catch (e) { if (/my_notifications|schema cache|function/i.test(e.message || '')) S.notifOk = false; }
}
function setBellBadge() {
  const b = $('#bellBtn'); if (!b) return;
  const old = b.querySelector('.badge'); if (old) old.remove();
  const n = (S.notif && S.notif.unread) || 0;
  if (n) b.insertAdjacentHTML('beforeend', `<i class="badge">${n}</i>`);
  b.classList.toggle('ring', !!n);
}
const needAck = () => isOwner() ? [] : ((S.notif && S.notif.items) || []).filter(x => ['approved', 'rejected'].includes(x.status) && !x.ack_at);
async function ackIds(ids) {
  await api('ack_notifications', { p_token: S.session.token, p_ids: ids });
  const set = ids ? new Set(ids) : null, t = new Date().toISOString();
  (S.notif.items || []).forEach(x => { if (['approved', 'rejected'].includes(x.status) && !x.ack_at && (!set || set.has(x.id))) { x.ack_at = t; x.ack_code = me().code; } });
  S.notif.unread = needAck().length; setBellBadge();
}
// เด้งค้างทีละรายการ ปิดไม่ได้จนกว่าจะกด "รับทราบ" · รอให้หน้าต่างอื่น (เช่น ใส่ PIN) ปิดก่อน
function showAckModal() {
  if ($('#ackModal') || $('#modal') || !S.session || S.screen === 'login') return;
  const list = needAck(); if (!list.length) return;
  const x = list[list.length - 1], ok = x.status === 'approved';
  const w = document.createElement('div'); w.className = 'modal-wrap ack-wrap'; w.id = 'ackModal';
  w.innerHTML = `<div class="modal ack" role="alertdialog" aria-modal="true">
    <div class="ack-h ${ok ? 'ok' : 'no'}">${ok ? '✓ เจ้าของอนุมัติให้ยกเลิกบิลแล้ว' : '✕ เจ้าของไม่อนุมัติให้ยกเลิกบิล'}</div>
    <div class="ack-b"><table>
      <tr><td>บิล</td><td><b>${esc(x.bill_no)}</b> · ${money(x.total)} บาท</td></tr>
      ${x.customer_name ? `<tr><td>ลูกค้า</td><td>${esc(x.customer_name)}</td></tr>` : ''}
      <tr><td>คุณขอเมื่อ</td><td>${thTime(x.created_at)} · เหตุผล: ${esc(x.reason)}</td></tr>
      <tr><td>ตัดสินโดย</td><td>${esc(x.decided_code || '')}${x.decided_name ? ' · ' + esc(x.decided_name) : ''} · ${thDateTime(x.decided_at)}</td></tr></table>
      ${x.decide_note ? `<div class="ack-note"><b>หมายเหตุจากเจ้าของ:</b> ${esc(x.decide_note)}</div>` : ''}
      ${ok ? '<p class="muted sm" style="margin-top:8px">บิลนี้ถูกยกเลิกแล้ว ของในบิลออกจากสต๊อก</p>' : '<p class="muted sm" style="margin-top:8px">บิลนี้ยังใช้งานตามปกติ</p>'}
    </div>
    <div class="ack-f"><button class="btn gold block" id="ackOk">รับทราบ</button>
      <p class="muted sm center-t">${list.length > 1 ? `ยังมีอีก ${list.length - 1} รายการ · ` : ''}ระบบบันทึกเวลาที่คุณกดรับทราบ</p></div></div>`;
  document.body.appendChild(w);
  $('#ackOk').onclick = async (ev) => {
    busy(ev.target, true);
    try { await ackIds([x.id]); w.remove(); if (S.screen === 'bills') renderBills(); setTimeout(showAckModal, 300); if ($('#bellList')) drawBellList(); }
    catch (e) { busy(ev.target, false); toast(S.online ? errText(e) : 'ต้องออนไลน์เพื่อกดรับทราบ', 'err'); }
  };
}
setInterval(showAckModal, 4000);

function bellPanel() {
  modal(`<div class="bell-h"><h2>🔔 แจ้งเตือน</h2>${isOwner() ? '<button class="btn sm ghost" data-go2="requests">หน้าคำขอทั้งหมด</button>' : '<button class="btn sm ghost" id="ackAll">รับทราบทั้งหมด</button>'}</div>
    <div id="bellList" class="bell-list"><div class="center"><span class="spin"></span></div></div>
    <p class="muted sm center-t" style="margin-top:10px">แสดงย้อนหลัง 30 วัน</p>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button></div>`, { wide: true });
  const g = $('[data-go2]'); if (g) g.onclick = () => { closeModal(); go('requests'); };
  const aa = $('#ackAll'); if (aa) aa.onclick = async (ev) => {
    if (!needAck().length) return toast('ไม่มีรายการที่ต้องรับทราบ');
    busy(ev.target, true); try { await ackIds(null); toast('รับทราบทั้งหมดแล้ว'); drawBellList(); } catch (e) { toast(errText(e), 'err'); } busy(ev.target, false);
  };
  if (!S.online || !S.session.token) { $('#bellList').innerHTML = '<div class="banner warn">ต้องออนไลน์เพื่อดูแจ้งเตือน</div>'; return; }
  if (S.notif) drawBellList();
  refreshNotif();
}
function drawBellList() {
  const el = $('#bellList'); if (!el) return;
  if (S.notifOk === false) { el.innerHTML = '<div class="banner warn">ระบบแจ้งเตือนยังไม่พร้อม — รัน schema.sql ตัวใหม่ใน Supabase</div>'; return; }
  const items = (S.notif && S.notif.items) || [], own = isOwner();
  if (!items.length) { el.innerHTML = '<p class="muted center-t">ยังไม่มีแจ้งเตือน</p>'; return; }
  const when = (d) => bkkDate(d) === bkkDate() ? thTime(d) : thDateTime(d);
  el.innerHTML = items.map((x, i) => {
    const st = x.status, unread = own ? st === 'pending' : (['approved', 'rejected'].includes(st) && !x.ack_at);
    const ic = { approved: ['ok', '✓'], rejected: ['no', '✕'], pending: ['wait', '⏳'], withdrawn: ['info', 'i'] }[st];
    const who = `${esc(x.requested_code)}${x.requested_name ? '-' + esc(x.requested_name) : ''}`;
    let title, sub, extra = '';
    if (st === 'pending') {
      title = own ? `${who} ขอยกเลิกบิล ${esc(x.bill_no)}` : `รออนุมัติ ยกเลิกบิล ${esc(x.bill_no)}`;
      sub = `${money(x.total)} บาท · "${esc(x.reason)}" · ${when(x.created_at)}`;
      extra = own ? `<div class="row" style="margin-top:8px;gap:8px"><button class="btn sm danger" data-bapp="${i}">✓ อนุมัติยกเลิก</button><button class="btn sm ghost" data-brej="${i}">✕ ไม่อนุมัติ</button></div>`
                  : '<span class="tagx wait">รอเจ้าของตัดสิน</span>';
    } else if (st === 'withdrawn') {
      title = `${own ? who + ' ' : 'คุณ'}ถอนคำขอ บิล ${esc(x.bill_no)}`; sub = when(x.decided_at || x.created_at);
    } else {
      title = `${st === 'approved' ? 'อนุมัติ' : 'ไม่อนุมัติ'} ยกเลิกบิล ${esc(x.bill_no)}`;
      sub = `${own ? 'ขอโดย ' + who + ' · ' : ''}ตัดสินโดย ${esc(x.decided_name || x.decided_code || '')} · ${when(x.decided_at)}${x.decide_note ? ` · "${esc(x.decide_note)}"` : ''}`;
      extra = x.ack_at ? `<span class="tagx ack">✓ ${own ? esc(x.ack_code === 'auto' ? 'รับทราบแล้ว' : x.ack_code + ' รับทราบแล้ว') : 'รับทราบแล้ว'} ${x.ack_code === 'auto' ? '' : when(x.ack_at)}</span>`
                       : (own ? '<span class="tagx wait">⏳ พนักงานยังไม่กดรับทราบ</span>' : '');
    }
    return `<div class="bell-it ${unread ? 'unread' : ''}"><span class="bdot ${ic[0]}">${ic[1]}</span><div class="bt"><b>${title}</b><div class="muted sm">${sub}</div>${extra}</div>
      ${!own && unread ? `<button class="btn sm gold" data-back="${i}">รับทราบ</button>` : ''}</div>`;
  }).join('');
  $$('[data-bapp]').forEach(b => b.onclick = () => decideModal(items[+b.dataset.bapp], true, bellPanel));
  $$('[data-brej]').forEach(b => b.onclick = () => decideModal(items[+b.dataset.brej], false, bellPanel));
  $$('[data-back]').forEach(b => b.onclick = async () => { busy(b, true); try { await ackIds([items[+b.dataset.back].id]); drawBellList(); } catch (e) { toast(errText(e), 'err'); busy(b, false); } });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollPending(); });

// ---------------------------------------------------------------- เฟส 2.1: สต๊อก + หลอม
function meltCfg() { return Object.assign({ default_cost: 500, tolerance_pct: 0.5, loss_warn_pct: 2 }, (S.settings && S.settings.melt) || {}); }
const fine = (w, p) => num(w) * num(p) / 100;
let stockTab = 'melt', stockMetal = 'gold', stockSel = new Set(), stockCache = [];
async function renderStock() {
  shell('สต๊อก / หลอม', '<div class="center"><span class="spin big"></span></div>');
  if (!S.session.token || !S.online) { $('.main').innerHTML = '<h1 class="screen-title">สต๊อก / หลอม</h1><div class="banner warn">ต้องออนไลน์ (บิลที่ทำตอนออฟไลน์จะเข้าสต๊อกหลังส่งขึ้นระบบ)</div>'; return; }
  const M = metals();
  let items = [], melts = [];
  try { [items, melts] = await Promise.all([api('list_stock', { p_token: S.session.token }), api('list_melts', { p_token: S.session.token, p_scope: stockTab === 'history' ? 'all' : 'stock' })]); }
  catch (e) { toast(errText(e), 'err'); }
  if (S.screen !== 'stock') return;
  stockCache = items;
  const valid = new Set(items.map(i => i.id)); stockSel.forEach(id => { if (!valid.has(id)) stockSel.delete(id); });
  const meltItems = items.filter(i => i.destination !== 'whole'), wholeItems = items.filter(i => i.destination === 'whole');
  const sum = (arr) => ({ n: arr.length, w: arr.reduce((t, i) => t + num(i.weight), 0), f: arr.reduce((t, i) => t + fine(i.weight, i.pct), 0), c: arr.reduce((t, i) => t + num(i.amount), 0) });
  const metalTotals = metalEntries(M, true).map(([k, m]) => ({ k, label: m.label, s: sum(meltItems.filter(i => i.metal === k)) })).filter(x => x.s.n);
  const readyByMetal = metalEntries(M, true).map(([k, m]) => ({ label: m.label, n: melts.filter(x => x.metal === k && x.status === 'ready').length, w: melts.filter(x => x.metal === k && x.status === 'ready').reduce((t, x) => t + num(x.out_fine), 0) })).filter(x => x.n);
  const tabs = [['melt', `รอหลอม (${meltItems.length})`], ['ingots', `ก้อนหลอมแล้ว (${stockTab === 'history' ? '…' : melts.length})`], ['whole', `ขายทั้งชิ้น (${wholeItems.length})`], ['history', 'ประวัติหลอม']];
  let body = `<div class="seg">${tabs.map(t => `<button data-stab="${t[0]}" class="${stockTab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
  if (stockTab === 'melt') {
    const list = meltItems.filter(i => i.metal === stockMetal);
    const sel = sum(list.filter(i => stockSel.has(i.id)));
    body += `<div class="kpis">${metalTotals.map(x => `<div class="kpi"><span>${esc(x.label)} รอหลอม</span><b>${gram(x.s.w)} ก.</b><small>เนื้อ ${gram(x.s.f)} ก. · ทุน ${money(x.s.c)}</small></div>`).join('') || '<div class="kpi"><span>รอหลอม</span><b>0 ก.</b><small>&nbsp;</small></div>'}</div>
      <div class="card"><div class="seg metal">${metalEntries(M, true).filter(([k, m]) => !m.off || meltItems.some(i => i.metal === k)).map(([k, m]) => `<button data-smetal="${k}" class="${stockMetal === k ? 'on' : ''}">${esc(m.label)}</button>`).join('')}</div>
      <div class="row"><button class="btn ghost sm" id="selAll">เลือกทั้งหมด</button><button class="btn ghost sm" id="selNone">ล้างที่เลือก</button><span class="muted sm grow" style="text-align:right">${list.length} รายการ</span></div>
      <div class="list">${list.map(i => `<label class="stock-row ${stockSel.has(i.id) ? 'on' : ''}"><input type="checkbox" data-sid="${i.id}" ${stockSel.has(i.id) ? 'checked' : ''}>
        <div class="grow"><b>${esc(i.pct)}%</b> · ${esc(i.item_kind || '')} <span class="muted sm">· ${esc(i.bill_no)} · ${thDateTime(i.created_at)}</span><br><span class="sm muted">${esc(i.customer_name || '')}</span></div>
        <div class="right"><b>${gram(i.weight)} ก.</b><br><span class="muted sm">${money(i.amount)}</span></div></label>`).join('') || '<p class="muted center-t">ไม่มีของรอหลอม</p>'}</div></div>
      <div class="melt-bar ${sel.n ? 'show' : ''}"><div><b>เลือก ${sel.n} รายการ · ${gram(sel.w)} ก.</b><br><span class="sm">% เฉลี่ย ${sel.w ? (sel.f / sel.w * 100).toFixed(2) : '-'} · เนื้อที่คาด ${gram(sel.f)} ก. · ทุน ${money(sel.c)}</span></div><button class="btn gold" id="doMelt" ${sel.n ? '' : 'disabled'}>หลอมเป็นก้อน</button></div>`;
  } else if (stockTab === 'ingots' || stockTab === 'history') {
    const list = stockTab === 'history' ? melts : melts.filter(m => m.status === 'ready');
    body += stockTab === 'ingots' ? `<div class="kpis">${readyByMetal.map(x => `<div class="kpi"><span>${esc(x.label)} ก้อนพร้อมขาย</span><b>${x.n} ก้อน</b><small>เนื้อรวม ${gram(x.w)} ก.</small></div>`).join('') || '<div class="kpi"><span>ก้อนพร้อมขาย</span><b>0</b><small>&nbsp;</small></div>'}</div>` : '';
    if (stockTab === 'ingots') { ingotCache = list; const ids = new Set(list.map(m => m.id)); ingotSel.forEach(id => { if (!ids.has(id)) ingotSel.delete(id); }); }
    body += stockTab === 'ingots' && list.length ? '<p class="muted sm">ติ๊กเลือกก้อน แล้วกด "รวมเป็นก้อนเดียว" หรือ "ส่งโรงสกัด" · ขายให้ร้านรับซื้อได้ที่หน้า ขาย</p>' : '';
    body += `<div class="card list">${list.map(m => stockTab === 'ingots' ? ingotPickRow(m) : meltRow(m)).join('') || '<p class="muted center-t">ยังไม่มีก้อน</p>'}</div>`;
    if (stockTab === 'ingots') body += ingotBarHtml();
  } else {
    body += `<div class="card"><p class="muted sm">ของที่ติดป้าย "ขายทั้งชิ้น" ตอนรับซื้อ — ขายได้ในเฟส 2.3</p><div class="list">${wholeItems.map(i => `<div class="list-row"><div><b>${esc(M[i.metal] ? M[i.metal].label : i.metal)} ${esc(i.pct)}%</b> · ${esc(i.item_kind || '')}<br><span class="muted sm">${esc(i.bill_no)} · ${thDateTime(i.created_at)}</span></div><div class="right"><b>${gram(i.weight)} ก.</b><br><span class="muted sm">ทุน ${money(i.amount)}</span></div></div>`).join('') || '<p class="muted center-t">ไม่มี</p>'}</div></div>`;
  }
  $('.main').innerHTML = `<h1 class="screen-title">สต๊อก / หลอม</h1>` + body;
  $$('[data-stab]').forEach(b => b.onclick = () => { stockTab = b.dataset.stab; renderStock(); });
  $$('[data-smetal]').forEach(b => b.onclick = () => { stockMetal = b.dataset.smetal; stockSel.clear(); renderStock(); });
  $$('[data-sid]').forEach(c => c.onchange = () => { const id = +c.dataset.sid; c.checked ? stockSel.add(id) : stockSel.delete(id); renderStockBar(); c.closest('.stock-row').classList.toggle('on', c.checked); });
  const sa = $('#selAll'); if (sa) sa.onclick = () => { meltItems.filter(i => i.metal === stockMetal).forEach(i => stockSel.add(i.id)); renderStock(); };
  const sn = $('#selNone'); if (sn) sn.onclick = () => { stockSel.clear(); renderStock(); };
  const dm = $('#doMelt'); if (dm) dm.onclick = meltModal;
  $$('[data-melt]').forEach(r => r.onclick = () => meltDetail(r.dataset.melt));
  if (stockTab === 'ingots') bindIngotPick();
}
function renderStockBar() {
  const list = stockCache.filter(i => stockSel.has(i.id));
  const w = list.reduce((t, i) => t + num(i.weight), 0), f = list.reduce((t, i) => t + fine(i.weight, i.pct), 0), c = list.reduce((t, i) => t + num(i.amount), 0);
  const bar = $('.melt-bar'); if (!bar) return;
  bar.classList.toggle('show', list.length > 0);
  bar.querySelector('div').innerHTML = `<b>เลือก ${list.length} รายการ · ${gram(w)} ก.</b><br><span class="sm">% เฉลี่ย ${w ? (f / w * 100).toFixed(2) : '-'} · เนื้อที่คาด ${gram(f)} ก. · ทุน ${money(c)}</span>`;
  $('#doMelt').disabled = !list.length;
}
function meltRow(m) {
  const M = metals();
  const st = { ready: m.within_tolerance ? '<span class="pill ok">พร้อมขาย</span>' : '<span class="pill bad">เกินเกณฑ์ ตรวจสอบ</span>', sold: '<span class="pill">ขายแล้ว</span>', refining: '<span class="pill">อยู่ที่โรงสกัด</span>', cancelled: '<span class="pill bad">ยกเลิก</span>', merged: '<span class="pill">รวมเข้าก้อนใหม่แล้ว</span>' };
  return `<button class="list-row ${m.status === 'cancelled' ? 'void' : ''}" data-melt="${m.id}"><div><b>${esc(m.lot_no)}</b> <span class="muted sm">${esc(M[m.metal] ? M[m.metal].label : m.metal)} · ${thDateTime(m.created_at)} · ${esc(m.staff_code || '')}</span><br>
    <span class="sm">${gram(m.out_weight)} ก. @ ${esc(m.measured_pct)}% = เนื้อ <b>${gram(m.out_fine)} ก.</b> · ต่างจากคาด ${num(m.fine_diff) >= 0 ? '+' : ''}${gram(m.fine_diff)} ก. (${num(m.fine_diff_pct) >= 0 ? '+' : ''}${num(m.fine_diff_pct).toFixed(2)}%)</span></div>
    <div class="right">${st[m.status] || ''}<br><span class="muted sm">ทุน ${money(num(m.items_cost) + num(m.melt_cost))}</span></div></button>`;
}
function meltCalc(list, outW, pct, cost) {
  const inW = list.reduce((t, i) => t + num(i.weight), 0), inF = list.reduce((t, i) => t + fine(i.weight, i.pct), 0), itemsCost = list.reduce((t, i) => t + num(i.amount), 0);
  const outF = fine(outW, pct), loss = inW - num(outW), diff = outF - inF, diffPct = inF ? diff / inF * 100 : 0;
  const total = itemsCost + num(cost);
  return { inW, inF, inPct: inW ? inF / inW * 100 : 0, itemsCost, outF, loss, lossPct: inW ? loss / inW * 100 : 0, diff, diffPct, total, perFine: outF ? total / outF : 0 };
}
function meltModal() {
  const list = stockCache.filter(i => stockSel.has(i.id)); if (!list.length) return;
  const cfg = meltCfg(), M = metals(), metal = list[0].metal;
  const base = meltCalc(list, 0, 0, 0);
  modal(`<h2>หลอม ${esc(M[metal] ? M[metal].label : metal)} ${list.length} รายการ</h2>
    <div class="melt-sum"><div><span>น้ำหนักก่อนหลอม</span><b>${gram(base.inW)} ก.</b></div><div><span>% เฉลี่ย</span><b>${base.inPct.toFixed(2)}%</b></div><div><span>เนื้อที่คาด</span><b>${gram(base.inF)} ก.</b></div><div><span>ทุนของ</span><b>${money(base.itemsCost)}</b></div></div>
    <div class="grid2">
      <label>น้ำหนักก้อนหลังหลอม (ก.) *<input id="mw" inputmode="decimal" autofocus placeholder="0.00"></label>
      <label>% ที่วัดได้ *<input id="mp" inputmode="decimal" placeholder="เช่น 95.20"></label>
    </div>
    <label>ค่าหลอม (บาท)<input id="mc" inputmode="decimal" value="${esc(cfg.default_cost)}"></label>
    <label>หมายเหตุ<input id="mn" placeholder="ไม่บังคับ เช่น ร้านที่ส่งหลอม"></label>
    <div id="mcalc" class="melt-calc"></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="mOk">บันทึกการหลอม</button></div>`, { sticky: true });
  const draw = () => {
    const w = num($('#mw').value), p = num($('#mp').value), c = num($('#mc').value);
    if (!w || !p) { $('#mcalc').innerHTML = '<p class="muted sm">ใส่น้ำหนักหลังหลอมและ % ที่วัดได้ ระบบจะเทียบกับที่คาดไว้ให้</p>'; return; }
    const r = meltCalc(list, w, p, c), ok = Math.abs(r.diffPct) <= num(cfg.tolerance_pct), lossWarn = r.lossPct > num(cfg.loss_warn_pct);
    $('#mcalc').innerHTML = `
      <div class="mc-row"><span>น้ำหนักหาย</span><b class="${lossWarn ? 'bad' : ''}">${gram(r.loss)} ก. (${r.lossPct.toFixed(2)}%)${lossWarn ? ' ⚠' : ''}</b></div>
      <div class="mc-row"><span>เนื้อทองจริง</span><b>${gram(r.outF)} ก.</b></div>
      <div class="mc-row"><span>ต่างจากที่คาด</span><b class="${ok ? 'okc' : 'bad'}">${r.diff >= 0 ? '+' : ''}${gram(r.diff)} ก. (${r.diffPct >= 0 ? '+' : ''}${r.diffPct.toFixed(2)}%)</b></div>
      <div class="mc-verdict ${ok ? 'ok' : 'bad'}">${ok ? `✅ อยู่ในเกณฑ์ (±${cfg.tolerance_pct}%) — พร้อมขาย` : `⚠️ เกินเกณฑ์ ±${cfg.tolerance_pct}% — ควรวัด % ซ้ำก่อนขาย`}</div>
      <div class="mc-row"><span>ทุนรวม (ของ + ค่าหลอม)</span><b>${money(r.total)}</b></div>
      <div class="mc-row"><span>ทุนต่อกรัมเนื้อทอง</span><b>${money(r.perFine, 2)} บาท</b></div>
      ${r.loss < 0 ? '<p class="bad sm">น้ำหนักหลังหลอมมากกว่าก่อนหลอม — ตรวจตัวเลข</p>' : ''}`;
  };
  ['#mw', '#mp', '#mc'].forEach(id => { $(id).oninput = draw; }); draw();
  $('#mOk').onclick = async (ev) => {
    const w = num($('#mw').value), p = num($('#mp').value);
    if (!w) return toast(ERR.BAD_WEIGHT, 'err'); if (!p || p > 100) return toast(ERR.BAD_PCT, 'err');
    busy(ev.target, true);
    try {
      const m = await api('create_melt', { p_token: S.session.token, p_item_ids: list.map(i => i.id), p_out_weight: w, p_measured_pct: p, p_melt_cost: num($('#mc').value), p_note: $('#mn').value.trim() || null });
      toast(`บันทึกก้อน ${m.lot_no} แล้ว`); stockSel.clear(); closeModal(); stockTab = 'ingots'; renderStock();
    } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); }
  };
}
async function meltDetail(id) {
  let m;
  try { m = await api('get_melt', { p_token: S.session.token, p_id: id }); } catch (e) { return toast(errText(e), 'err'); }
  if (!m) return;
  const M = metals(), total = num(m.items_cost) + num(m.melt_cost);
  modal(`<h2>ก้อน ${esc(m.lot_no)}</h2>
    <p class="muted">${esc(M[m.metal] ? M[m.metal].label : m.metal)} · หลอมเมื่อ ${thDateTime(m.created_at)} โดย ${esc(m.staff_code || '')}${m.note ? ' · ' + esc(m.note) : ''}</p>
    ${m.status === 'cancelled' ? `<div class="banner warn">ยกเลิกแล้ว: ${esc(m.cancel_reason || '')}</div>` : ''}
    <div class="melt-sum"><div><span>ก่อนหลอม</span><b>${gram(m.input_weight)} ก.</b><small>${esc(m.input_pct)}% · เนื้อ ${gram(m.input_fine)}</small></div>
      <div><span>หลังหลอม</span><b>${gram(m.out_weight)} ก.</b><small>${esc(m.measured_pct)}% · เนื้อ ${gram(m.out_fine)}</small></div>
      <div><span>ต่างจากคาด</span><b class="${m.within_tolerance ? 'okc' : 'bad'}">${num(m.fine_diff) >= 0 ? '+' : ''}${gram(m.fine_diff)} ก.</b><small>${num(m.fine_diff_pct).toFixed(2)}% · ${m.within_tolerance ? 'ในเกณฑ์' : 'เกินเกณฑ์'}</small></div>
      <div><span>ทุนรวม</span><b>${money(total)}</b><small>${money(num(m.out_fine) ? total / num(m.out_fine) : 0, 2)} บ./ก.เนื้อ</small></div></div>
    ${m.children && m.children.length ? `<h3>รวมมาจาก ${m.children.length} ก้อน</h3><div class="list">${m.children.map(c => `<div class="list-row"><div><b>${esc(c.lot_no)}</b> <span class="muted sm">${thDateTime(c.created_at)} · ${c.item_count} รายการ</span></div><div class="right"><b>${gram(c.out_weight)} ก.</b><br><span class="muted sm">${esc(c.measured_pct)}% · เนื้อ ${gram(c.out_fine)}</span></div></div>`).join('')}</div>` : ''}
    ${m.source === 'refinery_return' ? '' : `<h3>มาจาก ${m.items.length} รายการ${m.children && m.children.length ? ' (จากทุกก้อน)' : ''}</h3>`}
    <div class="list">${m.items.map(i => `<div class="list-row"><div><b>${esc(i.bill_no)}</b> <span class="muted sm">${thDateTime(i.bill_created_at)}</span><br><span class="sm">${esc(i.pct)}% · ${esc(i.item_kind || '')} · ${esc(i.customer_name || '')}</span></div><div class="right"><b>${gram(i.weight)} ก.</b><br><span class="muted sm">${money(i.amount)}</span></div></div>`).join('')}</div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button>${isOwner() && m.status === 'ready' ? '<button class="btn danger" id="cMelt">ยกเลิกการหลอม</button>' : ''}</div>`, { wide: true });
  const cm = $('#cMelt'); if (cm) cm.onclick = async () => {
    const reason = prompt('เหตุผลที่ยกเลิกการหลอม ' + m.lot_no + ' (ของจะกลับเข้าสต๊อกรอหลอม)'); if (!reason) return;
    try { await api('cancel_melt', { p_token: S.session.token, p_id: m.id, p_reason: reason }); toast('ยกเลิกการหลอมแล้ว ของกลับเข้าสต๊อก'); closeModal(); renderStock(); } catch (e) { toast(errText(e), 'err'); }
  };
}

// ---------------------------------------------------------------- เฟส 2.3: ขาย
function saleCfg() { return Object.assign({ staff_can_sell: false }, (S.settings && S.settings.sale) || {}); }
const canSell = () => isOwner() || saleCfg().staff_can_sell;
let sellTab = 'new', sellData = null;
function newSaleDraft() { return { buyer_type: 'shop', buyer_name: '', buyer_phone: '', sel: {}, transport_cost: '', other_cost: '', paid: false, pay_method: 'transfer', due_date: '', note: '', files: [] }; }
async function renderSell() {
  shell('ขาย', '<div class="center"><span class="spin big"></span></div>');
  if (!canSell()) { $('.main').innerHTML = '<h1 class="screen-title">ขาย</h1><div class="banner warn">เจ้าของยังไม่เปิดสิทธิ์ให้พนักงานบันทึกการขาย</div>'; return; }
  if (!S.session.token || !S.online) { $('.main').innerHTML = '<h1 class="screen-title">ขาย</h1><div class="banner warn">ต้องออนไลน์</div>'; return; }
  let pending = [];
  try {
    const calls = [api('list_sales', { p_token: S.session.token, p_scope: 'pending' })];
    if (sellTab === 'new') calls.push(api('list_sellable', { p_token: S.session.token }));
    if (sellTab === 'history') calls.push(api('list_sales', { p_token: S.session.token, p_scope: 'all' }));
    const r = await Promise.all(calls); pending = r[0];
    if (sellTab === 'new') sellData = r[1]; if (sellTab === 'history') S._salesAll = r[1];
  } catch (e) { toast(errText(e), 'err'); }
  if (S.screen !== 'sell') return;
  const overdue = pending.filter(x => x.due_date && x.due_date < bkkDate()).length;
  const tabs = [['new', 'ขายใหม่'], ['refinery', 'โรงสกัด'], ['pending', `รอรับเงิน (${pending.length})${overdue ? ' ⚠' : ''}`], ['history', 'ประวัติขาย']];
  let body = `<div class="seg">${tabs.map(t => `<button data-sell="${t[0]}" class="${sellTab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
  if (sellTab === 'new') body += `<div id="sellForm">${sellFormHtml()}</div>`;
  else if (sellTab === 'refinery') body += await refineryTabHtml();
  else {
    const list = sellTab === 'pending' ? pending : (S._salesAll || []);
    const pendTotal = pending.reduce((t, x) => t + num(x.total_amount), 0);
    if (sellTab === 'pending') body += `<div class="kpis"><div class="kpi"><span>ยอดรอรับเงิน</span><b>${money(pendTotal)}</b><small>${pending.length} รายการ</small></div>${overdue ? `<div class="kpi"><span>เลยกำหนด</span><b class="bad">${overdue}</b><small>รายการ</small></div>` : ''}</div>`;
    body += `<div class="card list">${list.map(saleRow).join('') || '<p class="muted center-t">ไม่มีรายการ</p>'}</div>`;
  }
  $('.main').innerHTML = `<h1 class="screen-title">ขาย</h1>` + body;
  $$('[data-sell]').forEach(b => b.onclick = () => { sellTab = b.dataset.sell; renderSell(); });
  $$('[data-sale]').forEach(r => r.onclick = () => saleDetail(r.dataset.sale));
  if (sellTab === 'new') bindSellForm();
  if (sellTab === 'refinery') bindRefineryTab();
}
function saleRow(x) {
  const st = { pending_payment: x.due_date && x.due_date < bkkDate() ? '<span class="pill bad">เลยกำหนดรับเงิน</span>' : '<span class="pill warn">รอรับเงิน</span>', paid: '<span class="pill ok">รับเงินแล้ว</span>', cancelled: '<span class="pill bad">ยกเลิก</span>' };
  const profit = num(x.total_amount) - num(x.total_cost) - num(x.transport_cost) - num(x.other_cost);
  return `<button class="list-row ${x.status === 'cancelled' ? 'void' : ''}" data-sale="${x.id}"><div><b>${esc(x.sale_no)}</b> <span class="muted sm">${thDateTime(x.created_at)} · ${esc(x.staff_code || '')}</span><br>
    <span class="sm">${x.buyer_type === 'refinery' ? '🏭' : '🏪'} ${esc(x.buyer_name)} · ${x.line_count || ''} รายการ${x.doc_count ? ` · 📎${x.doc_count}` : ''}${x.status === 'pending_payment' && x.due_date ? ` · กำหนด ${esc(dueTh(x.due_date))}` : ''}</span></div>
    <div class="right"><b>${money(x.total_amount)}</b><br>${st[x.status] || ''}<br><span class="sm ${profit >= 0 ? 'okc' : 'bad'}">กำไร ${money(profit)}</span></div></button>`;
}
function sellFormHtml() {
  const d = S.saleDraft = S.saleDraft || newSaleDraft(), M = metals(), data = sellData || { melts: [], items: [], buyers: [] };
  const valid = new Set([...data.melts.map(m => 'melt:' + m.id), ...data.items.map(i => 'item:' + i.id)]);
  Object.keys(d.sel).forEach(k => { if (!valid.has(k)) delete d.sel[k]; });
  const row = (key, title, sub, w, pct, cost) => { const s = d.sel[key]; return `<div class="sell-item ${s ? 'on' : ''}">
      <label class="stock-row"><input type="checkbox" data-pick="${key}" ${s ? 'checked' : ''}><div class="grow"><b>${title}</b><br><span class="muted sm">${sub}</span></div><div class="right"><b>${gram(w)} ก.</b><br><span class="muted sm">${esc(pct)}% · ทุน ${money(cost)}</span></div></label>
      ${s ? `<div class="sell-in grid3"><label>% ที่ผู้ซื้อวัด<input data-bpct="${key}" inputmode="decimal" value="${esc(s.buyer_pct)}" placeholder="${esc(pct)}"></label><label>ขายได้ (บาท) *<input data-amt="${key}" inputmode="decimal" value="${esc(s.amount)}" placeholder="0"></label><div class="sell-calc" data-calc="${key}"></div></div>` : ''}</div>`; };
  return `<div class="card"><h2>ผู้ซื้อ</h2>
      <div class="seg"><button data-btype="shop" class="${d.buyer_type === 'shop' ? 'on' : ''}">🏪 ร้านรับซื้อทอง</button><button data-btype="refinery" class="${d.buyer_type === 'refinery' ? 'on' : ''}">🏭 โรงหลอม/สกัด</button></div>
      <div class="grid2"><label>ชื่อผู้ซื้อ *<input id="sbName" list="buyerList" value="${esc(d.buyer_name)}" placeholder="เช่น ร้านทองเยาวราช"></label><label>เบอร์โทร<input id="sbPhone" inputmode="tel" value="${esc(d.buyer_phone)}"></label></div>
      <datalist id="buyerList">${data.buyers.map(b => `<option value="${esc(b.name)}">`).join('')}</datalist></div>
    <div class="card"><div class="card-h"><h2>เลือกของที่ขาย</h2><span class="muted sm">${data.melts.length} ก้อน · ${data.items.length} รายการรับซื้อ</span></div>
      ${data.melts.length ? '<div class="lbl">ก้อนหลอมแล้ว</div>' : ''}
      ${data.melts.map(m => row('melt:' + m.id, `${esc(m.lot_no)} · ${esc(M[m.metal] ? M[m.metal].label : m.metal)}`, `เนื้อ ${gram(m.out_fine)} ก. · ${m.within_tolerance ? 'ในเกณฑ์' : '⚠ เกินเกณฑ์'}`, m.out_weight, m.measured_pct, num(m.items_cost) + num(m.melt_cost))).join('')}
      ${[['whole', 'ขายทั้งชิ้น'], ['lump', 'ก้อนย่อย (หลอมตอนรับซื้อ) — ยังไม่ได้รวมก้อน'], ['melt', 'รับซื้อมา ยังไม่หลอม']].map(([dst, title]) => {
        const arr = data.items.filter(i => (i.destination || 'melt') === dst); if (!arr.length) return '';
        return `<div class="lbl">${title} (${arr.length})</div>` + arr.map(i => row('item:' + i.id, `${esc(M[i.metal] ? M[i.metal].label : i.metal)} ${esc(i.pct)}% · ${esc(i.item_kind || '')}`, `${esc(i.bill_no)} · ${thDateTime(i.created_at)}${i.customer_name ? ' · ' + esc(i.customer_name) : ''}${i.pre_weight ? ` · ก่อนหลอม ${gram(i.pre_weight)} ก.` : ''}`, i.weight, i.pct, i.amount)).join('');
      }).join('')}
      ${!data.melts.length && !data.items.length ? '<p class="muted center-t">ยังไม่มีของในสต๊อก</p>' : ''}</div>
    <div class="card"><h2>ค่าใช้จ่าย & การรับเงิน</h2>
      <div class="grid2"><label>ค่าขนส่ง (บาท)<input id="sTrans" inputmode="decimal" value="${esc(d.transport_cost)}" placeholder="0"></label><label>ค่าใช้จ่ายอื่น (บาท)<input id="sOther" inputmode="decimal" value="${esc(d.other_cost)}" placeholder="0"></label></div>
      <div class="seg"><button data-paid="1" class="${d.paid ? 'on' : ''}">ได้รับเงินแล้ว</button><button data-paid="0" class="${!d.paid ? 'on' : ''}">รอรับเงิน</button></div>
      <div class="grid2"><label>ช่องทาง<select id="sMethod"><option value="transfer" ${d.pay_method === 'transfer' ? 'selected' : ''}>โอน</option><option value="cash" ${d.pay_method === 'cash' ? 'selected' : ''}>เงินสด</option><option value="cheque" ${d.pay_method === 'cheque' ? 'selected' : ''}>เช็ค</option></select></label>
        ${d.paid ? '' : `<label>กำหนดรับเงิน<input id="sDue" type="date" value="${esc(d.due_date)}" min="${bkkDate()}"></label>`}</div>
      <label>หมายเหตุ<input id="sNote" value="${esc(d.note)}" placeholder="ไม่บังคับ"></label>
      <label>แนบเอกสาร/ใบรับซื้อจากผู้ซื้อ (รูป)<input id="sFiles" type="file" accept="image/*" multiple></label>
      <div id="sFileList" class="muted sm">${d.files.length ? d.files.map(f => '📎 ' + esc(f.name)).join(' · ') : ''}</div></div>
    <div class="sell-total" id="sTotal"></div>
    <button class="btn gold block xl" id="sSave">บันทึกการขาย</button>`;
}
function sellSummary() {
  const d = S.saleDraft, data = sellData || { melts: [], items: [] };
  let amt = 0, cost = 0, n = 0;
  Object.entries(d.sel).forEach(([k, s]) => {
    const [kind, id] = k.split(':');
    const src = kind === 'melt' ? data.melts.find(m => m.id === id) : data.items.find(i => String(i.id) === id); if (!src) return;
    const w = kind === 'melt' ? num(src.out_weight) : num(src.weight), pct = kind === 'melt' ? num(src.measured_pct) : num(src.pct);
    const c = kind === 'melt' ? num(src.items_cost) + num(src.melt_cost) : num(src.amount), bp = num(s.buyer_pct) || pct, a = num(s.amount), f = w * bp / 100;
    n++; amt += a; cost += c;
    const el = $(`[data-calc="${k}"]`);
    if (el) el.innerHTML = a ? `<span>ต่อกรัมเนื้อ ${money(f ? a / f : 0, 2)}</span><b class="${a - c >= 0 ? 'okc' : 'bad'}">กำไร ${money(a - c)}</b>${bp < pct ? `<span class="bad">% ต่ำกว่าเรา ${(pct - bp).toFixed(2)}</span>` : ''}` : `<span class="muted">ทุน ${money(c)}</span>`;
  });
  const exp = num(d.transport_cost) + num(d.other_cost), profit = amt - cost - exp;
  $('#sTotal').innerHTML = `<div><span>ขาย ${n} รายการ</span><b>${money(amt)}</b></div><div><span>ทุนของ</span><b>${money(cost)}</b></div><div><span>ค่าใช้จ่าย</span><b>${money(exp)}</b></div><div><span>กำไรสุทธิ</span><b class="${profit >= 0 ? 'okc' : 'bad'}">${money(profit)}</b></div>`;
  $('#sSave').disabled = !n;
}
function bindSellForm() {
  const d = S.saleDraft;
  $$('[data-btype]').forEach(b => b.onclick = () => { d.buyer_type = b.dataset.btype; renderSellForm(); });
  $$('[data-paid]').forEach(b => b.onclick = () => { d.paid = b.dataset.paid === '1'; renderSellForm(); });
  $('#sbName').oninput = (e) => { d.buyer_name = e.target.value; const b = (sellData.buyers || []).find(x => x.name === e.target.value); if (b && b.phone && !d.buyer_phone) { d.buyer_phone = b.phone; $('#sbPhone').value = b.phone; } };
  $('#sbPhone').oninput = (e) => { d.buyer_phone = e.target.value; };
  $$('[data-pick]').forEach(c => c.onchange = () => { if (c.checked) d.sel[c.dataset.pick] = { buyer_pct: '', amount: '' }; else delete d.sel[c.dataset.pick]; renderSellForm(); });
  $$('[data-bpct]').forEach(i => i.oninput = () => { d.sel[i.dataset.bpct].buyer_pct = i.value; sellSummary(); });
  $$('[data-amt]').forEach(i => i.oninput = () => { d.sel[i.dataset.amt].amount = i.value; sellSummary(); });
  $('#sTrans').oninput = (e) => { d.transport_cost = e.target.value; sellSummary(); };
  $('#sOther').oninput = (e) => { d.other_cost = e.target.value; sellSummary(); };
  $('#sMethod').onchange = (e) => { d.pay_method = e.target.value; };
  const due = $('#sDue'); if (due) due.onchange = (e) => { d.due_date = e.target.value; };
  $('#sNote').oninput = (e) => { d.note = e.target.value; };
  $('#sFiles').onchange = async (e) => {
    for (const f of Array.from(e.target.files)) { try { d.files.push({ name: f.name.replace(/\.[^.]+$/, ''), data: await compressImage(f, 1400, 0.7) }); } catch (err) { toast('อ่านรูปไม่ได้: ' + f.name, 'err'); } }
    $('#sFileList').innerHTML = d.files.map(f => '📎 ' + esc(f.name)).join(' · ');
  };
  $('#sSave').onclick = saveSale;
  sellSummary();
}
function renderSellForm() { const sc = window.scrollY; $('#sellForm').innerHTML = sellFormHtml(); bindSellForm(); window.scrollTo(0, sc); }
async function saveSale(ev) {
  const d = S.saleDraft;
  if (!d.buyer_name.trim()) return toast('ใส่ชื่อผู้ซื้อ', 'err');
  const lines = Object.entries(d.sel).map(([k, s]) => { const [kind, ref] = k.split(':'); return { kind, ref, buyer_pct: s.buyer_pct === '' ? null : num(s.buyer_pct), amount: num(s.amount) }; });
  if (!lines.length) return toast('เลือกของที่ขาย', 'err');
  if (lines.some(l => !l.amount)) return toast('ใส่ยอดขายให้ครบทุกรายการ', 'err');
  if (!d.paid && !d.due_date && !confirm('ยังไม่ได้ใส่กำหนดรับเงิน บันทึกต่อไหม?')) return;
  const total = lines.reduce((t, l) => t + l.amount, 0);
  if (!confirm(`บันทึกการขายให้ ${d.buyer_name} ยอด ${money(total)} บาท ${d.paid ? '(ได้รับเงินแล้ว)' : '(รอรับเงิน)'}?`)) return;
  busy(ev.target, true);
  try {
    const sale = await api('create_sale', { p_token: S.session.token, p_sale: { buyer_type: d.buyer_type, buyer_name: d.buyer_name.trim(), buyer_phone: d.buyer_phone.trim(), lines, transport_cost: num(d.transport_cost), other_cost: num(d.other_cost), paid: d.paid, pay_method: d.pay_method, due_date: d.paid ? null : (d.due_date || null), note: d.note.trim() } });
    let docFail = 0;
    for (const f of d.files) { try { await api('add_sale_doc', { p_token: S.session.token, p_sale: sale.id, p_name: f.name, p_data: f.data }); } catch (e) { docFail++; } }
    toast(`บันทึกการขาย ${sale.sale_no} แล้ว${docFail ? ` (แนบเอกสารไม่สำเร็จ ${docFail} ไฟล์)` : ''}`, docFail ? 'warn' : 'ok');
    S.saleDraft = null; sellTab = d.paid ? 'history' : 'pending'; renderSell();
  } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); }
}
function compressImage(file, max, q) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const r = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); let out = c.toDataURL('image/jpeg', q); if (out.length > 650000) out = c.toDataURL('image/jpeg', 0.5); URL.revokeObjectURL(img.src); res(out); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
}
async function saleDetail(id) {
  let x; try { x = await api('get_sale', { p_token: S.session.token, p_id: id }); } catch (e) { return toast(errText(e), 'err'); }
  if (!x) return;
  const M = metals(), exp = num(x.transport_cost) + num(x.other_cost), profit = num(x.total_amount) - num(x.total_cost) - exp, showP = x.total_cost != null;
  modal(`<h2>${esc(x.sale_no)} ${x.buyer_type === 'refinery' ? '🏭' : '🏪'} ${esc(x.buyer_name)}</h2>
    <p class="muted">${thDateTime(x.created_at)} · บันทึกโดย ${esc(x.staff_code || '')}${x.buyer_phone ? ' · โทร ' + esc(x.buyer_phone) : ''}</p>
    ${x.status === 'cancelled' ? `<div class="banner warn">ยกเลิกแล้ว: ${esc(x.cancel_reason || '')}</div>` : x.status === 'paid' ? `<div class="banner info">รับเงินแล้ว ${x.paid_at ? thDateTime(x.paid_at) : ''} · ${esc({ transfer: 'โอน', cash: 'เงินสด', cheque: 'เช็ค' }[x.pay_method] || x.pay_method || '')}</div>` : `<div class="banner warn">รอรับเงิน${x.due_date ? ' · กำหนด ' + esc(dueTh(x.due_date)) : ''}</div>`}
    <table class="tbl sale-tbl"><thead><tr><th>รายการ</th><th>น้ำหนัก</th><th>% เรา/ผู้ซื้อ</th><th>ขายได้</th>${showP ? '<th>กำไร</th>' : ''}</tr></thead><tbody>
      ${x.lines.map(l => `<tr><td>${esc(l.label)}<br><span class="muted sm">${esc(M[l.metal] ? M[l.metal].label : l.metal)}</span></td><td>${gram(l.weight)}</td><td>${esc(l.our_pct)} / <b class="${num(l.buyer_pct) < num(l.our_pct) ? 'bad' : ''}">${esc(l.buyer_pct)}</b></td><td>${money(l.amount)}</td>${showP ? `<td class="${num(l.amount) - num(l.cost) >= 0 ? 'okc' : 'bad'}">${money(num(l.amount) - num(l.cost))}</td>` : ''}</tr>`).join('')}
    </tbody></table>
    <div class="sell-total"><div><span>ยอดขาย</span><b>${money(x.total_amount)}</b></div>${showP ? `<div><span>ทุนของ</span><b>${money(x.total_cost)}</b></div>` : ''}<div><span>ค่าใช้จ่าย</span><b>${money(exp)}</b></div>${showP ? `<div><span>กำไรสุทธิ</span><b class="${profit >= 0 ? 'okc' : 'bad'}">${money(profit)}</b></div>` : ''}</div>
    ${x.fine_our ? `<p class="muted sm">เนื้อทองตามเรา ${gram(x.fine_our)} ก. · ตามผู้ซื้อ ${gram(x.fine_buyer)} ก. (ต่าง ${gram(num(x.fine_buyer) - num(x.fine_our))} ก.)</p>` : ''}
    ${x.note ? `<p class="sm">หมายเหตุ: ${esc(x.note)}</p>` : ''}
    <h3>เอกสาร (${x.docs.length})</h3><div class="docs">${x.docs.map(dc => `<button class="btn ghost sm" data-doc="${dc.id}">📎 ${esc(dc.name || 'เอกสาร')}</button>`).join('')}
      ${x.status !== 'cancelled' ? '<label class="btn ghost sm">+ แนบเพิ่ม<input type="file" id="addDoc" accept="image/*" multiple hidden></label>' : ''}</div>
    <div class="row end wrap"><button class="btn ghost" onclick="closeModal()">ปิด</button>
      ${isOwner() && x.status !== 'cancelled' ? '<button class="btn ghost" id="cSale">ยกเลิกการขาย</button>' : ''}
      ${x.status === 'pending_payment' && canSell() ? '<button class="btn gold" id="pSale">ได้รับเงินแล้ว</button>' : ''}</div>`, { wide: true });
  $$('[data-doc]').forEach(b => b.onclick = async () => { try { const dc = await api('get_sale_doc', { p_token: S.session.token, p_doc: b.dataset.doc }); const w = window.open(); if (w) { w.document.title = dc.name || 'เอกสาร'; w.document.body.style.margin = 0; w.document.body.innerHTML = `<img src="${dc.data}" style="max-width:100%">`; } } catch (e) { toast(errText(e), 'err'); } });
  const ad = $('#addDoc'); if (ad) ad.onchange = async (e) => { for (const f of Array.from(e.target.files)) { try { await api('add_sale_doc', { p_token: S.session.token, p_sale: x.id, p_name: f.name.replace(/\.[^.]+$/, ''), p_data: await compressImage(f, 1400, 0.7) }); } catch (err) { toast(errText(err), 'err'); } } toast('แนบเอกสารแล้ว'); saleDetail(x.id); };
  const ps = $('#pSale'); if (ps) ps.onclick = async () => {
    const expAmt = num(x.total_amount) - (x.buyer_type === 'refinery' ? num(x.other_cost) : 0); const amt = prompt(`ยอดที่ได้รับจริง (บาท) — ปกติ ${expAmt}`, expAmt); if (amt === null) return;
    try { await api('mark_sale_paid', { p_token: S.session.token, p_id: x.id, p_method: x.pay_method || 'transfer', p_amount: num(amt) || null }); toast('บันทึกรับเงินแล้ว'); closeModal(); renderSell(); } catch (e) { toast(errText(e), 'err'); }
  };
  const cs = $('#cSale'); if (cs) cs.onclick = async () => {
    const reason = prompt('เหตุผลที่ยกเลิกการขาย ' + x.sale_no + ' (ของจะกลับเข้าสต๊อก)'); if (!reason) return;
    try { await api('cancel_sale', { p_token: S.session.token, p_id: x.id, p_reason: reason }); toast('ยกเลิกการขายแล้ว ของกลับเข้าสต๊อก'); closeModal(); renderSell(); } catch (e) { toast(errText(e), 'err'); }
  };
}

// ---------------------------------------------------------------- รวมก้อน / ส่งโรงสกัด
let ingotSel = new Set(), ingotCache = [];
function ingotPickRow(m) {
  return `<div class="ingot-pick ${ingotSel.has(m.id) ? 'on' : ''}"><input type="checkbox" data-ising="${m.id}" ${ingotSel.has(m.id) ? 'checked' : ''} aria-label="เลือก ${esc(m.lot_no)}">${meltRow(m)}</div>`;
}
function ingotBarHtml() {
  const list = ingotCache.filter(m => ingotSel.has(m.id));
  const w = list.reduce((t, m) => t + num(m.out_weight), 0), f = list.reduce((t, m) => t + num(m.out_fine), 0);
  const metalsSel = new Set(list.map(m => m.metal));
  return `<div class="melt-bar ${list.length ? 'show' : ''}" id="ingotBar"><div><b>เลือก ${list.length} ก้อน · ${gram(w)} ก.</b><br><span class="sm">เนื้อรวม ${gram(f)} ก.${metalsSel.size > 1 ? ' · ⚠ ต่างโลหะ' : ''}</span></div>
    <div class="row" style="margin:0"><button class="btn ghost sm" id="doMerge" ${list.length >= 2 && metalsSel.size === 1 ? '' : 'disabled'} style="background:#fff">รวมเป็นก้อนเดียว</button>${canSell() ? `<button class="btn gold sm" id="doSend" ${list.length ? '' : 'disabled'}>ส่งโรงสกัด</button>` : ''}</div></div>`;
}
function bindIngotPick() {
  $$('[data-ising]').forEach(c => c.onchange = () => { c.checked ? ingotSel.add(c.dataset.ising) : ingotSel.delete(c.dataset.ising); c.closest('.ingot-pick').classList.toggle('on', c.checked); $('#ingotBar').outerHTML = ingotBarHtml(); bindIngotBar(); });
  bindIngotBar();
}
function bindIngotBar() {
  const mg = $('#doMerge'); if (mg) mg.onclick = mergeModal;
  const sd = $('#doSend'); if (sd) sd.onclick = sendModal;
}
function mergeModal() {
  const list = ingotCache.filter(m => ingotSel.has(m.id)); const cfg = meltCfg();
  const inW = list.reduce((t, m) => t + num(m.out_weight), 0), inF = list.reduce((t, m) => t + num(m.out_fine), 0), cost = list.reduce((t, m) => t + num(m.items_cost) + num(m.melt_cost), 0);
  modal(`<h2>รวม ${list.length} ก้อนเป็นก้อนเดียว</h2>
    <p class="muted sm">${list.map(m => esc(m.lot_no)).join(', ')}</p>
    <div class="melt-sum"><div><span>น้ำหนักรวม</span><b>${gram(inW)} ก.</b></div><div><span>% เฉลี่ย</span><b>${inW ? (inF / inW * 100).toFixed(2) : '-'}%</b></div><div><span>เนื้อรวม</span><b>${gram(inF)} ก.</b></div><div><span>ทุนรวม</span><b>${money(cost)}</b></div></div>
    <div class="grid2"><label>น้ำหนักก้อนใหม่ (ก.) *<input id="gw" inputmode="decimal" autofocus></label><label>% ที่วัดได้ *<input id="gp" inputmode="decimal"></label></div>
    <label>ค่าหลอม (บาท)<input id="gc" inputmode="decimal" value="${esc(cfg.default_cost)}"></label>
    <label>หมายเหตุ<input id="gn" placeholder="ไม่บังคับ"></label>
    <div id="gcalc" class="melt-calc"></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="gOk">บันทึกก้อนใหม่</button></div>`, { sticky: true });
  const draw = () => { const w = num($('#gw').value), p = num($('#gp').value); if (!w || !p) { $('#gcalc').innerHTML = '<p class="muted sm">ใส่น้ำหนักและ % ของก้อนใหม่</p>'; return; }
    const of = w * p / 100, diff = of - inF, dp = inF ? diff / inF * 100 : 0, ok = Math.abs(dp) <= num(cfg.tolerance_pct);
    $('#gcalc').innerHTML = `<div class="mc-row"><span>น้ำหนักหาย</span><b>${gram(inW - w)} ก. (${inW ? ((inW - w) / inW * 100).toFixed(2) : 0}%)</b></div><div class="mc-row"><span>เนื้อทองก้อนใหม่</span><b>${gram(of)} ก.</b></div><div class="mc-row"><span>ต่างจากเนื้อรวมเดิม</span><b class="${ok ? 'okc' : 'bad'}">${diff >= 0 ? '+' : ''}${gram(diff)} ก. (${dp.toFixed(2)}%)</b></div><div class="mc-verdict ${ok ? 'ok' : 'bad'}">${ok ? '✅ อยู่ในเกณฑ์' : '⚠️ เกินเกณฑ์ — ควรวัดซ้ำ'}</div>`; };
  ['#gw', '#gp'].forEach(id => { $(id).oninput = draw; }); draw();
  $('#gOk').onclick = async (ev) => { busy(ev.target, true);
    try { const m = await api('merge_melts', { p_token: S.session.token, p_melt_ids: list.map(x => x.id), p_out_weight: num($('#gw').value), p_measured_pct: num($('#gp').value), p_melt_cost: num($('#gc').value), p_note: $('#gn').value.trim() || null });
      toast(`รวมเป็นก้อน ${m.lot_no} แล้ว`); ingotSel.clear(); closeModal(); renderStock(); }
    catch (e) { busy(ev.target, false); toast(errText(e), 'err'); } };
}
async function sendModal() {
  const list = ingotCache.filter(m => ingotSel.has(m.id));
  const w = list.reduce((t, m) => t + num(m.out_weight), 0);
  let known = [];
  try { const r = await api('list_refinery', { p_token: S.session.token, p_scope: 'all' }); const seen = new Set(); known = r.filter(x => !seen.has(x.refinery_name) && seen.add(x.refinery_name)); } catch (e) { /* ignore */ }
  modal(`<h2>ส่งโรงสกัด ${list.length} ก้อน</h2>
    <p class="muted sm">${list.map(m => `${esc(m.lot_no)} (${gram(m.out_weight)} ก. @ ${esc(m.measured_pct)}%)`).join(', ')}</p>
    <div class="grid2"><label>ชื่อโรงสกัด *<input id="rfName" list="rfList" autofocus></label><label>เบอร์โทร<input id="rfPhone" inputmode="tel"></label></div>
    <datalist id="rfList">${known.map(k => `<option value="${esc(k.refinery_name)}">`).join('')}</datalist>
    <div class="grid2"><label>น้ำหนักที่ส่ง (ก.)<input id="rfW" inputmode="decimal" value="${w}"></label><label>ค่าขนส่ง (บาท)<input id="rfT" inputmode="decimal" placeholder="0"></label></div>
    <label>หมายเหตุ<input id="rfN" placeholder="ไม่บังคับ"></label>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="rfOk">บันทึกการส่ง</button></div>`, { sticky: true });
  $('#rfName').oninput = (e) => { const k = known.find(x => x.refinery_name === e.target.value); if (k && k.refinery_phone && !$('#rfPhone').value) $('#rfPhone').value = k.refinery_phone; };
  $('#rfOk').onclick = async (ev) => { if (!$('#rfName').value.trim()) return toast('ใส่ชื่อโรงสกัด', 'err'); busy(ev.target, true);
    try { const r = await api('send_refinery', { p_token: S.session.token, p_melt_ids: list.map(x => x.id), p_refinery: $('#rfName').value.trim(), p_phone: $('#rfPhone').value.trim(), p_sent_weight: num($('#rfW').value), p_transport: num($('#rfT').value), p_note: $('#rfN').value.trim() || null });
      toast(`ส่งโรงสกัดแล้ว ล็อต ${r.lot_no}`); ingotSel.clear(); closeModal(); sellTab = 'refinery'; go('sell'); }
    catch (e) { busy(ev.target, false); toast(errText(e), 'err'); } };
}

// ---------------------------------------------------------------- แท็บโรงสกัด (ในหน้าขาย)
let refineryCache = [];
async function refineryTabHtml() {
  try { refineryCache = await api('list_refinery', { p_token: S.session.token, p_scope: S._refAll ? 'all' : 'open' }); } catch (e) { toast(errText(e), 'err'); refineryCache = []; }
  const st = { sent: '<span class="pill warn">รอผลวิเคราะห์</span>', reported: '<span class="pill">ได้ผลแล้ว · รอสรุปขาย</span>', settled: '<span class="pill ok">สรุปขายแล้ว</span>', cancelled: '<span class="pill bad">ยกเลิก</span>' };
  return `<div class="row"><p class="muted sm grow">ส่งก้อนไปโรงสกัดได้จากหน้า สต๊อก/หลอม → ก้อนหลอมแล้ว → ติ๊กเลือก → ส่งโรงสกัด</p><button class="btn ghost sm" id="refAll">${S._refAll ? 'ดูเฉพาะที่ยังไม่ปิด' : 'ดูทั้งหมด'}</button></div>
    <div class="card list">${refineryCache.map((r, i) => `<button class="list-row ${r.status === 'cancelled' ? 'void' : ''}" data-lot="${i}"><div><b>${esc(r.lot_no)}</b> <span class="muted sm">${thDateTime(r.created_at)} · ${esc(r.staff_code || '')}</span><br>
      <span class="sm">🏭 ${esc(r.refinery_name)} · ${(r.melts || []).map(m => esc(m.lot_no)).join(', ')} · ส่ง ${gram(r.sent_weight)} ก.${r.doc_count ? ' · 📎' + r.doc_count : ''}</span>
      ${r.report ? `<br><span class="sm">ผล: ทอง <b>${esc(r.report.gold_pct)}%</b> (${gram(r.report.gold_g)} ก.) · เงิน <b>${esc(r.report.silver_pct)}%</b> (${gram(r.report.silver_g)} ก.)${(r.report.others || []).length ? ' · ' + r.report.others.map(o => `${esc(o.name)} ${esc(o.pct)}%`).join(', ') : ''}</span>` : ''}</div>
      <div class="right">${st[r.status] || ''}<br><span class="muted sm">ทุน ${money(r.cost)}</span>${r.sale_no ? `<br><span class="muted sm">${esc(r.sale_no)}</span>` : ''}</div></button>`).join('') || '<p class="muted center-t">ไม่มีล็อตที่ส่งโรงสกัดค้างอยู่</p>'}</div>`;
}
function bindRefineryTab() {
  const ra = $('#refAll'); if (ra) ra.onclick = () => { S._refAll = !S._refAll; renderSell(); };
  $$('[data-lot]').forEach(b => b.onclick = () => lotDetail(refineryCache[+b.dataset.lot]));
}
async function lotDetail(r) {
  let docs = []; try { docs = await api('list_lot_docs', { p_token: S.session.token, p_lot: r.id }); } catch (e) { /* ignore */ }
  const rp = r.report, ourPct = num(r.our_weight) ? num(r.our_fine) / num(r.our_weight) * 100 : 0;
  modal(`<h2>ล็อต ${esc(r.lot_no)} · 🏭 ${esc(r.refinery_name)}</h2>
    <p class="muted">ส่งเมื่อ ${thDateTime(r.created_at)} โดย ${esc(r.staff_code || '')}${r.refinery_phone ? ' · โทร ' + esc(r.refinery_phone) : ''}${r.note ? ' · ' + esc(r.note) : ''}</p>
    <div class="melt-sum"><div><span>ก้อนที่ส่ง</span><b>${(r.melts || []).length} ก้อน</b><small>${(r.melts || []).map(m => esc(m.lot_no)).join(', ')}</small></div>
      <div><span>น้ำหนักส่ง</span><b>${gram(r.sent_weight)} ก.</b><small>เราวัด ${ourPct.toFixed(2)}% · เนื้อ ${gram(r.our_fine)} ก.</small></div>
      <div><span>ทุน</span><b>${money(r.cost)}</b><small>ขนส่ง ${money(r.transport_cost)}</small></div>
      <div><span>สถานะ</span><b>${{ sent: 'รอผล', reported: 'ได้ผลแล้ว', settled: 'ปิดแล้ว', cancelled: 'ยกเลิก' }[r.status]}</b><small>&nbsp;</small></div></div>
    ${rp ? `<h3>ผลวิเคราะห์จากโรงสกัด</h3><table class="tbl sale-tbl"><thead><tr><th>ธาตุ</th><th>%</th><th>น้ำหนัก (ก.)</th></tr></thead><tbody>
      <tr><td>ทอง</td><td><b>${esc(rp.gold_pct)}</b> <span class="muted sm">(เรา ${ourPct.toFixed(2)})</span></td><td>${gram(rp.gold_g)}</td></tr>
      <tr><td>เงิน</td><td>${esc(rp.silver_pct)}</td><td>${gram(rp.silver_g)}</td></tr>
      ${(rp.others || []).map(o => `<tr><td>${esc(o.name)}</td><td>${esc(o.pct)}</td><td>${gram(num(rp.weight) * num(o.pct) / 100)}</td></tr>`).join('')}
      </tbody></table><p class="muted sm">น้ำหนักที่โรงสกัดชั่ง ${gram(rp.weight)} ก.${rp.report_date ? ' · รายงานวันที่ ' + esc(dueTh(rp.report_date)) : ''}</p>` : ''}
    <h3>เอกสาร (${docs.length})</h3><div class="docs">${docs.map(d => `<button class="btn ghost sm" data-ldoc="${d.id}">📎 ${esc(d.name || 'เอกสาร')}</button>`).join('')}
      ${r.status !== 'cancelled' ? '<label class="btn ghost sm">+ แนบรูปรายงาน<input type="file" id="lotDoc" accept="image/*" multiple hidden></label>' : ''}</div>
    <div class="row end wrap"><button class="btn ghost" onclick="closeModal()">ปิด</button>
      ${isOwner() && ['sent', 'reported'].includes(r.status) ? '<button class="btn ghost" id="lCancel">ยกเลิกการส่ง</button>' : ''}
      ${['sent', 'reported'].includes(r.status) && canSell() ? `<button class="btn ${rp ? 'ghost' : 'gold'}" id="lReport">${rp ? 'แก้ผลวิเคราะห์' : 'บันทึกผลวิเคราะห์'}</button>` : ''}
      ${r.status === 'reported' && canSell() ? '<button class="btn gold" id="lSettle">สรุปขาย</button>' : ''}</div>`, { wide: true });
  $$('[data-ldoc]').forEach(b => b.onclick = async () => { try { const dc = await api('get_lot_doc', { p_token: S.session.token, p_doc: b.dataset.ldoc }); const w = window.open(); if (w) { w.document.title = dc.name || 'เอกสาร'; w.document.body.style.margin = 0; w.document.body.innerHTML = `<img src="${dc.data}" style="max-width:100%">`; } } catch (e) { toast(errText(e), 'err'); } });
  const ld = $('#lotDoc'); if (ld) ld.onchange = async (e) => { for (const f of Array.from(e.target.files)) { try { await api('add_lot_doc', { p_token: S.session.token, p_lot: r.id, p_name: f.name.replace(/\.[^.]+$/, ''), p_data: await compressImage(f, 1600, 0.75) }); } catch (err) { toast(errText(err), 'err'); } } toast('แนบเอกสารแล้ว'); lotDetail(r); };
  const lc = $('#lCancel'); if (lc) lc.onclick = async () => { const reason = prompt('เหตุผลที่ยกเลิกการส่ง ' + r.lot_no + ' (ก้อนจะกลับเข้าสต๊อก)'); if (!reason) return;
    try { await api('cancel_refinery', { p_token: S.session.token, p_lot: r.id, p_reason: reason }); toast('ยกเลิกการส่งแล้ว ก้อนกลับเข้าสต๊อก'); closeModal(); renderSell(); } catch (e) { toast(errText(e), 'err'); } };
  const lr = $('#lReport'); if (lr) lr.onclick = () => reportModal(r);
  const ls = $('#lSettle'); if (ls) ls.onclick = () => settleModal(r);
}
function reportModal(r) {
  const rp = r.report || {}; const others = (rp.others || []).slice(); if (!others.length) others.push({ name: '', pct: '' });
  const drawOthers = () => others.map((o, i) => `<div class="grid2 other-row"><label>ธาตุอื่น<input data-on="${i}" value="${esc(o.name)}" placeholder="เช่น ทองแดง"></label><label>%<input data-op="${i}" inputmode="decimal" value="${esc(o.pct)}"></label></div>`).join('');
  modal(`<h2>ผลวิเคราะห์ ล็อต ${esc(r.lot_no)}</h2>
    <label>น้ำหนักที่โรงสกัดชั่ง (ก.)<input id="rpW" inputmode="decimal" value="${esc(rp.weight || r.sent_weight)}"></label>
    <div class="grid2"><label>ทอง (%) *<input id="rpG" inputmode="decimal" value="${esc(rp.gold_pct || '')}" autofocus></label><label>เงิน (%)<input id="rpS" inputmode="decimal" value="${esc(rp.silver_pct || '')}"></label></div>
    <div id="others">${drawOthers()}</div><button class="btn ghost sm" id="addOther">+ เพิ่มธาตุอื่น</button>
    <label>วันที่ในรายงาน<input id="rpD" type="date" value="${esc(rp.report_date || bkkDate())}"></label>
    <div id="rpCalc" class="melt-calc"></div>
    <p class="muted sm">แนบรูปรายงานได้ที่หน้ารายละเอียดล็อต</p>
    <div class="row end"><button class="btn ghost" id="rpBack">กลับ</button><button class="btn gold" id="rpOk">บันทึกผล</button></div>`, { sticky: true });
  const collect = () => { $$('[data-on]').forEach(i => { others[+i.dataset.on].name = i.value; }); $$('[data-op]').forEach(i => { others[+i.dataset.op].pct = i.value; }); };
  const calc = () => { const w = num($('#rpW').value), g = num($('#rpG').value), sv = num($('#rpS').value); collect(); const ot = others.reduce((t, o) => t + num(o.pct), 0);
    const ourPct = num(r.our_weight) ? num(r.our_fine) / num(r.our_weight) * 100 : 0;
    $('#rpCalc').innerHTML = g ? `<div class="mc-row"><span>เนื้อทอง</span><b>${gram(w * g / 100)} ก.</b></div><div class="mc-row"><span>เทียบที่เราวัด (${ourPct.toFixed(2)}%)</span><b class="${g >= ourPct ? 'okc' : 'bad'}">${(g - ourPct >= 0 ? '+' : '') + (g - ourPct).toFixed(2)}% · ${gram(w * g / 100 - num(r.our_fine))} ก.</b></div><div class="mc-row"><span>เนื้อเงิน</span><b>${gram(w * sv / 100)} ก.</b></div><div class="mc-row"><span>รวม %</span><b class="${g + sv + ot > 100.001 ? 'bad' : ''}">${(g + sv + ot).toFixed(2)}%</b></div>` : ''; };
  const bindO = () => { $$('[data-on],[data-op]').forEach(i => { i.oninput = calc; }); };
  $('#addOther').onclick = () => { collect(); others.push({ name: '', pct: '' }); $('#others').innerHTML = drawOthers(); bindO(); };
  ['#rpW', '#rpG', '#rpS'].forEach(id => { $(id).oninput = calc; }); bindO(); calc();
  $('#rpBack').onclick = () => lotDetail(r);
  $('#rpOk').onclick = async (ev) => { collect(); busy(ev.target, true);
    try { await api('save_refinery_report', { p_token: S.session.token, p_lot: r.id, p_report: { weight: num($('#rpW').value), gold_pct: num($('#rpG').value), silver_pct: num($('#rpS').value), others: others.filter(o => o.name.trim() && num(o.pct)).map(o => ({ name: o.name.trim(), pct: num(o.pct) })), report_date: $('#rpD').value } });
      toast('บันทึกผลวิเคราะห์แล้ว'); closeModal(); renderSell(); }
    catch (e) { busy(ev.target, false); toast(errText(e), 'err'); } };
}
function settleModal(r) {
  const rp = r.report, goldG = num(rp.gold_g), silverG = num(rp.silver_g);
  const goldPriceDefault = (() => { const P = S.settings.prices; if (autoOn(P)) return Math.round(num(P.assoc_buy_per_baht) / 15.244 / 0.965); const t = tiersFor('gold').find(x => x.pct === 96.5); return t ? Math.round(t.price / 0.965) : ''; })();
  modal(`<h2>สรุปขาย ล็อต ${esc(r.lot_no)}</h2>
    <p class="muted sm">🏭 ${esc(r.refinery_name)} · ทอง ${gram(goldG)} ก. (${esc(rp.gold_pct)}%) · เงิน ${gram(silverG)} ก. (${esc(rp.silver_pct)}%)</p>
    <div class="card"><h3>ทอง</h3><div class="grid2"><label>ราคาต่อกรัมเนื้อทอง (บาท)<input id="stGP" inputmode="decimal" value="${esc(goldPriceDefault)}"></label><label>ยอดขายทอง (บาท) *<input id="stGA" inputmode="decimal"></label></div></div>
    ${silverG > 0 ? `<div class="card"><h3>แร่เงิน ${gram(silverG)} ก.</h3>
      <div class="seg"><button data-sact="sell">ขายพร้อมทอง</button><button data-sact="return" class="on">รับแร่เงินคืน (เก็บไว้ขายทีหลัง)</button></div>
      <div id="sSell" style="display:none" class="grid2"><label>ราคาต่อกรัม (บาท)<input id="stSP" inputmode="decimal"></label><label>ยอดขายเงิน (บาท)<input id="stSA" inputmode="decimal"></label></div>
      <div id="sRet" class="grid2"><label>น้ำหนักแร่เงินที่รับคืน (ก.)<input id="stRG" inputmode="decimal" value="${silverG}"></label><label>ทุนที่แบ่งให้แร่เงิน (บาท)<input id="stRC" inputmode="decimal" value="0"></label></div>
      <p class="muted sm" id="sRetNote">แร่เงินที่รับคืนจะเข้าสต๊อกเป็นก้อน ${esc(r.lot_no)}-AG ขายได้ภายหลังที่หน้าขาย · ทุนที่แบ่งให้จะถูกหักออกจากทุนของทองในล็อตนี้</p></div>` : ''}
    <div class="card"><h3>ค่าใช้จ่ายที่โรงสกัดหัก</h3><div class="grid2"><label>ค่าสกัด (บาท)<input id="stFee" inputmode="decimal" placeholder="0"></label><label>ค่าใช้จ่ายอื่น (บาท)<input id="stOth" inputmode="decimal" placeholder="0"></label></div>
      <p class="muted sm" id="feeHint"></p></div>
    <div class="seg"><button data-spaid="1">ได้รับเงินแล้ว</button><button data-spaid="0" class="on">รอรับเงิน</button></div>
    <div class="grid2"><label>ช่องทาง<select id="stM"><option value="transfer">โอน</option><option value="cash">เงินสด</option><option value="cheque">เช็ค</option></select></label><label id="stDueL">กำหนดรับเงิน<input id="stDue" type="date" min="${bkkDate()}"></label></div>
    <div class="sell-total" id="stTot"></div>
    <div class="row end"><button class="btn ghost" id="stBack">กลับ</button><button class="btn gold" id="stOk">บันทึกสรุปขาย</button></div>`, { sticky: true, wide: true });
  let sact = 'return', paid = false, gaEdited = false, saEdited = false;
  const tot = () => {
    const gp = num($('#stGP').value); if (!gaEdited && gp) $('#stGA').value = Math.floor(goldG * gp);
    const sp = $('#stSP') ? num($('#stSP').value) : 0; if ($('#stSA') && !saEdited && sp) $('#stSA').value = Math.floor(silverG * sp);
    const ga = num($('#stGA').value), sa = sact === 'sell' && $('#stSA') ? num($('#stSA').value) : 0, scost = sact === 'return' && $('#stRC') ? Math.min(num($('#stRC').value), num(r.cost)) : 0;
    const fees = num($('#stFee').value) + num($('#stOth').value) + num(r.transport_cost), cost = num(r.cost) - scost, profit = ga + sa - cost - fees;
    $('#feeHint').textContent = num($('#stFee').value) ? `= ${money(num($('#stFee').value) / (num(rp.weight) || 1), 2)} บาท/กรัม (ตามน้ำหนัก ${gram(rp.weight)} ก.)` : '';
    $('#stTot').innerHTML = `<div><span>ขายทอง${sa ? '+เงิน' : ''}</span><b>${money(ga + sa)}</b></div><div><span>ทุน${scost ? ' (หักส่วนแร่เงิน)' : ''}</span><b>${money(cost)}</b></div><div><span>ค่าสกัด+ขนส่ง+อื่นๆ</span><b>${money(fees)}</b></div><div><span>กำไรสุทธิ</span><b class="${profit >= 0 ? 'okc' : 'bad'}">${money(profit)}</b></div>`;
  };
  $('#stGA').oninput = () => { gaEdited = true; tot(); };
  ['#stGP', '#stFee', '#stOth'].forEach(id => { $(id).oninput = tot; });
  ['#stSP', '#stRC', '#stRG'].forEach(id => { const el = $(id); if (el) el.oninput = tot; });
  const sa = $('#stSA'); if (sa) sa.oninput = () => { saEdited = true; tot(); };
  $$('[data-sact]').forEach(b => b.onclick = () => { sact = b.dataset.sact; $$('[data-sact]').forEach(x => x.classList.toggle('on', x === b)); $('#sSell').style.display = sact === 'sell' ? '' : 'none'; $('#sRet').style.display = sact === 'return' ? '' : 'none'; $('#sRetNote').style.display = sact === 'return' ? '' : 'none'; tot(); });
  $$('[data-spaid]').forEach(b => b.onclick = () => { paid = b.dataset.spaid === '1'; $$('[data-spaid]').forEach(x => x.classList.toggle('on', x === b)); $('#stDueL').style.display = paid ? 'none' : ''; });
  tot();
  $('#stBack').onclick = () => lotDetail(r);
  $('#stOk').onclick = async (ev) => {
    if (!num($('#stGA').value)) return toast('ใส่ยอดขายทอง', 'err');
    if (sact === 'sell' && silverG > 0 && !num($('#stSA').value) && !confirm('ยังไม่ได้ใส่ยอดขายแร่เงิน บันทึกต่อไหม?')) return;
    busy(ev.target, true);
    try {
      const res = await api('settle_refinery', { p_token: S.session.token, p_lot: r.id, p_s: { gold_price_g: num($('#stGP').value) || null, gold_amount: num($('#stGA').value), silver_action: silverG > 0 ? sact : 'none',
        silver_price_g: $('#stSP') ? num($('#stSP').value) || null : null, silver_amount: $('#stSA') ? num($('#stSA').value) : 0, silver_return_g: $('#stRG') ? num($('#stRG').value) : null, silver_cost: $('#stRC') ? num($('#stRC').value) : 0,
        refine_fee: num($('#stFee').value), other_cost: num($('#stOth').value), paid, pay_method: $('#stM').value, due_date: paid ? null : ($('#stDue').value || null) } });
      toast(`สรุปขายแล้ว ${res.sale_no}${res.returned_lot ? ' · แร่เงินเข้าสต๊อก ' + res.returned_lot : ''}`); closeModal(); sellTab = paid ? 'history' : 'pending'; renderSell();
    } catch (e) { busy(ev.target, false); toast(errText(e), 'err'); }
  };
}

// ---------------------------------------------------------------- หน้าสรุปวันนี้ (เงินเข้า/ออก/รอรับเงิน + หมายเหตุ)
let sumFilter = 'all', waitFilter = 'all', sumCache = null;
const saleExpected = (x) => num(x.total_amount) - (x.buyer_type === 'refinery' ? num(x.other_cost) : 0);
const saleReceived = (x) => x.received_amount != null ? num(x.received_amount) : saleExpected(x);
const PAY_TH = { cash: 'เงินสด', transfer: 'โอน', cheque: 'เช็ค' };
const dayDiff = (d) => Math.round((new Date(bkkDate() + 'T00:00:00') - new Date(d + 'T00:00:00')) / 864e5);
const shortTh = (d) => new Date(d + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
async function renderBills() {
  if (DEMO || !S.online || !S.session.token) return renderBillsLegacy();
  if (S.sumMode === 'month') return renderMonth();
  shell('สรุปวันนี้', '<div class="center"><span class="spin big"></span></div>');
  let d, bills;
  try { [d, bills] = await Promise.all([api('day_summary', { p_token: S.session.token, p_date: S.billsDate }), api('list_bills', { p_token: S.session.token, p_from: S.billsDate, p_to: S.billsDate })]); }
  catch (e) { if (e.message === 'SESSION_INVALID') sessionExpired(); return renderBillsLegacy(); }
  if (S.screen !== 'bills') return;
  const local = (await idb.all('bills').catch(() => [])).filter(b => !b.synced && bkkDate(b.created_at) === S.billsDate);
  sumCache = { d, bills };
  const M = metals(), V = d.view || { sales: true, profit: true, pending: true };
  // ---- เงินออก
  const okBills = d.bills.filter(b => b.status !== 'void' && b.kind !== 'pawn');
  const pawnEv = d.pawn || [], pawnOut = pawnEv.filter(e => e.cash_dir < 0).reduce((t, e) => t + num(e.amount), 0), pawnIn = pawnEv.filter(e => e.cash_dir > 0).reduce((t, e) => t + num(e.amount), 0);
  const buyTotal = okBills.reduce((t, b) => t + num(b.total), 0), buyCash = okBills.reduce((t, b) => t + num(b.pay_cash), 0), buyTr = okBills.reduce((t, b) => t + num(b.pay_transfer), 0);
  const buyW = okBills.reduce((t, b) => t + (b.items || []).reduce((s, i) => s + num(i.weight), 0), 0);
  const meltCost = d.melts.filter(m => m.status !== 'cancelled').reduce((t, m) => t + num(m.melt_cost), 0), meltN = d.melts.filter(m => m.status !== 'cancelled' && num(m.melt_cost)).length;
  const transLots = d.lots.filter(r => r.status !== 'cancelled' && num(r.transport_cost));
  const transCost = transLots.reduce((t, r) => t + num(r.transport_cost), 0);
  const shopExpSales = d.sales.filter(x => x.status !== 'cancelled' && x.buyer_type !== 'refinery' && (num(x.transport_cost) + num(x.other_cost)));
  const shopExp = shopExpSales.reduce((t, x) => t + num(x.transport_cost) + num(x.other_cost), 0);
  const outTotal = buyTotal + meltCost + transCost + shopExp + pawnOut;
  // ---- เงินเข้า
  const fees = d.fees || [], feeTotal = fees.reduce((t, x) => t + num(x.fee), 0);
  const inTotal = d.paid.reduce((t, x) => t + saleReceived(x), 0) + feeTotal + pawnIn, inN = d.paid.length + fees.length + pawnEv.filter(e => e.cash_dir > 0).length;
  const cashIn = d.paid.filter(x => x.pay_method === 'cash').reduce((t, x) => t + saleReceived(x), 0);
  // ---- รอรับเงิน
  const pend = d.pending.map(x => ({ ...x, exp: saleExpected(x) }));
  const pendShop = pend.filter(x => x.buyer_type !== 'refinery'), pendRef = pend.filter(x => x.buyer_type === 'refinery');
  const sumP = (a) => a.reduce((t, x) => t + x.exp, 0);
  const overdue = pend.filter(x => x.due_date && x.due_date < bkkDate()).length;
  const openNoAmt = d.open_lots.filter(r => !pend.some(p => p.lot_no === r.lot_no));
  // ---- เงินสดในลิ้นชัก
  const drawer = d.drawer ? num(d.drawer.balance) : num(d.drawer_float) + cashIn - buyCash - meltCost - transCost - shopExp;
  if (S.billsDate === bkkDate() && d.drawer) S.drawerCache = { date: S.billsDate, balance: num(d.drawer.balance), float: num(d.drawer.float), at: Date.now() };
  // ---- หมายเหตุ
  const notesBy = {}; d.notes.forEach(n => { (notesBy[n.ref_id] = notesBy[n.ref_id] || []).push(n); });
  // ---- รายการ (timeline)
  const ev = [];
  pawnEv.forEach(e => ev.push({ kind: e.cash_dir > 0 ? 'sell' : 'buy', group: e.cash_dir > 0 ? 'sell' : 'buy', at: e.at, ref: 'pawn', id: 'pw' + e.at, title: `${PAWN_EV[e.kind] || e.kind} ${e.doc_no}`, staff: e.staff_code,
    sub: `🎫 ${e.pawnshop || ''} เลขที่ ${e.ticket_no || ''} · ${e.item_desc || ''}${e.customer_name ? ' · ' + e.customer_name : ''}`, amt: e.cash_dir > 0 ? num(e.amount) : -num(e.amount), amtSub: num(e.cash) ? (num(e.cash) === num(e.amount) ? 'เงินสด' : `สด ${money(e.cash)}`) : 'โอน' }));
  d.bills.filter(b => b.kind !== 'pawn').forEach(b => ev.push({ kind: b.status === 'void' ? 'void' : 'buy', group: 'buy', at: b.created_at, ref: 'bill', id: b.id, title: `รับซื้อ ${b.bill_no}`, staff: b.staff_code + (b.approved_code ? ` · อนุมัติโดย ${b.approved_code}` : ''),
    sub: b.status === 'void' ? `เหตุผล: ${b.void_reason || '-'}` : `${b.customer_name || ''} · ${(b.items || []).map(i => `${M[i.metal] ? M[i.metal].label : i.metal} ${i.pct}% ${gram(i.weight)} ก.${i.destination ? ' · ' + (DEST_LABEL[i.destination] || '') : ''}`).join(', ')}`,
    amt: -num(b.total), amtSub: b.status === 'void' ? '' : (num(b.pay_cash) && num(b.pay_transfer) ? `สด ${money(b.pay_cash)} · โอน ${money(b.pay_transfer)}` : num(b.pay_cash) ? 'เงินสด' : 'โอน'), voided: b.status === 'void', pill: xfPill(bills.find(x => x.id === b.id)) }));
  d.melts.forEach(m => ev.push({ kind: 'melt', group: 'melt', at: m.created_at, ref: 'melt', id: m.id, title: `${m.source === 'merge' ? 'รวมก้อน' : 'หลอม'} ${m.lot_no}`, staff: m.staff_code,
    sub: `${m.source === 'merge' ? 'รวมหลายก้อน' : `${m.item_count} รายการ`} → ${gram(m.out_weight)} ก. @ ${m.measured_pct}% · ${m.within_tolerance ? 'ในเกณฑ์' : 'เกินเกณฑ์'}${m.status === 'cancelled' ? ' · ยกเลิกแล้ว' : ''}`,
    amt: num(m.melt_cost) ? -num(m.melt_cost) : null, amtSub: num(m.melt_cost) ? 'ค่าหลอม' : '', voided: m.status === 'cancelled' }));
  d.lots.forEach(r => ev.push({ kind: 'ref', group: 'ref', at: r.created_at, ref: 'refinery', id: r.id, title: `ส่งโรงสกัด ${r.lot_no}`, staff: r.staff_code,
    sub: `${r.refinery_name} · ${r.melts || ''} · ${gram(r.sent_weight)} ก.`, amt: num(r.transport_cost) ? -num(r.transport_cost) : null, amtSub: num(r.transport_cost) ? 'ค่าขนส่ง' : '', voided: r.status === 'cancelled' }));
  const paidIds = new Set();
  d.sales.forEach(x => {
    const paidNow = x.status === 'paid' && x.paid_at && (new Date(x.paid_at) - new Date(x.created_at)) < 180000;
    if (paidNow) paidIds.add(x.id);
    ev.push({ kind: x.status === 'cancelled' ? 'void' : 'sell', group: 'sell', at: x.created_at, ref: 'sale', id: x.id, title: `ขาย ${x.sale_no}`, staff: x.staff_code,
      sub: `${x.buyer_type === 'refinery' ? '🏭' : '🏪'} ${x.buyer_name} · ${x.lines_label || ''}${x.total_cost != null ? ` · กำไร ${money(num(x.total_amount) - num(x.total_cost) - num(x.transport_cost) - num(x.other_cost))}` : ''}`,
      amt: paidNow ? saleReceived(x) : null, amtTxt: paidNow ? null : (x.status === 'cancelled' ? money(x.total_amount) : `รอรับ ${money(saleExpected(x))}`), amtSub: paidNow ? (PAY_TH[x.pay_method] || '') : (x.due_date ? `กำหนด ${shortTh(x.due_date)}` : ''), voided: x.status === 'cancelled' });
  });
  d.paid.filter(x => !paidIds.has(x.id)).forEach(x => ev.push({ kind: 'pay', group: 'sell', at: x.paid_at, ref: 'sale', id: x.id, title: `รับเงิน ${x.sale_no}`, staff: '',
    sub: `${x.buyer_type === 'refinery' ? '🏭' : '🏪'} ${x.buyer_name} · ${PAY_TH[x.pay_method] || ''}${bkkDate(x.created_at) !== S.billsDate ? ` · ขายเมื่อ ${shortTh(bkkDate(x.created_at))}` : ''}`, amt: saleReceived(x), amtSub: '' }));
  ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const evShown = ev.filter(e => sumFilter === 'all' || e.group === sumFilter || (sumFilter === 'noted' && notesBy[e.id]));
  const ICON = { buy: ['buy', '⬆'], sell: ['sell', '⬇'], pay: ['pay', '💰'], ref: ['ref', '🏭'], melt: ['ref', '🔥'], void: ['void', '✕'] };
  const amtHtml = (e) => e.amt != null ? `<div class="amt ${e.voided ? 'muted' : e.amt < 0 ? 'out-t' : 'in-t'}" ${e.voided ? 'style="text-decoration:line-through"' : ''}>${e.amt < 0 ? '−' : '+'}${money(Math.abs(e.amt))}${e.amtSub ? `<br><span class="muted sm" style="font-weight:400">${esc(e.amtSub)}</span>` : ''}</div>`
    : `<div class="amt muted" ${e.voided ? 'style="text-decoration:line-through"' : ''}>${esc(e.amtTxt || '')}${e.amtSub ? `<br><span class="muted sm" style="font-weight:400">${esc(e.amtSub)}</span>` : ''}</div>`;
  const notesHtml = (id) => (notesBy[id] || []).map(n => `<div class="note"><b>📝 ${esc(n.staff_code)}-${esc(n.nickname || '')} · ${thTime(n.created_at)}</b> — ${esc(n.note)}</div>`).join('');
  const waitList = (waitFilter === 'shop' ? pendShop : waitFilter === 'ref' ? pendRef : pend);
  $('.main').innerHTML = `${isOwner() && S.pendingReq ? `<div class="banner warn">⚠️ มีคำขอยกเลิกบิลรออนุมัติ ${S.pendingReq} รายการ <button class="btn sm" id="goReq">ดู / อนุมัติ</button></div>` : ''}
  <h1 class="screen-title">สรุป ${modeToggle()} <input type="date" id="bdate" value="${S.billsDate}" max="${bkkDate()}"> <span class="muted sm" style="font-weight:400">อัปเดตล่าสุด ${thTime(d.server_time)}</span> <button class="btn ghost sm" id="sumRefresh">รีเฟรช</button></h1>
  <div id="bkBan"></div><div id="xfTodo"></div>
  ${local.length ? `<div class="banner warn">มีบิลในเครื่องนี้ยังไม่ส่งขึ้นระบบ ${local.length} บิล — ยังไม่รวมในตัวเลขด้านล่าง <button class="btn sm" id="syncBtn">ส่งเลย</button></div>` : ''}
  <div class="flow">
    ${V.sales ? `<div class="kpi in"><span>💰 เงินเข้า${S.billsDate === bkkDate() ? 'วันนี้' : ''}</span><b>+${money(inTotal)}</b><small>ขาย/รับเงิน ${inN} รายการ</small></div>` : ''}
    <div class="kpi out"><span>💸 เงินออก${S.billsDate === bkkDate() ? 'วันนี้' : ''}</span><b>−${money(outTotal)}</b><small>รับซื้อ ${okBills.length} บิล + ค่าใช้จ่าย</small></div>
    ${V.sales ? `<div class="kpi"><span>สุทธิ${S.billsDate === bkkDate() ? 'วันนี้' : ''}</span><b class="${inTotal - outTotal >= 0 ? 'okc' : 'bad'}">${inTotal - outTotal >= 0 ? '+' : '−'}${money(Math.abs(inTotal - outTotal))}</b><small>เงินเข้า − เงินออก</small></div>` : ''}
    ${V.pending ? `<div class="kpi wait"><span>⏳ รอรับเงิน</span><b>${money(sumP(pend))}</b><small>${pend.length} รายการ${overdue ? ` · เลยกำหนด ${overdue}` : ''}</small></div>` : ''}
    <div class="kpi cash"><span>💵 เงินสดในลิ้นชัก (คาด)</span><b class="${drawer < 0 ? 'bad' : ''}">${money(drawer)}</b><small>เงินตั้งต้น ${money(d.drawer ? d.drawer.float : d.drawer_float)} − จ่ายรับซื้อเงินสด ${money(d.drawer ? d.drawer.cash_buy : buyCash)}${V.sales ? ' + ขายได้เงินสด' : ''} − ค่าใช้จ่าย${d.drawer && num(d.drawer.pawn_cash) ? ` ${num(d.drawer.pawn_cash) < 0 ? '−' : '+'} ตั๋วจำนำ ${money(Math.abs(num(d.drawer.pawn_cash)))}` : ''}</small></div>
  </div>
  <div class="two">
    <div class="card"><div class="card-h"><h2>💸 เงินออก</h2><span class="muted sm">แยกช่องทาง</span></div>
      <table class="brk">
        <tr><td>รับซื้อทอง/เงิน <span class="sub">· ${okBills.length} บิล · ${gram(buyW)} ก.</span></td><td class="out-t">${money(buyTotal)}</td></tr>
        <tr><td><span class="sub">↳ จ่ายเงินสด</span></td><td><span class="sub">${money(buyCash)}</span></td></tr>
        <tr><td><span class="sub">↳ จ่ายโอน</span></td><td><span class="sub">${money(buyTr)}</span></td></tr>
        ${transCost ? `<tr><td>ค่าขนส่งไปโรงสกัด <span class="sub">· ${transLots.map(r => esc(r.lot_no)).join(', ')}</span></td><td class="out-t">${money(transCost)}</td></tr>` : ''}
        ${meltCost ? `<tr><td>ค่าหลอม <span class="sub">· ${meltN} ก้อน</span></td><td class="out-t">${money(meltCost)}</td></tr>` : ''}
        ${shopExp ? `<tr><td>ค่าใช้จ่ายการขาย <span class="sub">· ${shopExpSales.map(x => esc(x.sale_no)).join(', ')}</span></td><td class="out-t">${money(shopExp)}</td></tr>` : ''}
        ${pawnOut ? `<tr><td>🎫 ตั๋วจำนำ (ซื้อตั๋ว/ต่อดอก/ไถ่) <span class="sub">· ${pawnEv.filter(e => e.cash_dir < 0).length} รายการ</span></td><td class="out-t">${money(pawnOut)}</td></tr>` : ''}
        <tr class="tot"><td>รวมเงินออก</td><td class="out-t">${money(outTotal)}</td></tr>
      </table></div>
    ${V.sales ? `<div class="card"><div class="card-h"><h2>💰 เงินเข้า</h2><span class="muted sm">เฉพาะที่ได้รับเงินแล้ว</span></div>
      <table class="brk">
        ${d.paid.map(x => `<tr><td>${x.buyer_type === 'refinery' ? '🏭 รับเงินจากโรงสกัด' : '🏪 ขายร้านรับซื้อ'} <span class="sub">· ${esc(x.sale_no)} ${esc(x.buyer_name)}${bkkDate(x.created_at) !== S.billsDate ? ` (ขายเมื่อ ${shortTh(bkkDate(x.created_at))})` : ''}</span></td><td class="in-t">${money(saleReceived(x))}</td></tr>
          <tr><td><span class="sub">↳ ${esc(PAY_TH[x.pay_method] || x.pay_method || '-')}</span></td><td><span class="sub">${money(saleReceived(x))}</span></td></tr>`).join('')}
        ${fees.map(x => `<tr><td>🔥 ค่าหลอม (ลูกค้าไม่ขาย คืนก้อนทอง) <span class="sub">· ${esc(x.job_no)} ${esc(x.customer_name || '')}</span></td><td class="in-t">+${money(x.fee)}</td></tr>`).join('')}
        ${pawnEv.filter(e => e.cash_dir > 0).map(e => `<tr><td>🎫 ขายตั๋วจำนำ <span class="sub">· ${esc(e.doc_no)} ${esc(e.ticket_no || '')}</span></td><td class="in-t">+${money(e.amount)}</td></tr>`).join('')}
        ${!d.paid.length && !fees.length && !pawnIn ? '<tr><td class="muted">ยังไม่มีเงินเข้า</td><td></td></tr>' : ''}
        <tr class="tot"><td>รวมเงินเข้า</td><td class="in-t">${money(inTotal)}</td></tr>
      </table></div>` : ''}
  </div>
  ${V.pending ? `<div class="card"><div class="card-h"><h2>⏳ รอรับเงิน</h2><span class="muted sm">ทุกวัน ไม่ใช่แค่วันนี้</span></div>
    <div class="filter"><button data-wf="all" class="${waitFilter === 'all' ? 'on' : ''}">ทั้งหมด ${money(sumP(pend))}</button><button data-wf="shop" class="${waitFilter === 'shop' ? 'on' : ''}">🏪 ร้านรับซื้อ ${money(sumP(pendShop))}</button><button data-wf="ref" class="${waitFilter === 'ref' ? 'on' : ''}">🏭 โรงสกัด ${money(sumP(pendRef))}</button></div>
    ${waitList.map(x => { const od = x.due_date && x.due_date < bkkDate(); return `<div class="wait-row" data-wsale="${x.id}"><div><b>${x.buyer_type === 'refinery' ? '🏭' : '🏪'} ${esc(x.sale_no)}</b> ${esc(x.buyer_name)}${x.lot_no ? ` <span class="tag">ล็อต ${esc(x.lot_no)}</span>` : ''}<br><span class="sm muted">ขาย${bkkDate(x.created_at) === bkkDate() ? 'วันนี้' : 'เมื่อ ' + shortTh(bkkDate(x.created_at))} · ${esc(x.lines_label || '')}</span>${notesHtml(x.id)}</div>
      <div class="right"><b>${money(x.exp)}</b><br>${x.due_date ? `<span class="pill ${od ? 'bad' : 'warn'}">${od ? `เลยกำหนด ${dayDiff(x.due_date)} วัน (${shortTh(x.due_date)})` : `กำหนด ${shortTh(x.due_date)}`}</span>` : '<span class="pill">ไม่ได้ระบุวัน</span>'}</div></div>`; }).join('')}
    ${waitFilter !== 'shop' ? openNoAmt.map(r => `<div class="wait-row" style="opacity:.75"><div><b>🏭 ${esc(r.lot_no)}</b> ${esc(r.refinery_name)} <span class="tag">ยังไม่มียอด</span><br><span class="sm muted">ส่ง${bkkDate(r.created_at) === bkkDate() ? 'วันนี้' : 'เมื่อ ' + shortTh(bkkDate(r.created_at))} · ${gram(r.sent_weight)} ก. · ${r.status === 'sent' ? 'รอผลวิเคราะห์' : 'ได้ผลแล้ว รอสรุปขาย'}</span></div><div class="right"><b>—</b><br><span class="pill">${r.status === 'sent' ? 'รอผล' : 'รอสรุปขาย'}</span></div></div>`).join('') : ''}
    ${!waitList.length && !(waitFilter !== 'shop' && openNoAmt.length) ? '<p class="muted center-t">ไม่มีรายการรอรับเงิน</p>' : ''}
  </div>` : ''}
  <div class="card"><div class="card-h"><h2>รายการ${S.billsDate === bkkDate() ? 'วันนี้' : ''}</h2><span class="muted sm">${ev.length} รายการ</span></div>
    <div class="filter">${[['all', 'ทั้งหมด'], ['buy', 'รับซื้อ'], ...(V.sales ? [['sell', 'ขาย/รับเงิน']] : []), ['ref', 'โรงสกัด'], ['melt', 'หลอม'], ['noted', 'มีหมายเหตุ']].map(f => `<button data-sf="${f[0]}" class="${sumFilter === f[0] ? 'on' : ''}">${f[1]}</button>`).join('')}</div>
    ${local.map(r => `<div class="tl"><div class="ic buy">⬆</div><div class="body"><b>รับซื้อ ${esc(r.bill_no)}</b> <span class="pill warn">รอส่ง</span> <span class="muted sm">${thTime(r.created_at)} · ${esc(r.payload.staff_code || '')}</span><br><span class="sm">${esc((r.payload.customer || {}).name || '')}</span></div><div class="amt out-t">−${money(r.payload.total)}</div></div>`).join('')}
    ${evShown.map(e => `<div class="tl"><div class="ic ${ICON[e.kind][0]}">${ICON[e.kind][1]}</div><div class="body"><button class="linkish" data-open="${e.ref}:${e.id}"><b ${e.voided ? 'style="text-decoration:line-through"' : ''}>${esc(e.title)}</b></button>${e.voided ? ' <span class="pill bad">ยกเลิก</span>' : ''}${e.pill || ''} <span class="muted sm">${thTime(e.at)}${e.staff ? ' · ' + esc(e.staff) : ''}</span><br><span class="sm">${esc(e.sub)}</span>
      ${notesHtml(e.id)}<button class="addnote" data-note="${e.ref}:${e.id}" data-ntitle="${esc(e.title)}">+ เพิ่มหมายเหตุ</button></div>${amtHtml(e)}</div>`).join('') || (local.length ? '' : '<p class="muted center-t">ไม่มีรายการ</p>')}
  </div>`;
  $('#bdate').onchange = (e) => { S.billsDate = e.target.value || bkkDate(); renderBills(); };
  $('#sumRefresh').onclick = () => renderBills();
  loadXfTodo();
  bindModeToggle();
  const gr = $('#goReq'); if (gr) gr.onclick = () => go('requests');
  const sb = $('#syncBtn'); if (sb) sb.onclick = () => { if (!S.session.token) reLoginModal(); else syncNow(); };
  $$('[data-wf]').forEach(b => b.onclick = () => { waitFilter = b.dataset.wf; renderBills(); });
  $$('[data-sf]').forEach(b => b.onclick = () => { sumFilter = b.dataset.sf; renderBills(); });
  $$('[data-wsale]').forEach(r => r.onclick = () => saleDetail(r.dataset.wsale));
  $$('[data-note]').forEach(b => b.onclick = () => { const [t, id] = b.dataset.note.split(':'); noteModal(t, id, b.dataset.ntitle); });
  $$('[data-open]').forEach(b => b.onclick = () => openRef(b.dataset.open));
}
async function openRef(key) {
  const [t, id] = key.split(':');
  if (t === 'bill') { const b = (sumCache.bills || []).find(x => x.id === id); if (b) billDetail({ ...b, synced: true }); }
  else if (t === 'sale') saleDetail(id);
  else if (t === 'melt') meltDetail(id);
  else if (t === 'refinery') { try { const all = await api('list_refinery', { p_token: S.session.token, p_scope: 'all' }); const r = all.find(x => x.id === id); if (r) lotDetail(r); } catch (e) { toast(errText(e), 'err'); } }
}
function noteModal(refType, refId, title) {
  if (!S.online || !S.session.token) return toast('ต้องออนไลน์เพื่อเพิ่มหมายเหตุ', 'err');
  const people = S.staffList.length ? S.staffList : [me()];
  modal(`<h2>เพิ่มหมายเหตุ</h2>
    <p class="muted">${esc(title)}</p>
    <label>หมายเหตุ *<textarea id="nTxt" rows="3" maxlength="500" autofocus></textarea></label>
    <label>รหัสคนเขียน *<select id="nCode">${people.map(p => `<option value="${esc(p.code)}" ${p.code === me().code ? 'selected' : ''}>${esc(p.code)}-${esc(p.nickname)}</option>`).join('')}</select></label>
    <label>PIN *<input id="nPin" type="password" inputmode="numeric" maxlength="6" class="pin-input" autocomplete="off"></label>
    <p class="muted sm">หมายเหตุจะแสดงชื่อคนเขียนและเวลา แก้ไข/ลบไม่ได้ (เพิ่มหมายเหตุใหม่ได้) และบันทึกในหน้าประวัติ</p>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="nOk">บันทึกหมายเหตุ</button></div>`, { sticky: true });
  $('#nPin').onkeydown = (e) => { if (e.key === 'Enter') $('#nOk').click(); };
  $('#nOk').onclick = async (ev) => {
    const txt = $('#nTxt').value.trim(); if (!txt) return toast('พิมพ์หมายเหตุ', 'err');
    if (!$('#nPin').value) return toast('ใส่ PIN', 'err');
    busy(ev.target, true);
    try { await api('add_note', { p_token: S.session.token, p_ref_type: refType, p_ref_id: refId, p_note: txt, p_code: $('#nCode').value, p_pin: $('#nPin').value }); toast('บันทึกหมายเหตุแล้ว'); closeModal(); renderBills(); }
    catch (e) { busy(ev.target, false); toast(errText(e), 'err'); $('#nPin').value = ''; }
  };
}

// ---------------------------------------------------------------- สรุปรายเดือน
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const monLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return `${TH_MON[m - 1]} ${y + 543}`; };
const shiftMon = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
function modeToggle() { return `<span class="mode"><button data-mode="day" class="${S.sumMode !== 'month' ? 'on' : ''}">รายวัน</button><button data-mode="month" class="${S.sumMode === 'month' ? 'on' : ''}">รายเดือน</button></span>`; }
function bindModeToggle() { $$('[data-mode]').forEach(b => b.onclick = () => { S.sumMode = b.dataset.mode; renderBills(); }); }
let monthCache = null;
async function renderMonth() {
  S.sumMonth = S.sumMonth || bkkDate().slice(0, 7);
  shell('สรุป', '<div class="center"><span class="spin big"></span></div>');
  let d;
  try { d = await api('month_summary', { p_token: S.session.token, p_month: S.sumMonth + '-01' }); }
  catch (e) { toast(errText(e), 'err'); S.sumMode = 'day'; return renderBills(); }
  if (S.screen !== 'bills') return;
  monthCache = d;
  const M = metals(), today = bkkDate(), mon = S.sumMonth, V = d.view || { sales: true, profit: true, pending: true }, all = V.sales && V.profit && V.pending;
  const days = d.days.map(x => ({ ...x, out: num(x.buy) + num(x.expense), inc: num(x.income), closed: !num(x.bills) && !num(x.income) && !num(x.expense) }));
  const totOut = days.reduce((t, x) => t + x.out, 0), totIn = days.reduce((t, x) => t + x.inc, 0), totExp = days.reduce((t, x) => t + num(x.expense), 0);
  const bills = days.reduce((t, x) => t + num(x.bills), 0), incN = d.sales.reduce((t, s) => t + num(s.n), 0);
  const profit = num(d.cur.profit), saleAmt = d.sales.reduce((t, s) => t + num(s.amount), 0);
  const pend = d.pending || {}, pendTot = num(pend.shop) + num(pend.refinery);
  // กราฟ
  const W = 1180, H = 220, pad = 34, n = days.length, bw = (W - pad * 2) / n, maxv = Math.max(1, ...days.map(x => Math.max(x.out, x.inc)));
  const grid = [1, 2, 3, 4].map(k => { const y = H - 30 - (H - 50) * k / 4; return `<line x1="${pad}" x2="${W - pad}" y1="${y}" y2="${y}" stroke="#EFEBE3"/><text x="${pad - 4}" y="${y + 3}" font-size="10" text-anchor="end" fill="#8C8578">${Math.round(maxv * k / 4 / 1000)}k</text>`; }).join('');
  const bars = days.map((x, i) => { const bx = pad + i * bw, dn = +x.date.slice(8), future = x.date > today;
    let g = `<g class="bar" data-day="${x.date}"><rect x="${bx}" y="10" width="${bw}" height="${H - 20}" fill="transparent"/>`;
    if (x.closed && !future) g += `<text x="${bx + bw / 2}" y="${H - 34}" font-size="9" text-anchor="middle" fill="#B8AE98">ปิด</text>`;
    const ho = x.out / maxv * (H - 50), hi = x.inc / maxv * (H - 50);
    if (ho) g += `<rect x="${bx + 2}" y="${H - 30 - ho}" width="${Math.max(1, bw / 2 - 3)}" height="${ho}" rx="2" fill="#E08A80"><title>${dn} ${monLabel(mon)} · เงินออก ${money(x.out)}</title></rect>`;
    if (hi) g += `<rect x="${bx + bw / 2}" y="${H - 30 - hi}" width="${Math.max(1, bw / 2 - 3)}" height="${hi}" rx="2" fill="#4FA373"><title>${dn} ${monLabel(mon)} · เงินเข้า ${money(x.inc)}</title></rect>`;
    if (dn % 5 === 1 || i === n - 1) g += `<text x="${bx + bw / 2}" y="${H - 14}" font-size="11" text-anchor="middle" fill="#6B6458">${dn}</text>`;
    return g + '</g>'; }).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="กราฟเงินเข้าเงินออกรายวัน">${grid}${bars}</svg>`;
  // แยก %
  const pctRows = d.pct.filter(p => num(p.weight)), pmax = Math.max(1, ...pctRows.map(p => num(p.weight)));
  const wByMetal = {}; pctRows.forEach(p => { wByMetal[p.metal] = (wByMetal[p.metal] || 0) + num(p.weight); });
  const shop = d.sales.find(s => s.buyer_type !== 'refinery') || {}, refi = d.sales.find(s => s.buyer_type === 'refinery') || {};
  const cmp = (cur, prev) => { cur = num(cur); prev = num(prev); if (!prev) return cur ? '<span class="muted">ใหม่</span>' : '<span class="muted">–</span>'; const p = (cur - prev) / Math.abs(prev) * 100; return `<span class="${p >= 0 ? 'okc' : 'bad'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}%</span>`; };
  const prevLabel = monLabel(shiftMon(mon, -1));
  $('.main').innerHTML = `<h1 class="screen-title">สรุป ${modeToggle()}
    <span class="mon"><button class="btn ghost sm" id="mPrev" aria-label="เดือนก่อน">‹</button><b>${monLabel(mon)}</b><button class="btn ghost sm" id="mNext" aria-label="เดือนถัดไป" ${mon >= today.slice(0, 7) ? 'disabled' : ''}>›</button></span>
    ${isOwner() || all ? '<button class="btn ghost sm" id="mXls">⬇ ดาวน์โหลด Excel</button>' : ''}</h1>
  <div class="flow">
    ${V.sales ? `<div class="kpi in"><span>💰 เงินเข้าทั้งเดือน</span><b>+${money(totIn)}</b><small>ขาย/รับเงิน ${incN} รายการ</small></div>` : ''}
    <div class="kpi out"><span>💸 เงินออกทั้งเดือน</span><b>−${money(totOut)}</b><small>รับซื้อ ${bills} บิล + ค่าใช้จ่าย ${money(totExp)}</small></div>
    ${V.sales ? `<div class="kpi"><span>สุทธิ (กระแสเงินสด)</span><b class="${totIn - totOut >= 0 ? 'okc' : 'bad'}">${totIn - totOut >= 0 ? '+' : '−'}${money(Math.abs(totIn - totOut))}</b><small>${totIn - totOut < 0 ? 'ส่วนใหญ่ไปอยู่ในสต๊อก' : 'เงินเข้ามากกว่าออก'}</small></div>` : ''}
    ${V.profit ? `<div class="kpi"><span>📈 กำไรจากการขาย</span><b class="${profit >= 0 ? 'okc' : 'bad'}">${profit >= 0 ? '+' : '−'}${money(Math.abs(profit))}</b><small>ยอดขาย − ทุน − ค่าใช้จ่าย${saleAmt ? ` · ${(profit / saleAmt * 100).toFixed(1)}%` : ''}</small></div>
    <div class="kpi cash"><span>สต๊อกคงเหลือ (ราคาทุน)</span><b>${money(d.stock.cost)}</b><small>ณ ตอนนี้ · ทอง ${gram(d.stock.gold_g)} ก. · เงิน ${gram(d.stock.silver_g)} ก.</small></div>` : `<div class="kpi cash"><span>สต๊อกคงเหลือ</span><b>${gram(d.stock.gold_g)} ก.</b><small>ทอง · เงิน ${gram(d.stock.silver_g)} ก.</small></div>`}
  </div>
  <div class="card"><div class="card-h"><h2>${V.sales ? 'เงินเข้า / เงินออก' : 'เงินออก'} รายวัน</h2><div class="legend"><span><i style="background:#E08A80"></i>เงินออก</span>${V.sales ? '<span><i style="background:#4FA373"></i>เงินเข้า</span>' : ''}</div></div>
    ${svg}<p class="muted sm">กดแท่งของวันไหน เพื่อเปิดสรุปของวันนั้น</p></div>
  <div class="two">
    <div class="card"><div class="card-h"><h2>รายวัน</h2><span class="muted sm">กดแถวเพื่อดูวันนั้น</span></div>
      <div class="scroll"><table class="mtbl"><thead><tr><th>วัน</th><th>บิล</th><th>รับซื้อ</th>${V.sales ? '<th>ขาย/รับเงิน</th><th>สุทธิ</th>' : ''}<th></th></tr></thead><tbody>
      ${days.filter(x => x.date <= today).map(x => { const dn = +x.date.slice(8), net = x.inc - x.out;
        return x.closed ? `<tr class="closed" data-day="${x.date}"><td>${dn} ${TH_MON[+mon.slice(5) - 1]}</td><td colspan="${V.sales ? 4 : 2}">ไม่มีรายการ</td><td>›</td></tr>`
          : `<tr data-day="${x.date}"><td>${dn} ${TH_MON[+mon.slice(5) - 1]}</td><td>${x.bills}</td><td class="out-t">${money(x.out)}</td>${V.sales ? `<td class="in-t">${x.inc ? money(x.inc) : '–'}</td><td class="${net >= 0 ? 'in-t' : 'out-t'}">${net >= 0 ? '+' : '−'}${money(Math.abs(net))}</td>` : ''}<td>›</td></tr>`; }).join('')}
      </tbody><tfoot><tr><td>รวม</td><td>${bills}</td><td class="out-t">${money(totOut)}</td>${V.sales ? `<td class="in-t">${money(totIn)}</td><td class="${totIn - totOut >= 0 ? 'in-t' : 'out-t'}">${totIn - totOut >= 0 ? '+' : '−'}${money(Math.abs(totIn - totOut))}</td>` : ''}<td></td></tr></tfoot></table></div></div>
    <div>
      <div class="card"><div class="card-h"><h2>รับซื้อแยกตาม %</h2><span class="muted sm">${Object.entries(wByMetal).map(([k, w]) => `${esc(M[k] ? M[k].label : k)} ${gram(w)} ก.`).join(' · ') || '-'}</span></div>
        <div class="pct-bars">${pctRows.map(p => `<div class="pb"><span>${esc(M[p.metal] ? M[p.metal].label : p.metal)} ${num(p.pct)}%</span><div><i style="width:${(num(p.weight) / pmax * 100).toFixed(1)}%;${p.metal === 'silver' ? 'background:#9AA5B1' : ''}"></i></div><b>${gram(p.weight)} ก.</b></div>`).join('') || '<p class="muted">ยังไม่มีการรับซื้อ</p>'}</div></div>
      ${V.sales ? `<div class="card"><div class="card-h"><h2>การขายในเดือน</h2><span class="muted sm">${incN} รายการ</span></div>
        <table class="brk">
          <tr><td>🏪 ร้านรับซื้อ <span class="sub">· ${num(shop.n)} รายการ · ${gram(shop.weight)} ก.</span></td><td class="in-t">${money(shop.amount)}</td></tr>
          ${V.profit ? `<tr><td><span class="sub">↳ กำไร</span></td><td><span class="sub ${num(shop.profit) >= 0 ? 'okc' : 'bad'}">${num(shop.profit) >= 0 ? '+' : '−'}${money(Math.abs(num(shop.profit)))}</span></td></tr>` : ''}
          <tr><td>🏭 โรงสกัด <span class="sub">· ${num(refi.n)} ล็อต · ${gram(refi.weight)} ก.</span></td><td class="in-t">${money(refi.amount)}</td></tr>
          ${V.profit ? `<tr><td><span class="sub">↳ กำไร${num(refi.fees) ? ` (หักค่าสกัด ${money(refi.fees)})` : ''}</span></td><td><span class="sub ${num(refi.profit) >= 0 ? 'okc' : 'bad'}">${num(refi.profit) >= 0 ? '+' : '−'}${money(Math.abs(num(refi.profit)))}</span></td></tr>` : ''}
          ${num(d.extra.silver_returned_g) ? `<tr><td><span class="sub">↳ แร่เงินรับคืนเข้าสต๊อก</span></td><td><span class="sub">${gram(d.extra.silver_returned_g)} ก.</span></td></tr>` : ''}
          ${V.profit ? `<tr class="tot"><td>รวมกำไรจากการขาย</td><td class="${profit >= 0 ? 'okc' : 'bad'}">${profit >= 0 ? '+' : '−'}${money(Math.abs(profit))}</td></tr>` : `<tr class="tot"><td>รวมยอดขาย</td><td class="in-t">${money(saleAmt)}</td></tr>`}
        </table></div>` : ''}
    </div>
  </div>
  <div class="three">
    ${V.pending ? `<div class="card"><div class="card-h"><h2>⏳ รอรับเงิน ณ สิ้นเดือน</h2></div>
      <table class="brk"><tr><td>🏪 ร้านรับซื้อ <span class="sub">· ${pend.shop_n} รายการ</span></td><td>${money(pend.shop)}</td></tr><tr><td>🏭 โรงสกัด <span class="sub">· ${pend.refinery_n} รายการ</span></td><td>${money(pend.refinery)}</td></tr>
      ${num(pend.overdue) ? `<tr><td><span class="sub bad">↳ เลยกำหนด</span></td><td><span class="sub bad">${money(pend.overdue)}</span></td></tr>` : ''}<tr class="tot"><td>รวม</td><td>${money(pendTot)}</td></tr></table></div>` : ''}
    <div class="card"><div class="card-h"><h2>👤 พนักงาน</h2><span class="muted sm">บิลรับซื้อ</span></div>
      <table class="brk">${d.staff.map(s => `<tr><td>${esc(s.staff_code)}-${esc(s.nickname || '')} <span class="sub">· ${s.bills} บิล · ยกเลิก ${s.voided}</span></td><td>${money(s.total)}</td></tr>`).join('') || '<tr><td class="muted">ยังไม่มีบิล</td><td></td></tr>'}
      <tr class="tot"><td>รวม ${bills} บิล</td><td>${money(d.cur.buy)}</td></tr></table></div>
    <div class="card"><div class="card-h"><h2>📊 เทียบเดือนก่อน</h2><span class="muted sm">${prevLabel}</span></div>
      <table class="brk"><tr><td>ยอดรับซื้อ</td><td>${cmp(d.cur.buy, d.prev.buy)}</td></tr><tr><td>จำนวนบิล</td><td>${cmp(d.cur.bills, d.prev.bills)}</td></tr>${V.profit ? `<tr><td>กำไรจากการขาย</td><td>${cmp(d.cur.profit, d.prev.profit)}</td></tr>` : ''}
      <tr><td>ลูกค้าใหม่</td><td>${d.extra.new_customers} คน</td></tr><tr><td>% สูญเสียตอนหลอม (เฉลี่ย)</td><td>${d.extra.melt_loss_pct != null ? num(d.extra.melt_loss_pct).toFixed(2) + '%' : '–'}</td></tr></table></div>
  </div>`;
  bindModeToggle();
  $('#mPrev').onclick = () => { S.sumMonth = shiftMon(mon, -1); renderMonth(); };
  $('#mNext').onclick = () => { S.sumMonth = shiftMon(mon, 1); renderMonth(); };
  const mx = $('#mXls'); if (mx) mx.onclick = () => exportMonth(d);
  $$('[data-day]').forEach(el => el.onclick = () => { if (el.dataset.day > today) return; S.billsDate = el.dataset.day; S.sumMode = 'day'; renderBills(); });
}
function exportMonth(d) {
  const M = metals(), mon = S.sumMonth, q = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const L = [];
  L.push([`สรุปรายเดือน ${monLabel(mon)}`, (S.settings.shop || {}).name || '', (S.settings.shop || {}).branch || ''].map(q).join(','));
  L.push(''); L.push('วันที่,จำนวนบิล,รับซื้อ (บาท),รับซื้อเงินสด,ค่าใช้จ่าย,เงินออกรวม,เงินเข้า,สุทธิ');
  let tb = 0, tbuy = 0, tc = 0, te = 0, ti = 0;
  d.days.forEach(x => { const out = num(x.buy) + num(x.expense); tb += num(x.bills); tbuy += num(x.buy); tc += num(x.buy_cash); te += num(x.expense); ti += num(x.income);
    L.push([dueTh(x.date), x.bills, num(x.buy), num(x.buy_cash), num(x.expense), out, num(x.income), num(x.income) - out].map(q).join(',')); });
  L.push(['รวม', tb, tbuy, tc, te, tbuy + te, ti, ti - tbuy - te].map(q).join(','));
  L.push(''); L.push('รับซื้อแยกตาม %'); L.push('โลหะ,%,น้ำหนัก (ก.),ยอดเงิน');
  d.pct.forEach(p => L.push([M[p.metal] ? M[p.metal].label : p.metal, num(p.pct), num(p.weight), num(p.amount)].map(q).join(',')));
  L.push(''); L.push('การขาย'); L.push('ประเภท,จำนวน,น้ำหนัก (ก.),ยอดขาย,กำไร,ค่าสกัด');
  d.sales.forEach(s => L.push([s.buyer_type === 'refinery' ? 'โรงสกัด' : 'ร้านรับซื้อ', s.n, num(s.weight), num(s.amount), num(s.profit), num(s.fees)].map(q).join(',')));
  L.push(''); L.push('พนักงาน'); L.push('รหัส,ชื่อ,บิล,ยอดรับซื้อ,ยกเลิก');
  d.staff.forEach(s => L.push([s.staff_code, s.nickname, s.bills, num(s.total), s.voided].map(q).join(',')));
  L.push(''); L.push(['รอรับเงิน ณ สิ้นเดือน', num(d.pending.shop) + num(d.pending.refinery)].map(q).join(','));
  L.push(['สต๊อกคงเหลือ (ราคาทุน ณ วันที่ดาวน์โหลด)', num(d.stock.cost)].map(q).join(','));
  const blob = new Blob(['﻿' + L.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `DD-summary-${+mon.slice(0, 4) + 543}-${mon.slice(5)}.csv`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('ดาวน์โหลดแล้ว เปิดด้วย Excel ได้เลย');
}

// ---------------------------------------------------------------- customers
function renderCustomers() {
  shell('ลูกค้า', `<div class="card"><input id="cq" placeholder="ค้นหา: เลขบัตร / เบอร์ / ชื่อ / เลขบิล" autofocus><div id="cres" class="list"></div></div>`);
  let t; $('#cq').oninput = (ev) => { clearTimeout(t); t = setTimeout(async () => {
    const res = await searchCustomers(ev.target.value);
    $('#cres').innerHTML = res.map((c, i) => `<button class="list-row" data-i="${i}"><div><b>${esc(c.name)}</b><br><span class="muted sm">${esc(maskId(c.id_card))} · ${esc(c.phone || '-')}</span></div><div class="right">${c.bill_count || 0} บิล</div></button>`).join('') || '<p class="muted">ไม่พบ</p>';
    $$('#cres [data-i]').forEach(b => b.onclick = () => customerDetail(res[+b.dataset.i]));
  }, 250); };
}
async function customerDetail(c) {
  let full = c, bills = [];
  if (S.online && S.session.token) { try { const r = await api('get_customer', { p_token: S.session.token, p_id: c.id_card }); if (r) { full = { ...c, ...r.customer }; bills = r.bills; } } catch (e) { /* ignore */ } }
  modal(`<div class="seller">${full.photo ? `<img src="data:image/jpeg;base64,${full.photo}" alt="">` : '<div class="nophoto">ไม่มีรูป</div>'}
    <div class="seller-info"><b class="big">${esc(full.name)}</b><span>${esc(isOwner() ? fmtId(full.id_card) : maskId(full.id_card))}</span><span>โทร ${esc(full.phone || '-')}</span><span class="muted sm">${esc(full.address || '')}</span></div></div>
    <h3>ประวัติขาย (${bills.length})</h3><div class="list">${bills.map(b => `<div class="list-row"><span>${esc(b.bill_no)} <span class="muted sm">${thDateTime(b.created_at)}</span></span><b class="${b.status === 'void' ? 'bad' : ''}">${money(b.total)}</b></div>`).join('') || '<p class="muted">—</p>'}</div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button><button class="btn" id="buyFrom">รับซื้อจากคนนี้</button></div>`, { wide: true });
  $('#buyFrom').onclick = () => { closeModal(); S.buy = newBuy(); S.screen = 'buy'; setCustomer({ ...full, source: 'search' }); };
}

// ---------------------------------------------------------------- สำรองข้อมูลลงคอมร้าน + Google Drive (DD Helper 2.2 ขึ้นไป)
const DB_MAX = 500 * 1048576;   // พื้นที่แผนฟรีของ Supabase
const BK_ERR = { NOT_SETUP: 'ยังไม่ได้ตั้งค่า', BUSY: 'กำลังสำรองอยู่ รอสักครู่', NET: 'ต่ออินเทอร์เน็ตไม่ได้', BACKUP_KEY: 'กุญแจสำรองถูกเปลี่ยน — ตั้งค่าใหม่ที่คอมเครื่องนี้', KEY_LOST: 'กุญแจสำรองใช้ไม่ได้ — ตั้งค่าใหม่', DISK: 'เขียนไฟล์ในคอมไม่ได้ — ตรวจพื้นที่ว่าง',
  WRONG_PASS: 'รหัสไม่ถูกต้อง เปิดไฟล์นี้ไม่ได้', NO_FILE: 'ยังไม่มีไฟล์สำรอง', BAD_FILE: 'ไฟล์สำรองเสีย — กด "สำรองตอนนี้" เพื่อทำใหม่', BAD_REQUEST: 'ข้อมูลที่กรอกไม่ครบ' };
const bkErr = (m) => BK_ERR[m] || (String(m).startsWith('MISSING') ? 'ไฟล์สำรองหายบางไฟล์ — กด "สำรองตอนนี้" เพื่อเก็บใหม่' : errText({ message: m }));
async function helperPost(path, data, ms = 15000) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch((CFG.HELPER_URL || 'http://127.0.0.1:8765') + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data || {}), signal: ctrl.signal, cache: 'no-store' }).then(x => x.json());
    if (!r.ok) throw new Error(r.error || 'BAD_REQUEST'); return r.data;
  } finally { clearTimeout(t); }
}
async function bkHelper() { if (!helperOn()) return null; try { const r = await helperGet('/backup/status', 4000); return r.ok ? r.data : null; } catch (e) { return null; } }
const mb = (n) => { const x = num(n) / 1048576; return x < 10 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US'); };
const bkLate = (st) => st && st.configured && (new Date(st.now) - new Date(st.last_at || st.created_at)) > 50 * 3600e3;
// แถบเตือนเจ้าของ: ไม่ได้สำรองเกิน 2 วัน / ไม่ขึ้น Google Drive / พื้นที่ใกล้เต็ม
let bkCache = null;
async function loadBkBan() {
  const el = $('#bkBan'); if (!el || !isOwner() || !S.online || !S.session || !S.session.token) return;
  if (!bkCache || Date.now() - bkCache.t > 20 * 60e3) { try { bkCache = { t: Date.now(), st: await api('backup_status', { p_token: S.session.token }) }; } catch (e) { return; } }
  const st = bkCache.st, m = []; if (!el.isConnected || !st) return;
  if (bkLate(st)) m.push(`💾 ไม่ได้สำรองข้อมูล${st.last_at ? 'ตั้งแต่ ' + thDateTime(st.last_at) : 'เลย'} — เปิดคอมร้านและ DD Helper`);
  else if (st.configured && st.last_at && st.info && st.info.drive === false) m.push('💾 สำรองลงคอมแล้ว แต่ยังไม่ขึ้น Google Drive — เปิดโปรแกรม Google Drive ที่คอมร้าน');
  if (num(st.db_bytes) > DB_MAX * .7) m.push(`🗄️ พื้นที่ข้อมูลใช้ไป ${Math.round(num(st.db_bytes) / DB_MAX * 100)}% — ควรอัปแผน Supabase ก่อนเต็ม`);
  el.innerHTML = m.map(x => `<div class="banner warn"><span>${esc(x)}</span></div>`).join('');
}
async function renderBk() {
  const el = $('#bkCard'); if (!el) return;
  if (!S.online || !S.session.token) { el.innerHTML = '<p class="muted sm">ต้องออนไลน์</p>'; return; }
  let st, h; try { [st, h] = await Promise.all([api('backup_status', { p_token: S.session.token }), bkHelper()]); } catch (e) { el.innerHTML = `<p class="muted sm">${esc(errText(e))}</p>`; return; }
  if (!el.isConnected) return;
  bkCache = { t: Date.now(), st };
  const row = (ok, n, t) => `<div class="hw-row"><b class="${ok ? 'okc' : 'bad'}">${ok ? '✓' : '✕'}</b><span>${n}</span><span class="muted sm">${esc(t)}</span></div>`;
  const pc = Math.round(num(st.db_bytes) / DB_MAX * 100), here = h && h.setup && h.err !== 'BACKUP_KEY', inf = st.info || {};
  el.innerHTML = `<p class="muted sm">เก็บทุกวันลงคอมร้านและ Google Drive ไฟล์เข้ารหัส เปิดได้ด้วยรหัสของเจ้าของเท่านั้น</p>
    ${st.configured ? row(!!st.last_at && !bkLate(st), 'สำรองล่าสุด', st.last_at ? `${thDateTime(st.last_at)} · ${num(inf.rows).toLocaleString('en-US')} แถว · ${mb(inf.bytes)} MB` : 'ยังไม่เคยสำเร็จ') + (st.last_at ? row(!!inf.drive, 'Google Drive', inf.drive ? 'คัดลอกแล้ว' : 'ยังไม่ขึ้น — เปิดโปรแกรม Google Drive แล้วกดสำรองตอนนี้') : '') : row(false, 'ยังไม่ได้เปิดใช้', h ? '' : 'ตั้งค่าที่คอมร้าน')}
    ${h && h.running ? '<div class="banner info"><span><span class="spin"></span> กำลังสำรอง…</span></div>' : h && h.setup && h.err ? `<div class="banner warn"><span>รอบล่าสุดไม่สำเร็จ: ${esc(bkErr(h.err))}</span></div>` : ''}
    ${row(pc < 70, 'พื้นที่ข้อมูลของแอป', `${mb(st.db_bytes)} จาก 500 MB (${pc}%)`)}
    ${here ? `<p class="muted sm">สำรองเองทุกวัน ${String(h.hour).padStart(2, '0')}:00 น. ถ้าคอมปิดอยู่จะทำตอนเปิดเครื่อง · โฟลเดอร์ ${esc(h.dir)}</p>` : ''}
    <div class="row">${here ? `<button class="btn" id="bkRun" ${h.running ? 'disabled' : ''}>สำรองตอนนี้</button><button class="btn ghost" id="bkChk">ตรวจไฟล์สำรอง</button>` : ''}${h ? `<button class="btn ${here ? 'ghost' : 'gold'}" id="bkSet">${here ? 'ตั้งค่าใหม่' : 'เปิดใช้การสำรอง'}</button>` : ''}</div>
    ${h ? '' : `<p class="muted sm">${helperOn() ? 'ไม่พบ DD Helper 2.2 — เปิดโปรแกรมรุ่นใหม่ที่คอมร้าน แล้วเปิดหน้านี้อีกครั้ง' : 'ตั้งค่าและกดสำรองได้ที่คอมร้านซึ่งเชื่อม DD Helper เท่านั้น'}</p>`}`;
  if ($('#bkSet')) $('#bkSet').onclick = () => bkSetup(h, here);
  if ($('#bkChk')) $('#bkChk').onclick = bkVerify;
  if ($('#bkRun')) $('#bkRun').onclick = async (ev) => { busy(ev.target, true); try { await helperPost('/backup/run'); } catch (e) { toast(bkErr(e.message), 'err'); } setTimeout(renderBk, 1500); };
  if (h && h.running) setTimeout(() => { if (el.isConnected) renderBk(); }, 3000);
}
function bkSetup(h, again) {
  modal(`<h2>${again ? 'ตั้งค่าสำรองใหม่' : 'เปิดใช้การสำรองข้อมูล'}</h2>
    ${again ? '<div class="banner warn"><span>ไฟล์สำรองเก่ายังต้องเปิดด้วยรหัสเก่า อย่าทิ้งรหัสเก่า</span></div>' : ''}
    ${row2(!!h.drive_found, h.drive_found ? 'เจอ Google Drive: ' + h.drive_found : 'ยังไม่เจอโฟลเดอร์ DD Backup ใน Google Drive — เปิดใช้ก่อนได้ แล้วระบบจะคัดลอกให้เองเมื่อเจอ')}
    <label>รหัสเปิดไฟล์สำรอง *<input id="bkP1" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="100" placeholder="อย่างน้อย 10 ตัว"></label>
    <button class="btn ghost sm" id="bkGen" type="button">สุ่มรหัสให้</button>
    <label>พิมพ์รหัสอีกครั้ง *<input id="bkP2" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="100"></label>
    <div class="banner ac-b ac-bad">⚠️ ลืมรหัสนี้ = เปิดไฟล์สำรองไม่ได้เลย ไม่มีใครกู้ให้ได้ รวมถึงผู้ทำระบบ<br>จดใส่กระดาษเก็บ 2 ที่ และอย่าเก็บไว้แค่ในคอมร้าน</div>
    <label>เวลาสำรองทุกวัน<select id="bkH">${[17, 18, 19, 20, 21, 22].map(x => `<option value="${x}" ${x === (h.hour || 19) ? 'selected' : ''}>${x}:00 น.</option>`).join('')}</select></label>
    <label class="chk-row"><input type="checkbox" id="bkOk"> <span>จดรหัสใส่กระดาษแล้ว</span></label>
    <label>PIN เจ้าของ (${esc(me().code)})<input id="bkPin" type="password" inputmode="numeric" maxlength="6" class="pin-input" autocomplete="off"></label>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="bkGo">เปิดใช้ แล้วสำรองเลย</button></div>`, { sticky: true });
  $('#bkGen').onclick = () => { const a = '23456789abcdefghjkmnpqrstuvwxyz', r = crypto.getRandomValues(new Uint32Array(16)); $('#bkP1').value = Array.from(r, x => a[x % a.length]).join('').match(/.{4}/g).join('-'); $('#bkP2').value = ''; toast('จดรหัสนี้ใส่กระดาษ แล้วพิมพ์ซ้ำในช่องถัดไป'); };
  $('#bkGo').onclick = async (ev) => {
    const p = $('#bkP1').value.trim();
    if (Array.from(p).length < 10) return toast('รหัสต้องยาวอย่างน้อย 10 ตัว', 'err');
    if (/^[\d\s-]+$/.test(p) && p.replace(/\D/g, '').length < 16) return toast('ตัวเลขล้วนเดาง่าย ใช้ตัวอักษรผสม หรือกด "สุ่มรหัสให้"', 'err');
    if (p !== $('#bkP2').value.trim()) return toast('รหัสสองช่องไม่ตรงกัน', 'err');
    if (!$('#bkOk').checked) return toast('จดรหัสใส่กระดาษก่อน แล้วติ๊กยืนยัน', 'err');
    if (!$('#bkPin').value) return toast('ใส่ PIN เจ้าของ', 'err');
    busy(ev.target, true);
    try {
      const k = await api('create_backup_key', { p_token: S.session.token, p_pin: $('#bkPin').value });
      await helperPost('/backup/setup', { url: CFG.SUPABASE_URL, anon: CFG.SUPABASE_KEY, key: k.key, pass: p, hour: +$('#bkH').value }, 60000);
      await helperPost('/backup/run'); closeModal(); toast('เปิดใช้แล้ว กำลังสำรองครั้งแรก'); setTimeout(renderBk, 1500);
    } catch (e) { busy(ev.target, false); toast(bkErr(e.message), 'err'); if ($('#bkPin')) $('#bkPin').value = ''; }
  };
}
const row2 = (ok, t) => `<div class="hw-row"><b class="${ok ? 'okc' : 'bad'}">${ok ? '✓' : '✕'}</b><span class="sm">${esc(t)}</span></div>`;
function bkVerify() {
  modal(`<h2>ตรวจไฟล์สำรอง</h2><p class="muted sm">ลองเปิดไฟล์ล่าสุดด้วยรหัสของคุณ แล้วนับข้อมูลข้างใน — ควรทำเดือนละครั้ง ไม่กระทบข้อมูลในแอป</p>
    <label>รหัสเปิดไฟล์สำรอง<input id="bvP" type="password" autocomplete="off" maxlength="100" autofocus></label><div id="bvR"></div>
    <div class="row end"><button class="btn ghost" onclick="closeModal()">ปิด</button><button class="btn gold" id="bvGo">ตรวจ</button></div>`);
  $('#bvP').onkeydown = (e) => { if (e.key === 'Enter') $('#bvGo').click(); };
  $('#bvGo').onclick = async (ev) => {
    if (!$('#bvP').value.trim()) return toast('ใส่รหัส', 'err');
    busy(ev.target, true);
    try {
      const r = await helperPost('/backup/verify', { pass: $('#bvP').value }, 600000), c = r.counts || {}; if (!$('#bvR')) return;
      $('#bvR').innerHTML = `<div class="banner ok ac-b">✓ เปิดได้ ข้อมูลครบ · ชุดที่ตรวจ: ${r.where === 'drive' ? 'Google Drive' : 'คอมเครื่องนี้'}<br>สำรองเมื่อ ${esc(thDateTime(r.at))}<br>บิลรับซื้อ ${num(c.bills)} · ลูกค้า ${num(c.customers)} · ขาย ${num(c.sales)} · หลอม ${num(c.melts)} · ตั๋วจำนำ ${num(c.pawn_tickets)}</div>`;
    } catch (e) { if ($('#bvR')) $('#bvR').innerHTML = `<div class="banner ac-b ac-bad">${esc(bkErr(e.message))}</div>`; }
    busy(ev.target, false);
  };
}

// ---------------------------------------------------------------- more
function renderMore() {
  const items = [
    ['customers', 'ลูกค้า (ค้นหา / ประวัติ)', 'ทุกคน'],
    ['pin', 'บัญชีของฉัน (ชื่อจริง · PIN · ชื่อเล่น)', 'ทุกคน'],
    ...(isOwner() ? [['requests', `คำขอยกเลิกบิล${S.pendingReq ? ' 🔴 ' + S.pendingReq : ''}`, 'เจ้าของ'], ['todayprice', 'ตั้งราคาวันนี้ / เปลี่ยนราคาระหว่างวัน', 'เจ้าของ'], ['settings', 'ตั้งค่าราคา & ร้าน', 'เจ้าของ'], ['staff', 'จัดการพนักงาน', 'เจ้าของ'], ['audit', 'ประวัติการใช้งาน (ตรวจสอบ)', 'เจ้าของ']] : [])
  ];
  shell('เพิ่มเติม', `<div class="card list">${items.map(i => `<button class="list-row" data-go3="${i[0]}"><b>${i[1]}</b><span class="muted sm">${i[2]} ›</span></button>`).join('')}</div>
    <div class="card"><h2>เครื่องนี้</h2><p class="muted sm">เครื่อง ${esc(S.device.device_id)} · ${esc(S.device.name)} · เวอร์ชัน ${APP_VERSION}${DEMO ? ' · โหมดทดลอง' : ''}</p>
    <div class="row"><button class="btn ghost" id="testPrint">ทดสอบพิมพ์</button></div></div>
    <div class="card"><h2>อุปกรณ์คอมร้าน</h2><p class="muted sm">X-ray · สแกนนิ้ว · อ่านบัตร — ใช้ได้เฉพาะคอมที่เปิดโปรแกรม DD Helper</p>
    <div id="hwSt">${helperOn() ? '<p class="muted sm">เครื่องนี้เชื่อมไว้แล้ว</p>' : ''}</div>
    <div class="row"><button class="btn" id="hwTest">${helperOn() ? 'เช็กอุปกรณ์' : 'เชื่อมอุปกรณ์'}</button>${helperOn() ? '<button class="btn ghost" id="hwOff">เลิกเชื่อมเครื่องนี้</button>' : ''}</div></div>
    ${isOwner() ? '<div class="card"><h2>สำรองข้อมูล</h2><div id="bkCard"><p class="muted sm">กำลังตรวจ…</p></div></div>' : ''}
    <div class="card"><h2>แผ่นเซ็นชื่อ</h2>
    <label class="chk-row"><input type="checkbox" id="penOn" ${penOnly() ? 'checked' : ''}> <span>ปากกาใช้<b>เซ็นอย่างเดียว</b> กดปุ่มในแอปไม่ได้ (ใช้เมาส์กด)</span></label>
    <div id="penTest">แตะปากกาตรงนี้เพื่อทดสอบ</div></div>
    <div class="card"><h2>เครื่องพิมพ์ใบเสร็จ</h2>
    <label>ขนาดใบรับซื้อของเครื่องนี้<select id="paperSel"><option value="a4" ${paperA4() ? 'selected' : ''}>A4 เต็มแผ่น (เครื่องพิมพ์ทั่วไป เช่น Canon)</option><option value="58" ${paperA4() ? '' : 'selected'}>ใบเล็ก 58 มม.</option></select></label>
    <p class="muted sm">พิมพ์ผ่านบลูทูธจะเป็นใบเล็กเสมอ · ใบตีราคา ใบคืนก้อนทอง และตั๋วจำนำ ยังเป็นใบเล็ก</p>
    <label class="chk-row"><input type="checkbox" id="btOn" ${btOn() ? 'checked' : ''}> <span>พิมพ์ผ่าน<b>บลูทูธ</b> (เครื่อง Y58) — ไม่ต้องลงไดรเวอร์</span></label>
    <p class="muted sm" id="btSt">${navigator.bluetooth ? (BT.ch ? 'เชื่อมอยู่: ' + esc(load('dd_bt_name', '')) : (load('dd_bt_name', '') ? 'เครื่องที่ใช้ล่าสุด: ' + esc(load('dd_bt_name', '')) + ' (ยังไม่ได้เชื่อมรอบนี้)' : 'ยังไม่ได้เชื่อมเครื่องพิมพ์')) : 'เบราว์เซอร์นี้ไม่รองรับบลูทูธ — ใช้ Google Chrome'}</p>
    <div class="row"><button class="btn ghost" id="btPair">เชื่อมเครื่องพิมพ์บลูทูธ</button></div></div>`);
  $('#penOn').onchange = (e) => { store('dd_pen_only', e.target.checked); toast(e.target.checked ? 'ปากกาใช้เซ็นอย่างเดียว' : 'ปากกาใช้กดปุ่มได้'); };
  $('#penTest').onpointerdown = (e) => { const p = e.pointerType === 'pen'; e.currentTarget.className = p ? 'ok' : 'no'; e.currentTarget.textContent = p ? '✓ แอปรู้ว่าเป็นปากกา — ล็อกให้เซ็นอย่างเดียวได้' : 'แอปเห็นเป็นเมาส์ — ถ้าเมื่อกี้แตะด้วยปากกา ให้เปิด Windows Ink ในโปรแกรม VEIKK'; };
  $('#paperSel').onchange = (e) => { store('dd_paper', e.target.value); toast(e.target.value === 'a4' ? 'ใบรับซื้อเครื่องนี้: A4' : 'ใบรับซื้อเครื่องนี้: 58 มม.'); };
  $('#btOn').onchange = (e) => { store('dd_bt_print', e.target.checked); toast(e.target.checked ? 'ใช้การพิมพ์ผ่านบลูทูธ' : 'ใช้หน้าต่างพิมพ์ของ Chrome'); };
  $('#btPair').onclick = async () => { if (!navigator.bluetooth) return toast('ใช้ Google Chrome เพื่อเชื่อมบลูทูธ', 'err'); try { await btPick(); renderMore(); } catch (e) { if (e.name !== 'NotFoundError') toast('เชื่อมไม่สำเร็จ: ' + e.message, 'err'); } };
  $$('[data-go3]').forEach(b => b.onclick = () => b.dataset.go3 === 'todayprice' ? dailyPriceModal() : go(b.dataset.go3));
  $('#testPrint').onclick = () => printReceipt({ bill_no: 'TEST-0000', created_at: now().toISOString(), staff_code: me().code, customer: { name: 'ทดสอบพิมพ์', id_card: '1234567890123' }, items: [{ metal: 'gold', kind: 'ทดสอบ', pct: 96.5, weight: 1, price_per_g: 1000, amount: 1000 }], total: 1000, pay_cash: 1000, pay_transfer: 0 }, me());
  if ($('#hwOff')) $('#hwOff').onclick = () => { store('dd_helper_on', null); renderMore(); };
  if ($('#bkCard')) renderBk();
  $('#hwTest').onclick = async (ev) => {
    busy(ev.target, true);
    try {
      const r = await helperGet('/status', 30000); store('dd_helper_on', true);
      const row = (ok, n, t) => `<div class="hw-row"><b class="${ok ? 'okc' : 'bad'}">${ok ? '✓' : '✕'}</b><span>${n}</span><span class="muted sm">${esc(t)}</span></div>`;
      $('#hwSt').innerHTML = row(r.xrf, 'เครื่อง X-ray', r.xrf ? 'เจอไฟล์ผลตรวจ' : XR_ERR.NO_XRF) + row(r.finger === 'OK', 'เครื่องสแกนนิ้ว', r.finger === 'OK' ? 'พร้อมใช้' : FP_ERR[r.finger] || r.finger || '') + row(!!r.reader, 'เครื่องอ่านบัตร', r.reader || 'ไม่พบเครื่อง — เช็กสาย USB');
    } catch (e) { $('#hwSt').innerHTML = '<div class="banner warn">ไม่พบ DD Helper — เปิดโปรแกรมก่อน และถ้าเบราว์เซอร์ถามสิทธิ์ให้กด "อนุญาต"</div>'; }
    busy(ev.target, false);
  };
}

// ---------------------------------------------------------------- ชื่อจริง-นามสกุล (บังคับกรอก)
function nameModal() {
  if (!needName() || $('#nmFirst')) return;
  modal(`<h2>กรอกชื่อ-นามสกุลของคุณ</h2>
    <p class="muted sm">${esc(me().code)} · ${esc(me().nickname)} — ใช้พิมพ์ในช่อง "ผู้รับซื้อ" ของใบรับซื้อทุกใบที่คุณทำ ต้องกรอกก่อนเริ่มใช้งาน</p>
    <div class="grid2"><label>ชื่อจริง *<input id="nmFirst" autocomplete="off" maxlength="60" autofocus></label><label>นามสกุล *<input id="nmLast" autocomplete="off" maxlength="60"></label></div>
    <button class="btn gold block" id="nmOk">บันทึก แล้วเริ่มใช้งาน</button>
    <p class="muted sm center-t" style="margin-top:8px">แก้ภายหลังได้ที่ เพิ่มเติม → บัญชีของฉัน</p>`, { sticky: true });
  $('#nmLast').onkeydown = (e) => { if (e.key === 'Enter') $('#nmOk').click(); };
  $('#nmOk').onclick = async (ev) => {
    const f = $('#nmFirst').value.trim(), l = $('#nmLast').value.trim();
    if (!f || !l) return toast('กรอกทั้งชื่อจริงและนามสกุล', 'err');
    busy(ev.target, true);
    try { await saveMyName(f, l); closeModal(); toast('บันทึกชื่อแล้ว'); if (needSig()) sigGate(); }
    catch (e) { toast(S.online ? errText(e) : 'ต้องออนไลน์เพื่อบันทึกชื่อ', 'err'); busy(ev.target, false); }
  };
}
async function saveMyName(f, l) {
  const r = await api('set_my_fullname', { p_token: S.session.token, p_first: f, p_last: l });
  S.session.staff.first_name = r.first_name; S.session.staff.last_name = r.last_name; saveSession(S.session);
  const x = (S.staffList || []).find(z => z.code === me().code); if (x) { x.full_name = r.first_name + ' ' + r.last_name; store('dd_staff_list', S.staffList); }
}

// ---------------------------------------------------------------- ลายเซ็นฝั่งร้าน (บังคับทุกคน · เจ้าตัวตั้งเอง)
// S.settings.staff_sigs = { รหัส: { img, at } } · แก้ได้เฉพาะของตัวเองผ่าน set_my_signature
const sigOf = (code) => { const x = ((S.settings || {}).staff_sigs || {})[code]; return x && x.img ? x : null; };
const needSig = () => !!(S.session && S.session.token && S.setFresh && !sigOf(me().code));
async function saveMySig(img) {
  const x = await api('set_my_signature', { p_token: S.session.token, p_img: img });
  S.settings.staff_sigs = { ...(S.settings.staff_sigs || {}), [me().code]: x }; store('dd_settings', S.settings);
}
function sigGate(change) {
  if ($('#sigGate') || (!change && !needSig())) return;
  const w = document.createElement('div'); w.className = 'modal-wrap'; w.id = 'sigGate'; document.body.appendChild(w);
  let img = null;
  const draw = () => {
    w.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h2>${change ? 'เปลี่ยนลายเซ็นของคุณ' : 'ตั้งลายเซ็นของคุณก่อนเริ่มใช้งาน'}</h2>
      <p class="muted sm">${esc(staffFull(me().code) || fullNameOf(me()) || me().nickname)} (${esc(me().code)}) · ตั้งครั้งเดียว ระบบจะดึงไปใส่ในเอกสารที่คุณกดยืนยันเซ็น · ต้องเป็นลายเซ็นของคุณเองเท่านั้น</p>
      ${img ? `<div class="sg-box"><img src="${img}" alt="ลายเซ็นของคุณ"></div>` : '<div class="sg-box empty">ยังไม่มีลายเซ็น</div>'}
      <div class="grid2"><button class="btn ghost" id="sgPad">✍️ เซ็นบนจอ / แผ่นเซ็น</button><label class="btn ghost sg-up">📁 อัปโหลดรูปลายเซ็น<input type="file" id="sgFile" accept="image/*" hidden></label></div>
      <p class="muted sm">รูปที่อัปโหลด: เซ็นด้วยปากกาสีเข้มบนกระดาษขาวไม่มีเส้น ถ่ายให้เห็นเฉพาะลายเซ็น</p>
      <button class="btn gold block" id="sgOk" ${img ? '' : 'disabled'}>ใช้ลายเซ็นนี้</button>
      <button class="btn ghost block" id="sgOut" style="margin-top:8px">${change ? 'ยกเลิก' : 'ออกจากระบบ'}</button></div>`;
    $('#sgPad').onclick = () => { const o = { customer: { name: staffFull(me().code) || me().nickname } }; signaturePad(() => { img = o.signature; draw(); }, { obj: o, title: 'ลายเซ็นของคุณ', desc: me().code, amount: null, staff: true }); };
    $('#sgFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { img = await sigFromPhoto(f); draw(); } catch (er) { toast(er.message === 'SIG_READ' ? 'อ่านลายเซ็นจากรูปไม่ออก — ใช้รูปพื้นขาว ปากกาสีเข้ม' : 'เปิดรูปไม่ได้ — ใช้ไฟล์ JPG หรือ PNG', 'err'); } };
    $('#sgOut').onclick = () => { if (change) w.remove(); else logout(); };
    $('#sgOk').onclick = async (ev) => {
      busy(ev.target, true);
      try { await saveMySig(img); w.remove(); toast('บันทึกลายเซ็นแล้ว'); if (change) { if (S.screen === 'pin') renderPin(); } else go(S.screen === 'login' ? 'buy' : S.screen); }
      catch (e) { if (e.message === 'SESSION_INVALID') { w.remove(); return sessionExpired(); } toast(isNet(e) ? 'ต้องออนไลน์เพื่อบันทึกลายเซ็น' : errText(e), 'err'); busy(ev.target, false); }
    };
  };
  draw();
}
// รูปถ่ายลายเซ็นบนกระดาษ → ตัดพื้นออก เหลือเฉพาะหมึก แล้วครอบให้พอดี
async function sigFromPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('IMG')); i.src = url; });
    const k = Math.min(1, 1200 / Math.max(im.width, im.height)), W = Math.max(1, Math.round(im.width * k)), H = Math.max(1, Math.round(im.height * k));
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const c = mk(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H), px = d.data, L = new Float32Array(W * H);
    for (let i = 0; i < L.length; i++) L[i] = px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11;
    // ความสว่างของกระดาษรอบๆ (ค่าสว่างสุดในแต่ละช่อง) กันเงา/แสงไม่เท่ากัน
    const B = Math.max(16, Math.round(Math.max(W, H) / 24)), gw = Math.ceil(W / B), gh = Math.ceil(H / B), bg = new Float32Array(gw * gh);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = (y / B | 0) * gw + (x / B | 0); if (L[y * W + x] > bg[j]) bg[j] = L[y * W + x]; }
    const paper = (x, y) => { const fx = Math.min(gw - 1, Math.max(0, x / B - .5)), fy = Math.min(gh - 1, Math.max(0, y / B - .5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      return (bg[y0 * gw + x0] * (1 - ax) + bg[y0 * gw + x1] * ax) * (1 - ay) + (bg[y1 * gw + x0] * (1 - ax) + bg[y1 * gw + x1] * ax) * ay; };
    const rows = new Uint32Array(H), cols = new Uint32Array(W); let ink = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = Math.max(0, Math.min(1, (.8 - L[i] / Math.max(40, paper(x, y))) / .2));
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0; px[i * 4 + 3] = Math.round(a * 255); if (a > .5) { ink++; rows[y]++; cols[x]++; } }
    if (ink < W * H * .0008 || ink > W * H * .3) throw new Error('SIG_READ');
    const edge = (a, n) => { const cut = n; let i = 0, j = a.length - 1, t = 0; while (i < j && (t += a[i]) < cut) i++; t = 0; while (j > i && (t += a[j]) < cut) j--; return [i, j]; };
    const cut = ink * .002, [y0, y1] = edge(rows, cut), [x0, x1] = edge(cols, cut); if (x1 - x0 < 20 || y1 - y0 < 8) throw new Error('SIG_READ');
    g.putImageData(d, 0, 0);
    const P = 6, bw = x1 - x0 + P * 2, bh = y1 - y0 + P * 2, z = Math.min(1, 600 / bw, 220 / bh), o = mk(Math.ceil(bw * z), Math.ceil(bh * z)), q = o.getContext('2d');
    q.imageSmoothingQuality = 'high'; q.drawImage(c, x0 - P, y0 - P, bw, bh, 0, 0, o.width, o.height);
    const out = o.toDataURL('image/png'); if (out.length > 190000) throw new Error('SIG_READ'); return out;
  } finally { URL.revokeObjectURL(url); }
}
// กดยืนยันเซ็นก่อนออกเอกสารทุกครั้ง · ดึงลายเซ็นที่ตั้งไว้มาใช้ → { img, at } หรือ null ถ้ายกเลิก
async function staffSign(code, { doc, desc = '', amount = null, role = 'ผู้รับซื้อ' }) {
  if (!sigOf(code) && S.online && S.session.token) { try { const r = await api('get_settings', { p_token: S.session.token }); applySettings(r.settings, r.server_time); } catch (e) { } }
  const x = sigOf(code), who = staffFull(code) || code;
  if (!x) { if (code === me().code && S.session.token) sigGate(); toast(code === me().code ? 'ตั้งลายเซ็นของคุณก่อน (ต้องออนไลน์)' : `${code} ยังไม่ได้ตั้งลายเซ็น — ให้ ${code} เข้าระบบเพื่อตั้งก่อน`, 'err'); return null; }
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'modal-wrap'; w.id = 'staffSign';
    w.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true"><h2>ยืนยันเซ็น${esc(doc)}</h2>
      <p>${desc ? esc(desc) : ''}${amount != null ? `<br><b class="ss-amt">${money(amount)} บาท</b>` : ''}</p>
      <div class="sg-box"><img src="${x.img}" alt="ลายเซ็น"></div><p class="center-t"><b>(${esc(who)})</b><br><span class="muted sm">${esc(role)} · ${esc(code)}</span></p>
      <p class="muted sm">กดยืนยัน = คุณตรวจรายการแล้ว และลงลายเซ็นนี้ในเอกสาร</p>
      <div class="row end"><button class="btn ghost" id="ssNo">ยังไม่เซ็น</button><button class="btn gold" id="ssYes">✓ ยืนยันเซ็น</button></div></div>`;
    document.body.appendChild(w); const end = (v) => { w.remove(); res(v); };
    $('#ssNo').onclick = () => end(null); $('#ssYes').onclick = () => end({ img: x.img, at: now().toISOString() });
  });
}

// ---------------------------------------------------------------- change PIN
function renderPin() {
  const len = me().role === 'owner' ? 6 : 4;
  shell('บัญชีของฉัน', `<div class="card narrow">
    ${me().must_change_pin ? '<div class="banner warn">ต้องเปลี่ยน PIN ชั่วคราวก่อนเริ่มใช้งาน — PIN ใหม่จะรู้แค่คุณคนเดียว</div>' : ''}
    <label>PIN ปัจจุบัน<input id="p0" type="password" inputmode="numeric" maxlength="${len}"></label>
    <label>PIN ใหม่ (${len} หลัก)<input id="p1" type="password" inputmode="numeric" maxlength="${len}"></label>
    <label>ใส่ PIN ใหม่อีกครั้ง<input id="p2" type="password" inputmode="numeric" maxlength="${len}"></label>
    <button class="btn block" id="pgo">เปลี่ยน PIN</button></div>
    <div class="card narrow"><h2>ชื่อจริง-นามสกุล</h2><p class="muted sm">พิมพ์ในช่อง "ผู้รับซื้อ" ของใบรับซื้อ</p>
      <div class="grid2"><label>ชื่อจริง *<input id="fn1" value="${esc(me().first_name || (staffFull(me().code) || '').split(' ')[0] || '')}" maxlength="60"></label><label>นามสกุล *<input id="fn2" value="${esc(me().last_name || (staffFull(me().code) || '').split(' ').slice(1).join(' ') || '')}" maxlength="60"></label></div>
      <button class="btn ghost block" id="fngo">บันทึกชื่อจริง</button></div>
    <div class="card narrow"><h2>ลายเซ็นของฉัน</h2>${sigOf(me().code) ? `<div class="sg-box"><img src="${sigOf(me().code).img}" alt="ลายเซ็นของฉัน"></div>` : '<p class="muted sm">ยังไม่มีลายเซ็น</p>'}
      <button class="btn ghost block" id="sgChange">${sigOf(me().code) ? 'เปลี่ยนลายเซ็น' : 'ตั้งลายเซ็น'}</button><p class="muted sm">เอกสารที่เซ็นไปแล้วไม่เปลี่ยนตาม</p></div>
    <div class="card narrow"><label>ชื่อเล่นที่แสดงหลังรหัส<input id="nn" value="${esc(me().nickname)}" maxlength="20"></label><button class="btn ghost block" id="ngo">บันทึกชื่อเล่น</button></div>`);
  $('#pgo').onclick = async (ev) => {
    if (!S.session.token) return toast('ต้องออนไลน์เพื่อเปลี่ยน PIN', 'err');
    const p0 = $('#p0').value, p1 = $('#p1').value;
    if (p1 !== $('#p2').value) return toast('PIN ใหม่สองช่องไม่ตรงกัน', 'err');
    if (!new RegExp(`^\\d{${len}}$`).test(p1)) return toast(`PIN ต้องเป็นตัวเลข ${len} หลัก`, 'err');
    busy(ev.target, true);
    try { await api('change_pin', { p_token: S.session.token, p_old: p0, p_new: p1 }); await setVerifier(me().code, p1); S.session.staff.must_change_pin = false; saveSession(S.session); toast('เปลี่ยน PIN แล้ว'); go(isOwner() ? 'bills' : 'buy'); }
    catch (e) { toast(errText(e), 'err'); busy(ev.target, false); }
  };
  $('#sgChange').onclick = () => { if (!S.session.token) return toast('ต้องออนไลน์เพื่อเปลี่ยนลายเซ็น', 'err'); sigGate(true); };
  $('#fngo').onclick = async (ev) => {
    const f = $('#fn1').value.trim(), l = $('#fn2').value.trim();
    if (!f || !l) return toast('กรอกทั้งชื่อจริงและนามสกุล', 'err');
    if (!S.session.token) return toast('ต้องออนไลน์เพื่อบันทึกชื่อ', 'err');
    busy(ev.target, true); try { await saveMyName(f, l); toast('บันทึกชื่อแล้ว'); } catch (e) { toast(errText(e), 'err'); } busy(ev.target, false);
  };
  $('#ngo').onclick = async () => {
    const n = $('#nn').value.trim(); if (!n) return;
    try { await api('set_my_nickname', { p_token: S.session.token, p_nickname: n }); S.session.staff.nickname = n; saveSession(S.session); toast('บันทึกแล้ว'); renderPin(); } catch (e) { toast(errText(e), 'err'); }
  };
}

// ---------------------------------------------------------------- settings (owner)
let setTab = 'prices';
// ---------- ตั้งค่าแจ้งเตือน LINE OA ----------
const LINE_ST = { OK: '✅ ส่งสำเร็จ', NO_TOKEN: 'ยังไม่ได้ใส่ Channel access token', OFF: 'ปิดการแจ้งเตือนอยู่', BAD_TOKEN: '❌ Token ไม่ถูกต้อง — คัดลอกใหม่จาก LINE Developers',
  QUOTA: '❌ ข้อความเกินโควตาของเดือนนี้', SEND_FAIL: '❌ ส่งไม่ได้ — เซิร์ฟเวอร์ติดต่อ LINE ไม่ได้' };
async function lineTab() {
  const box = $('#lineBox'); if (!box) return;
  if (DEMO || !S.session.token) { box.innerHTML = '<div class="card"><p class="muted">ใช้ได้เมื่อเชื่อม Supabase และออนไลน์อยู่</p></div>'; return; }
  let c; try { c = await api('line_get', { p_token: S.session.token }); } catch (e) { box.innerHTML = `<div class="card"><p class="bad">${esc(errText(e))}</p><p class="muted sm">ถ้าขึ้นว่าไม่พบฟังก์ชัน ให้รัน schema.sql ตัวใหม่ใน Supabase ก่อน</p></div>`; return; }
  if (!$('#lineBox')) return;
  const ev = c.events || {}, st = c.last_status ? `${LINE_ST[c.last_status] || c.last_status} · ${thDateTime(c.last_at)}` : 'ยังไม่เคยส่ง';
  box.innerHTML = `<div class="card"><div class="card-h"><h2>แจ้งเตือนเจ้าของผ่าน LINE</h2><span class="muted sm">ส่งล่าสุด: ${esc(st)}</span></div>
    ${c.http_ok ? '' : '<div class="banner warn" style="display:block">เซิร์ฟเวอร์ยังส่งข้อมูลออกไม่ได้ — ไปที่ Supabase → Database → Extensions ค้นหา http แล้วเปิด จากนั้นรัน schema.sql อีกครั้ง</div>'}
    <label class="switch"><input type="checkbox" id="lnEn" ${c.enabled ? 'checked' : ''}> <b>เปิดการแจ้งเตือน LINE</b></label>
    <label>Channel access token (long-lived)<input id="lnTok" type="password" autocomplete="off" placeholder="${c.has_token ? 'ใส่แล้ว ' + esc(c.token_hint) + ' — เว้นว่างไว้ถ้าไม่เปลี่ยน' : 'วางจาก LINE Developers → Messaging API'}"></label>
    <p class="muted sm">Token เก็บไว้ในเซิร์ฟเวอร์ส่วนที่แอปอ่านไม่ได้ พนักงานและเครื่องอื่นมองไม่เห็น</p>
    <label>ส่งถึงใคร</label>
    <label class="switch"><input type="radio" name="lnTo" value="all" ${c.to ? '' : 'checked'}> ทุกคนที่แอดเพื่อน OA นี้ <span class="muted sm">(แนะนำ — ใช้ OA แยกสำหรับแจ้งเตือน ให้แอดเฉพาะเจ้าของ)</span></label>
    <label class="switch"><input type="radio" name="lnTo" value="ids" ${c.to ? 'checked' : ''}> เฉพาะ User ID ที่ระบุ</label>
    <input id="lnIds" placeholder="U1234… (ถ้าหลายคน คั่นด้วย ,)" value="${esc(c.to || '')}" style="${c.to ? '' : 'display:none'}">
    <label>แจ้งเตือนเมื่อ</label>
    <label class="switch"><input type="checkbox" id="lnCancel" ${ev.cancel_request !== false ? 'checked' : ''}> พนักงานขออนุมัติยกเลิกบิล</label>
    <div class="row"><button class="btn gold" id="lnSave">บันทึก</button><button class="btn ghost" id="lnTest">ส่งข้อความทดสอบ</button></div></div>`;
  $$('[name=lnTo]').forEach(r => r.onchange = () => { $('#lnIds').style.display = $('[name=lnTo]:checked').value === 'ids' ? '' : 'none'; });
  $('#lnSave').onclick = async (e) => {
    const ids = $('[name=lnTo]:checked').value === 'ids' ? $('#lnIds').value.split(',').map(x => x.trim()).filter(Boolean) : [];
    if (ids.some(x => !/^U[0-9a-f]{32}$/.test(x))) return toast('User ID ต้องขึ้นต้นด้วย U และยาว 33 ตัวอักษร', 'err');
    if ($('#lnEn').checked && !c.has_token && !$('#lnTok').value.trim()) return toast('ใส่ Channel access token ก่อน', 'err');
    busy(e.target, true);
    try {
      await api('line_save', { p_token: S.session.token, p_channel_token: $('#lnTok').value.trim() || null, p_enabled: $('#lnEn').checked,
        p_to: ids.join(','), p_events: { cancel_request: $('#lnCancel').checked }, p_app_url: location.origin + location.pathname });
      toast('บันทึกแล้ว'); lineTab();
    } catch (er) { toast(errText(er), 'err'); busy(e.target, false); }
  };
  $('#lnTest').onclick = async (e) => {
    busy(e.target, true);
    try { const r = await api('line_test', { p_token: S.session.token }); toast(LINE_ST[r.status] || r.status, r.status === 'OK' ? '' : 'err'); lineTab(); }
    catch (er) { toast(errText(er), 'err'); busy(e.target, false); }
  };
}
const bdState = (x) => x.on === false ? ['ปิดไว้', ''] : x.to && x.to < bkkDate() ? ['หมดเขตแล้ว', 'bad'] : x.from && x.from > bkkDate() ? ['รอวันเริ่ม', 'warn'] : ['กำลังขึ้นจอ', 'ok'];
function boardItem(i) {
  const list = () => deepCopy((S.settings.board || {}).items || []), x = i < 0 ? { type: 'promo', title: '', detail: '', from: '', to: '', on: true } : list()[i]; if (!x) return;
  modal(`<h2>${i < 0 ? 'เพิ่ม' : 'แก้'}โปรโมชั่น / ประกาศ</h2>
    <label>ประเภท<select id="biT"><option value="promo" ${x.type !== 'notice' ? 'selected' : ''}>โปรโมชั่น</option><option value="notice" ${x.type === 'notice' ? 'selected' : ''}>ประกาศ</option></select></label>
    <label>หัวข้อ * <span class="muted sm">(สั้นๆ ไม่เกิน 2 บรรทัด)</span><textarea id="biH" rows="2" maxlength="100">${esc(x.title)}</textarea></label>
    <label>รายละเอียด / เงื่อนไข<textarea id="biD" rows="3" maxlength="200">${esc(x.detail || '')}</textarea></label>
    <div class="grid2"><label>วันเริ่ม<input id="biF" type="date" value="${esc(x.from || '')}"></label><label>วันจบ<input id="biE" type="date" value="${esc(x.to || '')}"></label></div>
    <p class="muted sm">ไม่ใส่วันเริ่ม = ขึ้นเลย · ไม่ใส่วันจบ = ขึ้นจนกว่าจะปิดเอง</p>
    <label class="switch"><input type="checkbox" id="biO" ${x.on !== false ? 'checked' : ''}> เปิดใช้</label>
    <div class="row end">${i < 0 ? '' : '<button class="btn ghost danger-t" id="biX">ลบ</button>'}<button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="biS">บันทึก</button></div>`, { sticky: true });
  const put = async (l, btn) => {
    if (!S.online || !S.session.token) return toast('ต้องออนไลน์เพื่อบันทึก', 'err');
    const v = { ...(S.settings.board || {}), items: l }; busy(btn, true);
    try { await api('save_setting', { p_token: S.session.token, p_key: 'board', p_value: v }); S.settings.board = v; store('dd_settings', S.settings); closeModal(); toast('บันทึกแล้ว จอจะเปลี่ยนใน 30 วินาที'); renderSettings(); }
    catch (e) { busy(btn, false); toast(errText(e), 'err'); }
  };
  $('#biS').onclick = (ev) => {
    const n = { type: $('#biT').value, title: $('#biH').value.trim(), detail: $('#biD').value.trim(), from: $('#biF').value, to: $('#biE').value, on: $('#biO').checked };
    if (!n.title) return toast('ใส่หัวข้อ', 'err');
    if (n.from && n.to && n.to < n.from) return toast('วันจบต้องไม่ก่อนวันเริ่ม', 'err');
    const l = list(); if (i < 0) { if (l.length >= 5) return toast('ใส่ได้สูงสุด 5 อัน', 'err'); l.push(n); } else l[i] = n; put(l, ev.target);
  };
  if ($('#biX')) $('#biX').onclick = (ev) => { if (!confirm('ลบรายการนี้?')) return; const l = list(); l.splice(i, 1); put(l, ev.target); };
}
function renderSettings() {
  if (!isOwner()) return go('buy');
  const st = deepCopy(S.settings), P = st.prices, shop = st.shop, rc = st.receipt || {};
  const tabs = [['prices', 'ราคา'], ['shop', 'ข้อมูลร้าน'], ['receipt', 'ใบรับซื้อ'], ['cancel', 'ยกเลิกบิล'], ['melt', 'หลอม'], ['sale', 'ขาย · ลิ้นชัก · สิทธิ์ดู'], ['line', 'LINE แจ้งเตือน'], ['board', 'จอราคา']];
  let body = '';
  if (setTab === 'prices') {
    body = `<div class="card">
      <div class="card-h"><h2>ราคารับซื้อ (บาท/กรัม)</h2><span class="muted sm">อัปเดตล่าสุด ${P.date ? esc(P.date) : '—'}</span></div>
      <label class="switch"><input type="checkbox" id="assoc" ${P.assoc_mode ? 'checked' : ''}> ใช้ราคาสมาคมเป็นราคา 96.5%</label>
      <label>ราคาสมาคม รับซื้อทองรูปพรรณ 96.5% (บาทละ)<input id="assocP" inputmode="decimal" value="${esc(P.assoc_buy_per_baht || '')}"></label>
      <p class="muted sm" id="assocCalc"></p>
      <label>ถ้า % อยู่ระหว่างขั้น<select id="rule"><option value="lower" ${P.rule !== 'avg' ? 'selected' : ''}>ใช้ราคาขั้นที่ต่ำกว่า (ปลอดภัย)</option><option value="avg" ${P.rule === 'avg' ? 'selected' : ''}>เฉลี่ยตามสัดส่วนระหว่างขั้น</option></select></label>
      <label>ขาดจากขั้นบนไม่เกินกี่ % ให้ใช้ราคาขั้นบน (0 = ไม่ปัด)<input id="snapTol" inputmode="decimal" value="${esc(P.snap_tol == null ? 0.2 : P.snap_tol)}"></label>
      <p class="muted sm">เช่น ตั้ง 0.2 → วัดได้ 96.43% คิดราคาขั้น 96.5% · ในใบรับซื้อและสต๊อกยังเก็บ % จริงที่วัดได้</p>
      <label>ปัดเศษยอดเงินลงทีละ<select id="round">${[1, 5, 10, 50, 100].map(v => `<option ${num(P.round) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
    <div class="card"><div class="card-h"><h2>สูตรราคาทองอัตโนมัติ</h2></div>
      <label class="switch"><input type="checkbox" id="autoOn" ${P.auto && P.auto.on ? 'checked' : ''}> คิดราคาทองทุกขั้นให้เอง จากราคาสมาคมของวัน</label>
      <div class="grid3"><label>ผู้ซื้อต่อจ่ายกี่ %<input id="auPay" inputmode="decimal" placeholder="เช่น 99" value="${esc(P.auto ? P.auto.pay : '')}"></label>
        <label>กำไรร้าน (%)<input id="auProfit" inputmode="decimal" placeholder="เช่น 2" value="${esc(P.auto ? P.auto.profit : '')}"></label>
        <label>ค่าหลอม (บาท/กรัม)<input id="auMelt" inputmode="decimal" placeholder="เช่น 5" value="${esc(P.auto ? P.auto.melt : '')}"></label></div>
      <p class="muted sm" id="auPrev"></p></div>
    ${metalEntries(P.metals).map(([k, m]) => { const au = k === 'gold' && P.auto && P.auto.on, el = metalEl(k, m); return `<div class="card" data-metalcard="${k}"><div class="card-h"><h2>${esc(m.label)} <span class="pill">${el ? 'X-ray: ' + esc(el) : 'ไม่ใช้ X-ray'}</span></h2><span><button class="btn sm ghost" data-addtier="${k}">+ เพิ่มขั้น %</button>${k === 'gold' ? '' : ` <button class="btn sm ghost danger-t" data-rmmetal="${k}">ลบ${esc(m.label)}</button>`}</span></div>
      <table class="tbl"><thead><tr><th>%</th><th>บาท/กรัม</th><th></th></tr></thead><tbody>
      ${(m.tiers || []).map((t, i) => `<tr><td><input data-m="${k}" data-i="${i}" data-f="pct" inputmode="decimal" value="${t.pct}"></td><td><input data-m="${k}" data-i="${i}" data-f="price" inputmode="decimal" value="${au ? autoPrice(P, t.pct) || '' : t.price}" ${au ? 'readonly class="auto" title="คิดจากสูตรอัตโนมัติ"' : ''}></td><td><button class="x" data-rm="${k}:${i}">✕</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">ยังไม่มีราคา — ระบบให้พนักงานใส่ราคาเอง</td></tr>'}
      </tbody></table>
      <label>ประเภทสินค้า (คั่นด้วย ,)<input data-kinds="${k}" value="${esc((m.kinds || []).join(', '))}"></label></div>`; }).join('')}
    <div class="card"><div class="card-h"><h2>เพิ่มโลหะ / ธาตุอื่น</h2><button class="btn sm" id="addMetal">+ เพิ่มโลหะ</button></div>
      ${Object.entries(P.metals).some(x => x[1].off) ? `<p class="muted sm">ที่ลบไว้ — บิลและสต๊อกเก่ายังแสดงชื่อปกติ</p><div class="chips">${metalEntries(P.metals, true).filter(x => x[1].off).map(([k, m]) => `<button data-backmetal="${k}">↺ กู้คืน ${esc(m.label)}</button>`).join('')}</div>` : '<p class="muted sm">เช่น แพลเลเดียม โรเดียม ทองแดง — ตั้งราคาแต่ละ % เองได้ และดึง % จาก X-ray ได้</p>'}</div>
    <div id="badP"></div>
    <button class="btn gold block xl" id="saveP">บันทึกราคาวันนี้</button>`;
  } else if (setTab === 'shop') {
    body = `<div class="card">
      <div class="logo-up">${shop.logo ? `<img src="${shop.logo}" alt="">` : '<span class="logo xl">DD</span>'}<div><label class="btn ghost sm">อัปโหลดโลโก้<input type="file" id="logo" accept="image/*" hidden></label>${shop.logo ? '<button class="btn ghost sm" id="rmLogo">ลบโลโก้</button>' : ''}<p class="muted sm">ใช้บนหน้าจอและใบรับซื้อ (ขาวดำจะชัดที่สุด)</p></div></div>
      ${[['name', 'ชื่อร้าน'], ['name2', 'ชื่อรอง'], ['branch', 'สาขา'], ['address', 'ที่อยู่'], ['phone', 'โทร'], ['line', 'LINE'], ['footer', 'ข้อความท้ายใบ']].map(([f, l]) => `<label>${l}<input data-shop="${f}" value="${esc(shop[f] || '')}"></label>`).join('')}
      <button class="btn gold block" id="saveShop">บันทึกข้อมูลร้าน</button></div>`;
  } else if (setTab === 'board') {
    const bd = Object.assign({ assoc: true, shop: true, promo: '', items: [] }, S.settings.board || {}), url = new URL('board.html', location.href).href.split('?')[0], fresh = P.date === bkkDate();
    body = `<div class="card"><div class="card-h"><h2>จอโชว์ราคาบนทีวี</h2></div>
      <label class="switch"><input type="checkbox" id="bdA" ${bd.assoc ? 'checked' : ''}> ราคาสมาคมค้าทองคำ (อัปเดตเอง)</label>
      <label class="switch"><input type="checkbox" id="bdS" ${bd.shop ? 'checked' : ''}> ราคารับซื้อของร้าน บาท/กรัม ตาม %</label>
      <p class="muted sm">เปิดทั้งสองอย่าง จอจะสลับทุก 12 วินาที · แก้ราคาในแอปแล้วจอเปลี่ยนเองใน 30 วินาที</p>
      ${bd.shop && !fresh ? '<div class="banner warn"><span>วันนี้ยังไม่ได้ตั้งราคา — จอจะซ่อนราคาร้านไว้จนกว่าจะตั้งราคาวันนี้</span></div>' : ''}
      <label>ข้อความโปรโมชั่นล่างจอ<input id="bdP" maxlength="60" value="${esc(bd.promo || '')}" placeholder="รับซื้อ หลอม ตรวจ % ทองด้วย X-ray"></label>
      <button class="btn gold block" id="saveBd">บันทึก</button></div>
      <div class="card"><div class="card-h"><h2>โปรโมชั่น / ประกาศ เต็มจอ</h2>${bd.items.length < 5 ? '<button class="btn sm gold" id="bdAdd">+ เพิ่ม</button>' : '<span class="muted sm">ครบ 5 อันแล้ว</span>'}</div>
      <p class="muted sm">ขึ้นสลับกับหน้าราคาทีละอัน · ถึงวันเริ่มขึ้นเอง พ้นวันจบหายเอง</p>
      <div class="list">${bd.items.map((x, i) => { const st = bdState(x); return `<div class="list-row"><button class="linkish grow" style="text-align:left" data-bded="${i}"><b>${esc(String(x.title).replace(/\n/g, ' '))}</b><br><span class="muted sm">${x.type === 'notice' ? 'ประกาศ' : 'โปรโมชั่น'}${x.from || x.to ? ' · ' + (x.from ? shortTh(x.from) : '') + ' – ' + (x.to ? shortTh(x.to) : 'ไม่มีกำหนด') : ''}</span></button><span class="pill ${st[1]}">${st[0]}</span></div>`; }).join('') || '<p class="muted center-t">ยังไม่มี</p>'}</div></div>
      <div class="card"><h2>ลิงก์สำหรับเปิดในทีวี</h2><p style="word-break:break-all"><b>${esc(url)}</b></p>
      <p class="muted sm">ใครมีลิงก์นี้ก็ดูราคาบนจอได้ แต่แก้อะไรไม่ได้ และไม่เห็นข้อมูลลูกค้าหรือสูตรกำไร</p>
      <div class="row"><button class="btn ghost" id="bdCopy">คัดลอกลิงก์</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">เปิดดูตัวอย่าง</a></div></div>`;
  } else if (setTab === 'sale') {
    const sc = saleCfg(), sv = Object.assign({ sales: false, profit: false, pending: false }, (S.settings && S.settings.staff_view) || {});
    body = `<div class="card"><div class="card-h"><h2>สิทธิ์การขาย</h2></div>
      <label class="switch"><input type="checkbox" id="slStaff" ${sc.staff_can_sell ? 'checked' : ''}> <b>อนุญาตให้พนักงานบันทึกการขายและรับเงิน</b></label>
      <p class="muted sm">ปิดไว้ = บันทึกการขายได้เฉพาะเจ้าของ · ยกเลิกการขายได้เฉพาะเจ้าของเสมอ</p>
      <button class="btn gold block" id="saveSl">บันทึก</button></div>
      <div class="card"><div class="card-h"><h2>เงินสดในลิ้นชัก</h2></div>
      <label>เงินตั้งต้นในลิ้นชักทุกวัน (บาท)<input id="drFloat" inputmode="decimal" value="${esc(((S.settings && S.settings.drawer) || {}).float ?? 50000)}"></label>
      <p class="muted sm">เงินสดในลิ้นชักเริ่มวันละเท่านี้ทุกวัน แล้วลดลงทุกครั้งที่จ่ายรับซื้อเป็นเงินสด (ยืนยันด้วย PIN) และค่าหลอม/ค่าขนส่ง/ค่าใช้จ่ายการขาย · เพิ่มขึ้นเมื่อขายได้เงินสด · ตอนยืนยันบิลจะเห็นยอดเงินสดคงเหลือ และเตือนถ้าเงินในลิ้นชักไม่พอ</p>
      <button class="btn gold block" id="saveDr">บันทึก</button></div>
      <div class="card"><div class="card-h"><h2>🎫 ตั๋วจำนำ</h2></div>
      <div class="f2"><label>ส่วนต่างร้าน (% ของมูลค่าทอง)<input id="pwMargin" inputmode="decimal" value="${esc(pawnCfg().margin_pct)}"></label><label>ดอกเบี้ยเริ่มต้น/เดือน (%)<input id="pwInt" inputmode="decimal" value="${esc(pawnCfg().interest_pct)}"></label></div>
      <label>รายชื่อโรงรับจำนำ (คั่นด้วย ,)<input id="pwShopsIn" value="${esc(pawnCfg().shops.join(', '))}"></label>
      <p class="muted sm">ใช้คำนวณ "แนะนำจ่ายลูกค้า" = มูลค่าทองวันนี้ − เงินต้น − ดอกเบี้ยถึงวันไถ่ − ส่วนต่างร้าน · แก้ยอดจริงได้ทุกครั้ง · ดอกเบี้ยแก้ได้ในแต่ละตั๋ว</p>
      <button class="btn gold block" id="savePw">บันทึก</button></div>
      <div class="card"><div class="card-h"><h2>สิ่งที่พนักงานเห็นในหน้าสรุป</h2></div>
      <label class="switch"><input type="checkbox" id="svSales" ${sv.sales ? 'checked' : ''}> <b>ยอดขาย / เงินเข้า</b></label>
      <label class="switch"><input type="checkbox" id="svProfit" ${sv.profit ? 'checked' : ''}> <b>กำไร และทุนของ</b></label>
      <label class="switch"><input type="checkbox" id="svPending" ${sv.pending ? 'checked' : ''}> <b>ยอดรอรับเงิน (ร้านรับซื้อ / โรงสกัด)</b></label>
      <p class="muted sm">ปิดไว้ = พนักงานไม่เห็นข้อมูลนั้นทั้งในสรุปรายวันและรายเดือน (ระบบไม่ส่งข้อมูลไปที่เครื่องพนักงานเลย) · พนักงานยังเห็นยอดรับซื้อ เงินออก และเงินสดในลิ้นชักเสมอ · เจ้าของเห็นทุกอย่าง</p>
      <button class="btn gold block" id="saveSv">บันทึก</button></div>`;
  } else if (setTab === 'melt') {
    const m = meltCfg();
    body = `<div class="card"><div class="card-h"><h2>ค่าตั้งต้นการหลอม</h2></div>
      <label>ค่าหลอมเริ่มต้นต่อครั้ง (บาท)<input id="mCost" inputmode="decimal" value="${esc(m.default_cost)}"></label>
      <label>เกณฑ์ที่รับได้: เนื้อทองจริงต่างจากที่คาดไม่เกิน (±%)<input id="mTol" inputmode="decimal" value="${esc(m.tolerance_pct)}"></label>
      <p class="muted sm">ตัวอย่าง 0.5 = ถ้าคาดว่าได้เนื้อทอง 100 ก. แล้ววัดได้ 99.5–100.5 ก. ถือว่าอยู่ในเกณฑ์ พร้อมขาย</p>
      <label>เตือนเมื่อน้ำหนักหายตอนหลอมเกิน (%)<input id="mLoss" inputmode="decimal" value="${esc(m.loss_warn_pct)}"></label>
      <button class="btn gold block" id="saveM">บันทึก</button></div>`;
  } else if (setTab === 'line') {
    body = `<div id="lineBox"><div class="card"><p class="muted">กำลังโหลด…</p></div></div>`;
  } else if (setTab === 'cancel') {
    const c = cancelCfg();
    body = `<div class="card">
      <div class="card-h"><h2>สิทธิ์ยกเลิกบิลของพนักงาน</h2></div>
      <label class="switch"><input type="checkbox" id="cEn" ${c.enabled ? 'checked' : ''}> <b>เปิดให้พนักงานยกเลิกบิลได้</b></label>
      <p class="muted sm">ปิดไว้ = ยกเลิกได้เฉพาะเจ้าของ (OWN) · เปิด/ปิดได้ทุกเมื่อ มีผลทันทีทุกเครื่อง</p>
      <div id="cOpts" style="${c.enabled ? '' : 'opacity:.45;pointer-events:none'}">
        <label>พนักงานยกเลิกเองได้ ถ้ายอดบิลไม่เกิน (บาท)<input id="cLim" inputmode="numeric" value="${esc(c.limit)}"></label>
        <p class="muted sm">บิลที่ยอดเกินกว่านี้ ต้องให้เจ้าของใส่ PIN อนุมัติที่เครื่องเดียวกัน · ใส่ 0 = ต้องให้เจ้าของอนุมัติทุกบิล</p>
        <label class="switch"><input type="checkbox" id="cToday" ${c.today_only ? 'checked' : ''}> พนักงานยกเลิกได้เฉพาะบิลของวันนี้</label>
      </div>
      <p class="muted sm">ทุกการยกเลิกต้องใส่เหตุผล บิลไม่ถูกลบ และบันทึกในหน้าประวัติว่าใครยกเลิก ใครอนุมัติ</p>
      <button class="btn gold block" id="saveC">บันทึก</button></div>`;
  } else {
    body = `<div class="card"><label>จำนวนใบที่พิมพ์ต่อบิล<select id="copies">${[1, 2, 3].map(v => `<option ${num(rc.copies) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>ข้อความยืนยันการขาย (พิมพ์ท้ายใบ ให้ลูกค้าเซ็น)<textarea id="consent" rows="6">${esc(rc.consent || '')}</textarea></label>
      <label>ลายเซ็นลูกค้า (เซ็นบนจอก่อนพิมพ์)</label>
      <div class="seg" id="rcSign">${[['off', 'ปิด'], ['optional', 'เซ็นหรือไม่ก็ได้'], ['required', 'บังคับเซ็นทุกบิล']].map(o => `<button data-sm="${o[0]}" class="${(rc.sign_mode || 'optional') === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div>
      <p class="muted sm">ใช้ได้กับเมาส์ปากกา (เช่น VEIKK) เมาส์ หรือจอสัมผัส · ระบบตัดเฉพาะส่วนที่มีลายเซ็นไปใส่ช่อง "ผู้ขาย" ในใบ · ช่อง "ผู้รับซื้อ" ใช้ชื่อจริง-นามสกุลของคนที่ทำบิล</p>
      <button class="btn gold block" id="saveRc">บันทึก</button></div>
      <div class="card"><div class="card-h"><h2>ลายเซ็นผู้รับซื้อ</h2></div>
      <p class="muted sm">ทุกคนต้องตั้งลายเซ็นของตัวเองตอนเข้าระบบ คนอื่นตั้งแทนไม่ได้ · ก่อนออกเอกสารระบบให้กดยืนยันเซ็นทุกครั้ง</p>
      <div class="list">${(S.staffList.length ? S.staffList : [me()]).map(p => { const cur = sigOf(p.code);
        return `<div class="list-row"><div><b>${esc(staffFull(p.code) || p.nickname)}</b><br><span class="muted sm">${esc(p.code)}-${esc(p.nickname)}${cur ? ' · ตั้งเมื่อ ' + esc(thDateTime(cur.at)) : ''}</span></div>${cur ? `<img class="ssig" src="${cur.img}" alt="ลายเซ็น">` : '<span class="pill warn">ยังไม่ได้ตั้ง</span>'}
        ${cur ? `<button class="btn ghost sm danger-t" data-ssdel="${esc(p.code)}">ลบ ให้ตั้งใหม่</button>` : ''}</div>`; }).join('')}</div></div>`;
  }
  shell('ตั้งค่า', `<div class="seg">${tabs.map(t => `<button data-st="${t[0]}" class="${setTab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>${body}`);
  $$('[data-st]').forEach(b => b.onclick = () => { setTab = b.dataset.st; renderSettings(); });
  const save = async (key, value, btn) => {
    if (!S.session.token) return toast('ต้องออนไลน์เพื่อบันทึกการตั้งค่า', 'err');
    busy(btn, true);
    try { await api('save_setting', { p_token: S.session.token, p_key: key, p_value: value }); S.settings[key] = value; store('dd_settings', S.settings); toast('บันทึกแล้ว'); renderSettings(); }
    catch (e) { toast(errText(e), 'err'); busy(btn, false); }
  };
  if (setTab === 'board') {
    $('#saveBd').onclick = (e) => { const a = $('#bdA').checked, b = $('#bdS').checked; if (!a && !b) return toast('เลือกอย่างน้อย 1 อย่าง', 'err'); save('board', { ...(S.settings.board || {}), assoc: a, shop: b, promo: $('#bdP').value.trim() }, e.target); };
    if ($('#bdAdd')) $('#bdAdd').onclick = () => boardItem(-1);
    $$('[data-bded]').forEach(x => x.onclick = () => boardItem(+x.dataset.bded));
    $('#bdCopy').onclick = async () => { try { await navigator.clipboard.writeText(new URL('board.html', location.href).href.split('?')[0]); toast('คัดลอกแล้ว'); } catch (x) { toast('คัดลอกไม่ได้', 'err'); } };
  } else if (setTab === 'prices') {
    const calc = () => { const v = num($('#assocP').value); $('#assocCalc').textContent = v ? `= ${money(Math.round(v / 15.244))} บาท/กรัม สำหรับ 96.5%${$('#autoOn') && $('#autoOn').checked ? ' (ราคาอ้างอิง — ราคารับซื้อจริงดูในสูตรด้านล่าง)' : ''}` : ''; };
    $('#assocP').oninput = calc; calc();
    $$('[data-addtier]').forEach(b => b.onclick = () => { collect(); P.metals[b.dataset.addtier].tiers.push({ pct: 0, price: 0 }); S._draft = st; redraw(); });
    $$('[data-rm]').forEach(b => b.onclick = () => { collect(); const [k, i] = b.dataset.rm.split(':'); P.metals[k].tiers.splice(+i, 1); S._draft = st; redraw(); });
    function collect() {
      $$('[data-m]').forEach(inp => { const t = P.metals[inp.dataset.m].tiers[+inp.dataset.i]; if (t) t[inp.dataset.f] = num(inp.value); });
      $$('[data-kinds]').forEach(inp => { P.metals[inp.dataset.kinds].kinds = inp.value.split(',').map(s => s.trim()).filter(Boolean); });
      P.auto = readAuto(); P.assoc_mode = $('#assoc').checked; P.assoc_buy_per_baht = num($('#assocP').value); P.rule = $('#rule').value; P.snap_tol = Math.min(5, Math.max(0, num($('#snapTol').value))); P.round = num($('#round').value);
    }
    const auPrev = () => { const D = deepCopy(P); D.auto = readAuto(); D.assoc_buy_per_baht = num($('#assocP').value);
      $('#auPrev').innerHTML = !D.auto.on ? 'ปิดอยู่ — ใช้ราคาที่ใส่เองในตารางด้านล่าง' : !num(D.assoc_buy_per_baht) ? 'ใส่ราคาสมาคมด้านบนก่อน' : !num(D.auto.pay) ? 'ใส่ % ที่ผู้ซื้อต่อ (โรงหลอม/ร้านทอง) จ่ายคุณ' :
        'ราคารับซื้อ: ' + D.metals.gold.tiers.filter(t => num(t.pct) > 0).map(t => `${t.pct}% = <b>${money(autoPrice(D, t.pct))}</b>`).join(' · ');
      if (autoOn(D)) $$('[data-m="gold"][data-f="price"]').forEach(x => { x.value = autoPrice(D, $(`[data-m="gold"][data-i="${x.dataset.i}"][data-f="pct"]`).value); }); };
    ['#auPay', '#auProfit', '#auMelt'].forEach(q => { $(q).oninput = auPrev; });
    $('#assocP').oninput = () => { calc(); auPrev(); }; auPrev();
    $('#autoOn').onchange = () => { collect(); redraw(); };
    $$('[data-rmmetal]').forEach(b => b.onclick = () => { collect(); P.metals[b.dataset.rmmetal].off = true; redraw(); toast('ซ่อนแล้ว — กดบันทึกราคาเพื่อยืนยัน', 'warn'); });
    $$('[data-backmetal]').forEach(b => b.onclick = () => { collect(); delete P.metals[b.dataset.backmetal].off; redraw(); });
    $('#addMetal').onclick = () => {
      const has = new Set(Object.entries(P.metals).filter(x => !x[1].off).map(([k, m]) => metalEl(k, m)));
      const opt = (l) => l.filter(x => !has.has(x)).map(x => `<option value="${x}">${EL_TH[x]} (${x})</option>`).join('');
      modal(`<h2>เพิ่มโลหะ</h2><label>ธาตุ (ใช้ดึง % จาก X-ray)<select id="nmEl">${opt(Object.keys(EL_TH))}<option value="">อื่นๆ — ไม่ใช้ X-ray</option></select></label>
        <label>ชื่อที่แสดง<input id="nmLabel" maxlength="20"></label><label>ประเภทสินค้า (คั่นด้วย ,)<input id="nmKinds" value="เครื่องประดับ, เศษ"></label>
        <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="nmAdd">เพิ่ม</button></div>`);
      const sync = () => { $('#nmLabel').value = EL_TH[$('#nmEl').value] || ''; }; $('#nmEl').onchange = sync; sync();
      $('#nmAdd').onclick = () => {
        const el = $('#nmEl').value, label = $('#nmLabel').value.trim(); if (!label) return toast('ใส่ชื่อโลหะ', 'err');
        if (Object.values(P.metals).some(m => !m.off && m.label === label)) return toast('มีชื่อนี้อยู่แล้ว', 'err');
        collect(); const old = el && Object.entries(P.metals).find(([k, m]) => m.off && metalEl(k, m) === el), kinds = $('#nmKinds').value.split(',').map(x => x.trim()).filter(Boolean);
        if (old) { delete old[1].off; old[1].label = label; }
        else P.metals[el ? 'el_' + el.toLowerCase() : 'x_' + Date.now().toString(36)] = { label, el, tiers: [{ pct: 99.9, price: 0 }], kinds: kinds.length ? kinds : ['เศษ'] };
        closeModal(); redraw(); toast(`เพิ่ม${label}แล้ว — ใส่ราคา แล้วกดบันทึก`);
      };
    };
    function readAuto() { return { on: $('#autoOn').checked, pay: $('#auPay').value.trim(), profit: $('#auProfit').value.trim(), melt: $('#auMelt').value.trim() }; }
    function redraw() { const keep = S.settings; S.settings = st; renderSettings(); S.settings = keep; }
    $('#saveP').onclick = (ev) => {
      collect();
      for (const m of Object.values(P.metals)) { m.tiers = (m.tiers || []).filter(t => t.pct > 0 && t.pct <= 100 && (t.price > 0 || (m === P.metals.gold && P.auto.on))).sort((a, b) => a.pct - b.pct); }
      if (P.auto.on) {
        if (!autoOn(P)) return toast('สูตรอัตโนมัติต้องใส่ราคาสมาคม และ % ที่ผู้ซื้อต่อจ่าย', 'err');
        if (num(P.auto.pay) > 100 || num(P.auto.profit) < 0 || num(P.auto.profit) >= 50 || num(P.auto.melt) < 0) return toast('ตัวเลขในสูตรไม่ถูกต้อง', 'err');
        applyAuto(P);
      }
      const bad = badTiers(P);
      $('#badP').innerHTML = bad.map(x => `<div class="banner warn" style="background:var(--bad-l);color:var(--bad)">⚠️ ${esc(x)}</div>`).join('');
      if (bad.length) return toast('ขั้น % ต่ำต้องไม่แพงกว่าขั้น % สูง — ยังไม่บันทึก', 'err');
      P.date = bkkDate(); save('prices', P, ev.target);
    };
  } else if (setTab === 'shop') {
    $('#logo').onchange = async (ev) => { const f = ev.target.files[0]; if (!f) return; shop.logo = await resizeImage(f, 240); save('shop', shop, null); };
    const rl = $('#rmLogo'); if (rl) rl.onclick = () => { shop.logo = null; save('shop', shop, null); };
    $('#saveShop').onclick = (ev) => { $$('[data-shop]').forEach(i => { shop[i.dataset.shop] = i.value.trim(); }); save('shop', shop, ev.target); };
  } else if (setTab === 'sale') {
    $('#saveSl').onclick = (ev) => save('sale', { staff_can_sell: $('#slStaff').checked }, ev.target);
    $('#saveDr').onclick = (ev) => save('drawer', { float: Math.max(0, num($('#drFloat').value)) }, ev.target);
    $('#savePw').onclick = (ev) => save('pawn', { margin_pct: Math.max(0, num($('#pwMargin').value)), interest_pct: Math.max(0, num($('#pwInt').value)), shops: $('#pwShopsIn').value.split(',').map(x => x.trim()).filter(Boolean) }, ev.target);
    $('#saveSv').onclick = (ev) => save('staff_view', { sales: $('#svSales').checked, profit: $('#svProfit').checked, pending: $('#svPending').checked }, ev.target);
  } else if (setTab === 'line') {
    lineTab();
  } else if (setTab === 'melt') {
    $('#saveM').onclick = (ev) => save('melt', { default_cost: Math.max(0, num($('#mCost').value)), tolerance_pct: Math.max(0, num($('#mTol').value)), loss_warn_pct: Math.max(0, num($('#mLoss').value)) }, ev.target);
  } else if (setTab === 'cancel') {
    $('#cEn').onchange = (e) => { const o = $('#cOpts'); o.style.opacity = e.target.checked ? '' : '.45'; o.style.pointerEvents = e.target.checked ? '' : 'none'; };
    $('#saveC').onclick = (ev) => save('cancel', { enabled: $('#cEn').checked, limit: Math.max(0, num($('#cLim').value)), today_only: $('#cToday').checked }, ev.target);
  } else {
    $$('#rcSign [data-sm]').forEach(b => b.onclick = () => { $$('#rcSign [data-sm]').forEach(x => x.classList.toggle('on', x === b)); });
    $('#saveRc').onclick = (ev) => save('receipt', { ...rc, copies: num($('#copies').value), consent: $('#consent').value.trim(), sign_mode: ($('#rcSign .on') || {}).dataset.sm || 'optional' }, ev.target);
    $$('[data-ssdel]').forEach(b => b.onclick = async () => { const c = b.dataset.ssdel; if (!confirm(`ลบลายเซ็นของ ${c}? ${c} ต้องตั้งใหม่ก่อนออกเอกสาร (เอกสารเก่าไม่เปลี่ยน)`)) return;
      try { await api('clear_staff_signature', { p_token: S.session.token, p_code: c }); const all = { ...(S.settings.staff_sigs || {}) }; delete all[c]; S.settings.staff_sigs = all; store('dd_settings', S.settings); toast('ลบแล้ว'); if (needSig()) sigGate(); else renderSettings(); } catch (e) { toast(errText(e), 'err'); } });
  }
}
function resizeImage(file, max) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const r = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); URL.revokeObjectURL(img.src); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
}

// ---------------------------------------------------------------- staff (owner)
async function renderStaff() {
  if (!isOwner()) return go('buy');
  shell('พนักงาน', '<div class="center"><span class="spin big"></span></div>');
  if (!S.session.token) { $('.main').innerHTML += '<div class="banner warn">ต้องออนไลน์</div>'; return; }
  let list = [];
  try { list = await api('list_staff', { p_token: S.session.token }); } catch (e) { toast(errText(e), 'err'); }
  $('.main').innerHTML = `<h1 class="screen-title">พนักงาน</h1>
    <div class="card"><div class="card-h"><h2>เพิ่มคนใหม่</h2></div><div class="row wrap"><input id="sn" placeholder="ชื่อเล่น" class="grow"><select id="sr"><option value="staff">พนักงาน (DD)</option><option value="owner">เจ้าของ/หุ้นส่วน (OWN)</option></select><button class="btn" id="sadd">เพิ่ม</button></div>
    <p class="muted sm">ระบบตั้งรหัสให้อัตโนมัติ และสุ่ม PIN ชั่วคราว — พนักงานต้องเปลี่ยน PIN เองตอนเข้าครั้งแรก เจ้าของจะไม่เห็น PIN จริง</p></div>
    <div class="card list">${list.map(s => `<div class="list-row ${s.active ? '' : 'void'}"><div><b>${esc(s.code)}-${esc(s.nickname)}</b> ${s.role === 'owner' ? '<span class="pill">เจ้าของ</span>' : ''} ${s.locked ? '<span class="pill bad">ล็อก</span>' : ''} ${s.must_change_pin ? '<span class="pill warn">รอเปลี่ยน PIN</span>' : ''}<br>${s.first_name ? `<span class="sm">${esc(s.first_name)} ${esc(s.last_name || '')}</span>` : '<span class="pill warn">ยังไม่กรอกชื่อจริง</span>'}<br><span class="muted sm">เข้าล่าสุด ${s.last_login ? thDateTime(s.last_login) : '—'}</span></div>
      <div class="row"><button class="btn ghost sm" data-fname="${esc(s.code)}">ชื่อจริง</button>${s.code !== me().code ? `<button class="btn ghost sm" data-reset="${esc(s.code)}">รีเซ็ต PIN</button><button class="btn ghost sm" data-act="${esc(s.code)}" data-v="${!s.active}">${s.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}</button>` : '<span class="muted sm">(คุณ)</span>'}</div></div>`).join('')}</div>`;
  const showPin = (r, title) => modal(`<h2>${title}</h2><p>รหัส <b>${esc(r.code)}</b></p><p class="big-pin">${esc(r.temp_pin)}</p><p class="muted">PIN ชั่วคราว — บอกพนักงานครั้งเดียว ระบบจะบังคับเปลี่ยนตอนเข้าครั้งแรก</p><div class="row end"><button class="btn" onclick="closeModal()">เข้าใจแล้ว</button></div>`, { sticky: true });
  $('#sadd').onclick = async (ev) => { const n = $('#sn').value.trim(); if (!n) return toast('ใส่ชื่อเล่น', 'err'); busy(ev.target, true); try { const r = await api('add_staff', { p_token: S.session.token, p_nickname: n, p_role: $('#sr').value }); await refreshStaffList(); await renderStaff(); showPin(r, 'เพิ่มแล้ว'); } catch (e) { toast(errText(e), 'err'); busy(ev.target, false); } };
  $$('[data-fname]').forEach(b => b.onclick = () => {
    const st = list.find(x => x.code === b.dataset.fname);
    modal(`<h2>ชื่อจริง-นามสกุล · ${esc(st.code)}-${esc(st.nickname)}</h2><p class="muted sm">พิมพ์ในช่อง "ผู้รับซื้อ" ของใบรับซื้อที่คนนี้ทำ</p>
      <div class="grid2"><label>ชื่อจริง *<input id="sf1" value="${esc(st.first_name || '')}" maxlength="60" autofocus></label><label>นามสกุล *<input id="sf2" value="${esc(st.last_name || '')}" maxlength="60"></label></div>
      <div class="row end"><button class="btn ghost" onclick="closeModal()">ยกเลิก</button><button class="btn gold" id="sfOk">บันทึก</button></div>`);
    $('#sfOk').onclick = async (ev) => {
      const f = $('#sf1').value.trim(), l = $('#sf2').value.trim(); if (!f || !l) return toast('กรอกทั้งชื่อจริงและนามสกุล', 'err');
      busy(ev.target, true);
      try { await api('set_staff_fullname', { p_token: S.session.token, p_code: st.code, p_first: f, p_last: l });
        if (st.code === me().code) { S.session.staff.first_name = f; S.session.staff.last_name = l; saveSession(S.session); }
        closeModal(); toast('บันทึกแล้ว'); await refreshStaffList(); renderStaff(); }
      catch (e) { toast(errText(e), 'err'); busy(ev.target, false); }
    };
  });
  $$('[data-reset]').forEach(b => b.onclick = async () => { if (!confirm('รีเซ็ต PIN ของ ' + b.dataset.reset + '?')) return; try { const r = await api('reset_pin', { p_token: S.session.token, p_code: b.dataset.reset }); delete S.verifiers[r.code]; store('dd_verifiers', S.verifiers); showPin(r, 'รีเซ็ต PIN แล้ว'); } catch (e) { toast(errText(e), 'err'); } });
  $$('[data-act]').forEach(b => b.onclick = async () => { try { await api('set_staff_active', { p_token: S.session.token, p_code: b.dataset.act, p_active: b.dataset.v === 'true' }); if (b.dataset.v !== 'true') { delete S.verifiers[b.dataset.act]; store('dd_verifiers', S.verifiers); } await refreshStaffList(); renderStaff(); } catch (e) { toast(errText(e), 'err'); } });
}
async function refreshStaffList() { try { const l = await api('staff_list', { p_device: S.device.device_id, p_secret: S.device.secret }); S.staffList = l; store('dd_staff_list', l); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- audit (owner)
let auditDate = null;
async function renderAudit() {
  if (!isOwner()) return go('buy');
  auditDate = auditDate || bkkDate();
  shell('ประวัติการใช้งาน', '<div class="center"><span class="spin big"></span></div>');
  let rows = [];
  try { rows = await api('list_audit', { p_token: S.session.token, p_from: auditDate, p_to: auditDate }); } catch (e) { toast(errText(e), 'err'); }
  const A = { login: 'เข้าระบบ', logout: 'ออกจากระบบ', pin_wrong: '⚠ ใส่ PIN ผิด', create_bill: 'ทำบิลรับซื้อ', create_backup_key: 'ตั้งค่าสำรองข้อมูล', bill_transferred: 'โอนเงินให้ลูกค้าแล้ว', bill_slip: 'แนบสลิปโอนเงิน', bill_untransferred: '⚠ ย้อนบิลเป็นรอโอน', approve_transfer_name: '⚠ ยืนยันโอนบัญชีชื่อไม่ตรง', void_bill: '⚠ ยกเลิกบิล', create_melt: 'หลอมก้อน', add_note: '📝 เพิ่มหมายเหตุ', create_sale: 'บันทึกการขาย', merge_melts: 'รวมก้อน', send_refinery: 'ส่งโรงสกัด', refinery_report: 'บันทึกผลวิเคราะห์', settle_refinery: 'สรุปขายโรงสกัด', cancel_refinery: '⚠ ยกเลิกการส่งโรงสกัด', sale_paid: 'รับเงินจากการขาย', cancel_sale: '⚠ ยกเลิกการขาย', add_sale_doc: 'แนบเอกสารขาย', cancel_melt: '⚠ ยกเลิกการหลอม', request_cancel: 'ขอยกเลิกบิล', reject_cancel: 'ไม่อนุมัติคำขอยกเลิก', withdraw_cancel: 'ถอนคำขอยกเลิก', save_setting: 'แก้การตั้งค่า', add_staff: 'เพิ่มพนักงาน', reset_pin: 'รีเซ็ต PIN', set_staff_active: 'เปิด/ปิดพนักงาน', change_pin: 'เปลี่ยน PIN', set_nickname: 'เปลี่ยนชื่อเล่น', register_device: 'ลงทะเบียนเครื่อง', setup_owner: 'ตั้งค่าร้าน' };
  $('.main').innerHTML = `<h1 class="screen-title">ประวัติ <input type="date" id="adate" value="${auditDate}" max="${bkkDate()}"></h1>
    <div class="card list">${rows.map(r => `<div class="list-row ${/wrong|void/.test(r.action) ? 'warnrow' : ''}"><div><b>${esc(A[r.action] || r.action)}</b> <span class="muted sm">${esc(r.staff_code || '')} · เครื่อง ${esc(r.device_id || '-')}</span><br><span class="sm muted">${esc(r.detail ? Object.entries(r.detail).filter(([k, v]) => k !== 'value' && v != null).map(([k, v]) => `${k}: ${typeof v === 'object' ? '…' : v}`).join(' · ') : '')}</span></div><span class="muted sm">${thTime(r.at)}</span></div>`).join('') || '<p class="muted">ไม่มีรายการ</p>'}</div>`;
  $('#adate').onchange = (e) => { auditDate = e.target.value; renderAudit(); };
}

// ---------------------------------------------------------------- clock + start
setInterval(() => { const c = $('#clock'); if (c) c.textContent = thTime(now()); if (S.session && S.screen && S.screen !== 'login' && !sessionValid()) { toast('ครบเวลา กรุณาเข้าระบบใหม่', 'warn'); saveSession(null); renderLogin(); } }, 30000);
// ลบบิลเก่าที่ส่งแล้วออกจากเครื่อง (เก็บไว้ 60 วัน)
idb.all('bills').then(all => all.filter(b => b.synced && (Date.now() - new Date(b.created_at)) > 60 * 864e5).forEach(b => idb.del('bills', b.id))).catch(() => { });
window.closeModal = closeModal;
boot();
