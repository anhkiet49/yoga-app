'use strict';
/* ============ Quản lý phòng Yoga — chạy offline, đồng bộ Google Sheets ============ */
const APP_VERSION = '2.1.1';
const NEED_SERVER = 5; // phiên bản mã đồng bộ (Code.gs) mà app cần
const TABLES = ['members', 'classes', 'plans', 'cards', 'receipts', 'expenses', 'attendance', 'settings', 'offdays'];
const NUMF = ['perWeek', 'weeks', 'customPrice', 'splitPrice', 'deleted', 'price', 'amount', 'sessions', 'months', 'days', 'capacity', 'active', 'seq', 'qty', 'bonusMonths', 'bonusDays', 'groupPrice', 'creditUsed', 'value', 'done'];
const S = {}; TABLES.forEach(t => S[t] = []);
let CFG = {}, META = { id: 'meta', lastSync: 0, lastBackup: 0 };
const DEF_CFG = {
  id: 'cfg', studio: 'Phòng tập Yoga', owner: '', address: '', location: '', mst: '', phone: '',
  bankBin: '', bankAcc: '', bankName: '', remindDays: 3, remindSessions: 2,
  scriptUrl: '', key: '', msg: 'Cảm ơn bạn đã đồng hành cùng phòng tập!',
  slogan: 'Sức khoẻ - Tâm an - Trí tuệ minh', color: '#2e7d32', logo: ''
};
// các thiết lập dùng chung cho mọi máy của phòng (đồng bộ qua bảng CaiDat)
const SHARED_KEYS = ['studio', 'slogan', 'color', 'logo', 'logoRaw', 'logoShape', 'fontName', 'fontSlogan', 'slipTitle', 'owner', 'address', 'location', 'mst', 'phone', 'bankBin', 'bankAcc', 'bankName', 'remindDays', 'remindSessions', 'msg'];
const THEMES = [['#2e7d32', 'Xanh lá'], ['#0f766e', 'Xanh ngọc'], ['#1d4ed8', 'Xanh dương'], ['#6d28d9', 'Tím'], ['#be185d', 'Hồng'], ['#c2410c', 'Cam đất'], ['#7c5a3a', 'Nâu trầm'], ['#334155', 'Xám than']];
function hexMix(hex, to, t) { const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16); const c = [16, 8, 0].map(sh => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t)); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); }
function applyBrand() {
  const b = S.settings.find(r => r.id === 'brand' && !r.deleted);
  if (b) SHARED_KEYS.concat(['hkdName']).forEach(k => { if (b[k] !== undefined && b[k] !== '') CFG[k] = b[k]; else if ((k === 'logo' || k === 'logoRaw' || k === 'hkdName' || k === 'slogan' || k === 'fontName' || k === 'fontSlogan' || k === 'slipTitle') && b[k] === '') CFG[k] = ''; });
  const c = /^#[0-9a-f]{6}$/i.test(CFG.color || '') ? CFG.color : '#2e7d32';
  const R = document.documentElement.style;
  R.setProperty('--pri', c); R.setProperty('--pri2', hexMix(c, '#ffffff', .86)); R.setProperty('--pri3', hexMix(c, '#ffffff', .55));
  R.setProperty('--priD', hexMix(c, '#000000', .25)); R.setProperty('--priL', hexMix(c, '#ffffff', .25));
  const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = c;
  const fn = fontOf(CFG.fontName), fs = fontOf(CFG.fontSlogan);
  if (fn) { R.setProperty('--fN', fn[2]); R.setProperty('--fNW', fn[3]); R.setProperty('--fNS', fn[4]); } else ['--fN', '--fNW', '--fNS'].forEach(v => R.removeProperty(v));
  if (fs) { R.setProperty('--fS', fs[2]); R.setProperty('--fSst', 'normal'); R.setProperty('--fSS', fs[4]); } else ['--fS', '--fSst', '--fSS'].forEach(v => R.removeProperty(v));
}
// Font cho tên phòng tập & slogan (đã kèm trong app, có dấu tiếng Việt, chạy offline): [mã, tên, font-family, độ đậm cho tên, hệ số cỡ chữ]
const FONTS = [['bvp', 'Be Vietnam Pro', "'Be Vietnam Pro'", 700, 1], ['mont', 'Montserrat', "'Montserrat'", 700, 1], ['nun', 'Nunito', "'Nunito'", 700, 1], ['qs', 'Quicksand', "'Quicksand'", 700, 1],
  ['pf', 'Playfair Display', "'Playfair Display'", 700, 1], ['lora', 'Lora', "'Lora'", 700, 1], ['dance', 'Dancing Script', "'Dancing Script'", 700, 1.12],
  ['pac', 'Pacifico', "'Pacifico'", 400, 1], ['lob', 'Lobster', "'Lobster'", 400, 1.05], ['gv', 'Great Vibes', "'Great Vibes'", 400, 1.3]];
const fontOf = k => FONTS.find(f => f[0] === k) || null;
// kiểu chữ dùng cho xem trước / phiếu nhắc
function fontCss(k, isName, px) {
  const f = fontOf(k);
  if (!f) return isName ? `800 ${px}px -apple-system, "Segoe UI", Roboto, sans-serif` : `italic 400 ${px}px Georgia, "Times New Roman", serif`;
  return `${isName ? f[3] : 400} ${Math.round(px * f[4])}px ${f[2]}, sans-serif`;
}
const fontOpts = cur => `<option value="">Mặc định</option>` + FONTS.map(f => `<option value="${f[0]}" ${cur === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('');
function fontPreview() {
  const n = $('#fp_n'), p = $('#fp_s'); if (!n) return;
  n.textContent = fv('s_studio') || 'Phòng tập Yoga'; p.textContent = fv('s_slogan') || 'Slogan của phòng tập';
  n.style.font = fontCss(fv('s_fname'), 1, 24); p.style.font = fontCss(fv('s_fslo'), 0, 15);
}
const EXP_CATS = ['Lương HLV', 'Mặt bằng', 'Điện nước, internet', 'Dụng cụ, thiết bị', 'Quảng cáo', 'Khác'];
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const BANKS = [['970436', 'Vietcombank'], ['970415', 'VietinBank'], ['970418', 'BIDV'], ['970405', 'Agribank'], ['970407', 'Techcombank'], ['970422', 'MB Bank'], ['970416', 'ACB'], ['970432', 'VPBank'], ['970403', 'Sacombank'], ['970423', 'TPBank'], ['970441', 'VIB'], ['970443', 'SHB'], ['970437', 'HDBank'], ['970448', 'OCB'], ['970426', 'MSB'], ['970440', 'SeABank'], ['970431', 'Eximbank'], ['970449', 'LPBank'], ['970428', 'Nam A Bank'], ['970409', 'Bac A Bank'], ['970425', 'ABBANK'], ['970412', 'PVcomBank'], ['970452', 'KienlongBank']];

/* ---------- tiện ích ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ds(new Date());
const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const addMonths = (s, n) => { const d = pd(s), day = d.getDate(); const t = new Date(d.getFullYear(), d.getMonth() + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(day, last)); return ds(t); };
const diffDays = (a, b) => Math.round((pd(b) - pd(a)) / 86400000);
const fd = s => s ? String(s).split('-').reverse().join('/') : '';
const num = v => { const n = +String(v ?? '').replace(/[^\d-]/g, ''); return isNaN(n) ? 0 : n; };
const money = n => Math.round(+n || 0).toLocaleString('vi-VN') + 'đ';
const moneyIn = n => n ? Math.round(n).toLocaleString('vi-VN') : '';
const initials = n => { const p = String(n || '?').trim().split(/\s+/); return (p[p.length - 1] || '?')[0].toUpperCase(); };
const noAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const monthKey = s => String(s).slice(0, 7);
function toast(m, ms = 2200) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------- IndexedDB ---------- */
const IDB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('yoga-app', 3);
      r.onupgradeneeded = () => { const d = r.result;[...TABLES, 'photos', 'meta'].forEach(t => { if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, { keyPath: 'id' }); }); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) { return new Promise((res, rej) => { const r = fn(this.db.transaction(store, mode).objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  all(s) { return this.req(s, 'readonly', o => o.getAll()); },
  get(s, id) { return this.req(s, 'readonly', o => o.get(id)); },
  put(s, v) { return this.req(s, 'readwrite', o => o.put(v)); },
};

/* ---------- dữ liệu ---------- */
const live = t => S[t].filter(r => !r.deleted);
const byId = (t, id) => id ? S[t].find(r => r.id === id) : null;
let IX = null; // chỉ mục tính sẵn
function index() {
  if (IX) return IX;
  const used = {}, paid = {}, cardsOf = {};
  live('attendance').forEach(a => { if (a.cardId) used[a.cardId] = (used[a.cardId] || 0) + 1; });
  live('receipts').forEach(r => { if (r.cardId) paid[r.cardId] = (paid[r.cardId] || 0) + num(r.amount); });
  live('cards').forEach(c => { (cardsOf[c.memberId] = cardsOf[c.memberId] || []).push(c); });
  Object.values(cardsOf).forEach(a => a.sort((x, y) => (y.start || '').localeCompare(x.start || '') || (y.updatedAt - x.updatedAt)));
  const od = live('offdays');
  const offs = od.filter(o => o.kind !== 'freeze' && o.from).sort((a, b) => a.from.localeCompare(b.from));
  const freezes = od.filter(o => o.kind === 'freeze');
  return IX = { used, paid, cardsOf, eff: {}, offs, freezes };
}
const META_KEYS = ['id', '_fu', '_dirty', 'updatedAt'];
function mergeRec(l, r) {
  // gộp 2 phiên bản của cùng 1 bản ghi: mỗi trường lấy bản sửa sau cùng
  const out = { ...l }, fu = {}, lf = l._fu || {}, rf = r._fu || {};
  let localNewer = false;
  new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k => {
    if (META_KEYS.includes(k)) return;
    const tl = +(lf[k] ?? l.updatedAt ?? 0), tr = +(rf[k] ?? r.updatedAt ?? 0);
    if (tr > tl || (tr === tl && !(k in l))) { out[k] = r[k]; fu[k] = tr; }
    else { fu[k] = tl; if (tl > tr && JSON.stringify(l[k]) !== JSON.stringify(r[k])) localNewer = true; }
  });
  out._fu = fu; out.updatedAt = Math.max(+l.updatedAt || 0, +r.updatedAt || 0);
  if (localNewer) out._dirty = 1; else delete out._dirty;
  return out;
}
async function save(t, rec) {
  const now = Date.now();
  if (!rec.id) rec.id = uid();
  const old = await IDB.get(t, rec.id);
  const fu = { ...((old && old._fu) || {}) };
  Object.keys(rec).forEach(k => {
    if (META_KEYS.includes(k)) return;
    if (!old || JSON.stringify(old[k]) !== JSON.stringify(rec[k])) fu[k] = now;
    else if (fu[k] === undefined) fu[k] = old.updatedAt || 0;
  });
  rec._fu = fu; rec.updatedAt = now; rec._dirty = 1;
  const i = S[t].findIndex(r => r.id === rec.id);
  if (i < 0) S[t].push(rec); else S[t][i] = rec;
  IX = null;
  await IDB.put(t, rec);
  scheduleSync();
  return rec;
}
async function removeRec(t, id) { const r = byId(t, id); if (r) { r.deleted = 1; await save(t, r); } }

/* ---------- kỳ học phí ----------
   Quy định: học phí tính theo thời gian, KHÔNG trừ buổi (vắng vẫn tính).
   Kiểu gói: month = tháng tròn · days = số ngày (4 tuần = 28) · sched = số buổi theo lịch ca đăng ký.
   Kỳ mới luôn nối tiếp kỳ cũ. Ngày phòng nghỉ / bù cho ca làm lùi ngày hết kỳ. */
// tròn tháng: 15/1 -> 14/2; ngày 31 mà tháng đích ngắn hơn thì hết kỳ vào cuối tháng đó
function monthEnd(start, n) { const t = addMonths(start, n); return pd(t).getDate() < pd(start).getDate() ? t : addDays(t, -1); }
function planRule(p) {
  if (!p) return { unit: 'month', qty: 1, bonusMonths: 0, bonusDays: 0 };
  let unit = p.unit, qty = num(p.qty);
  if (!unit) {
    if (num(p.months)) { unit = 'month'; qty = num(p.months); }
    else if (num(p.days)) { unit = 'days'; qty = num(p.days); }
    else if (num(p.sessions)) { unit = 'sched'; qty = num(p.sessions); }
    else { unit = 'month'; qty = 1; }
  }
  return { unit, qty: qty || 1, bonusMonths: num(p.bonusMonths), bonusDays: num(p.bonusDays), perWeek: num(p.perWeek), weeks: num(p.weeks) };
}
function ruleText(r) {
  let t = r.unit === 'days' && r.perWeek ? r.perWeek + ' buổi/tuần × ' + (r.weeks || Math.round(r.qty / 7)) + ' tuần (' + r.perWeek * (r.weeks || Math.round(r.qty / 7)) + ' buổi)' : r.unit === 'month' ? (r.qty === 1 ? 'Tròn tháng' : r.qty + ' tháng tròn') : r.unit === 'days' ? (r.qty % 7 === 0 ? r.qty / 7 + ' tuần' : r.qty + ' ngày') : r.qty + ' buổi theo lịch ca';
  if (r.bonusMonths || r.bonusDays) t += ' + tặng ' + [r.bonusMonths ? r.bonusMonths + ' tháng' : '', r.bonusDays ? r.bonusDays + ' ngày' : ''].filter(Boolean).join(' ');
  return t;
}
function memberWeekdays(m) { const s = new Set(); ((m && m.classIds) || []).forEach(id => { const c = byId('classes', id); if (c && !c.deleted) (c.weekdays || []).forEach(w => s.add(+w)); }); return s; }
function offApplies(o, m) { const ids = o.classIds || []; return !ids.length || !!(m && (m.classIds || []).some(id => ids.includes(id))); }
const offTo = o => o.to || o.from;
const offDays = o => num(o.days) || (diffDays(o.from, offTo(o)) + 1);
const offLabel = o => (o.reason || (o.classIds && o.classIds.length ? 'Bù buổi nghỉ' : 'Phòng nghỉ')) + ' (' + fd(o.from) + (offTo(o) !== o.from ? '–' + fd(offTo(o)) : '') + ')';
function schedEnd(start, qty, m, offs, notes) {
  const wd = memberWeekdays(m);
  if (!wd.size) return addDays(start, qty * 7 / 5 - 1 | 0);
  let d = start, n = 0, guard = 0; const skipped = {};
  for (; guard < 1500; guard++, d = addDays(d, 1)) {
    if (!wd.has(pd(d).getDay())) continue;
    const off = offs.find(o => offApplies(o, m) && d >= o.from && d <= offTo(o));
    if (off) { skipped[off.id] = (skipped[off.id] || 0) + 1; continue; }
    if (++n >= qty) break;
  }
  Object.keys(skipped).forEach(id => { const o = offs.find(x => x.id === id); notes.push('Không tính ' + skipped[id] + ' buổi: ' + offLabel(o)); if (notes.nd) notes.nd.push(o.from); });
  return d;
}
function effCard(c, preview) {
  const X = index();
  if (!preview && X.eff[c.id]) return X.eff[c.id];
  if (!preview) X.eff[c.id] = { start: c.start, end: c.end || c.start, notes: [], bu: 0 };
  const m = byId('members', c.memberId);
  let start = c.start;
  if (c.prevId) { const p = byId('cards', c.prevId); if (p && !p.deleted) start = addDays(effCard(p).end, 1); }
  const notes = []; notes.nd = []; let end, bu = 0, paused = false, closed = false;
  const note = (t, d) => { notes.push(t); notes.nd.push(d || ''); };
  const r = c.unit ? planRule(c) : null;
  if (!r) end = c.end ? addDays(c.end, diffDays(c.start, start)) : start;       // thẻ cũ: giữ độ dài đã lưu
  else if (r.unit === 'sched') end = schedEnd(start, r.qty, m, X.offs, notes);
  else end = r.unit === 'month' ? monthEnd(start, r.qty) : addDays(start, r.qty - 1);
  if (r && (r.bonusMonths || r.bonusDays)) {
    if (r.bonusMonths) end = monthEnd(addDays(end, 1), r.bonusMonths);
    end = addDays(end, r.bonusDays);
    note('Tặng thêm ' + [r.bonusMonths ? r.bonusMonths + ' tháng' : '', r.bonusDays ? r.bonusDays + ' ngày' : ''].filter(Boolean).join(' '));
  }
  // bảo lưu theo thời gian: dời ngày hết kỳ
  const frz = X.freezes.filter(f => f.cardId === c.id);
  frz.filter(f => f.mode === 'time').forEach(f => {
    const to = f.to || (today() >= f.from ? today() : f.from);
    const dd = diffDays(f.from, to) + 1; end = addDays(end, dd); bu += 0;
    if (!f.to && today() >= f.from) paused = true;
    note('Bảo lưu ' + fd(f.from) + (f.to ? '–' + fd(f.to) : ' (đang bảo lưu)') + ': +' + dd + ' ngày', f.from);
  });
  // ngày phòng nghỉ / bù cho ca (kiểu theo buổi đã bỏ qua buổi nghỉ khi đếm)
  if (!r || r.unit !== 'sched') for (const o of X.offs) {
    if (o.from < start) continue; if (o.from > end) break; if (!offApplies(o, m)) continue;
    const dd = offDays(o); end = addDays(end, dd); bu += dd; note('Bù ' + dd + ' ngày: ' + offLabel(o), o.from);
  }
  // bảo lưu quy đổi tiền / số buổi: kỳ dừng trước ngày bảo lưu
  frz.filter(f => f.mode !== 'time').forEach(f => { if (addDays(f.from, -1) < end) { end = addDays(f.from, -1); closed = true; for (let k = notes.length - 1; k >= 0; k--) if (notes.nd[k] && notes.nd[k] > end) { notes.splice(k, 1); notes.nd.splice(k, 1); } note('Bảo lưu từ ' + fd(f.from) + ' (quy đổi ' + (f.mode === 'money' ? money(f.value) : num(f.value) + ' buổi') + ')', f.from); } });
  const res = { start, end, notes, bu, paused, closed, rule: r };
  if (!preview) X.eff[c.id] = res;
  return res;
}
function cardInfo(c, at) {
  const X = index(), e = effCard(c), t = at || today();
  const u = X.used[c.id] || 0, p = X.paid[c.id] || 0;
  const daysLeft = diffDays(t, e.end);
  const debt = Math.max(0, num(c.price) - num(c.creditUsed) - p);
  let st = 'ok';
  if (e.start > t) st = 'future'; else if (e.paused) st = 'paused'; else if (daysLeft < 0) st = 'expired'; else if (daysLeft <= num(CFG.remindDays)) st = 'soon';
  return { used: u, paid: p, daysLeft, left: null, debt, st, start: e.start, end: e.end, notes: e.notes, bu: e.bu, closed: e.closed };
}
function memberCredit(m) {
  const X = index();
  const got = X.freezes.filter(f => f.memberId === m.id && f.mode === 'money').reduce((s, f) => s + num(f.value), 0);
  const used = (X.cardsOf[m.id] || []).reduce((s, c) => s + num(c.creditUsed), 0);
  return Math.max(0, got - used);
}
function openFreeze(m) { // bảo lưu chưa kết thúc (thời gian đang chạy, hoặc quy đổi buổi chưa tập lại, hoặc quy đổi tiền chưa dùng)
  const X = index();
  return X.freezes.find(f => f.memberId === m.id && ((f.mode === 'time' && !f.to && f.from <= today()) || (f.mode === 'sessions' && !f.doneCardId) || (f.mode === 'money' && !num(f.done))));
}
function memberState(m) {
  const X = index(), t = today();
  const cards = (X.cardsOf[m.id] || []).slice().sort((a, b) => effCard(b).start.localeCompare(effCard(a).start));
  const cur = cards.find(c => effCard(c).start <= t) || cards[cards.length - 1] || null;
  const future = cards.some(c => effCard(c).start > t);
  const debt = cards.reduce((s, c) => s + cardInfo(c).debt, 0);
  const info = cur ? cardInfo(cur) : null;
  let st = 'none';
  if (info) st = info.st === 'future' ? 'ok' : info.st;
  if (future && (st === 'soon' || st === 'expired')) st = 'ok';
  const fz = openFreeze(m);
  if (fz && st !== 'ok' && st !== 'soon') st = 'paused';
  if (fz && fz.mode === 'time') st = 'paused';
  let newFrom = info ? addDays(info.end, 1) : null;
  if (newFrom && m.restartFrom && newFrom < m.restartFrom) newFrom = m.restartFrom; // đi học lại: tính kỳ mới từ ngày quay lại, không truy thu thời gian đã nghỉ
  if (st === 'expired' && newFrom > t) st = 'none';
  const overdue = st === 'expired' ? diffDays(newFrom, t) : 0;
  return { cur, info, st, debt, future, lost: false, cards, newFrom, overdue, freeze: fz, credit: memberCredit(m) };
}
// Học viên nghỉ: đã đến ngày nghỉ (hoặc đánh dấu nghỉ). Báo nghỉ trước (ngày nghỉ ở tương lai) thì vẫn tập tới ngày đó nhưng không nhắc kỳ mới
// số học viên đang đăng ký ca (không tính người đã nghỉ); có sĩ số tối đa thì hiện dạng 12/15
const regCount = cid => live('members').filter(m => !isOff(m) && (m.classIds || []).includes(cid)).length;
const regText = c => { const n = regCount(c.id); return num(c.capacity) ? n + '/' + num(c.capacity) + ' HV' : n + ' HV'; };
const regTag = c => { const n = regCount(c.id), full = num(c.capacity) && n >= num(c.capacity); return `<span class="tag ${full ? 'bad' : n ? '' : 'gray'}" style="margin-left:auto;flex:none">${regText(c)}</span>`; };
const byStart = (a, b) => (a.start || '').localeCompare(b.start || '');
const isOff = m => num(m.active) === 0 || !!(m.quitDate && m.quitDate <= today());
const quitting = m => !!(m.quitDate && m.quitDate > today());
function lastCard(memberId) { const cards = (index().cardsOf[memberId] || []).slice().sort((a, b) => effCard(b).end.localeCompare(effCard(a).end)); return cards[0] || null; }
function validCardAt(memberId, date) {
  const cards = index().cardsOf[memberId] || [];
  return cards.find(c => { const e = effCard(c); return e.start <= date && e.end >= date; }) || cards.find(c => effCard(c).start <= date) || null;
}
function statusText(ms) {
  if (ms.st === 'none') return '<span class="tag gray">Chưa có thẻ</span>';
  const i = ms.info; let txt, cls = '';
  if (ms.st === 'paused') { txt = 'Đang bảo lưu'; cls = 'blue'; }
  else if (ms.st === 'expired') { txt = 'Kỳ mới từ ' + fd(ms.newFrom) + ' chưa đóng' + (ms.overdue > 0 ? ' · trễ ' + ms.overdue + ' ngày' : ''); cls = 'bad'; }
  else if (ms.st === 'soon') { txt = i.daysLeft === 0 ? 'Hết kỳ hôm nay' : 'Còn ' + i.daysLeft + ' ngày (đến ' + fd(i.end) + ')'; cls = 'warn'; }
  else txt = 'Đến ' + fd(i.end);
  return '<span class="tag ' + cls + '">' + esc(txt) + '</span>' + (i && i.bu ? ' <span class="tag blue">bù ' + i.bu + ' ngày</span>' : '') + (ms.debt > 0 ? ' <span class="tag bad">nợ ' + money(ms.debt) + '</span>' : '');
}
function planEnd(plan, start, m) { return effCard({ id: '_p', memberId: m ? m.id : '', start, ...planRule(plan) }, true).end; }
function classPlanFor(m) { for (const id of ((m && m.classIds) || [])) { const c = byId('classes', id); if (c && !c.deleted && c.planId && byId('plans', c.planId)) return { cls: c, plan: byId('plans', c.planId) }; } return null; }
function suggestPrice(m, plan) {
  const cp = classPlanFor(m);
  if (cp && num(cp.cls.groupPrice) && (!plan || cp.plan.id === plan.id)) {
    const n = Math.max(1, live('members').filter(x => !isOff(x) && (x.classIds || []).includes(cp.cls.id)).length);
    return { price: Math.round(num(cp.cls.groupPrice) / n / 1000) * 1000, hint: cp.cls.name + ': ' + money(cp.cls.groupPrice) + ' ÷ ' + n + ' học viên' };
  }
  return { price: num(plan && plan.price), hint: '' };
}

function devCode() {
  // mỗi máy một chữ cái (A, B, C…) để số phiếu thu không bao giờ trùng giữa các máy
  if (!META.dev) {
    const used = new Set(S.receipts.map(r => r.dev || 'A'));
    META.dev = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split('').find(c => !used.has(c)) || 'Z';
    IDB.put('meta', META);
  }
  return META.dev;
}
function nextReceipt() {
  const d = devCode();
  const mx = S.receipts.filter(r => (r.dev || 'A') === d).reduce((m, r) => Math.max(m, num(r.seq)), 0);
  return { dev: d, seq: mx + 1 };
}
const rno = r => 'PT-' + (r.dev || 'A') + String(num(r.seq)).padStart(4, '0');

/* ---------- ảnh ---------- */
const PH = new Map();
function compress(file, max, q, square) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
      const s = Math.min(1, max / Math.max(sw, sh)); const w = Math.round(sw * s), h = Math.round(sh * s);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      URL.revokeObjectURL(img.src); res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => rej(new Error('Không đọc được ảnh'));
    img.src = URL.createObjectURL(file);
  });
}
// Logo: giữ nguyên toàn bộ hình (không cắt), tự bỏ viền trắng/trong suốt thừa, đặt chính giữa nền trắng vuông
// Logo: giữ nguyên bố cục và vị trí như file gốc (không cắt, không căn lại), chỉ thu nhỏ; giữ nền trong suốt
function fitLogo(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 800 / Math.max(W, H));
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data; let alpha = false;
      for (let o = 3; o < d.length; o += 16) if (d[o] < 250) { alpha = true; break; }
      const data = c.toDataURL('image/png');
      URL.revokeObjectURL(img.src); res({ circle: data, raw: data, alpha });
    };
    img.onerror = () => rej(new Error('Không đọc được ảnh'));
    img.src = URL.createObjectURL(file);
  });
}
function pickLogoFile() {
  return new Promise(res => {
    const fp = $('#filepick'); fp.value = '';
    fp.onchange = async () => { const f = fp.files[0]; if (!f) return res(null); try { res(await fitLogo(f)); } catch (e) { toast(e.message); res(null); } };
    fp.click();
  });
}
function pickImage(max, q, square) {
  return new Promise(res => {
    const fp = $('#filepick'); fp.value = '';
    fp.onchange = async () => { const f = fp.files[0]; if (!f) return res(null); try { res(await compress(f, max, q, square)); } catch (e) { toast(e.message); res(null); } };
    fp.click();
  });
}
async function savePhoto(data) { const id = 'p' + uid(); PH.set(id, data); await IDB.put('photos', { id, data, _dirty: 1 }); scheduleSync(); return id; }
const fetching = new Set();
async function loadPhoto(id) {
  if (PH.has(id)) return PH.get(id);
  const r = await IDB.get('photos', id);
  if (r) { PH.set(id, r.data); return r.data; }
  if (!CFG.scriptUrl || !navigator.onLine || fetching.has(id)) return null;
  fetching.add(id);
  try { const j = await api('photo_get', { id }); if (j.data) { if (j.data.includes(';base64,iVBOR')) j.data = j.data.replace(/^data:[^;]+;/, 'data:image/png;'); PH.set(id, j.data); await IDB.put('photos', { id, data: j.data }); return j.data; } } catch (e) { } finally { fetching.delete(id); }
  return null;
}
function hydrate() {
  document.querySelectorAll('[data-ph]').forEach(async el => {
    const d = await loadPhoto(el.dataset.ph);
    if (!d) return;
    if (el.tagName === 'IMG') { if (el.classList.contains('hlogo')) el.onload = fitName; el.src = d; }
    else { const i = document.createElement('img'); i.src = d; i.className = el.className; i.onclick = el.onclick; el.replaceWith(i); }
  });
}
const avatar = (m, lg) => m && m.photo ? `<div class="av${lg ? ' lg' : ''}" data-ph="${esc(m.photo)}">${esc(initials(m.name))}</div>` : `<div class="av${lg ? ' lg' : ''}">${esc(initials(m && m.name))}</div>`;

/* ---------- đồng bộ Google ---------- */
let syncTimer = null, syncing = false, syncState = 'none', syncMsg = '';
function scheduleSync(ms = 3000) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), ms); }
async function api(action, payload) {
  const r = await fetch(CFG.scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: CFG.key, action, ...payload }) });
  const txt = await r.text(); let j;
  try { j = JSON.parse(txt); } catch (e) { throw new Error('Địa chỉ đồng bộ chưa đúng hoặc chưa cấp quyền "Bất kỳ ai"'); }
  if (!j.ok) throw new Error(j.error || 'Lỗi máy chủ');
  return j;
}
function pendingCount() { return TABLES.reduce((s, t) => s + S[t].filter(r => r._dirty).length, 0); }
function setSync(st, msg) { syncState = st; syncMsg = msg || ''; const el = $('#syncpill'); if (el) el.outerHTML = syncPill(); }
function syncPill() {
  const pend = pendingCount();
  let dot = 'off', txt = 'Chưa đồng bộ';
  if (!CFG.scriptUrl) { dot = ''; txt = 'Chỉ lưu trên máy'; }
  else if (syncState === 'busy') { dot = 'busy'; txt = 'Đang đồng bộ…'; }
  else if (syncState === 'err') { dot = 'err'; txt = 'Lỗi đồng bộ'; }
  else if (!navigator.onLine) { dot = 'off'; txt = 'Offline' + (pend ? ' · ' + pend + ' chờ' : ''); }
  else if (pend) { dot = 'off'; txt = pend + ' thay đổi chờ'; }
  else if (META.lastSync) { dot = 'ok'; const d = new Date(META.lastSync); txt = 'Đã lưu ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  return `<button class="sync" id="syncpill" onclick="App.syncInfo()"><i class="dot ${dot}"></i>${txt}</button>`;
}
async function uploadPhotos() {
  const all = await IDB.all('photos');
  for (const p of all.filter(p => p._dirty)) {
    await api('photo_put', { id: p.id, data: p.data });
    delete p._dirty; await IDB.put('photos', p);
  }
}
function normalize(t, r) {
  const o = {};
  for (const k in r) {
    let v = r[k];
    if (NUMF.includes(k)) v = (v === '' || v === null || v === undefined) ? (k === 'deleted' ? 0 : '') : +v;
    o[k] = v;
  }
  if (!o.deleted) o.deleted = 0;
  if (typeof o._fu === 'string') { try { o._fu = JSON.parse(o._fu.replace(/^json:/, '')); } catch (e) { o._fu = {}; } }
  return o;
}
async function syncNow(manual) {
  if (!CFG.scriptUrl || !CFG.key) { if (manual) toast('Chưa cài đặt đồng bộ Google (Thêm → Đồng bộ)'); setSync('none'); return; }
  if (!navigator.onLine) { setSync('off'); if (manual) toast('Đang offline, sẽ tự đồng bộ khi có mạng'); return; }
  if (syncing) return;
  syncing = true; setSync('busy');
  try {
    if (!META.dev) { const d = await api('device', {}); META.dev = d.dev; await IDB.put('meta', META); }
    await uploadPhotos();
    const changes = {}, sent = {};
    TABLES.forEach(t => {
      const d = S[t].filter(r => r._dirty);
      if (d.length) { changes[t] = d.map(r => { const c = { ...r }; delete c._dirty; return c; }); sent[t] = d.map(r => [r.id, r.updatedAt]); }
    });
    const j = await api('sync', { since: META.lastSync || 0, changes, tables: TABLES });
    for (const t in sent) for (const [id, u] of sent[t]) { const r = byId(t, id); if (r && r.updatedAt === u) { delete r._dirty; await IDB.put(t, r); } }
    let changed = 0;
    for (const t of TABLES) for (const raw of (j.data[t] || [])) {
      const rr = normalize(t, raw); if (!rr.id) continue;
      const i = S[t].findIndex(x => x.id === rr.id), l = S[t][i];
      const m = l ? mergeRec(l, rr) : rr;
      if (!l || JSON.stringify(m) !== JSON.stringify(l)) {
        if (i < 0) S[t].push(m); else S[t][i] = m;
        await IDB.put(t, m); changed++;
      }
    }
    META.lastSync = j.serverTime; META.serverVer = num(j.ver); await IDB.put('meta', META);
    IX = null; applyBrand(); setSync('ok');
    if (changed || manual) render();
    if (manual) toast('Đã đồng bộ với Google Sheets');
  } catch (e) {
    setSync('err', e.message);
    if (manual) toast('Lỗi: ' + e.message, 4000);
  } finally { syncing = false; }
}

/* ---------- giao diện chung ---------- */
let view = 'home', arg = null, stack = [];
let UI = { memFilter: 'all', memQ: '', moneyTab: 'in', month: monthKey(today()), attDate: today(), rp: 'month', rpVal: monthKey(today()), s1aGroup: false };
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  classes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  members: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5"/></svg>',
  money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="3"/><path d="M6 6V4h12v2"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-3"/><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v2.5"/><path d="M4 7.5h15a1 1 0 0 1 1 1V11"/><rect x="14" y="11" width="7" height="5" rx="1.5"/><circle cx="17" cy="13.5" r=".6" fill="currentColor"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3.5" y="13" width="4" height="7" rx="1"/><rect x="10" y="9" width="4" height="11" rx="1"/><rect x="16.5" y="4" width="4" height="16" rx="1"/></svg>',
  calcheck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  bellfill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v4.6L4.3 16.3A1 1 0 0 0 5.2 18h13.6a1 1 0 0 0 .9-1.7L18 13.6V9a6 6 0 0 0-6-6zm-2 16.5a2 2 0 0 0 4 0z"/></svg>',
  sunrise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M7 17a5 5 0 0 1 10 0M3 17h18M5 20h14M12 4v3M4.9 9.9l1.4 1.4M19.1 9.9l-1.4 1.4M2 13.5h2M20 13.5h2"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
};
const YOGI = '<svg viewBox="0 0 64 64" fill="currentColor"><circle cx="35" cy="11" r="5"/><path d="M33 18c-3 1-5 4-5 7l-1 13c0 2 1 3 3 3h2l-3 17a2.5 2.5 0 0 0 5 1l4-19c1-3-1-5-3-5h-1l1-9 9 8a2.5 2.5 0 0 0 3-4l-6-6 7-4c3-2 4-6 2-9l-3-3a2 2 0 0 0-3 3l2 2c1 1 0 2-1 2l-8 4c-1-1-2-1-3-1z"/></svg>';
const LOTUS = '<svg viewBox="0 0 40 24" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M20 4c-3 4-3 10 0 15 3-5 3-11 0-15z"/><path d="M20 19c-4-2-8-6-9-11 5 0 8 4 9 11zM20 19c4-2 8-6 9-11-5 0-8 4-9 11z"/><path d="M20 19c-5 0-10-2-13-6 5-1 10 1 13 6zM20 19c5 0 10-2 13-6-5-1-10 1-13 6z"/><path d="M8 21h24"/></svg>';
const brandLogo = cls => { const free = CFG.logoShape === 'free' && (CFG.logoRaw || CFG.logo); const id = free ? (CFG.logoRaw || CFG.logo) : CFG.logo; return id ? `<img class="${cls}${free ? ' free' : ''}" data-ph="${esc(id)}" alt="">` : `<div class="${cls} deflogo">${YOGI}</div>`; };
const classIcon = st => { const h = +String(st || '0').slice(0, 2); return h < 9 ? ICONS.sunrise : h >= 19 ? ICONS.moon : ICONS.sun; };
function renderTabs() {
  const due = remindList().length;
  const tabs = [['home', 'Hôm nay'], ['classes', 'Ca tập'], ['members', 'Học viên'], ['money', 'Thu chi'], ['more', 'Thêm']];
  $('#tabs').innerHTML = tabs.map(([k, l]) => `<button class="${(stack.length ? stack[0][0] : view) === k ? 'on' : ''}" onclick="App.go('${k}')">${ICONS[k]}<span>${l}${k === 'home' && due ? '<span class="badge">' + due + '</span>' : ''}</span></button>`).join('');
}
function topBar(title, back) {
  return `<div class="top">${back ? '<button class="back" onclick="App.back()">‹</button>' : ''}<h1>${esc(title)}</h1>${syncPill()}</div>`;
}
function render() {
  const V = VIEWS[view] || VIEWS.home;
  $('#app').innerHTML = V(arg);
  renderTabs(); hydrate(); fitName();
}
// Tên phòng tập luôn nằm 1 dòng: tự thu nhỏ chữ nếu dài (tối thiểu 17px), sau khi font tải xong thì canh lại
function fitName() {
  const h = document.querySelector('.htxt h1'); if (!h) return;
  const row = h.closest('.hero-row'), logo = row.querySelector('.hlogo'), dv = row.querySelector('.hdiv');
  const avail = row.clientWidth - (logo ? logo.getBoundingClientRect().width : 0) - (dv ? 1.5 : 0) - 2 * 14 - 2;
  h.style.fontSize = ''; const base = parseFloat(getComputedStyle(h).fontSize);
  if (h.scrollWidth > avail) h.style.fontSize = Math.max(17, base * avail / h.scrollWidth) + 'px';
}
if (document.fonts) document.fonts.ready.then(fitName);
function go(v, a) { stack = []; view = v; arg = a; render(); window.scrollTo(0, 0); }
function push(v, a) { stack.push([view, arg, window.scrollY]); view = v; arg = a; render(); window.scrollTo(0, 0); }
function back() { if (pendingColor) { pendingColor = null; applyBrand(); } pendingLogo = undefined; const p = stack.pop(); if (!p) return go('home'); view = p[0]; arg = p[1]; render(); window.scrollTo(0, p[2] || 0); }

let sheetSubmit = null;
function openSheet(html, onSubmit) {
  sheetSubmit = onSubmit || null;
  $('#sheet').innerHTML = '<div class="grab"></div>' + html;
  $('#mask').style.display = 'block';
  requestAnimationFrame(() => $('#sheet').classList.add('open'));
  $('#sheet').scrollTop = 0; hydrate();
}
function closeSheet() { $('#sheet').classList.remove('open'); $('#mask').style.display = 'none'; sheetSubmit = null; }
function fv(id) { const e = document.getElementById(id); return e ? e.value.trim() : ''; }
async function submitSheet() { if (!sheetSubmit) return; try { const r = await sheetSubmit(); if (r !== false) { closeSheet(); render(); } } catch (e) { toast(e.message); } }
function moneyInput(id, val, ph) { return `<input id="${id}" inputmode="numeric" value="${moneyIn(val)}" placeholder="${ph || '0'}" oninput="App.fmtMoney(this)">`; }
function fmtMoney(el) { const n = num(el.value); el.value = n ? n.toLocaleString('vi-VN') : ''; }

/* ---------- danh sách cần nhắc ---------- */
function remindList() {
  return live('members').filter(m => !isOff(m)).map(m => ({ m, s: memberState(m) }))
    .filter(x => x.s.st !== 'paused' && (((x.s.st === 'soon' || x.s.st === 'expired') && !quitting(x.m)) || x.s.debt > 0))
    .sort((a, b) => (a.s.info ? a.s.info.daysLeft ?? 99 : 99) - (b.s.info ? b.s.info.daysLeft ?? 99 : 99));
}
function classesOn(date) {
  const wd = pd(date).getDay();
  return live('classes').filter(c => num(c.active) !== 0 && (c.weekdays || []).map(Number).includes(wd)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
}
function sumRange(t, from, to) { return live(t).filter(r => r.date >= from && r.date <= to).reduce((s, r) => s + num(r.amount), 0); }
function monthRange(mk) { const [y, m] = mk.split('-').map(Number); return [mk + '-01', ds(new Date(y, m, 0))]; }

/* ================= CÁC MÀN HÌNH ================= */
const VIEWS = {};

VIEWS.home = () => {
  const t = today(), [mf, mt] = monthRange(monthKey(t));
  const actives = live('members').filter(m => { if (isOff(m)) return false; const s = memberState(m); return s.st === 'ok' || s.st === 'soon'; }).length;
  const rev = sumRange('receipts', mf, mt), exp = sumRange('expenses', mf, mt);
  const rl = remindList();
  const cls = classesOn(t);
  const att = live('attendance').filter(a => a.date === t);
  let banner = '';
  if (!CFG.scriptUrl) {
    const days = META.lastBackup ? Math.floor((Date.now() - META.lastBackup) / 86400000) : null;
    banner = `<div class="banner ${days === null || days > 7 ? 'bad' : ''}">Dữ liệu đang chỉ lưu trên iPhone. ${days === null ? 'Chưa sao lưu lần nào.' : 'Sao lưu lần cuối ' + days + ' ngày trước.'} <a href="#" onclick="App.push('sync');return false">Cài đồng bộ Google</a> hoặc <a href="#" onclick="App.backup();return false">sao lưu ngay</a>.</div>`;
  } else if (syncState === 'err') {
    banner = `<div class="banner bad">Đồng bộ lỗi: ${esc(syncMsg)}. Dữ liệu vẫn an toàn trên máy, app sẽ thử lại.</div>`;
  }
  const dayTxt = (new Date().getDay() === 0 ? 'Chủ nhật' : 'Thứ ' + (new Date().getDay() + 1)) + ', ' + fd(t);
  const stat = (ic, label, val, extra) => `<div class="stat2 ${extra || ''}"><div class="sh"><div class="ico">${ic}</div><small>${label}</small></div><b>${val}</b></div>`;
  return `<header class="hero">
    <div class="hero-top">${syncPill()}<button class="bell" onclick="document.getElementById('remind').scrollIntoView({behavior:'smooth'})" aria-label="Cần nhắc học phí">${ICONS.bell}${rl.length ? '<i></i>' : ''}</button></div>
    <div class="hero-row">${brandLogo('hlogo')}<div class="hdiv"></div>
      <div class="htxt"><h1>${esc(CFG.studio || 'Phòng tập Yoga')}</h1>${CFG.slogan ? `<p>${esc(CFG.slogan)}</p>` : ''}<div class="lotus"><span></span>${LOTUS}<span></span></div></div></div>
    <svg class="wave" viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 34 C 90 0 170 6 250 26 S 360 52 400 18 V60 H0z" fill="var(--priL)" opacity=".55"/><path d="M0 44 C 110 14 190 22 270 38 S 370 58 400 34 V60 H0z" fill="var(--bg)"/></svg>
  </header>
  <main class="homemain">
  <div class="today">${dayTxt}</div>
  ${banner}
  <div class="stats">
    ${stat(ICONS.members, 'Học viên đang tập', actives)}
    ${stat(ICONS.calcheck, 'Cần nhắc học phí', rl.length, 'warm' + (rl.length ? ' hot' : ''))}
    ${stat(ICONS.wallet, 'Thu tháng ' + (+t.slice(5, 7)), money(rev))}
    ${stat(ICONS.chart, 'Lãi tạm tính tháng', money(rev - exp))}
  </div>
  <div class="sec2" id="remind"><span class="si">${ICONS.bellfill}</span>Cần nhắc học phí</div>
  ${rl.length ? '<div class="list">' + rl.map(({ m, s }) => `<div class="item">${avatar(m)}<div class="t" onclick="App.push('member','${m.id}')"><b>${esc(m.name)}</b><small>${statusText(s)}</small></div><button class="btn sm ghost" onclick="App.reminder('${m.id}')">Phiếu nhắc</button></div>`).join('') + '</div>'
      : `<div class="emptycard"><svg class="leaf l" viewBox="0 0 60 40"><path d="M2 38C10 14 30 4 58 6 50 28 30 40 2 38z" fill="currentColor"/></svg><svg class="leaf r" viewBox="0 0 60 40"><path d="M58 38C50 14 30 4 2 6c8 22 28 34 56 32z" fill="currentColor"/></svg>
         <svg class="doc" viewBox="0 0 64 56" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="14" y="6" width="28" height="36" rx="4" fill="var(--card)"/><path d="M20 15h16M20 22h16M20 29h10"/><circle cx="42" cy="40" r="9" fill="currentColor" stroke="none" opacity=".75"/><path d="M38 40l3 3 5-6" stroke="#fff"/><path d="M6 20l4 2M8 30l4-1M50 8l2-4M54 14l4-1" stroke-linecap="round"/></svg>
         <div>Không có ai cần nhắc 🎉</div></div>`}
  <div class="card classcard">
    <div class="cc-head"><span class="si">${ICONS.classes}</span><b>Ca hôm nay</b><button onclick="App.go('classes')">Điểm danh ›</button></div>
    <div class="list inner">${cls.length ? cls.map(c => { const n = att.filter(a => a.classId === c.id).length; return `<div class="item" onclick="App.attend('${c.id}','${t}')"><span class="cico">${classIcon(c.start)}</span><div class="t"><b>${esc(c.start)} – ${esc(c.end)} · ${esc(c.name)}</b>${c.teacher ? `<small>${esc(c.teacher)}</small>` : ''}</div><span class="tag ${n ? '' : 'gray'}">${n} có mặt</span></div>`; }).join('') : '<div class="empty">Hôm nay không có ca nào</div>'}</div>
  </div>
  <div class="quick">
    <button onclick="App.go('members')">${ICONS.members}<span>Học viên</span></button>
    <button onclick="App.go('classes')">${ICONS.classes}<span>Ca tập</span></button>
    <button onclick="App.go('money')">${ICONS.wallet}<span>Thu chi</span></button>
    <button onclick="App.go('more');App.push('report')">${ICONS.chart}<span>Báo cáo</span></button>
  </div>
  </main>`;
};

/* ----- Ca tập & điểm danh ----- */
VIEWS.classes = () => {
  const d = UI.attDate, cls = classesOn(d), att = live('attendance').filter(a => a.date === d);
  const extra = att.filter(a => !a.classId || !cls.find(c => c.id === a.classId));
  return topBar('Ca tập') + `<main>
  <div class="datebar"><button onclick="App.shiftDate(-1)">‹</button><input type="date" value="${d}" onchange="App.setAttDate(this.value)"><button onclick="App.shiftDate(1)">›</button></div>
  <div class="note">${WD[pd(d).getDay()] === 'CN' ? 'Chủ nhật' : 'Thứ ' + (pd(d).getDay() + 1)}${d === today() ? ' · Hôm nay' : ''}</div>
  <div class="list">${cls.length ? cls.map(c => { const reg = live('members').filter(m => (m.classIds || []).includes(c.id) && !isOff(m)).length; const n = att.filter(a => a.classId === c.id).length; return `<div class="item" onclick="App.attend('${c.id}','${d}')"><div class="t"><b>${esc(c.start)}–${esc(c.end)} · ${esc(c.name)}</b><small>${esc(c.teacher || 'Chưa ghi HLV')} · ${reg} học viên đăng ký</small></div><span class="tag ${n ? '' : 'gray'}">${n} có mặt</span></div>`; }).join('') : '<div class="empty">Không có ca nào vào ngày này</div>'}</div>
  ${extra.length ? `<div class="sec">Buổi lẻ / ca kèm (${extra.length})</div><div class="list">${extra.map(a => { const m = byId('members', a.memberId); return `<div class="item">${avatar(m)}<div class="t"><b>${esc(m ? m.name : '?')}</b><small>${esc(a.note || 'Buổi lẻ')}</small></div></div>`; }).join('')}</div>` : ''}
  <div class="sec">Danh sách ca <button onclick="App.classForm()">+ Thêm ca</button></div>
  <div class="list">${live('classes').sort((a, b) => (a.start || '').localeCompare(b.start || '')).map(c => `<div class="item" onclick="App.classForm('${c.id}')"><div class="t"><b>${esc(c.name)}${num(c.active) === 0 ? ' (ngưng)' : ''}</b><small>${esc(c.start)}–${esc(c.end)} · ${(c.weekdays || []).map(Number).sort((a, b) => (a || 7) - (b || 7)).map(w => WD[w]).join(', ')}${c.teacher ? ' · ' + esc(c.teacher) : ''}</small><div style="margin-top:4px"><span class="tag ${c.kind === 'private' ? 'warn' : c.kind === 'kid' ? 'blue' : ''}">${KIND[c.kind || 'community']}</span> <span class="tag gray">${esc(cycleText(c))}</span>${num(c.price) ? ` <span class="tag gray">${money(c.price)}</span>` : ''}</div></div><div style="text-align:center;flex:none;padding:6px 10px;border-radius:12px;background:var(--pri2)" onclick="event.stopPropagation();App.push('roster','${c.id}')"><b style="font-size:20px;color:var(--pri)">${regCount(c.id)}</b><small style="display:block;color:var(--mute);font-size:11px">${num(c.capacity) ? '/' + num(c.capacity) + ' ' : ''}học viên</small></div><span style="color:var(--mute)">›</span></div>`).join('') || '<div class="empty">Chưa có ca nào. Bấm “+ Thêm ca”.</div>'}</div>
  </main>`;
};
function segPick(b) { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }
function segVal(id) { const b = document.querySelector('#' + id + ' button.on'); return b ? b.dataset.v : ''; }
function classCycle() { const w = segVal('c_cycle') === 'weeks'; $('#c_plbl').textContent = 'Học phí ' + (w ? 'mỗi kỳ (' + (num(fv('c_wk')) || 4) + ' tuần)' : 'mỗi tháng');  $('#c_wrow').style.display = w ? '' : 'none'; $('#c_cnote').textContent = w ? 'VD 5 buổi/tuần × 4 tuần = kỳ 20 buổi; 3 buổi/tuần × 4 tuần = kỳ 12 buổi. Kỳ kéo dài đúng số tuần, cộng thêm ngày bù khi phòng nghỉ.' : 'Mỗi học viên có ngày vào khác nhau; kỳ tính từ ngày vào đến cùng ngày tháng sau.'; }
function classForm(id) {
  const c = byId('classes', id) || { name: '', start: '06:00', end: '07:00', weekdays: [1, 2, 3, 4, 5], teacher: '', capacity: '', active: 1, kind: 'community', cycle: 'month', months: 1, perWeek: 5, weeks: 4 };
  const wds = (c.weekdays || []).map(Number);
  openSheet(`<h2>${id ? 'Sửa ca tập' : 'Thêm ca tập'}<button onclick="App.closeSheet()">Đóng</button></h2>
  <label class="f"><span>Tên ca</span><input id="c_name" value="${esc(c.name)}" placeholder="VD: Ca sáng, Lớp Kid"></label>
  <div class="row"><label class="f"><span>Bắt đầu</span><input id="c_start" type="time" value="${esc(c.start)}"></label><label class="f"><span>Kết thúc</span><input id="c_end" type="time" value="${esc(c.end)}"></label></div>
  <label class="f"><span>Các ngày trong tuần</span><div class="wk">${[1, 2, 3, 4, 5, 6, 0].map(w => `<label><input type="checkbox" name="c_wd" value="${w}" ${wds.includes(w) ? 'checked' : ''}><span>${WD[w]}</span></label>`).join('')}</div></label>
  <div class="row"><label class="f"><span>Huấn luyện viên</span><input id="c_teacher" value="${esc(c.teacher)}"></label><label class="f"><span>Sĩ số tối đa</span><input id="c_cap" inputmode="numeric" value="${esc(c.capacity)}"></label></div>
  <label class="f"><span>Loại ca</span></label><div class="seg" id="c_kind">${Object.entries(KIND).map(([k, l]) => `<button type="button" class="${(c.kind || 'community') === k ? 'on' : ''}" onclick="App.segPick(this)" data-v="${k}">${l}</button>`).join('')}</div>
  <label class="f"><span>Chu kỳ tính phí</span></label><div class="seg" id="c_cycle">${[['month', 'Tròn tháng'], ['weeks', 'Buổi/tuần × số tuần']].map(([k, l]) => `<button type="button" class="${(c.cycle || 'month') === k ? 'on' : ''}" onclick="App.segPick(this);App.classCycle()" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="row" id="c_wrow" style="${c.cycle === 'weeks' ? '' : 'display:none'}"><label class="f"><span>Số buổi / tuần</span><input id="c_pw" inputmode="numeric" value="${num(c.perWeek) || (c.weekdays || []).length || 5}"></label><label class="f"><span>Số tuần / kỳ</span><input id="c_wk" inputmode="numeric" value="${num(c.weeks) || 4}"></label></div>
  <div class="note" id="c_cnote">${c.cycle === 'weeks' ? 'VD 5 buổi/tuần × 4 tuần = kỳ 20 buổi; 3 buổi/tuần × 4 tuần = kỳ 12 buổi. Kỳ kéo dài đúng số tuần, cộng thêm ngày bù khi phòng nghỉ.' : 'Mỗi học viên có ngày vào khác nhau; kỳ tính từ ngày vào đến cùng ngày tháng sau.'}</div>
  <label class="f"><span id="c_plbl">Học phí ${c.cycle === 'weeks' ? 'mỗi kỳ (' + (num(c.weeks) || 4) + ' tuần)' : 'mỗi tháng'}</span>${moneyInput('c_price', c.price, 'VD 450.000')}</label>
  <div class="note">Học viên vào ca này mặc định đóng học phí này. Trường hợp đặc biệt thì ghi “Học phí riêng” trong hồ sơ học viên.</div>
  <label class="f"><span>Trạng thái</span><select id="c_active"><option value="1">Đang hoạt động</option><option value="0" ${num(c.active) === 0 ? 'selected' : ''}>Ngưng</option></select></label>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Lưu</button></div>
  ${id ? `<div class="btns"><button class="btn red" onclick="App.delRec('classes','${id}','ca tập này')">Xoá ca</button></div>` : ''}`, async () => {
    const name = fv('c_name'); if (!name) throw new Error('Nhập tên ca');
    const wd = [...document.querySelectorAll('input[name=c_wd]:checked')].map(i => +i.value);
    if (!wd.length) throw new Error('Chọn ít nhất 1 ngày');
    await save('classes', { ...c, name, start: fv('c_start'), end: fv('c_end'), weekdays: wd, teacher: fv('c_teacher'), capacity: num(fv('c_cap')) || '', active: +fv('c_active'), kind: segVal('c_kind'), cycle: segVal('c_cycle'), months: 1, perWeek: num(fv('c_pw')) || wd.length, weeks: num(fv('c_wk')) || 4, price: num(fv('c_price')) || '' });
    toast('Đã lưu ca tập');
  });
}
function attend(classId, date) {
  const c = byId('classes', classId);
  const att = live('attendance').filter(a => a.date === date && a.classId === classId);
  const reg = live('members').filter(m => (m.classIds || []).includes(classId) && !isOff(m));
  const ids = [...new Set([...reg.map(m => m.id), ...att.map(a => a.memberId)])];
  const rows = ids.map(id => byId('members', id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  openSheet(`<h2>${esc(c.name)} · ${fd(date)}<button onclick="App.closeSheet();App.render()">Xong</button></h2>
  <div class="note">${esc(c.start)}–${esc(c.end)} · Chạm vào học viên để điểm danh (chỉ để theo dõi chuyên cần, không trừ buổi).</div>
  <div class="list">${rows.length ? rows.map(m => { const on = att.find(a => a.memberId === m.id); const card = validCardAt(m.id, date); const ci = card ? cardInfo(card, date) : null; const ms = memberState(m); const warn = !card ? 'Chưa có thẻ' : ms.st === 'expired' ? 'Chưa đóng kỳ mới' : ms.st === 'paused' ? 'Đang bảo lưu' : ''; return `<div class="item" onclick="App.toggleAtt('${classId}','${date}','${m.id}')">${avatar(m)}<div class="t"><b>${esc(m.name)}</b><small>${warn ? '<span class="tag bad">' + warn + '</span>' : card ? esc(card.planName || '') + ' · đến ' + fd(ci.end) : ''}</small></div><div class="chk ${on ? 'on' : ''}">✓</div></div>`; }).join('') : '<div class="empty">Chưa có học viên đăng ký ca này</div>'}</div>
  <div class="btns"><button class="btn line" onclick="App.addToAttend('${classId}','${date}')">+ Thêm học viên học bù</button></div>
  <div class="btns"><button class="btn ghost" onclick="App.offForm(null,'class','${classId}')">Ca nghỉ đột xuất → bù ngày cho cả ca</button></div>`);
}
const attId = (date, classId, memberId) => 'a_' + date + '_' + (classId || 'le') + '_' + memberId;
async function toggleAtt(classId, date, memberId) {
  const a = live('attendance').find(x => x.date === date && x.classId === classId && x.memberId === memberId);
  if (a) await removeRec('attendance', a.id);
  else { const card = validCardAt(memberId, date); const id = attId(date, classId, memberId); await save('attendance', { ...(byId('attendance', id) || {}), id, deleted: 0, date, classId, memberId, cardId: card ? card.id : '' }); }
  attend(classId, date);
}
function addToAttend(classId, date) {
  pickMember('Chọn học viên học bù', async id => { const card = validCardAt(id, date); const aid = attId(date, classId, id); await save('attendance', { ...(byId('attendance', aid) || {}), id: aid, deleted: 0, date, classId, memberId: id, cardId: card ? card.id : '', note: 'Học bù' }); attend(classId, date); });
}
function pickMember(title, cb) {
  window._pickCb = cb;
  const list = live('members').filter(m => !isOff(m)).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  openSheet(`<h2>${esc(title)}<button onclick="App.closeSheet()">Đóng</button></h2>
  <input placeholder="Tìm tên hoặc số điện thoại" oninput="App.filterPick(this.value)">
  <div class="list" style="margin-top:8px" id="picklist">${list.map(m => `<div class="item" data-q="${esc(noAccent(m.name + ' ' + (m.phone || '')).toLowerCase())}" onclick="window._pickCb('${m.id}')">${avatar(m)}<div class="t"><b>${esc(m.name)}</b><small>${esc(m.phone || '')}</small></div></div>`).join('') || '<div class="empty">Chưa có học viên</div>'}</div>`);
}
function filterPick(q) { q = noAccent(q).toLowerCase(); document.querySelectorAll('#picklist .item').forEach(e => e.style.display = e.dataset.q.includes(q) ? '' : 'none'); }

/* ----- Học viên ----- */
VIEWS.members = () => {
  const f = UI.memFilter, q = noAccent(UI.memQ).toLowerCase();
  let list = live('members').map(m => ({ m, s: memberState(m) }));
  const cnt = { all: 0, active: 0, soon: 0, expired: 0, paused: 0, debt: 0, off: 0 };
  list.forEach(({ m, s }) => {
    const off = isOff(m);
    if (off) cnt.off++; else cnt.all++;
    if (!off && (s.st === 'ok' || s.st === 'soon')) cnt.active++;
    if (!off && s.st === 'soon') cnt.soon++;
    if (!off && s.st === 'paused') cnt.paused++;
    if (!off && (s.st === 'expired' || s.st === 'none')) cnt.expired++;
    if (s.debt > 0) cnt.debt++;
  });
  list = list.filter(({ m, s }) => {
    const off = isOff(m);
    if (f === 'off') return off; if (off) return false;
    if (f === 'active') return s.st === 'ok' || s.st === 'soon';
    if (f === 'soon') return s.st === 'soon';
    if (f === 'paused') return s.st === 'paused';
    if (f === 'expired') return s.st === 'expired' || s.st === 'none';
    if (f === 'debt') return s.debt > 0;
    return true;
  }).filter(({ m }) => !q || noAccent(m.name + ' ' + (m.phone || '')).toLowerCase().includes(q))
    .sort((a, b) => a.m.name.localeCompare(b.m.name, 'vi'));
  const chips = [['all', 'Tất cả'], ['active', 'Đang tập'], ['soon', 'Sắp hết'], ['expired', 'Chưa đóng kỳ mới'], ['paused', 'Bảo lưu'], ['debt', 'Còn nợ'], ['off', 'Đã nghỉ']];
  return topBar('Học viên') + `<main>
  <input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="🔍 Tìm tên hoặc số điện thoại" value="${esc(UI.memQ)}" oninput="App.memSearch(this.value)">
  <div class="chips">${chips.map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" onclick="App.memFilter('${k}')">${l} ${cnt[k]}</button>`).join('')}</div>
  <div class="list" id="memlist">${list.map(({ m, s }) => `<div class="item" onclick="App.push('member','${m.id}')">${avatar(m)}<div class="t"><b>${esc(m.name)}</b><small>${isOff(m) ? '<span class="tag gray">Đã nghỉ' + (m.quitDate ? ' từ ' + fd(m.quitDate) : '') + '</span>' + (s.debt > 0 ? ' <span class="tag bad">nợ ' + money(s.debt) + '</span>' : '') : statusText(s) + (quitting(m) ? ' <span class="tag gray">nghỉ từ ' + fd(m.quitDate) + '</span>' : '')}</small></div><span style="color:var(--mute)">›</span></div>`).join('') || '<div class="empty">Không có học viên</div>'}</div>
  </main><button class="fab" onclick="App.memberForm()">+</button>`;
};
VIEWS.roster = cid => {
  const c = byId('classes', cid); if (!c) return topBar('Ca tập', 1) + '<main><div class="empty">Không tìm thấy ca</div></main>';
  const list = live('members').filter(m => !isOff(m) && (m.classIds || []).includes(cid)).map(m => ({ m, s: memberState(m) })).sort((a, b) => a.m.name.localeCompare(b.m.name, 'vi'));
  const n = { ok: 0, soon: 0, due: 0, paused: 0 };
  list.forEach(({ s }) => { if (s.st === 'ok') n.ok++; else if (s.st === 'soon') n.soon++; else if (s.st === 'paused') n.paused++; else n.due++; });
  return topBar(c.name, 1) + `<main>
  <div class="card"><b>${esc(c.start)}–${esc(c.end)}</b> · ${(c.weekdays || []).map(Number).sort((a, b) => (a || 7) - (b || 7)).map(w => WD[w]).join(', ')}${c.teacher ? ' · ' + esc(c.teacher) : ''}
  <div style="margin-top:6px"><span class="tag">${list.length}${num(c.capacity) ? '/' + num(c.capacity) : ''} học viên</span> ${n.soon ? `<span class="tag warn">${n.soon} sắp hết kỳ</span> ` : ''}${n.due ? `<span class="tag bad">${n.due} chưa đóng kỳ mới</span> ` : ''}${n.paused ? `<span class="tag blue">${n.paused} bảo lưu</span>` : ''}</div></div>
  <div class="list">${list.map(({ m, s }) => `<div class="item" onclick="App.push('member','${m.id}')">${avatar(m)}<div class="t"><b>${esc(m.name)}</b><small>${statusText(s)}${quitting(m) ? ' <span class="tag gray">nghỉ từ ' + fd(m.quitDate) + '</span>' : ''}</small></div><span style="color:var(--mute)">›</span></div>`).join('') || '<div class="empty">Chưa có học viên đăng ký ca này</div>'}</div>
  </main>`;
};
VIEWS.member = id => {
  const m = byId('members', id); if (!m) return topBar('Học viên', 1) + '<main><div class="empty">Không tìm thấy</div></main>';
  const s = memberState(m);
  const cls = (m.classIds || []).map(c => byId('classes', c)).filter(Boolean);
  const recs = live('receipts').filter(r => r.memberId === id).sort((a, b) => b.date.localeCompare(a.date));
  const atts = live('attendance').filter(a => a.memberId === id).sort((a, b) => b.date.localeCompare(a.date));
  let cur = '';
  if (s.cur) {
    const i = s.info, c = s.cur;
    const pct = Math.min(100, Math.max(0, diffDays(i.start, today()) / Math.max(1, diffDays(i.start, i.end)) * 100));
    cur = `<div class="card"><b style="font-size:17px">${esc(c.planName || 'Thẻ')}</b><div style="margin-top:6px">${isOff(m) ? '<span class="tag gray">Kỳ cuối ' + fd(i.start) + ' → ' + fd(i.end) + '</span>' + (s.debt > 0 ? ' <span class="tag bad">nợ ' + money(s.debt) + '</span>' : '') : statusText(s)}</div>
    <div class="prog"><i style="width:${s.st === 'expired' ? 100 : pct}%;background:${s.st === 'expired' ? 'var(--bad)' : s.st === 'soon' ? 'var(--warn)' : s.st === 'paused' ? 'var(--blue)' : 'var(--pri)'}"></i></div>
    <div style="margin-top:8px"><div class="kv"><span>Kỳ hiện tại</span><b>${fd(i.start)} → ${fd(i.end)}</b></div>
    ${effCard(c).rule ? `<div class="kv"><span>Cách tính</span><b>${esc(ruleText(effCard(c).rule))}</b></div>` : ''}
    ${i.notes.map(n => `<div class="kv"><span>Ghi chú</span><b style="font-weight:500;text-align:right">${esc(n)}</b></div>`).join('')}
    <div class="kv"><span>Đã đến tập</span><b>${i.used} buổi</b></div>
    <div class="kv"><span>Học phí</span><b>${money(c.price)}</b></div>${num(c.creditUsed) ? `<div class="kv"><span>Trừ tiền bảo lưu</span><b>${money(c.creditUsed)}</b></div>` : ''}<div class="kv"><span>Đã đóng</span><b>${money(i.paid)}</b></div>
    ${i.debt ? `<div class="kv"><span>Còn nợ</span><b style="color:var(--bad)">${money(i.debt)}</b></div>` : ''}</div></div>`;
    if (s.st === 'expired' && !isOff(m)) cur = `<div class="banner bad">Kỳ mới đã bắt đầu từ <b>${fd(s.newFrom)}</b> nhưng chưa đóng học phí${s.overdue > 0 ? ' (trễ ' + s.overdue + ' ngày)' : ''}. Bấm “Gia hạn kỳ mới” khi học viên đóng tiền.</div>` + cur;
    if (s.freeze) cur = `<div class="banner" style="background:#e6effa;color:var(--blue)">Đang bảo lưu từ <b>${fd(s.freeze.from)}</b> · ${s.freeze.mode === 'time' ? 'theo thời gian' : s.freeze.mode === 'money' ? 'quy đổi ' + money(s.freeze.value) : 'quy đổi ' + num(s.freeze.value) + ' buổi'}${s.freeze.reason ? ' · ' + esc(s.freeze.reason) : ''}</div>` + cur;
  }
  return topBar(m.name, 1) + `<main>
  <div class="card" style="display:flex;gap:14px;align-items:center">
    <div onclick="App.changeAvatar('${id}')">${avatar(m, 1)}</div>
    <div style="flex:1;min-width:0"><b style="font-size:18px">${esc(m.name)}</b>${isOff(m) ? ' <span class="tag gray">Đã nghỉ</span>' : ''}<br>
    ${m.phone ? `<a href="tel:${esc(m.phone)}">${esc(m.phone)}</a> · <a href="https://zalo.me/${esc(m.phone.replace(/\D/g, ''))}">Zalo</a>` : '<small style="color:var(--mute)">Chưa có SĐT</small>'}<br>
    <small style="color:var(--mute)">${cls.length ? cls.map(c => esc(c.name)).join(', ') : 'Chưa xếp ca'}${num(m.customPrice) ? ' · học phí riêng ' + money(m.customPrice) + '/kỳ' : ''}</small></div>
    <button class="btn sm line" onclick="App.memberForm('${id}')">Sửa</button></div>
  ${isOff(m) ? `<div class="banner" style="background:#eeece6;color:#4a514c">Đã nghỉ${m.quitDate ? ' từ <b>' + fd(m.quitDate) + '</b>' : ''}${m.quitReason ? ' · ' + esc(m.quitReason) : ''}. Không còn trong danh sách nhắc học phí, ca tập và điểm danh; lịch sử thu tiền vẫn giữ.</div>
  <div class="btns"><button class="btn" onclick="App.returnForm('${id}')">Đi học lại</button>${s.debt ? `<button class="btn ghost" onclick="App.receiptForm({memberId:'${id}'})">Thu nợ</button>` : ''}</div>` : (quitting(m) ? `<div class="banner" style="background:#eeece6;color:#4a514c">Đã báo nghỉ từ <b>${fd(m.quitDate)}</b>${m.quitReason ? ' · ' + esc(m.quitReason) : ''} – vẫn tập tới hết kỳ, không nhắc kỳ mới. <a href="#" onclick="App.cancelQuit('${id}');return false">Huỷ báo nghỉ</a></div>` : '')}
  ${cur || '<div class="card empty">Chưa có thẻ học. Bấm “Bán thẻ / Gia hạn”.</div>'}
  ${isOff(m) ? '' : `<div class="btns"><button class="btn" onclick="App.cardForm('${id}')">${s.cur ? 'Gia hạn kỳ mới' : 'Bán thẻ'}</button>${s.debt ? `<button class="btn ghost" onclick="App.receiptForm({memberId:'${id}'})">Thu nợ</button>` : ''}</div>
  <div class="btns"><button class="btn line" onclick="App.reminder('${id}')">Phiếu nhắc</button><button class="btn line" onclick="App.quickAttend('${id}')">+ Điểm danh</button></div>
  <div class="btns">${s.cur ? (s.freeze ? `<button class="btn ghost" onclick="App.endFreeze('${id}')">Kết thúc bảo lưu</button>` : `<button class="btn line" onclick="App.freezeForm('${id}')">Bảo lưu</button>`) : ''}${quitting(m) ? '' : `<button class="btn line" style="color:var(--bad)" onclick="App.quitForm('${id}')">Báo nghỉ</button>`}</div>`}
  ${s.credit ? `<div class="note">Tiền bảo lưu còn lại: <b>${money(s.credit)}</b> – tự trừ khi gia hạn.</div>` : ''}
  ${m.note ? `<div class="card"><small style="color:var(--mute)">Ghi chú</small><br>${esc(m.note)}</div>` : ''}
  <div class="sec">Các kỳ học phí (${s.cards.length})</div>
  <div class="list">${s.cards.map(c => { const i = cardInfo(c); return `<div class="item" onclick="App.cardForm('${id}','${c.id}')"><div class="t"><b>${esc(c.planName || 'Thẻ')}</b><small>${fd(i.start)} → ${fd(i.end)}${i.bu ? ' · bù ' + i.bu + ' ngày' : ''}${i.debt ? ' · <span style="color:var(--bad)">nợ ' + money(i.debt) + '</span>' : ''}</small></div><span class="amt">${money(c.price)}</span></div>`; }).join('') || '<div class="empty">Chưa có</div>'}</div>
  <div class="sec">Phiếu thu (${recs.length})</div>
  <div class="list">${recs.map(r => receiptRow(r)).join('') || '<div class="empty">Chưa có</div>'}</div>
  <div class="sec">Điểm danh gần đây (${atts.length})</div>
  <div class="list">${atts.slice(0, 15).map(a => { const c = byId('classes', a.classId); return `<div class="item"><div class="t"><b>${fd(a.date)}</b><small>${esc(c ? c.name : (a.note || 'Buổi lẻ'))}</small></div><button class="btn sm red" onclick="App.delAtt('${a.id}','${id}')">Xoá</button></div>`; }).join('') || '<div class="empty">Chưa có</div>'}</div>
  </main>`;
};
function memberForm(id) {
  const m = byId('members', id) || { name: '', phone: '', classIds: [], note: '', active: 1, joinDate: today() };
  window._newAvatar = null;
  openSheet(`<h2>${id ? 'Sửa học viên' : 'Thêm học viên'}<button onclick="App.closeSheet()">Đóng</button></h2>
  <div style="display:flex;justify-content:center"><div onclick="App.formAvatar()" id="favatar">${avatar(m, 1)}</div></div>
  <div class="note" style="text-align:center">Chạm để chọn ảnh đại diện</div>
  <label class="f"><span>Họ tên *</span><input id="m_name" value="${esc(m.name)}"></label>
  <div class="row"><label class="f"><span>Số điện thoại</span><input id="m_phone" type="tel" value="${esc(m.phone)}"></label><label class="f"><span>Ngày vào học</span><input id="m_join" type="date" value="${esc(m.joinDate || '')}"></label></div>
  <label class="f"><span>Ca tập đăng ký</span></label><div class="card ckl" style="margin-top:4px;padding:2px 14px">${live('classes').filter(c => num(c.active) !== 0 || (m.classIds || []).includes(c.id)).sort(byStart).map(c => `<label><input type="checkbox" name="m_cls" value="${c.id}" ${(m.classIds || []).includes(c.id) ? 'checked' : ''}><span style="min-width:0">${esc(c.name)} <small style="color:var(--mute)">${esc(c.start)} · ${(c.weekdays || []).map(w => WD[w]).join(',')}</small></span>${regTag(c)}</label>`).join('') || '<div class="empty">Chưa tạo ca. Vào tab Ca tập để thêm.</div>'}</div>
  <label class="f"><span>Học phí riêng mỗi kỳ (để trống = theo học phí của ca)</span>${moneyInput('m_price', m.customPrice, 'Theo học phí ca')}</label>
  <label class="f"><span>Ghi chú (sức khoẻ, mục tiêu…)</span><textarea id="m_note">${esc(m.note)}</textarea></label>
  ${id ? `<label class="f"><span>Trạng thái</span><select id="m_active"><option value="1">Đang theo học</option>${quitting(m) ? `<option value="q" selected>Đã báo nghỉ – nghỉ từ ${fd(m.quitDate)}</option>` : ''}<option value="0" ${isOff(m) ? 'selected' : ''}>Đã nghỉ</option></select></label>` : ''}
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Lưu</button></div>
  ${id ? `<div class="btns"><button class="btn red" onclick="App.delRec('members','${id}','học viên này')">Xoá học viên</button></div>` : ''}`, async () => {
    const name = fv('m_name'); if (!name) throw new Error('Nhập họ tên');
    const rec = { ...m, name, phone: fv('m_phone'), joinDate: fv('m_join'), note: fv('m_note'), customPrice: num(fv('m_price')) || '', classIds: [...document.querySelectorAll('input[name=m_cls]:checked')].map(i => i.value), active: 1 };
    const st = id ? fv('m_active') : '1';
    if (st === '0') { rec.active = 0; if (!isOff(m)) rec.quitDate = today(); }            // nghỉ luôn từ hôm nay
    else if (st === '1') {
      if (isOff(m)) rec.restartFrom = today();                                            // mở lại: kỳ mới tính từ hôm nay
      if (isOff(m) || quitting(m)) { rec.quitDate = ''; rec.quitReason = ''; }             // huỷ báo nghỉ
    }
    if (window._newAvatar) rec.photo = await savePhoto(window._newAvatar);
    const r = await save('members', rec);
    toast('Đã lưu học viên');
    if (!id) { closeSheet(); push('member', r.id); setTimeout(() => cardForm(r.id), 300); return false; }
  });
}
async function formAvatar() { const d = await pickImage(320, 0.8, true); if (!d) return; window._newAvatar = d; $('#favatar').innerHTML = `<img class="av lg" src="${d}">`; }
async function changeAvatar(id) { const d = await pickImage(320, 0.8, true); if (!d) return; const m = byId('members', id); m.photo = await savePhoto(d); await save('members', m); render(); }
async function quickAttend(memberId) {
  const t = today();
  let extra = false;
  if (live('attendance').some(a => a.memberId === memberId && a.date === t)) { if (!confirm('Hôm nay đã điểm danh học viên này rồi. Ghi thêm 1 buổi nữa?')) return; extra = true; }
  const card = validCardAt(memberId, t);
  const cls = classesOn(t).find(c => (byId('members', memberId).classIds || []).includes(c.id));
  const aid = extra ? uid() : attId(t, cls ? cls.id : '', memberId);
  await save('attendance', { ...(byId('attendance', aid) || {}), id: aid, deleted: 0, date: t, classId: cls ? cls.id : '', memberId, cardId: card ? card.id : '', note: cls ? '' : 'Buổi lẻ / ca kèm' });
  toast('Đã điểm danh ' + fd(t)); render();
}
async function delAtt(aid) { if (!confirm('Xoá lượt điểm danh này?')) return; await removeRec('attendance', aid); render(); }

/* ----- Thẻ học = 1 kỳ học phí, chu kỳ lấy theo ca ----- */
const KIND = { community: 'Cộng đồng', private: 'Kèm', kid: 'Kid' };
function classRule(c) { // chu kỳ mặc định của ca
  if (!c) return { unit: 'month', qty: 1, perWeek: 0, weeks: 0, bonusMonths: 0, bonusDays: 0 };
  const wd = (c.weekdays || []).length || 5;
  if (c.cycle === 'weeks') { const w = num(c.weeks) || 4; return { unit: 'days', qty: w * 7, perWeek: num(c.perWeek) || wd, weeks: w, bonusMonths: 0, bonusDays: 0 }; }
  return { unit: 'month', qty: num(c.months) || 1, perWeek: 0, weeks: 0, bonusMonths: 0, bonusDays: 0 };
}
function cycleText(c) { return c && c.cycle === 'weeks' ? (num(c.perWeek) || (c.weekdays || []).length) + ' buổi/tuần × ' + (num(c.weeks) || 4) + ' tuần' : 'Tròn tháng'; }
function memberClass(m, prefer) { const ids = (m && m.classIds) || []; const id = prefer && ids.includes(prefer) ? prefer : ids[0]; const c = byId('classes', id); return c && !c.deleted ? c : null; }
// Học phí gợi ý: giá riêng của học viên > đơn giá ca (chia đều nếu là học phí trọn ca) > học phí kỳ trước
function priceFor(m, cls, rule) {
  const ruleW = rule.unit === 'days' ? (rule.weeks || Math.round(rule.qty / 7)) : 0;
  const clsW = cls && cls.cycle === 'weeks' ? (num(cls.weeks) || 4) : 0;
  // học phí học viên tính cho 1 chu kỳ chuẩn của ca (1 tháng, hoặc số tuần/kỳ của ca); đóng nhiều kỳ thì nhân lên, phần tặng thêm không tính tiền
  const factor = rule.unit === 'month' ? (clsW ? rule.qty * 4 / clsW : rule.qty) : (clsW ? ruleW / clsW : ruleW / 4);
  const unitLbl = clsW ? '/' + clsW + ' tuần' : '/tháng';
  const times = factor === 1 ? '' : ' × ' + (rule.unit === 'month' ? rule.qty + ' tháng' : ruleW + '/' + (clsW || 4) + ' tuần');
  if (m && num(m.customPrice)) return { price: Math.round(num(m.customPrice) * factor), hint: 'Học phí riêng ' + money(m.customPrice) + unitLbl + times };
  if (cls && num(cls.price)) return { price: Math.round(num(cls.price) * factor), hint: 'Học phí ca ' + money(cls.price) + unitLbl + times };
  const lp = m ? lastPrice(m.id) : 0;
  return { price: lp, hint: lp ? 'Theo học phí kỳ trước (ca chưa cài học phí)' : 'Ca chưa cài học phí – nhập tay hoặc cài trong Ca tập' };
}
function lastPrice(memberId) { const l = lastCard(memberId); return l ? num(l.price) : 0; }
function cardForm(memberId, cardId) {
  const m = byId('members', memberId);
  const s = memberState(m);
  let c = byId('cards', cardId);
  const isNew = !c;
  if (!c) {
    const last = lastCard(memberId);
    const cls = memberClass(m, last && last.classId);
    const base = last && last.unit ? { unit: last.unit, qty: last.qty, perWeek: num(last.perWeek), weeks: num(last.weeks), bonusMonths: 0, bonusDays: 0 } : classRule(cls);
    if (last && last.unit === 'month' && num(last.bonusMonths)) base.qty = 1; // khuyến mãi không tự lặp lại
    let start = last ? addDays(effCard(last).end, 1) : (m.joinDate && m.joinDate > today() ? m.joinDate : today());
    const restart = !!(last && m.restartFrom && start < m.restartFrom); if (restart) start = m.restartFrom; // đi học lại sau khi nghỉ: kỳ mới bắt đầu từ ngày quay lại
    c = { memberId, classId: cls ? cls.id : '', classKind: cls ? cls.kind || 'community' : '', ...base, start, prevId: last && !restart ? last.id : '', price: priceFor(m, cls, base).price || '' };
  }
  const r = planRule(c);
  const e0 = effCard(c, true);
  window._cardCtx = { memberId, prevId: c.prevId || '', chainStart: e0.start, id: c.id || '', manual: !isNew };
  const credit = isNew ? s.credit : 0;
  const classes = live('classes');
  openSheet(`<h2>${isNew ? (s.cur ? 'Gia hạn kỳ mới' : 'Kỳ học phí đầu tiên') : 'Sửa kỳ học phí'}<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="note">Học viên: <b>${esc(m.name)}</b>${isNew && s.cur ? ' · kỳ mới nối tiếp kỳ cũ' : ''}</div>
  <label class="f"><span>Ca</span><select id="k_cls" onchange="App.cardClass()">${classes.map(x => `<option value="${x.id}" ${x.id === c.classId ? 'selected' : ''}>${esc(x.name)} · ${esc(cycleText(x))}</option>`).join('')}<option value="" ${!c.classId ? 'selected' : ''}>— Không theo ca —</option></select></label>
  <label class="f"><span>Chu kỳ tính phí</span><select id="k_unit" onchange="App.cardPlanChange(1)"><option value="month" ${r.unit === 'month' ? 'selected' : ''}>Tròn tháng</option><option value="days" ${r.unit !== 'month' ? 'selected' : ''}>Số buổi/tuần × số tuần</option></select></label>
  <div class="row" id="k_mrow" style="${r.unit === 'month' ? '' : 'display:none'}"><label class="f"><span>Số tháng</span><input id="k_months" inputmode="numeric" value="${r.unit === 'month' ? r.qty : 1}" oninput="App.cardPlanChange(1)"></label></div>
  <div class="row" id="k_wrow" style="${r.unit === 'month' ? 'display:none' : ''}"><label class="f"><span>Buổi / tuần</span><input id="k_pw" inputmode="numeric" value="${num(c.perWeek) || 5}" oninput="App.cardPlanChange(1)"></label><label class="f"><span>Số tuần</span><input id="k_wk" inputmode="numeric" value="${num(c.weeks) || (r.unit === 'days' ? Math.round(r.qty / 7) : 4)}" oninput="App.cardPlanChange(1)"></label></div>
  <div class="row"><label class="f"><span>Tặng thêm (tháng)</span><input id="k_bm" inputmode="numeric" value="${r.bonusMonths || ''}" placeholder="0" oninput="App.cardPlanChange(1)"></label><label class="f"><span>Tặng thêm (ngày)</span><input id="k_bd" inputmode="numeric" value="${r.bonusDays || ''}" placeholder="0" oninput="App.cardPlanChange(1)"></label></div>
  <div class="row"><label class="f"><span>Ngày bắt đầu kỳ</span><input id="k_start" type="date" value="${e0.start}" onchange="App.cardPlanChange(1)"></label>
  <label class="f"><span>Hết kỳ (tự tính)</span><input id="k_endshow" value="${fd(e0.end)}" disabled></label></div>
  <div class="note" id="k_rule">${esc(ruleText(r))}${e0.notes.length ? ' · ' + esc(e0.notes.join(' · ')) : ''}</div>
  <label class="f"><span>Học phí kỳ này của học viên</span>${moneyInput('k_price', c.price, 'Nhập học phí')}</label>
  <div class="note" id="k_hint">${esc(priceFor(m, byId('classes', c.classId), r).hint)}${isNew && lastPrice(memberId) ? ' · Kỳ trước: ' + money(lastPrice(memberId)) : ''}</div>
  ${credit ? `<label class="ckl" style="display:block"><label><input type="checkbox" id="k_credit" checked onchange="App.cardPlanChange(2)">Trừ tiền bảo lưu còn ${money(credit)}</label></label>` : ''}
  ${isNew ? `<div class="card" style="margin-top:14px"><b>Thu tiền</b>
    <label class="f"><span>Số tiền thu lần này (0 = chưa thu, app sẽ nhắc)</span>${moneyInput('k_pay', Math.max(0, num(c.price) - (credit ? Math.min(credit, num(c.price)) : 0)))}</label>
    <div class="row"><label class="f"><span>Hình thức</span><select id="k_method"><option>Chuyển khoản</option><option>Tiền mặt</option></select></label><label class="f"><span>Ngày thu</span><input id="k_pdate" type="date" value="${today()}"></label></div>
    <button class="btn line full" style="margin-top:10px" onclick="App.pickProof('k_proof')">📷 Ảnh chuyển khoản (tuỳ chọn)</button><div id="k_proof"></div></div>` : ''}
  <div class="btns"><button class="btn" onclick="App.submitSheet()">${isNew ? 'Lưu kỳ học phí' : 'Lưu'}</button></div>
  ${!isNew ? `<div class="btns"><button class="btn red" onclick="App.delRec('cards','${c.id}','kỳ học phí này (phiếu thu giữ nguyên)')">Xoá kỳ</button></div>` : ''}`, async () => {
    const startIn = fv('k_start'); if (!startIn) throw new Error('Chọn ngày bắt đầu');
    const price = num(fv('k_price')); if (!price && !confirm('Học phí kỳ này đang là 0đ. Vẫn lưu?')) return false;
    const ctx = window._cardCtx, rule = cardRuleFromForm(), cls = byId('classes', fv('k_cls'));
    const chained = ctx.prevId && startIn === ctx.chainStart;
    const rec = { ...c, ...rule, classId: cls ? cls.id : '', classKind: cls ? cls.kind || 'community' : '', planId: '', planName: (cls ? cls.name + ' · ' : '') + ruleText(rule), start: startIn, prevId: chained ? ctx.prevId : '', price };
    delete rec.sessions; delete rec.end; delete rec.months; delete rec.days;
    if (isNew && $('#k_credit') && $('#k_credit').checked) rec.creditUsed = Math.min(credit, price);
    rec.end = effCard(rec, true).end;
    const card = await save('cards', rec);
    if (rec.creditUsed) { for (const f of index().freezes.filter(f => f.memberId === memberId && f.mode === 'money' && !num(f.done))) await save('offdays', { ...f, done: 1 }); }
    if (isNew) {
      const pay = num(fv('k_pay'));
      if (pay > 0) await save('receipts', { ...nextReceipt(), date: fv('k_pdate') || today(), memberId, cardId: card.id, amount: pay, method: fv('k_method'), note: 'Học phí ' + rec.planName, photo: window._proof || '' });
      window._proof = null;
      toast(pay > 0 ? 'Đã lưu kỳ và phiếu thu ' + money(pay) : 'Đã lưu kỳ – chưa thu tiền, app sẽ nhắc');
    } else toast('Đã lưu');
  });
  window._proof = null;
  const kp = $('#k_price'); if (kp) kp.addEventListener('input', () => { window._cardCtx.manual = true; cardPlanChange(2); });
}
function cardRuleFromForm() {
  const u = fv('k_unit'), bm = num(fv('k_bm')), bd = num(fv('k_bd'));
  if (u === 'month') return { unit: 'month', qty: num(fv('k_months')) || 1, perWeek: 0, weeks: 0, bonusMonths: bm, bonusDays: bd };
  const w = num(fv('k_wk')) || 4, pw = num(fv('k_pw')) || 5;
  return { unit: 'days', qty: w * 7, perWeek: pw, weeks: w, bonusMonths: bm, bonusDays: bd };
}
function cardClass() { // đổi ca -> lấy chu kỳ mặc định của ca
  const cls = byId('classes', fv('k_cls')), r = classRule(cls);
  $('#k_unit').value = r.unit === 'month' ? 'month' : 'days';
  if (r.unit === 'month') $('#k_months').value = r.qty; else { $('#k_pw').value = r.perWeek; $('#k_wk').value = r.weeks; }
  cardPlanChange(1);
}
function cardPlanChange(mode) {
  const ctx = window._cardCtx, m = byId('members', ctx.memberId);
  const u = fv('k_unit'); $('#k_mrow').style.display = u === 'month' ? '' : 'none'; $('#k_wrow').style.display = u === 'month' ? 'none' : '';
  const start = fv('k_start'), rule = cardRuleFromForm();
  const e = effCard({ id: ctx.id || '_p', memberId: ctx.memberId, start, ...rule, prevId: ctx.prevId && start === ctx.chainStart ? ctx.prevId : '' }, true);
  $('#k_endshow').value = fd(e.end);
  $('#k_rule').textContent = ruleText(rule) + (e.notes.length ? ' · ' + e.notes.join(' · ') : '');
  const pf = priceFor(m, byId('classes', fv('k_cls')), rule);
  $('#k_hint').textContent = pf.hint;
  if (!ctx.manual && pf.price) { $('#k_price').value = moneyIn(pf.price); mode = 2; }
  const pay = $('#k_pay');
  if (pay && mode === 2) { const price = num(fv('k_price')); const cr = $('#k_credit') && $('#k_credit').checked ? Math.min(memberState(m).credit, price) : 0; pay.value = moneyIn(Math.max(0, price - cr)); }
}

async function pickProof(target) {
  const d = await pickImage(1280, 0.7, false); if (!d) return;
  window._proof = await savePhoto(d);
  $('#' + target).innerHTML = `<img class="imgprev" src="${d}">`;
}

/* ----- Ngày nghỉ & bù buổi ----- */
VIEWS.offdays = () => {
  const list = live('offdays').filter(o => o.kind !== 'freeze').sort((a, b) => b.from.localeCompare(a.from));
  const clsName = o => (o.classIds || []).length ? o.classIds.map(id => (byId('classes', id) || {}).name).filter(Boolean).join(', ') : 'Cả phòng';
  return topBar('Ngày nghỉ & bù buổi', 1) + `<main>
  <div class="note">Khai báo ngày phòng nghỉ (lễ, Tết) hoặc bù cho một ca nghỉ đột xuất. Kỳ học phí của các học viên liên quan tự lùi đúng số ngày bù, và có ghi chú trên phiếu nhắc.</div>
  <div class="list">${list.map(o => `<div class="item" onclick="App.offForm('${o.id}')"><div class="t"><b>${esc(o.reason || 'Nghỉ')}</b><small>${fd(o.from)}${offTo(o) !== o.from ? ' – ' + fd(offTo(o)) : ''} · ${esc(clsName(o))}</small></div><span class="tag blue">bù ${offDays(o)} ngày</span></div>`).join('') || '<div class="empty">Chưa có ngày nghỉ nào</div>'}</div>
  <div class="btns"><button class="btn" onclick="App.offForm()">+ Phòng nghỉ (lễ, Tết)</button></div>
  <div class="btns"><button class="btn line" onclick="App.offForm(null,'class')">+ Bù cho ca nghỉ đột xuất</button></div></main>`;
};
function offForm(id, preset, presetClass) {
  const o = byId('offdays', id) || { kind: preset === 'class' ? 'class' : 'studio', from: today(), to: today(), days: '', classIds: presetClass ? [presetClass] : [], reason: preset === 'class' ? 'Nghỉ đột xuất' : 'Nghỉ Tết' };
  const isClass = (o.classIds || []).length || o.kind === 'class';
  openSheet(`<h2>${isClass ? 'Bù cho ca' : 'Phòng nghỉ'}<button onclick="App.closeSheet()">Đóng</button></h2>
  <label class="f"><span>Lý do</span><input id="o_reason" value="${esc(o.reason)}" placeholder="VD: Nghỉ Tết Nguyên đán, HLV ốm"></label>
  <div class="row"><label class="f"><span>Từ ngày</span><input id="o_from" type="date" value="${o.from}" onchange="App.offCalc()"></label><label class="f"><span>Đến ngày</span><input id="o_to" type="date" value="${offTo(o)}" onchange="App.offCalc()"></label></div>
  <label class="f"><span>Số ngày bù vào kỳ học phí</span><input id="o_days" inputmode="numeric" value="${num(o.days) || offDays(o)}"></label>
  <div class="note">Mặc định = số ngày nghỉ. Có thể sửa, ví dụ ca kèm nghỉ 1 buổi thì bù 2 ngày.</div>
  ${isClass ? `<label class="f"><span>Áp dụng cho ca</span></label><div class="card ckl" style="margin-top:4px;padding:2px 14px">${live('classes').map(c => `<label><input type="checkbox" name="o_cls" value="${c.id}" ${(o.classIds || []).includes(c.id) ? 'checked' : ''}>${esc(c.name)} <small style="color:var(--mute)">${esc(c.start)}</small></label>`).join('')}</div>` : '<div class="note">Áp dụng cho tất cả học viên của phòng.</div>'}
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Lưu</button></div>
  ${id ? `<div class="btns"><button class="btn red" onclick="App.delRec('offdays','${id}','ngày nghỉ này')">Xoá</button></div>` : ''}`, async () => {
    const from = fv('o_from'), to = fv('o_to') || from; if (!from) throw new Error('Chọn ngày'); if (to < from) throw new Error('Ngày kết thúc phải sau ngày bắt đầu');
    const classIds = isClass ? [...document.querySelectorAll('input[name=o_cls]:checked')].map(i => i.value) : [];
    if (isClass && !classIds.length) throw new Error('Chọn ít nhất 1 ca');
    await save('offdays', { ...o, kind: isClass ? 'class' : 'studio', from, to, days: num(fv('o_days')) || (diffDays(from, to) + 1), classIds, reason: fv('o_reason') });
    toast('Đã lưu – kỳ học phí đã được cập nhật');
  });
}
function offCalc() { const f = fv('o_from'), t = fv('o_to'); if (f && t && t >= f) $('#o_days').value = diffDays(f, t) + 1; }

/* ----- Bảo lưu ----- */
function schedCount(m, from, to) { const wd = memberWeekdays(m); let n = 0; for (let d = from, g = 0; d <= to && g < 1500; d = addDays(d, 1), g++) if (wd.has(pd(d).getDay())) n++; return n; }
function quitForm(memberId) {
  const m = byId('members', memberId), s = memberState(m), t = today();
  const end = s.info && s.st !== 'expired' && s.st !== 'paused' ? s.info.end : '';
  const def = end && end >= t ? addDays(end, 1) : t;
  openSheet(`<h2>Báo nghỉ<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="note"><b>${esc(m.name)}</b>${end ? ' · kỳ đã đóng đến ' + fd(end) : ''}${s.st === 'expired' ? ' · kỳ mới từ ' + fd(s.newFrom) + ' chưa đóng' : ''}</div>
  <label class="f"><span>Nghỉ từ ngày</span><input id="q_date" type="date" value="${def}"></label>
  <div class="note">Mặc định là ngày sau khi hết kỳ đã đóng: học viên vẫn tập hết kỳ, app không nhắc kỳ mới. Chọn hôm nay nếu nghỉ luôn.${s.st === 'expired' ? ' Kỳ mới chưa đóng sẽ không bị tính nợ.' : ''}</div>
  ${s.debt > 0 ? `<div class="banner bad">Học viên còn nợ ${money(s.debt)} – khoản nợ vẫn được giữ để thu sau.</div>` : ''}
  <label class="f"><span>Lý do (không bắt buộc)</span><input id="q_reason" placeholder="VD: chuyển nhà, bận việc…"></label>
  <div class="btns"><button class="btn red" onclick="App.submitSheet()">Xác nhận nghỉ</button></div>`, async () => {
    const d = fv('q_date'); if (!d) throw new Error('Chọn ngày nghỉ');
    await save('members', { ...m, quitDate: d, quitReason: fv('q_reason'), restartFrom: '', active: d <= today() ? 0 : 1 });
    toast(d <= today() ? 'Đã chuyển sang Đã nghỉ' : 'Đã ghi nhận nghỉ từ ' + fd(d));
  });
}
async function cancelQuit(memberId) {
  const m = byId('members', memberId); await save('members', { ...m, quitDate: '', quitReason: '', active: 1 }); toast('Đã huỷ báo nghỉ'); render();
}
function returnForm(memberId) {
  const m = byId('members', memberId), s = memberState(m);
  const cls = live('classes').filter(c => num(c.active) !== 0).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  openSheet(`<h2>Đi học lại<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="note"><b>${esc(m.name)}</b>${m.quitDate ? ' · nghỉ từ ' + fd(m.quitDate) : ''}${s.info ? ' · kỳ cũ hết ' + fd(s.info.end) : ''}</div>
  <label class="f"><span>Ngày đi học lại</span><input id="r_date" type="date" value="${today()}"></label>
  <div class="note">Kỳ học phí mới tính từ ngày này, không tính khoảng thời gian đã nghỉ. Lịch sử cũ vẫn giữ nguyên.</div>
  <label class="f"><span>Ca tập</span></label>
  <div class="card ckl" style="margin-top:4px;padding:2px 14px">${cls.map(c => `<label><input type="checkbox" name="r_cls" value="${c.id}" ${(m.classIds || []).includes(c.id) ? 'checked' : ''}><span style="min-width:0">${esc(c.name)} <small style="color:var(--mute)">${esc(c.start)}–${esc(c.end)}</small></span>${regTag(c)}</label>`).join('')}</div>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Mở lại & thu học phí</button></div>`, async () => {
    const d = fv('r_date'); if (!d) throw new Error('Chọn ngày');
    const ids = [...document.querySelectorAll('input[name=r_cls]:checked')].map(i => i.value);
    const prevNote = m.quitDate ? `Nghỉ ${fd(m.quitDate)}${m.quitReason ? ' (' + m.quitReason + ')' : ''} → học lại ${fd(d)}` : '';
    await save('members', { ...m, active: 1, quitDate: '', quitReason: '', restartFrom: d, classIds: ids.length ? ids : (m.classIds || []), note: prevNote ? (m.note ? m.note + '\n' : '') + prevNote : m.note });
    toast('Đã mở lại học viên'); closeSheet(); render(); setTimeout(() => cardForm(memberId), 300); return false;
  });
}
function freezeForm(memberId) {
  const m = byId('members', memberId), s = memberState(m);
  if (!s.cur) return toast('Học viên chưa có kỳ học phí');
  const card = s.cur, e = effCard(card), from = today() > e.start ? today() : e.start;
  const remain = Math.max(0, diffDays(from, e.end) + 1), total = Math.max(1, diffDays(e.start, e.end) + 1);
  const val = Math.round(num(card.price) * remain / total / 1000) * 1000, ses = schedCount(m, from, e.end);
  openSheet(`<h2>Bảo lưu<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="note"><b>${esc(m.name)}</b> · kỳ ${fd(e.start)} – ${fd(e.end)} · ${money(card.price)}</div>
  <label class="f"><span>Bảo lưu từ ngày</span><input id="z_from" type="date" value="${from}" onchange="App.freezeCalc('${memberId}')"></label>
  <label class="f"><span>Cách bảo lưu</span><select id="z_mode" onchange="App.freezeCalc('${memberId}')">
    <option value="time">Theo thời gian – dừng kỳ, khi đi tập lại thì kỳ chạy tiếp</option>
    <option value="money">Theo số tiền còn lại – trừ vào lần đóng sau</option>
    <option value="sessions">Theo số buổi còn lại – tập lại khi quay về</option></select></label>
  <div class="card" id="z_calc"></div>
  <label class="f"><span>Ghi chú</span><input id="z_note" placeholder="VD: về quê, chấn thương…"></label>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Xác nhận bảo lưu</button></div>`, async () => {
    const f = fv('z_from'), mode = fv('z_mode'); if (!f) throw new Error('Chọn ngày');
    const c = window._frz;
    await save('offdays', { kind: 'freeze', memberId, cardId: card.id, from: f, to: '', mode, value: mode === 'money' ? c.val : mode === 'sessions' ? c.ses : c.remain, reason: fv('z_note') });
    toast('Đã bảo lưu');
  });
  freezeCalc(memberId);
}
function freezeCalc(memberId) {
  const m = byId('members', memberId), s = memberState(m), card = s.cur, e = effCard(card);
  const from = fv('z_from') || today(), mode = fv('z_mode');
  const remain = Math.max(0, diffDays(from, e.end) + 1), total = Math.max(1, diffDays(e.start, e.end) + 1);
  const val = Math.round(num(card.price) * remain / total / 1000) * 1000, ses = schedCount(m, from, e.end);
  window._frz = { remain, val, ses };
  $('#z_calc').innerHTML = `<div class="kv"><span>Số ngày còn lại của kỳ</span><b>${remain} ngày</b></div><div class="kv"><span>Quy ra tiền</span><b>${money(val)}</b></div><div class="kv"><span>Quy ra số buổi theo lịch</span><b>${ses} buổi</b></div>
  <div class="note" style="margin-bottom:0">${mode === 'time' ? 'Kỳ dừng từ ngày bảo lưu. Khi bấm “Kết thúc bảo lưu”, ngày hết kỳ tự lùi đúng số ngày đã nghỉ.' : mode === 'money' ? 'Kỳ kết thúc trước ngày bảo lưu. ' + money(val) + ' được giữ lại và trừ vào lần đóng học phí sau.' : 'Kỳ kết thúc trước ngày bảo lưu. Khi tập lại, app tạo kỳ ' + ses + ' buổi theo lịch ca, không thu thêm tiền.'}</div>`;
}
function endFreeze(memberId) {
  const m = byId('members', memberId), f = openFreeze(m); if (!f) return;
  openSheet(`<h2>Kết thúc bảo lưu<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="note">Bảo lưu từ ${fd(f.from)} · ${f.mode === 'time' ? 'theo thời gian' : f.mode === 'money' ? 'quy đổi ' + money(f.value) : 'quy đổi ' + num(f.value) + ' buổi'}</div>
  ${f.mode === 'money' ? '<div class="note">Số tiền bảo lưu sẽ tự trừ khi bạn bấm “Gia hạn kỳ mới” cho học viên này.</div><div class="btns"><button class="btn" onclick="App.closeSheet();App.cardForm(\'' + memberId + '\')">Gia hạn kỳ mới</button></div>' : `
  <label class="f"><span>Ngày đi tập lại</span><input id="z_back" type="date" value="${today() > f.from ? today() : addDays(f.from, 1)}"></label>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Xác nhận</button></div>`}`, async () => {
    const back = fv('z_back'); if (!back || back <= f.from) throw new Error('Ngày tập lại phải sau ngày bảo lưu');
    if (f.mode === 'time') { await save('offdays', { ...f, to: addDays(back, -1) }); }
    else {
      const card = await save('cards', { memberId, planId: '', planName: 'Tiếp tục sau bảo lưu (' + num(f.value) + ' buổi)', unit: 'sched', qty: num(f.value), bonusMonths: 0, bonusDays: 0, start: back, prevId: '', price: 0 });
      await save('offdays', { ...f, to: addDays(back, -1), doneCardId: card.id });
    }
    toast('Đã kết thúc bảo lưu');
  });
}

/* ----- Thu chi ----- */
function receiptRow(r) {
  const m = byId('members', r.memberId);
  return `<div class="item" onclick="App.receiptForm({id:'${r.id}'})"><div class="t"><b>${esc(m ? m.name : (r.note || 'Thu khác'))}</b><small>${rno(r)} · ${fd(r.date)} · ${esc(r.method || '')}${r.photo ? ' · 📷' : ''}</small></div><span class="amt" style="color:var(--ok)">+${money(r.amount)}</span></div>`;
}
VIEWS.money = () => {
  const mk = UI.month, [f, t] = monthRange(mk), tab = UI.moneyTab;
  const recs = live('receipts').filter(r => r.date >= f && r.date <= t).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt - a.updatedAt));
  const exps = live('expenses').filter(r => r.date >= f && r.date <= t).sort((a, b) => b.date.localeCompare(a.date));
  const ti = recs.reduce((s, r) => s + num(r.amount), 0), te = exps.reduce((s, r) => s + num(r.amount), 0);
  return topBar('Thu chi') + `<main>
  <div class="datebar"><button onclick="App.shiftMonth(-1)">‹</button><input type="month" value="${mk}" onchange="App.setMonth(this.value)"><button onclick="App.shiftMonth(1)">›</button></div>
  <div class="stats" style="grid-template-columns:1fr 1fr 1fr"><div class="stat"><small>Thu</small><b style="font-size:16px;color:var(--ok)">${money(ti)}</b></div><div class="stat"><small>Chi</small><b style="font-size:16px;color:var(--bad)">${money(te)}</b></div><div class="stat"><small>Còn lại</small><b style="font-size:16px">${money(ti - te)}</b></div></div>
  <div class="seg"><button class="${tab === 'in' ? 'on' : ''}" onclick="App.moneyTab('in')">Phiếu thu (${recs.length})</button><button class="${tab === 'out' ? 'on' : ''}" onclick="App.moneyTab('out')">Chi phí (${exps.length})</button></div>
  <div class="list">${tab === 'in' ? (recs.map(receiptRow).join('') || '<div class="empty">Chưa có phiếu thu trong tháng</div>')
      : (exps.map(e => `<div class="item" onclick="App.expenseForm('${e.id}')"><div class="t"><b>${esc(e.category)}</b><small>${fd(e.date)}${e.note ? ' · ' + esc(e.note) : ''}</small></div><span class="amt" style="color:var(--bad)">-${money(e.amount)}</span></div>`).join('') || '<div class="empty">Chưa có chi phí trong tháng</div>')}</div>
  <div class="note">Thu học phí khi bán thẻ được ghi tự động. Nút + để ghi ${tab === 'in' ? 'khoản thu khác' : 'chi phí'}.</div>
  </main><button class="fab" onclick="${tab === 'in' ? 'App.receiptForm({})' : 'App.expenseForm()'}">+</button>`;
};
function receiptForm(o) {
  const r = byId('receipts', o.id) || { date: today(), memberId: o.memberId || '', cardId: '', amount: '', method: 'Chuyển khoản', note: '' };
  const isNew = !r.id;
  let debtCards = [];
  if (isNew && r.memberId) {
    debtCards = (index().cardsOf[r.memberId] || []).filter(c => cardInfo(c).debt > 0);
    if (debtCards[0]) { r.cardId = debtCards[0].id; r.amount = cardInfo(debtCards[0]).debt; r.note = 'Thu nợ học phí ' + (debtCards[0].planName || ''); }
  }
  const m = byId('members', r.memberId);
  const cards = r.memberId ? (index().cardsOf[r.memberId] || []) : [];
  window._proof = r.photo || null;
  openSheet(`<h2>${isNew ? 'Phiếu thu' : 'Phiếu thu ' + rno(r)}<button onclick="App.closeSheet()">Đóng</button></h2>
  ${m ? `<div class="note">Học viên: <b>${esc(m.name)}</b></div>` : ''}
  ${cards.length ? `<label class="f"><span>Cho thẻ</span><select id="r_card"><option value="">— Không gắn thẻ —</option>${cards.map(c => `<option value="${c.id}" ${c.id === r.cardId ? 'selected' : ''}>${esc(c.planName)} (${fd(c.start)})${cardInfo(c).debt ? ' – nợ ' + money(cardInfo(c).debt) : ''}</option>`).join('')}</select></label>` : ''}
  <div class="row"><label class="f"><span>Ngày thu</span><input id="r_date" type="date" value="${r.date}"></label><label class="f"><span>Hình thức</span><select id="r_method"><option>Chuyển khoản</option><option ${r.method === 'Tiền mặt' ? 'selected' : ''}>Tiền mặt</option></select></label></div>
  <label class="f"><span>Số tiền</span>${moneyInput('r_amt', r.amount)}</label>
  <label class="f"><span>Nội dung</span><input id="r_note" value="${esc(r.note)}" placeholder="VD: Bán nước, thảm tập…"></label>
  <button class="btn line full" style="margin-top:12px" onclick="App.pickProof('r_proof')">📷 ${r.photo ? 'Đổi' : 'Thêm'} ảnh chuyển khoản</button>
  <div id="r_proof">${r.photo ? `<img class="imgprev" data-ph="${esc(r.photo)}">` : ''}</div>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Lưu</button></div>
  ${!isNew ? `<div class="btns"><button class="btn red" onclick="App.delRec('receipts','${r.id}','phiếu thu này')">Xoá phiếu thu</button></div>` : ''}`, async () => {
    const amount = num(fv('r_amt')); if (!amount) throw new Error('Nhập số tiền');
    await save('receipts', { ...r, ...(r.seq ? {} : nextReceipt()), date: fv('r_date'), method: fv('r_method'), amount, note: fv('r_note'), cardId: fv('r_card'), photo: window._proof || '' });
    toast('Đã lưu phiếu thu');
  });
}
function expenseForm(id) {
  const e = byId('expenses', id) || { date: today(), category: EXP_CATS[0], amount: '', note: '' };
  openSheet(`<h2>${id ? 'Sửa chi phí' : 'Ghi chi phí'}<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="row"><label class="f"><span>Ngày</span><input id="e_date" type="date" value="${e.date}"></label><label class="f"><span>Khoản mục</span><select id="e_cat">${EXP_CATS.map(c => `<option ${c === e.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
  <label class="f"><span>Số tiền</span>${moneyInput('e_amt', e.amount)}</label>
  <label class="f"><span>Diễn giải</span><input id="e_note" value="${esc(e.note)}" placeholder="VD: Lương HLV lớp Kid tháng 12"></label>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Lưu</button></div>
  ${id ? `<div class="btns"><button class="btn red" onclick="App.delRec('expenses','${id}','khoản chi này')">Xoá</button></div>` : ''}`, async () => {
    const amount = num(fv('e_amt')); if (!amount) throw new Error('Nhập số tiền');
    await save('expenses', { ...e, date: fv('e_date'), category: fv('e_cat'), amount, note: fv('e_note') });
    toast('Đã lưu chi phí');
  });
}
async function delRec(t, id, label) { if (!confirm('Xoá ' + label + '?')) return; await removeRec(t, id); closeSheet(); if (t === 'members' || (t === 'cards' && view !== 'member')) back(); else render(); toast('Đã xoá'); }

/* ----- Thêm ----- */
VIEWS.more = () => topBar('Thêm') + `<main>
  <div class="list">
    <div class="item" onclick="App.push('report')"><div class="t"><b>📊 Báo cáo & xuất Excel sổ thuế</b><small>Doanh thu, chi phí, lãi lỗ · Mẫu S1a-HKD</small></div><span>›</span></div>
    <div class="item" onclick="App.go('classes')"><div class="t"><b>🧘 Ca tập</b><small>Thêm, sửa lịch các ca</small></div><span>›</span></div>
    <div class="item" onclick="App.push('offdays')"><div class="t"><b>🗓️ Ngày nghỉ & bù buổi</b><small>Lễ, Tết, ca nghỉ đột xuất – tự lùi kỳ học phí</small></div><span>›</span></div>
  </div>
  <div class="list" style="margin-top:12px">
    <div class="item" onclick="App.push('settings')"><div class="t"><b>🏠 Thông tin phòng tập</b><small>Tên, MST, tài khoản ngân hàng, nhắc hạn</small></div><span>›</span></div>
    <div class="item" onclick="App.push('sync')"><div class="t"><b>☁️ Đồng bộ Google Sheets</b><small>${CFG.scriptUrl ? 'Đã cài đặt' : 'Chưa cài đặt'}</small></div><span>›</span></div>
    <div class="item" onclick="App.backup()"><div class="t"><b>💾 Sao lưu ra file</b><small>${META.lastBackup ? 'Lần cuối ' + fd(ds(new Date(META.lastBackup))) : 'Chưa sao lưu'}</small></div><span>›</span></div>
    <div class="item" onclick="App.restore()"><div class="t"><b>♻️ Khôi phục từ file sao lưu</b><small>Gộp dữ liệu từ file .json</small></div><span>›</span></div>
  </div>
  <div class="list" style="margin-top:12px">
    <div class="item" onclick="App.lockApp()"><div class="t"><b>🔒 Khoá app ngay</b><small>Cần mã PIN để mở lại</small></div><span>›</span></div>
    <div class="item" onclick="App.securityForm()"><div class="t"><b>🔑 Mã PIN & tự khoá</b><small>${(LOCK_OPTS.find(o => o[0] === num(META.lockMin)) || LOCK_OPTS[2])[1]}</small></div><span>›</span></div>
    <div class="item" onclick="App.signOut()"><div class="t"><b style="color:var(--bad)">🚪 Đăng xuất khỏi máy này</b><small>Xoá dữ liệu trên máy; dữ liệu trên Google vẫn còn</small></div><span>›</span></div>
  </div>
  <div class="note" style="text-align:center;margin-top:20px">Phiên bản ${APP_VERSION} · Dữ liệu lưu trên iPhone${CFG.scriptUrl ? ' và Google Sheets của bạn' : ''}</div>
</main>`;

VIEWS.plans = () => topBar('Gói học phí', 1) + `<main>
  <div class="list">${live('plans').map(p => `<div class="item" onclick="App.planForm('${p.id}')"><div class="t"><b>${esc(p.name)}</b><small>${esc(ruleText(planRule(p)))}</small></div><span class="amt">${money(p.price)}</span></div>`).join('') || '<div class="empty">Chưa có gói</div>'}</div>
  <div class="note">Học phí tính theo thời gian, vắng vẫn tính. Giá ở đây là giá gợi ý; khi thu tiền vẫn sửa được cho từng học viên.</div>
  <div class="btns"><button class="btn" onclick="App.planForm()">+ Thêm gói</button></div></main>`;
function planForm(id) {
  const p = byId('plans', id) || { name: '', price: '' };
  const r = planRule(p.id ? p : { unit: 'month', qty: 1 });
  openSheet(`<h2>${id ? 'Sửa gói' : 'Thêm gói'}<button onclick="App.closeSheet()">Đóng</button></h2>
  <label class="f"><span>Tên gói</span><input id="p_name" value="${esc(p.name)}" placeholder="VD: Tháng – ca cộng đồng, Kèm 4 tuần, 6 tháng tặng 1"></label>
  <label class="f"><span>Cách tính kỳ</span><select id="p_unit" onchange="App.planUnit()">
    <option value="month" ${r.unit === 'month' ? 'selected' : ''}>Tháng tròn (15/1 → 14/2)</option>
    <option value="days" ${r.unit === 'days' ? 'selected' : ''}>Số ngày / tuần (4 tuần = 28 ngày)</option>
    <option value="sched" ${r.unit === 'sched' ? 'selected' : ''}>Số buổi theo lịch ca (VD 1 tháng 20 buổi)</option></select></label>
  <label class="f"><span id="p_qtyl">${r.unit === 'month' ? 'Số tháng' : r.unit === 'days' ? 'Số ngày' : 'Số buổi'}</span><input id="p_qty" inputmode="numeric" value="${r.qty}"></label>
  <div class="row"><label class="f"><span>Tặng thêm (tháng)</span><input id="p_bm" inputmode="numeric" value="${r.bonusMonths || ''}" placeholder="0"></label><label class="f"><span>Tặng thêm (ngày)</span><input id="p_bd" inputmode="numeric" value="${r.bonusDays || ''}" placeholder="0"></label></div>
  <label class="f"><span>Giá gợi ý</span>${moneyInput('p_price', p.price)}</label>
  <div class="note">Gói theo buổi đếm đúng các ngày có lịch của ca học viên đăng ký, bỏ qua ngày phòng nghỉ.</div>
  <div class="btns"><button class="btn" onclick="App.submitSheet()">Lưu</button></div>
  ${id ? `<div class="btns"><button class="btn red" onclick="App.delRec('plans','${id}','gói này')">Xoá gói</button></div>` : ''}`, async () => {
    const name = fv('p_name'); if (!name) throw new Error('Nhập tên gói');
    const qty = num(fv('p_qty')); if (!qty) throw new Error('Nhập số lượng');
    await save('plans', { ...p, name, unit: fv('p_unit'), qty, bonusMonths: num(fv('p_bm')), bonusDays: num(fv('p_bd')), months: '', days: '', sessions: '', price: num(fv('p_price')) });
    toast('Đã lưu gói');
  });
}
function planUnit() { const u = fv('p_unit'); $('#p_qtyl').textContent = u === 'month' ? 'Số tháng' : u === 'days' ? 'Số ngày' : 'Số buổi'; if (u === 'days' && !num(fv('p_qty'))) $('#p_qty').value = 28; }

VIEWS.settings = () => topBar('Thông tin phòng tập', 1) + `<main>
  <div class="sec" style="margin-top:6px">Thương hiệu (hiện trên trang chủ & phiếu nhắc)</div>
  <div class="card">
  <div style="display:flex;gap:14px;align-items:center">
    <div onclick="App.pickLogo()" id="s_logo" style="min-width:72px;display:flex;justify-content:center">${brandLogo('slogo')}</div>
    <div style="flex:1"><button class="btn sm line" onclick="App.pickLogo()">Chọn logo</button>${CFG.logo ? ' <button class="btn sm red" onclick="App.clearLogo()">Bỏ logo</button>' : ''}<div class="note" style="margin:6px 0 0">Nên dùng ảnh PNG nền trong suốt – logo giữ nguyên bố cục như file gốc.</div></div>
  </div>
  <label class="f"><span>Khung logo</span></label><div class="seg" id="s_shape">${[['circle', 'Tròn, nền trắng'], ['free', 'Theo hình (PNG)']].map(([k, l]) => `<button type="button" class="${(CFG.logoShape || 'circle') === k ? 'on' : ''}" data-v="${k}" onclick="App.segPick(this);App.logoPreview()">${l}</button>`).join('')}</div>
  <label class="f"><span>Tên phòng tập</span><input id="s_studio" value="${esc(CFG.studio)}" oninput="App.fontPreview()"></label>
  <label class="f"><span>Slogan</span><input id="s_slogan" value="${esc(CFG.slogan)}" placeholder="VD: Sức khoẻ - Tâm an - Trí tuệ minh" oninput="App.fontPreview()"></label>
  <div class="row2"><label class="f"><span>Font tên phòng tập</span><select id="s_fname" onchange="App.fontPreview()">${fontOpts(CFG.fontName)}</select></label>
  <label class="f"><span>Font slogan</span><select id="s_fslo" onchange="App.fontPreview()">${fontOpts(CFG.fontSlogan)}</select></label></div>
  <div class="fprev"><div id="fp_n" style="font:${fontCss(CFG.fontName, 1, 24)}">${esc(CFG.studio || 'Phòng tập Yoga')}</div><div id="fp_s" style="font:${fontCss(CFG.fontSlogan, 0, 15)}">${esc(CFG.slogan || 'Slogan của phòng tập')}</div></div>
  <label class="f"><span>Màu chủ đạo</span></label>
  <div class="swatches">${THEMES.map(([c, n]) => `<button class="sw ${String(CFG.color).toLowerCase() === c ? 'on' : ''}" style="background:${c}" title="${n}" onclick="App.previewColor('${c}',this)"><span>${n}</span></button>`).join('')}
    <label class="sw custom ${THEMES.some(t => t[0] === String(CFG.color).toLowerCase()) ? '' : 'on'}" style="background:${esc(CFG.color)}"><input type="color" id="s_color" value="${esc(CFG.color)}" oninput="App.previewColor(this.value,this.parentNode)"><span>Tuỳ chọn</span></label></div>
  </div>
  <div class="sec">Thông tin hộ kinh doanh (in trên sổ thuế)</div>
  <div class="card">
  <label class="f" style="margin-top:0"><span>Tên hộ kinh doanh trên sổ thuế (để trống = tên phòng tập)</span><input id="s_hkd" value="${esc(CFG.hkdName || '')}"></label>
  <label class="f"><span>Người đại diện (ký sổ)</span><input id="s_owner" value="${esc(CFG.owner)}"></label>
  <label class="f"><span>Mã số thuế</span><input id="s_mst" inputmode="numeric" value="${esc(CFG.mst)}"></label>
  <label class="f"><span>Địa chỉ</span><input id="s_addr" value="${esc(CFG.address)}"></label>
  <label class="f"><span>Địa điểm kinh doanh (nếu khác địa chỉ)</span><input id="s_loc" value="${esc(CFG.location)}"></label>
  <label class="f"><span>Số điện thoại phòng tập</span><input id="s_phone" type="tel" value="${esc(CFG.phone)}"></label></div>
  <div class="sec">Tài khoản nhận học phí (in mã QR trên phiếu nhắc)</div>
  <div class="card">
  <label class="f" style="margin-top:0"><span>Ngân hàng</span><select id="s_bin"><option value="">— Chọn ngân hàng —</option>${BANKS.map(([b, n]) => `<option value="${b}" ${b === CFG.bankBin ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f"><span>Số tài khoản</span><input id="s_acc" inputmode="numeric" value="${esc(CFG.bankAcc)}"></label>
  <label class="f"><span>Tên chủ tài khoản</span><input id="s_bname" value="${esc(CFG.bankName)}" placeholder="VIẾT HOA KHÔNG DẤU"></label></div>
  <div class="sec">Nhắc học phí</div>
  <div class="card"><div class="row"><label class="f" style="margin-top:0"><span>Nhắc trước (ngày)</span><input id="s_rd" inputmode="numeric" value="${num(CFG.remindDays)}"></label><label class="f" style="margin-top:0"><span>Khi còn (buổi)</span><input id="s_rs" inputmode="numeric" value="${num(CFG.remindSessions)}"></label></div>
  <label class="f"><span>Tiêu đề phiếu gửi học viên</span><input id="s_slip" list="slipList" value="${esc(CFG.slipTitle || '')}" placeholder="${SLIP_DEF}"></label>
  <datalist id="slipList">${SLIP_TITLES.map(t => `<option value="${t}">`).join('')}</datalist>
  <div class="note" style="margin:4px 0 0">Bấm vào ô để chọn gợi ý hoặc tự gõ. Để trống = “${SLIP_DEF}”.</div>
  <label class="f"><span>Lời nhắn cuối phiếu</span><input id="s_msg" value="${esc(CFG.msg)}"></label></div>
  <div class="note">Các thông tin này dùng chung cho mọi máy của phòng tập.</div>
  <div class="btns"><button class="btn" onclick="App.saveSettings()">Lưu thông tin</button></div></main>`;
let pendingColor = null, pendingLogo = undefined;
function previewColor(c, el) {
  pendingColor = c; document.querySelectorAll('.sw').forEach(x => x.classList.remove('on')); if (el) el.classList.add('on');
  const R = document.documentElement.style; R.setProperty('--pri', c); R.setProperty('--pri2', hexMix(c, '#ffffff', .86)); R.setProperty('--pri3', hexMix(c, '#ffffff', .55)); R.setProperty('--priD', hexMix(c, '#000000', .25)); R.setProperty('--priL', hexMix(c, '#ffffff', .25));
}
async function pickLogo() {
  const d = await pickLogoFile(); if (!d) return;
  const id = await savePhoto(d.raw); PH.set(id, d.raw);
  pendingLogo = { circle: id, raw: id };
  if (d.alpha) { const b = document.querySelector('#s_shape button[data-v=free]'); if (b) segPick(b); } // PNG nền trong suốt -> hiện theo hình, không khung
  logoPreview();
}
function clearLogo() { pendingLogo = { circle: '', raw: '' }; logoPreview(); }
function logoPreview() {
  const shape = segVal('s_shape') || CFG.logoShape || 'circle';
  const L = pendingLogo !== undefined ? pendingLogo : { circle: CFG.logo, raw: CFG.logoRaw };
  const id = shape === 'free' ? (L.raw || L.circle) : L.circle;
  $('#s_logo').innerHTML = id ? `<img class="slogo ${shape === 'free' ? 'free' : ''}" src="${PH.get(id) || ''}" data-ph="${esc(id)}">` : `<div class="slogo deflogo">${YOGI}</div>`;
  hydrate();
}
async function saveSettings() {
  if (pendingColor) CFG.color = pendingColor;
  if (pendingLogo !== undefined) { CFG.logo = pendingLogo.circle; CFG.logoRaw = pendingLogo.raw; }
  CFG.logoShape = segVal('s_shape') || CFG.logoShape || 'circle';
  pendingColor = null; pendingLogo = undefined;
  Object.assign(CFG, { studio: fv('s_studio') || 'Phòng tập Yoga', slogan: fv('s_slogan'), fontName: fv('s_fname'), fontSlogan: fv('s_fslo'), hkdName: fv('s_hkd'), owner: fv('s_owner'), mst: fv('s_mst'), address: fv('s_addr'), location: fv('s_loc'), phone: fv('s_phone'), bankBin: fv('s_bin'), bankAcc: fv('s_acc').replace(/\s/g, ''), bankName: fv('s_bname'), remindDays: num(fv('s_rd')), remindSessions: num(fv('s_rs')), msg: fv('s_msg'), slipTitle: fv('s_slip').trim() });
  await IDB.put('meta', CFG);
  const b = { ...(byId('settings', 'brand') || {}), id: 'brand', deleted: 0 };
  SHARED_KEYS.forEach(k => b[k] = CFG[k] ?? ''); b.hkdName = CFG.hkdName || '';
  await save('settings', b);
  applyBrand(); toast('Đã lưu'); back();
}

VIEWS.sync = () => topBar('Đồng bộ Google', 1) + `<main>
  <div class="note">Dữ liệu và ảnh được tự động lưu thêm vào Google Sheets / Google Drive của chính bạn mỗi khi có mạng. Xoá app hay đổi máy chỉ cần nhập lại 2 thông tin dưới đây là dữ liệu tự về.</div>
  <div class="card">
  <label class="f" style="margin-top:0"><span>Địa chỉ ứng dụng web (Apps Script)</span><input id="y_url" value="${esc(CFG.scriptUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
  <label class="f"><span>Mật khẩu đồng bộ (dòng MAT_KHAU trong Code.gs)</span><input id="y_key" type="password" value="${esc(CFG.key)}"></label>
  <div class="btns"><button class="btn" onclick="App.saveSync()">Lưu & đồng bộ ngay</button></div></div>
  ${CFG.scriptUrl ? `<div class="card"><div class="kv"><span>Trạng thái</span><b>${syncState === 'err' ? 'Lỗi' : syncState === 'ok' ? 'Tốt' : '—'}</b></div><div class="kv"><span>Lần đồng bộ cuối</span><b>${META.lastSync ? new Date(META.lastSync).toLocaleString('vi-VN') : 'chưa'}</b></div><div class="kv"><span>Thay đổi đang chờ</span><b>${pendingCount()}</b></div><div class="btns"><button class="btn line" onclick="App.copyText(App.connCode(), this)">Chép mã kết nối cho máy khác</button></div><div class="note" style="margin-top:4px">Gửi mã này qua Zalo cho máy mới (nhân viên, điện thoại thứ 2) → mở app → Dán mã kết nối. Giữ kín: ai có mã đều xem và sửa được dữ liệu.</div><div class="kv"><span>Mã đồng bộ</span><b style="color:${(META.serverVer || 0) < NEED_SERVER ? 'var(--bad)' : 'inherit'}">bản ${META.serverVer || 'cũ'}${(META.serverVer || 0) < NEED_SERVER ? ' – cần cập nhật lên bản ' + NEED_SERVER : ''}</b></div>${syncMsg ? `<div class="note" style="color:var(--bad)">${esc(syncMsg)}</div>` : ''}
  <div class="btns"><button class="btn line" onclick="App.syncNow(1)">Đồng bộ ngay</button></div></div>` : ''}
  </main>`;
async function saveSync() {
  CFG.scriptUrl = fv('y_url'); CFG.key = fv('y_key');
  await IDB.put('meta', CFG);
  META.lastSync = 0; await IDB.put('meta', META);
  TABLES.forEach(t => S[t].forEach(r => r._dirty = 1));
  render(); await syncNow(1);
}

/* ----- Báo cáo ----- */
function periodRange() {
  const v = UI.rpVal, k = UI.rp;
  if (k === 'month') { const [f, t] = monthRange(v); return { f, t, label: 'Tháng ' + v.slice(5) + '/' + v.slice(0, 4), file: 'T' + v.slice(5) + '-' + v.slice(0, 4) }; }
  if (k === 'quarter') { const [y, q] = v.split('-Q').map(Number); const f = y + '-' + pad(q * 3 - 2) + '-01', t = ds(new Date(y, q * 3, 0)); return { f, t, label: 'Quý ' + q + '/' + y, file: 'Q' + q + '-' + y }; }
  return { f: v + '-01-01', t: v + '-12-31', label: 'Năm ' + v, file: 'Nam-' + v };
}
VIEWS.report = () => {
  const { f, t, label } = periodRange();
  const recs = live('receipts').filter(r => r.date >= f && r.date <= t), exps = live('expenses').filter(r => r.date >= f && r.date <= t);
  const ti = recs.reduce((s, r) => s + num(r.amount), 0), te = exps.reduce((s, r) => s + num(r.amount), 0);
  const byCat = {}; exps.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + num(e.amount));
  const byPlan = {}; recs.forEach(r => { const c = byId('cards', r.cardId); const cl = c && byId('classes', c.classId); const k = c ? (c.classKind ? 'Ca ' + KIND[c.classKind].toLowerCase() : (cl ? cl.name : c.planName)) : 'Thu khác'; byPlan[k] = (byPlan[k] || 0) + num(r.amount); });
  const months = {}; for (let d = f.slice(0, 7); d <= t.slice(0, 7); d = addMonths(d + '-01', 1).slice(0, 7)) months[d] = [0, 0];
  recs.forEach(r => months[monthKey(r.date)] && (months[monthKey(r.date)][0] += num(r.amount)));
  exps.forEach(r => months[monthKey(r.date)] && (months[monthKey(r.date)][1] += num(r.amount)));
  const mx = Math.max(1, ...Object.values(months).flat());
  const y = new Date().getFullYear();
  const opts = UI.rp === 'month' ? `<input type="month" value="${UI.rpVal}" onchange="App.setRp('month',this.value)">`
    : UI.rp === 'quarter' ? `<select onchange="App.setRp('quarter',this.value)">${[y, y - 1].flatMap(yy => [4, 3, 2, 1].map(q => `<option value="${yy}-Q${q}" ${UI.rpVal === yy + '-Q' + q ? 'selected' : ''}>Quý ${q}/${yy}</option>`)).join('')}</select>`
      : `<select onchange="App.setRp('year',this.value)">${[y, y - 1, y - 2].map(yy => `<option ${UI.rpVal == yy ? 'selected' : ''}>${yy}</option>`).join('')}</select>`;
  const list = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${money(v)}</b></div>`).join('') || '<div class="empty">Không có</div>';
  return topBar('Báo cáo', 1) + `<main>
  <div class="seg"><button class="${UI.rp === 'month' ? 'on' : ''}" onclick="App.setRp('month')">Tháng</button><button class="${UI.rp === 'quarter' ? 'on' : ''}" onclick="App.setRp('quarter')">Quý</button><button class="${UI.rp === 'year' ? 'on' : ''}" onclick="App.setRp('year')">Năm</button></div>
  ${opts}
  <div class="card"><b>${label}</b>
    <div class="kv" style="margin-top:6px"><span>Doanh thu</span><b style="color:var(--ok)">${money(ti)}</b></div>
    <div class="kv"><span>Chi phí</span><b style="color:var(--bad)">${money(te)}</b></div>
    <div class="kv"><span>Lãi (trước thuế)</span><b>${money(ti - te)}</b></div>
    <div class="kv"><span>Số phiếu thu</span><b>${recs.length}</b></div></div>
  ${Object.keys(months).length > 1 ? `<div class="sec">Theo tháng <small style="text-transform:none"><span style="color:var(--ok)">■</span> thu <span style="color:var(--bad)">■</span> chi</small></div><div class="card">${Object.entries(months).map(([k, [a, b]]) => `<div class="bar"><span>T${+k.slice(5)}</span><div class="b" style="flex-direction:column;height:16px;gap:2px;background:none"><i style="width:${a / mx * 100}%;background:var(--ok);height:7px;border-radius:2px"></i><i style="width:${b / mx * 100}%;background:var(--bad);height:7px;border-radius:2px"></i></div></div>`).join('')}</div>` : ''}
  <div class="sec">Doanh thu theo loại ca</div><div class="card">${list(byPlan)}</div>
  <div class="sec">Chi phí theo khoản mục</div><div class="card">${list(byCat)}</div>
  <div class="sec">Xuất Excel</div>
  <div class="card">
    <label class="ckl" style="display:block"><label><input type="checkbox" ${UI.s1aGroup ? 'checked' : ''} onchange="App.setGroup(this.checked)">Sổ S1a: gộp doanh thu theo ngày (bỏ chọn = ghi từng phiếu thu)</label></label>
    <button class="btn full" style="margin-top:8px" onclick="App.exportExcel()">⬇️ Xuất Excel – ${esc(label)}</button>
    <div class="note">File gồm: Sổ S1a-HKD (Thông tư 152/2025/TT-BTC), chi tiết phiếu thu, chi phí và kết quả kinh doanh.${!CFG.mst ? ' <b style="color:var(--bad)">Chưa nhập Mã số thuế</b> – vào Thêm → Thông tin phòng tập.' : ''}</div>
  </div></main>`;
};
function exportExcel() {
  if (!window.XLSX) return toast('Thư viện Excel chưa tải xong, thử lại sau giây lát');
  const { f, t, label, file } = periodRange();
  const recs = live('receipts').filter(r => r.date >= f && r.date <= t).sort((a, b) => a.date.localeCompare(b.date) || (a.updatedAt - b.updatedAt));
  const exps = live('expenses').filter(r => r.date >= f && r.date <= t).sort((a, b) => a.date.localeCompare(b.date));
  const B = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  const F = (o = {}) => ({ font: { name: 'Times New Roman', sz: 12, ...(o.font || {}) }, alignment: { vertical: 'center', wrapText: true, ...(o.al || {}) }, ...(o.border ? { border: B } : {}), ...(o.fill ? { fill: { fgColor: { rgb: o.fill } } } : {}), ...(o.nf ? { numFmt: o.nf } : {}) });
  const cell = (v, o) => ({ v: v ?? '', t: typeof v === 'number' ? 'n' : 's', s: F(o) });
  const NF = '#,##0';
  const desc = r => { const m = byId('members', r.memberId), c = byId('cards', r.cardId); return (c ? 'Thu học phí ' + c.planName : (r.note || 'Thu khác')) + (m ? ' – ' + m.name : '') + ' (' + rno(r) + ')'; };
  let rows = recs.map(r => [fd(r.date), desc(r), num(r.amount)]);
  if (UI.s1aGroup) { const g = {}; recs.forEach(r => { g[r.date] = g[r.date] || [0, 0]; g[r.date][0] += num(r.amount); g[r.date][1]++; }); rows = Object.entries(g).map(([d, [a, n]]) => [fd(d), 'Doanh thu cung cấp dịch vụ tập yoga ngày ' + fd(d) + ' (' + n + ' phiếu thu)', a]); }
  const total = rows.reduce((s, r) => s + r[2], 0);
  const now = new Date();
  // ---- Sheet S1a-HKD
  const A = [];
  A.push([cell('HỘ, CÁ NHÂN KINH DOANH: ' + (CFG.hkdName || CFG.studio || ''), { font: { bold: true } }), cell(''), cell('Mẫu số S1a-HKD', { font: { bold: true }, al: { horizontal: 'center' } })]);
  A.push([cell('Địa chỉ: ' + (CFG.address || '')), cell(''), cell('(Kèm theo Thông tư số 152/2025/TT-BTC ngày 31 tháng 12 năm 2025 của Bộ trưởng Bộ Tài chính)', { font: { italic: true, sz: 10 }, al: { horizontal: 'center' } })]);
  A.push([cell('Mã số thuế: ' + (CFG.mst || '')), cell(''), cell('')]);
  A.push([cell(''), cell(''), cell('')]);
  A.push([cell('SỔ DOANH THU BÁN HÀNG HÓA, DỊCH VỤ', { font: { bold: true, sz: 14 }, al: { horizontal: 'center' } }), cell(''), cell('')]);
  A.push([cell('Địa điểm kinh doanh: ' + (CFG.location || CFG.address || ''), { al: { horizontal: 'center' } }), cell(''), cell('')]);
  A.push([cell('Kỳ kê khai: ' + label, { al: { horizontal: 'center' } }), cell(''), cell('')]);
  A.push([cell(''), cell(''), cell('Đơn vị tính: đồng', { font: { italic: true }, al: { horizontal: 'right' } })]);
  const H = { font: { bold: true }, al: { horizontal: 'center' }, border: 1, fill: 'EDEDED' };
  A.push([cell('Ngày tháng', H), cell('Diễn giải', H), cell('Số tiền', H)]);
  A.push([cell('A', { ...H, fill: null, font: { bold: true, italic: true } }), cell('B', { ...H, fill: null, font: { bold: true, italic: true } }), cell('1', { ...H, fill: null, font: { bold: true, italic: true } })]);
  const first = A.length + 1;
  rows.forEach(r => A.push([cell(r[0], { border: 1, al: { horizontal: 'center' } }), cell(r[1], { border: 1 }), cell(r[2], { border: 1, nf: NF })]));
  if (!rows.length) A.push([cell('', { border: 1 }), cell('Không phát sinh doanh thu trong kỳ', { border: 1, font: { italic: true } }), cell(0, { border: 1, nf: NF })]);
  const last = A.length;
  const tot = cell(total, { border: 1, nf: NF, font: { bold: true } }); tot.f = `SUM(C${first}:C${last})`;
  A.push([cell('', { border: 1 }), cell('Tổng cộng', { border: 1, font: { bold: true }, al: { horizontal: 'center' } }), tot]);
  A.push([cell(''), cell(''), cell('')]);
  A.push([cell(''), cell(''), cell(`Ngày ${pad(now.getDate())} tháng ${pad(now.getMonth() + 1)} năm ${now.getFullYear()}`, { font: { italic: true }, al: { horizontal: 'center' } })]);
  A.push([cell(''), cell(''), cell('NGƯỜI ĐẠI DIỆN HỘ KINH DOANH/ CÁ NHÂN KINH DOANH', { font: { bold: true }, al: { horizontal: 'center' } })]);
  A.push([cell(''), cell(''), cell('(Ký, ghi rõ họ tên, đóng dấu (nếu có))', { font: { italic: true }, al: { horizontal: 'center' } })]);
  A.push([cell(''), cell(''), cell('')]); A.push([cell(''), cell(''), cell('')]); A.push([cell(''), cell(''), cell('')]);
  A.push([cell(''), cell(''), cell(CFG.owner || '', { font: { bold: true }, al: { horizontal: 'center' } })]);
  const ws1 = XLSX.utils.aoa_to_sheet([[]]);
  A.forEach((r, i) => r.forEach((c, j) => ws1[XLSX.utils.encode_cell({ r: i, c: j })] = c));
  ws1['!ref'] = 'A1:C' + A.length;
  ws1['!cols'] = [{ wch: 14 }, { wch: 58 }, { wch: 34 }];
  ws1['!merges'] = [4, 5, 6].map(r => ({ s: { r, c: 0 }, e: { r, c: 2 } })).concat([0, 1, 2].map(r => ({ s: { r, c: 0 }, e: { r, c: 1 } })));
  ws1['!rows'] = [{ hpt: 20 }, { hpt: 42 }];
  ws1['!pageSetup'] = { orientation: 'portrait', paperSize: 9 };
  // ---- Chi tiết thu
  const hd = l => l.map(x => cell(x, H));
  const D = [hd(['Số phiếu', 'Ngày', 'Học viên', 'Nội dung', 'Hình thức', 'Số tiền'])];
  recs.forEach(r => { const m = byId('members', r.memberId), c = byId('cards', r.cardId); D.push([cell(rno(r), { border: 1 }), cell(fd(r.date), { border: 1 }), cell(m ? m.name : '', { border: 1 }), cell(c ? 'Học phí ' + c.planName : r.note || '', { border: 1 }), cell(r.method || '', { border: 1 }), cell(num(r.amount), { border: 1, nf: NF })]); });
  D.push([cell(''), cell(''), cell(''), cell(''), cell('Tổng', { font: { bold: true } }), cell(recs.reduce((s, r) => s + num(r.amount), 0), { nf: NF, font: { bold: true } })]);
  const ws2 = XLSX.utils.aoa_to_sheet([[]]); D.forEach((r, i) => r.forEach((c, j) => ws2[XLSX.utils.encode_cell({ r: i, c: j })] = c)); ws2['!ref'] = 'A1:F' + D.length;
  ws2['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 24 }, { wch: 30 }, { wch: 14 }, { wch: 14 }];
  // ---- Chi phí
  const E = [hd(['Ngày', 'Khoản mục', 'Diễn giải', 'Số tiền'])];
  exps.forEach(e => E.push([cell(fd(e.date), { border: 1 }), cell(e.category, { border: 1 }), cell(e.note || '', { border: 1 }), cell(num(e.amount), { border: 1, nf: NF })]));
  E.push([cell(''), cell(''), cell('Tổng', { font: { bold: true } }), cell(exps.reduce((s, r) => s + num(r.amount), 0), { nf: NF, font: { bold: true } })]);
  const ws3 = XLSX.utils.aoa_to_sheet([[]]); E.forEach((r, i) => r.forEach((c, j) => ws3[XLSX.utils.encode_cell({ r: i, c: j })] = c)); ws3['!ref'] = 'A1:D' + E.length;
  ws3['!cols'] = [{ wch: 12 }, { wch: 22 }, { wch: 40 }, { wch: 14 }];
  // ---- Kết quả kinh doanh
  const te = exps.reduce((s, r) => s + num(r.amount), 0), ti = recs.reduce((s, r) => s + num(r.amount), 0);
  const byCat = {}; exps.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + num(e.amount));
  const K = [[cell('KẾT QUẢ KINH DOANH – ' + label.toUpperCase(), { font: { bold: true, sz: 14 } }), cell('')], [cell(CFG.studio || ''), cell('')], [cell(''), cell('')], hd(['Chỉ tiêu', 'Số tiền']),
  [cell('1. Doanh thu', { border: 1, font: { bold: true } }), cell(ti, { border: 1, nf: NF, font: { bold: true } })],
  [cell('2. Chi phí', { border: 1, font: { bold: true } }), cell(te, { border: 1, nf: NF, font: { bold: true } })],
  ...Object.entries(byCat).map(([k, v]) => [cell('   – ' + k, { border: 1 }), cell(v, { border: 1, nf: NF })]),
  [cell('3. Lãi / lỗ (1 – 2)', { border: 1, font: { bold: true } }), cell(ti - te, { border: 1, nf: NF, font: { bold: true } })],
  [cell(''), cell('')], [cell('Bảng nội bộ để theo dõi, không phải mẫu nộp cơ quan thuế.', { font: { italic: true, sz: 10 } }), cell('')]];
  const ws4 = XLSX.utils.aoa_to_sheet([[]]); K.forEach((r, i) => r.forEach((c, j) => ws4[XLSX.utils.encode_cell({ r: i, c: j })] = c)); ws4['!ref'] = 'A1:B' + K.length;
  ws4['!cols'] = [{ wch: 40 }, { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, 'S1a-HKD');
  XLSX.utils.book_append_sheet(wb, ws2, 'Chi tiet thu');
  XLSX.utils.book_append_sheet(wb, ws3, 'Chi phi');
  XLSX.utils.book_append_sheet(wb, ws4, 'Ket qua KD');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  shareFile(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'So-S1a-HKD_' + file + '.xlsx');
}
async function shareFile(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000); return true;
}

/* ----- Phiếu nhắc học phí (ảnh) ----- */
const SLIP_DEF = 'THẺ HỌC VIÊN';
const SLIP_TITLES = ['THẺ HỌC VIÊN', 'THẺ HỘI VIÊN', 'THẺ TẬP LUYỆN', 'GIA HẠN KỲ TẬP', 'THÔNG TIN KỲ TẬP MỚI', 'PHIẾU NHẮC HỌC PHÍ'];
function tlv(id, v) { return id + String(v.length).padStart(2, '0') + v; }
function crc16(s) { let c = 0xFFFF; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
function vietqr(bin, acc, amount, info) {
  const mai = tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', acc)) + tlv('02', 'QRIBFTTA');
  let p = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('38', mai) + tlv('53', '704') + (amount ? tlv('54', String(Math.round(amount))) : '') + tlv('58', 'VN') + (info ? tlv('62', tlv('08', info)) : '') + '6304';
  return p + crc16(p);
}
function nextRule(m) { const lc = lastCard(m.id), cls = memberClass(m, lc && lc.classId); return { cls, rule: lc && lc.unit ? { ...planRule(lc), bonusMonths: 0, bonusDays: 0, qty: lc.unit === 'month' && num(lc.bonusMonths) ? 1 : planRule(lc).qty } : classRule(cls) }; }
function remFee(m) { const { cls, rule } = nextRule(m); return priceFor(m, cls, rule).price; }
function reminder(memberId) {
  const m = byId('members', memberId), s = memberState(m);
  openSheet(`<h2>Phiếu nhắc học phí<button onclick="App.closeSheet()">Đóng</button></h2>
  <div class="note">Học viên: <b>${esc(m.name)}</b> ${statusText(s)}</div>
  <label class="f"><span>Học phí kỳ tới</span>${moneyInput('n_fee', remFee(m), 'Nhập học phí')}</label>
  ${s.debt ? `<label class="f"><span>Nợ cũ</span>${moneyInput('n_debt', s.debt)}</label>` : ''}
  ${s.credit ? `<label class="f"><span>Trừ tiền bảo lưu</span>${moneyInput('n_credit', s.credit)}</label>` : ''}
  <div class="btns"><button class="btn" onclick="App.makeReminder('${memberId}')">Tạo phiếu</button></div>
  <div id="n_out"></div>`);
}
/* Thẻ học viên dạng ảnh – cùng nhận diện với header trang chủ. Chỉ vẽ, không đổi dữ liệu. */
const SLIP_IC = {
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
  hist: 'M3 9h18M8 3v4M16 3v4M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 14h3',
  cal: 'M3 9h18M8 3v4M16 3v4M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM9 15l2 2 4-4',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  tag: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9zM8 8h.01'
};
const LOTUS_P = ['M20 4c-3 4-3 10 0 15 3-5 3-11 0-15z', 'M20 19c-4-2-8-6-9-11 5 0 8 4 9 11zM20 19c4-2 8-6 9-11-5 0-8 4-9 11z', 'M20 19c-5 0-10-2-13-6 5-1 10 1 13 6zM20 19c5 0 10-2 13-6-5-1-10 1-13 6z'];
async function drawSlip(d) {
  const W = 1080, P = 56, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = W; c.height = 3600;
  const css = getComputedStyle(document.documentElement), cv = (n, f) => (css.getPropertyValue(n) || '').trim() || f;
  const PC = CFG.color || '#2e7d32', PD = cv('--priD', hexMix(PC, '#000000', .25)), PL = cv('--priL', hexMix(PC, '#ffffff', .25));
  const BG = '#f5f4ef', INK = '#1d2923', MUTE = '#6b7971', LINE = '#e3e8e2', LIGHT = hexMix(PC, '#ffffff', .87), GOLD = '#f6e7a8';
  const sys = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, sans-serif`;
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  const fit = (t, mk, sz, min, maxW) => { x.font = mk(sz); while (sz > min && x.measureText(t).width > maxW) { sz -= 1; x.font = mk(sz); } if (x.measureText(t).width > maxW) { while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1); t += '…'; } return t; };
  const icon = (name, cx, cy, sz, col) => { x.save(); x.translate(cx - sz / 2, cy - sz / 2); x.scale(sz / 24, sz / 24); x.strokeStyle = col; x.lineWidth = 1.8; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(new Path2D(SLIP_IC[name])); x.restore(); };
  const lotus = (cx, cy, w, col, lw) => { const k = w / 40; x.save(); x.translate(cx - 20 * k, cy - 12 * k); x.scale(k, k); x.strokeStyle = col; x.lineWidth = lw / k; x.lineJoin = 'round'; LOTUS_P.forEach(p => x.stroke(new Path2D(p))); x.restore(); };
  // ---- nền
  x.fillStyle = BG; x.fillRect(0, 0, W, c.height);
  // ---- HEADER thương hiệu
  const HH = 400;
  let g = x.createLinearGradient(0, 0, W, HH); g.addColorStop(0, PD); g.addColorStop(.55, PC); g.addColorStop(1, PL);
  x.fillStyle = g; x.fillRect(0, 0, W, HH);
  x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.arc(W - 90, 40, 260, 0, 7); x.fill();
  // logo
  const freeLogo = CFG.logoShape === 'free' && (CFG.logoRaw || CFG.logo);
  const ld = freeLogo ? await loadPhoto(CFG.logoRaw || CFG.logo) : CFG.logo ? await loadPhoto(CFG.logo) : null;
  const im = ld ? await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = ld; }) : null;
  const LB = 210; let lw = 0, lh = 0;
  if (im) { if (freeLogo) { const k = Math.min(LB / im.width, LB / im.height); lw = im.width * k; lh = im.height * k; } else { lw = lh = LB; } }
  // khối chữ
  const name = CFG.studio || 'Phòng tập Yoga', slogan = CFG.slogan || '';
  const gap = im ? 38 : 0, divW = im ? 2 : 0, maxTW = W - 2 * P - (im ? lw + 2 * gap + divW : 0);
  const nameF = sz => fontCss(CFG.fontName, 1, sz), sloF = sz => fontCss(CFG.fontSlogan, 0, sz);
  const nameT = fit(name, nameF, 66, 34, maxTW); const nW = x.measureText(nameT).width; const nameFont = x.font;
  let sloT = '', sW = 0, sloFont = '';
  if (slogan) { sloT = fit(slogan, sloF, 36, 22, maxTW); sW = x.measureText(sloT).width; sloFont = x.font; }
  const TW = Math.max(nW, sW, 240), GW = (im ? lw + 2 * gap + divW : 0) + TW, gx = (W - GW) / 2, midY = 178;
  const tH = 66 + (slogan ? 52 : 0) + 64, tTop = midY - tH / 2;
  if (im) {
    if (freeLogo) x.drawImage(im, gx, midY - lh / 2, lw, lh);
    else { x.save(); x.fillStyle = '#fff'; x.beginPath(); x.arc(gx + LB / 2, midY, LB / 2, 0, 7); x.fill(); x.clip(); x.drawImage(im, gx + 14, midY - LB / 2 + 14, LB - 28, LB - 28); x.restore(); }
    x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(gx + lw + gap, tTop + 4, divW, tH - 8);
  }
  const tx = gx + (im ? lw + 2 * gap + divW : 0) + TW / 2;
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.font = nameFont; x.fillText(nameT, tx, tTop + 56);
  if (slogan) { x.font = sloFont; x.fillStyle = GOLD; x.fillText(sloT, tx, tTop + 56 + 52); }
  const oy = tTop + tH - 22; x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(tx - TW / 2, oy); x.lineTo(tx - 40, oy); x.moveTo(tx + 40, oy); x.lineTo(tx + TW / 2, oy); x.stroke();
  lotus(tx, oy - 4, 56, 'rgba(255,255,255,.85)', 1.6);
  // sóng nhiều lớp ở mép dưới header (giống trang chủ)
  const wave = (pts, fill, a) => { x.save(); x.globalAlpha = a; x.fillStyle = fill; const sx = W / 400, sy = 120 / 60, oy2 = HH - 120; x.beginPath(); x.moveTo(0, oy2 + pts[0] * sy);
    x.bezierCurveTo(pts[1] * sx, oy2 + pts[2] * sy, pts[3] * sx, oy2 + pts[4] * sy, pts[5] * sx, oy2 + pts[6] * sy);
    x.bezierCurveTo(pts[7] * sx, oy2 + pts[8] * sy, pts[9] * sx, oy2 + pts[10] * sy, W, oy2 + pts[11] * sy); x.lineTo(W, HH + 2); x.lineTo(0, HH + 2); x.closePath(); x.fill(); x.restore(); };
  wave([30, 100, 2, 180, 4, 255, 22, 330, 40, 370, 50, 12], '#ffffff', .12);
  wave([34, 90, 0, 170, 6, 250, 26, 330, 46, 360, 52, 18], PL, .55);
  wave([44, 110, 14, 190, 22, 270, 38, 350, 54, 370, 58, 34], BG, 1);
  // watermark hoa sen rất nhạt
  lotus(W - 170, HH + 150, 300, hexMix(PC, BG, .9), 3);
  // ---- tiêu đề
  let y = HH + 70; x.textAlign = 'center';
  x.fillStyle = INK; const ttl = fit((CFG.slipTitle || SLIP_DEF).toUpperCase(), sz => sys('800', sz), 58, 34, W - 2 * P); x.fillText(ttl, W / 2, y);
  y += 50; x.font = sys('400', 28); x.fillStyle = MUTE; x.fillText('Ngày lập: ' + fd(today()), W / 2, y);
  if (d.chip) {
    y += 34; const cc = { ok: [LIGHT, PD], warn: ['#fbf1df', '#9a6416'], info: ['#e5eef8', '#2b6cb0'] }[d.chip.c] || [LIGHT, PD];
    x.font = sys('600', 26); const cw = x.measureText(d.chip.t).width + 48; x.fillStyle = cc[0]; rr(W / 2 - cw / 2, y, cw, 50, 25); x.fill();
    x.fillStyle = cc[1]; x.fillText(d.chip.t, W / 2, y + 34); y += 50;
  }
  y += 36;
  // ---- thông tin học viên (thẻ trắng)
  const RH = 96, cardX = P - 16, cardW = W - 2 * (P - 16), noteH = d.notes.length ? d.notes.length * 44 + 24 : 0;
  const cardH = d.rows.length * RH + noteH + 24;
  x.save(); x.shadowColor = 'rgba(29,41,35,.06)'; x.shadowBlur = 24; x.shadowOffsetY = 6; x.fillStyle = '#fff'; rr(cardX, y, cardW, cardH, 30); x.fill(); x.restore();
  let ry = y + 12;
  d.rows.forEach((r, i) => {
    const cy = ry + RH / 2; icon(r.ic, cardX + 52, cy, 32, PC);
    x.textAlign = 'left'; x.font = sys('400', 30); x.fillStyle = MUTE; x.fillText(r.k, cardX + 90, cy + 11);
    const kW = x.measureText(r.k).width, vMax = cardW - 90 - kW - 40 - 32;
    x.textAlign = 'right'; x.fillStyle = r.col || INK; const vt = fit(String(r.v), sz => sys(r.b ? '700' : '500', sz), 32, 22, vMax); x.fillText(vt, cardX + cardW - 32, cy + 11);
    if (i < d.rows.length - 1 || noteH) { x.fillStyle = LINE; x.fillRect(cardX + 90, ry + RH - 1, cardW - 90 - 32, 1.5); }
    ry += RH;
  });
  if (noteH) { x.textAlign = 'left'; x.font = sys('500', 26); x.fillStyle = '#2b6cb0'; ry += 14; d.notes.forEach(n => { x.fillText('• ' + fit(n, sz => sys('500', sz), 26, 20, cardW - 120), cardX + 52, ry + 30); ry += 44; }); }
  y += cardH + 30;
  // ---- khối học phí
  x.fillStyle = LIGHT; rr(cardX, y, cardW, 136, 30); x.fill();
  x.textAlign = 'left'; x.fillStyle = INK; x.font = sys('700', 34); const fl = d.feeLabel; x.fillText(fl, cardX + 40, y + 80);
  const flW = x.measureText(fl).width; x.textAlign = 'right'; x.fillStyle = PC; const amt = fit(money(d.total), sz => sys('800', sz), 64, 36, cardW - 80 - flW - 30); x.fillText(amt, cardX + cardW - 40, y + 90);
  y += 136 + 30;
  // ---- thanh toán
  if (d.qrText) {
    const q = qrcode(0, 'M'); q.addData(d.qrText); q.make();
    const n = q.getModuleCount(), cs = Math.floor(320 / n), qs = cs * n, pad = 22;
    const body = Math.max(qs + 2 * pad, 30 + 4 * 92 - 30), ph = 34 + body + 40 + 80;
    x.save(); x.shadowColor = 'rgba(29,41,35,.06)'; x.shadowBlur = 24; x.shadowOffsetY = 6; x.fillStyle = '#fff'; rr(cardX, y, cardW, ph, 30); x.fill(); x.restore();
    const qx = cardX + 34, qy = y + 34;
    x.fillStyle = '#fff'; x.fillRect(qx, qy, qs + 2 * pad, qs + 2 * pad); x.strokeStyle = LINE; x.lineWidth = 2; rr(qx, qy, qs + 2 * pad, qs + 2 * pad, 18); x.stroke();
    x.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(qx + pad + k * cs, qy + pad + r * cs, cs, cs);
    const bank = (BANKS.find(b => b[0] === CFG.bankBin) || [, ''])[1];
    const colX = qx + qs + 2 * pad + 40, colW = cardX + cardW - 34 - colX; let ty = qy + 30;
    const tl = (k, v, b) => { x.textAlign = 'left'; x.font = sys('400', 26); x.fillStyle = MUTE; x.fillText(k, colX, ty); ty += 40; x.fillStyle = INK; x.fillText(fit(v, sz => sys(b ? '700' : '600', sz), 32, 20, colW), colX, ty); ty += 52; };
    tl('Ngân hàng', bank); tl('Số tài khoản', CFG.bankAcc, 1); tl('Chủ tài khoản', (CFG.bankName || '').toUpperCase()); tl('Nội dung chuyển khoản', d.info);
    const sep = y + 34 + body + 34, hy = sep + 50; x.fillStyle = LINE; x.fillRect(cardX + 34, sep, cardW - 68, 1.5);
    x.textAlign = 'center'; x.fillStyle = MUTE; x.fillText(fit('Quét mã bằng app ngân hàng – số tiền và nội dung đã điền sẵn', sz => sys('400', sz), 25, 18, cardW - 68), W / 2, hy);
    y += ph + 30;
  }
  // ---- chân thẻ
  y += 30; x.textAlign = 'center'; x.fillStyle = PC;
  if (CFG.msg) { x.fillText(fit(CFG.msg, sz => sys('italic 500', sz), 32, 20, W - 2 * P), W / 2, y); }
  const H = y + 120;
  const foot = (top, amp, col, a) => { x.save(); x.globalAlpha = a; x.fillStyle = col; x.beginPath(); x.moveTo(0, top + amp); x.bezierCurveTo(W * .3, top - amp, W * .6, top + amp * 1.6, W, top - amp * .2); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fill(); x.restore(); };
  foot(H - 60, 18, PL, .25); foot(H - 40, 14, PC, .18);
  const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(c, 0, 0);
  return out;
}
async function makeReminder(memberId) {
  try { await Promise.race([Promise.all([fontCss(CFG.fontName, 1, 40), fontCss(CFG.fontSlogan, 0, 24)].map(f => document.fonts.load(f, (CFG.studio || '') + (CFG.slogan || '') + 'ĐƯỜăâêôơư'))), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
  const m = byId('members', memberId), s = memberState(m);
  const lc = lastCard(memberId), cls = memberClass(m, lc && lc.classId);
  const nrule = lc && lc.unit ? { ...planRule(lc), bonusMonths: 0, bonusDays: 0, qty: lc.unit === 'month' && num(lc.bonusMonths) ? 1 : planRule(lc).qty } : classRule(cls);
  const planName = (cls ? cls.name + ' · ' : '') + ruleText(nrule);
  const fee = num(fv('n_fee')), debt = num(fv('n_debt')), credit = num(fv('n_credit')), total = Math.max(0, fee + debt - credit);
  const first = !lc; // học viên mới, chưa có kỳ nào
  const nextStart = s.newFrom || (m.joinDate && m.joinDate > today() ? m.joinDate : today());
  const nextEnd = effCard({ id: '_n', memberId, start: nextStart, ...nrule }, true).end;
  // dữ liệu cho thẻ (chỉ đọc, không ghi gì vào sổ sách)
  const info = noAccent('HP ' + m.name).replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, 25);
  const rows = [{ ic: 'user', k: 'Học viên', v: m.name, b: 1 }];
  if (cls) rows.push({ ic: 'clock', k: 'Ca tập', v: cls.name });
  let chip = first ? { t: 'Chào mừng học viên mới', c: 'ok' } : null, notes = [];
  if (s.cur) {
    const past = s.info.end < today();
    rows.push({ ic: 'hist', k: past ? 'Kỳ trước' : 'Kỳ hiện tại', v: fd(s.info.start) + ' – ' + fd(s.info.end) });
    if (s.st === 'paused') chip = { t: 'Đang bảo lưu', c: 'info' };
    else if (!past) chip = { t: s.info.daysLeft === 0 ? 'Kỳ hiện tại kết thúc hôm nay' : 'Còn ' + s.info.daysLeft + ' ngày đến kỳ mới', c: 'warn' };
    else if (s.st === 'expired') chip = { t: 'Kỳ mới đang chờ thanh toán', c: 'warn' };
    notes = s.info.notes.filter(n => !/^Tặng/.test(n));
  }
  if (nextEnd) rows.push({ ic: 'cal', k: first ? 'Kỳ đầu tiên' : 'Kỳ mới', v: fd(nextStart) + ' – ' + fd(nextEnd), b: 1 });
  rows.push({ ic: 'repeat', k: 'Hình thức', v: ruleText(nrule) });
  const extra = debt || credit;
  if (extra) rows.push({ ic: 'tag', k: first ? 'Học phí kỳ đầu' : 'Học phí kỳ mới', v: money(fee) });
  if (debt) rows.push({ ic: 'tag', k: 'Nợ kỳ trước', v: money(debt), col: '#c0392b' });
  if (credit) rows.push({ ic: 'tag', k: 'Trừ tiền bảo lưu', v: '-' + money(credit), col: '#2f855a' });
  const qrText = CFG.bankBin && CFG.bankAcc && window.qrcode ? vietqr(CFG.bankBin, CFG.bankAcc, total, info) : '';
  const c2 = await drawSlip({ rows, notes, chip, feeLabel: extra ? 'TỔNG CỘNG' : first ? 'HỌC PHÍ KỲ ĐẦU' : 'HỌC PHÍ KỲ MỚI', total, qrText, info });
  const url = c2.toDataURL('image/png');
  window._remBlob = await new Promise(r => c2.toBlob(r, 'image/png'));
  window._remName = noAccent(CFG.slipTitle || SLIP_DEF).replace(/\s+/g, '-').replace(/[^\w-]/g, '') + '_' + noAccent(m.name).replace(/\s+/g, '-') + '.png';
  const text = `Chào ${m.name}, ${CFG.studio || 'phòng tập'} ${first ? 'chào mừng bạn đến với phòng tập! Thông tin kỳ tập đầu tiên' : 'gửi bạn thông tin học phí kỳ mới'}${nextEnd ? ' (' + fd(nextStart) + ' – ' + fd(nextEnd) + ')' : ''}${cls ? ', ' + cls.name : ''}: ${money(total)}. ${CFG.msg || ''}`.trim();
  window._remText = text;
  $('#n_out').innerHTML = `<div class="sec">Phiếu đã tạo</div><img class="phieu" src="${url}">
  <div class="note">Nhấn giữ ảnh để lưu hoặc dùng nút Chia sẻ (Zalo, Messenger…).</div>
  <div class="btns"><button class="btn" onclick="App.shareRem()">Chia sẻ ảnh</button><button class="btn line" onclick="App.copyRem()">Chép lời nhắn</button></div>
  ${m.phone ? `<div class="btns"><a class="btn ghost" href="https://zalo.me/${esc(m.phone.replace(/\D/g, ''))}">Mở Zalo của ${esc(m.name.split(' ').pop())}</a></div>` : ''}`;
  setTimeout(() => $('#n_out').scrollIntoView({ behavior: 'smooth' }), 50);
}
async function shareRem() { await shareFile(window._remBlob, window._remName); }
async function copyRem() { try { await navigator.clipboard.writeText(window._remText); toast('Đã chép lời nhắn'); } catch (e) { toast('Không chép được'); } }

/* ----- Sao lưu / khôi phục ----- */
async function backup() {
  const photos = await IDB.all('photos');
  const cfg = { ...CFG }; delete cfg.key;
  const data = { app: 'yoga-studio', version: APP_VERSION, exportedAt: new Date().toISOString(), cfg, data: {}, photos: photos.map(p => ({ id: p.id, data: p.data })) };
  TABLES.forEach(t => data.data[t] = S[t].map(r => { const c = { ...r }; delete c._dirty; return c; }));
  const ok = await shareFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'yoga-saoluu-' + today() + '.json');
  if (ok) { META.lastBackup = Date.now(); await IDB.put('meta', META); render(); toast('Đã tạo file sao lưu'); }
}
function restore() {
  const fp = $('#jsonpick'); fp.value = '';
  fp.onchange = async () => {
    const f = fp.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'yoga-studio') throw new Error('File không phải bản sao lưu của app');
      if (!confirm('Gộp dữ liệu từ bản sao lưu ngày ' + j.exportedAt.slice(0, 10) + '? Bản ghi mới hơn sẽ được giữ.')) return;
      let n = 0;
      for (const t of TABLES) for (const r of (j.data[t] || [])) {
        const l = byId(t, r.id);
        if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { const rec = { ...r, _dirty: 1 }; const i = S[t].findIndex(x => x.id === r.id); if (i < 0) S[t].push(rec); else S[t][i] = rec; await IDB.put(t, rec); n++; }
      }
      for (const p of (j.photos || [])) { if (!(await IDB.get('photos', p.id))) await IDB.put('photos', { ...p, _dirty: 1 }); }
      if (j.cfg && !CFG.mst && !CFG.owner) { Object.assign(CFG, j.cfg, { scriptUrl: CFG.scriptUrl, key: CFG.key }); await IDB.put('meta', CFG); }
      IX = null; render(); scheduleSync(500); toast('Đã khôi phục ' + n + ' bản ghi');
    } catch (e) { toast('Lỗi: ' + e.message, 4000); }
  };
  fp.click();
}

/* ---------- đăng nhập, mã PIN, đăng xuất ---------- */
let hiddenAt = 0, pinFails = 0, pinWaitUntil = 0;
const LOCK_OPTS = [[0, 'Ngay khi rời app'], [1, 'Sau 1 phút'], [5, 'Sau 5 phút'], [15, 'Sau 15 phút'], [60, 'Sau 1 giờ']];
async function hashPin(pin, salt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function lockScreen(html) { const l = $('#lock'); l.innerHTML = '<div class="box">' + (CFG.logo ? brandLogo('logo round') : '<img class="logo" src="icon-192.png" alt="">') + html + '</div>'; hydrate(); l.classList.add('show'); const i = l.querySelector('input'); if (i && !l.querySelector('[onclick*=faceUnlock]')) setTimeout(() => i.focus(), 150); } // có Face ID: không bật bàn phím sẵn
function hideLock() { $('#lock').classList.remove('show'); $('#lock').innerHTML = ''; }
const isLocked = () => $('#lock').classList.contains('show');

/* ----- Mã kết nối: gộp địa chỉ đồng bộ + mật khẩu thành 1 chuỗi để cài máy mới nhanh ----- */
function makeCode(u, k) { return 'YOGA1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ u, k })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function parseCode(t) {
  t = String(t || '').trim(); const m = t.match(/YOGA1\.([A-Za-z0-9_-]+)/); if (!m) return null;
  try { let b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    const o = JSON.parse(decodeURIComponent(escape(atob(b)))); return o && /^https:\/\/script\.google\.com\/.+\/exec$/.test(o.u) && o.k ? o : null; } catch (e) { return null; }
}
let PEND_CODE = '';
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent), isStandalone = () => !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;
function codeInput() {
  const o = parseCode(fv('l_code')); if (!o) { if (fv('l_code')) $('#l_err').textContent = 'Mã kết nối chưa đúng – hãy chép lại đầy đủ (bắt đầu bằng YOGA1.)'; return; }
  $('#l_err').textContent = ''; $('#l_url').value = o.u; $('#l_key').value = o.k; doLogin();
}
async function pasteCode() {
  try { const t = await navigator.clipboard.readText(); $('#l_code').value = t; codeInput(); }
  catch (e) { $('#l_err').textContent = 'Không đọc được bộ nhớ tạm: nhấn giữ vào ô Mã kết nối rồi chọn Dán.'; }
}
async function copyText(t, btn) {
  try { await navigator.clipboard.writeText(t); if (btn) btn.textContent = 'Đã chép ✓'; toast('Đã chép mã kết nối'); }
  catch (e) { prompt('Chép mã kết nối:', t); }
}
// mở từ mã QR trên Safari iPhone: hướng dẫn thêm vào màn hình chính rồi dán mã
function showInstallHelp(code) {
  lockScreen(`<h1>Cài app phòng tập</h1><p>Đã nhận <b>mã kết nối</b>. Làm 3 bước:</p>
  <ol style="text-align:left;line-height:1.6;padding-left:22px;margin:8px 0 14px">
  <li>Bấm <b>Chép mã kết nối</b> bên dưới.</li>
  <li>Bấm nút <b>Chia sẻ</b> <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;color:#007aff"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg> của Safari → <b>Thêm vào Màn hình chính</b> → <b>Thêm</b>.</li>
  <li>Mở app vừa thêm trên màn hình chính → bấm <b>Dán mã kết nối</b>.</li></ol>
  <button class="btn full" onclick="App.copyText('${code}', this)">Chép mã kết nối</button>
  <button class="link" onclick="App.useHere()">Dùng luôn trên Safari (không cài)</button>`);
}
function useHere() { showLogin(); $('#l_code').value = PEND_CODE; codeInput(); }
function showLogin(err) {
  lockScreen(`<h1>Kết nối phòng tập</h1><p>Dán <b>mã kết nối</b> của phòng tập (lấy trong Google Sheet: menu 🧘 App Yoga, hoặc từ máy đang dùng: Thêm → Đồng bộ). Dữ liệu sẽ tự tải về máy.</p>
  <label class="f"><span>Mã kết nối</span><textarea id="l_code" rows="3" placeholder="YOGA1.…" autocapitalize="off" autocorrect="off" spellcheck="false" oninput="App.codeInput()"></textarea></label>
  <button class="btn line full" onclick="App.pasteCode()">Dán mã kết nối</button>
  <details style="margin-top:10px;text-align:left"><summary style="color:var(--mute);font-size:14px">Nhập địa chỉ và mật khẩu thủ công</summary>
  <label class="f"><span>Địa chỉ đồng bộ</span><input id="l_url" value="${esc(CFG.scriptUrl)}" placeholder="https://script.google.com/macros/s/…/exec" autocapitalize="off" autocorrect="off"></label>
  <label class="f"><span>Mật khẩu đồng bộ</span><input id="l_key" type="password" autocapitalize="off" autocorrect="off"></label></details>
  <div class="err" id="l_err">${esc(err || '')}</div>
  <button class="btn full" id="l_btn" onclick="App.doLogin()">Đăng nhập</button>
  <button class="link" onclick="App.localMode()">Dùng không đồng bộ (chỉ lưu trên máy này)</button>`);
}
async function doLogin() {
  const url = fv('l_url'), key = fv('l_key');
  if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(url)) return $('#l_err').textContent = 'Địa chỉ đồng bộ chưa đúng (phải bắt đầu bằng https://script.google.com/ và kết thúc bằng /exec)';
  if (!key) return $('#l_err').textContent = 'Nhập mật khẩu đồng bộ';
  if (!navigator.onLine) return $('#l_err').textContent = 'Cần có mạng để đăng nhập lần đầu';
  $('#l_btn').textContent = 'Đang kiểm tra…'; $('#l_btn').disabled = true;
  const old = { u: CFG.scriptUrl, k: CFG.key };
  CFG.scriptUrl = url; CFG.key = key;
  try { await api('ping', {}); }
  catch (e) { CFG.scriptUrl = old.u; CFG.key = old.k; $('#l_btn').textContent = 'Đăng nhập'; $('#l_btn').disabled = false; return $('#l_err').textContent = e.message; }
  await IDB.put('meta', CFG);
  META.setupDone = 1; META.lastSync = 0; await IDB.put('meta', META);
  TABLES.forEach(t => S[t].forEach(r => r._dirty = 1));
  syncNow().then(() => render());
  showPinSetup();
}
async function localMode() {
  if (!confirm('Không đồng bộ thì dữ liệu chỉ nằm trên máy này: xoá app hoặc mất máy là mất dữ liệu (trừ khi bạn tự sao lưu ra file). Tiếp tục?')) return;
  META.setupDone = 1; await IDB.put('meta', META); showPinSetup();
}
function showPinSetup(change) {
  lockScreen(`<h1>${change ? 'Đổi mã PIN' : 'Tạo mã PIN'}</h1><p>Mã PIN 4–6 chữ số, dùng để mở app trên máy này. Mỗi máy có thể đặt mã riêng.</p>
  <label class="f"><span>Mã PIN mới</span><input id="p1" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"></label>
  <label class="f"><span>Nhập lại mã PIN</span><input id="p2" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"></label>
  <div class="err" id="p_err"></div>
  <button class="btn full" onclick="App.savePin()">Lưu mã PIN</button>
  ${change ? '<button class="link" onclick="App.hideLock()">Huỷ</button>' : ''}`);
}
async function savePin() {
  const a = fv('p1'), b = fv('p2');
  if (!/^\d{4,6}$/.test(a)) return $('#p_err').textContent = 'Mã PIN phải gồm 4 đến 6 chữ số';
  if (a !== b) return $('#p_err').textContent = 'Hai lần nhập không khớp';
  META.pinSalt = uid(); META.pinHash = await hashPin(a, META.pinSalt); META.pinLen = a.length;
  if (META.lockMin === undefined) META.lockMin = 5;
  await IDB.put('meta', META);
  hideLock(); render(); toast('Đã lưu mã PIN');
}
function lockApp() {
  if (!META.pinHash) return;
  closeSheet();
  lockScreen(`<h1>${esc(CFG.studio || 'Phòng tập Yoga')}</h1><p>Nhập mã PIN để mở app</p>
  <input id="u_pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="${META.pinLen || 6}" autocomplete="off" oninput="App.tryPin(this)">
  <div class="err" id="u_err"></div>
  ${META.faceCred ? `<button class="btn full" style="margin-top:14px" onclick="App.faceUnlock()">${FACE_ICON} Mở bằng Face ID</button>` : ''}
  <button class="link" onclick="App.forgotPin()">Quên mã PIN?</button>`);
  if (META.faceCred) setTimeout(() => faceUnlock(true), 350); // tự hiện bảng Face ID khi mở app
}
/* ----- Face ID / Touch ID: mã khoá (passkey) của iPhone, chỉ dùng để mở khoá app trên máy này ----- */
const FACE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" style="vertical-align:-4px;margin-right:6px"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1M15 9v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0"/></svg>';
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
async function faceAvailable() {
  try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; }
}
// cờ UV (bit 2 của byte thứ 33 trong authenticatorData) = iPhone đã xác minh khuôn mặt / vân tay / mật mã máy
const uvOk = ad => !!(new Uint8Array(ad)[32] & 4);
async function faceEnable() {
  if (!await faceAvailable()) return toast('Máy này chưa hỗ trợ Face ID cho app (cần iPhone bật Face ID/Touch ID và mở app từ màn hình chính)');
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'App Yoga', id: location.hostname },
      user: { id: rnd(16), name: CFG.studio || 'Phòng tập Yoga', displayName: CFG.studio || 'Phòng tập Yoga' },
      challenge: rnd(32), timeout: 60000,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none' } });
    if (!cred) throw new Error('Không tạo được');
    META.faceCred = b64u(cred.rawId); await IDB.put('meta', META);
    toast('Đã bật Face ID'); securityForm();
  } catch (e) { toast(e.name === 'NotAllowedError' ? 'Đã huỷ bật Face ID' : 'Không bật được Face ID: ' + e.message); }
}
async function faceDisable() { delete META.faceCred; await IDB.put('meta', META); toast('Đã tắt Face ID – mở app bằng mã PIN'); securityForm(); }
let faceBusy = false;
async function faceUnlock(auto) {
  if (!META.faceCred || faceBusy || !$('#lock').classList.contains('show')) return;
  faceBusy = true;
  try {
    const a = await navigator.credentials.get({ publicKey: {
      challenge: rnd(32), timeout: 60000, rpId: location.hostname, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: unb64u(META.faceCred), transports: ['internal', 'hybrid'] }] } });
    if (a && b64u(a.rawId) === META.faceCred && uvOk(a.response.authenticatorData)) { pinFails = 0; hideLock(); IX = null; render(); syncNow(); return; }
    $('#u_err').textContent = 'Face ID chưa xác minh được – nhập mã PIN';
  } catch (e) { const el = $('#u_err'); if (el && !(auto && e.name === 'NotAllowedError')) el.textContent = e.name === 'NotAllowedError' ? 'Đã huỷ Face ID – nhập mã PIN hoặc thử lại' : 'Face ID lỗi: ' + e.message + ' – nhập mã PIN'; }
  finally { faceBusy = false; }
}
async function tryPin(el) {
  const v = el.value.replace(/\D/g, ''); el.value = v;
  if (v.length < (META.pinLen || 4)) return;
  if (Date.now() < pinWaitUntil) { el.value = ''; return $('#u_err').textContent = 'Nhập sai nhiều lần, thử lại sau ' + Math.ceil((pinWaitUntil - Date.now()) / 1000) + ' giây'; }
  if (await hashPin(v, META.pinSalt) === META.pinHash) { pinFails = 0; hideLock(); IX = null; render(); syncNow(); return; }
  pinFails++; el.value = '';
  if (pinFails >= 5) { pinWaitUntil = Date.now() + 30000 * (pinFails - 4); $('#u_err').textContent = 'Sai mã PIN ' + pinFails + ' lần. Chờ ' + 30 * (pinFails - 4) + ' giây.'; }
  else $('#u_err').textContent = 'Mã PIN không đúng (' + pinFails + '/5)';
}
function forgotPin() {
  if (!CFG.scriptUrl) {
    lockScreen(`<h1>Quên mã PIN</h1><p>App đang không đồng bộ Google nên không có cách xác minh khác. Chỉ có thể đăng xuất và <b>xoá toàn bộ dữ liệu trên máy này</b>.</p>
    <button class="btn full red" onclick="App.signOut(true)">Đăng xuất và xoá dữ liệu</button><button class="link" onclick="App.lockApp()">Quay lại</button>`);
    return;
  }
  lockScreen(`<h1>Quên mã PIN</h1><p>Dán <b>mã kết nối</b> của phòng tập (hoặc mật khẩu đồng bộ) để đặt lại mã PIN (cần có mạng).</p>
  <label class="f"><span>Mã kết nối hoặc mật khẩu</span><input id="f_key" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="YOGA1.…"></label>
  <div class="err" id="f_err"></div>
  <button class="btn full" onclick="App.verifyForgot()">Xác minh</button><button class="link" onclick="App.lockApp()">Quay lại</button>`);
}
async function verifyForgot() {
  const t = fv('f_key').trim(), o = parseCode(t), k = o ? o.k : t;
  if (!navigator.onLine) return $('#f_err').textContent = 'Cần có mạng để xác minh';
  if (k !== CFG.key) return $('#f_err').textContent = 'Mã kết nối / mật khẩu không đúng của phòng này';
  try { await api('ping', {}); } catch (e) { return $('#f_err').textContent = e.message; }
  showPinSetup();
}
async function signOut(force) {
  if (!force) {
    if (CFG.scriptUrl) {
      toast('Đang lưu dữ liệu lên Google…');
      await syncNow();
      const ph = (await IDB.all('photos')).filter(p => p._dirty).length;
      const pend = pendingCount() + ph;
      if (pend && !confirm('Còn ' + pend + ' thay đổi chưa lưu được lên Google (có thể do mất mạng). Đăng xuất bây giờ sẽ MẤT các thay đổi này. Vẫn đăng xuất?')) return;
      if (!pend && !confirm('Đăng xuất khỏi máy này? Dữ liệu đã lưu trên Google; đăng nhập lại là tải về đầy đủ.')) return;
    } else if (!confirm('App đang KHÔNG đồng bộ Google. Đăng xuất sẽ XOÁ VĨNH VIỄN toàn bộ dữ liệu trên máy này. Nên bấm "Sao lưu ra file" trước. Vẫn đăng xuất?')) return;
  }
  try { IDB.db.close(); } catch (e) { }
  await new Promise(r => { const q = indexedDB.deleteDatabase('yoga-app'); q.onsuccess = q.onerror = q.onblocked = () => r(); });
  location.reload();
}
function securityForm() {
  openSheet(`<h2>Bảo mật<button onclick="App.closeSheet()">Đóng</button></h2>
  <label class="f"><span>Tự khoá app</span><select id="z_lock" onchange="App.setLockMin(this.value)">${LOCK_OPTS.map(([v, l]) => `<option value="${v}" ${num(META.lockMin) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <div class="btns"><button class="btn line" onclick="App.closeSheet();App.showPinSetup(1)">${META.pinHash ? 'Đổi mã PIN' : 'Tạo mã PIN'}</button></div>
  <div class="note">Mã PIN chỉ áp dụng cho máy này. Quên mã PIN thì đặt lại bằng mã kết nối của phòng.</div>
  <h3 style="margin:18px 0 6px">Face ID / Touch ID</h3>
  ${META.faceCred ? `<div class="note">Đang bật: màn hình khoá có nút <b>Mở bằng Face ID</b>. Mã PIN vẫn dùng được khi cần.</div>
  <div class="btns"><button class="btn line" onclick="App.faceDisable()">Tắt Face ID</button></div>`
  : `<div class="note">Mở app bằng khuôn mặt thay vì gõ PIN. iPhone sẽ hỏi lưu “mã khoá” cho app – bấm Tiếp tục và nhìn vào máy.</div>
  <div class="btns"><button class="btn" ${META.pinHash ? '' : 'disabled'} onclick="App.faceEnable()">${FACE_ICON}Bật Face ID</button></div>${META.pinHash ? '' : '<div class="note">Cần tạo mã PIN trước.</div>'}`}`);
}
async function setLockMin(v) { META.lockMin = +v; await IDB.put('meta', META); toast('Đã lưu'); }

/* ---------- khởi động ---------- */
async function seed() {
  // id cố định + thời điểm rất cũ: khi cài lại / máy mới, dữ liệu trên Google luôn được ưu tiên, không bị nhân đôi
  const put = async (t, r) => { const rec = { ...r, updatedAt: 1, deleted: 0, _dirty: 1, _fu: {} }; S[t].push(rec); await IDB.put(t, rec); };
  await put('classes', { id: 'cls-sang', name: 'Ca sáng', start: '05:00', end: '06:00', weekdays: [1, 2, 3, 4, 5], teacher: '', capacity: '', active: 1, kind: 'community', cycle: 'month', months: 1 });
  await put('classes', { id: 'cls-chieu', name: 'Ca chiều', start: '17:30', end: '18:30', weekdays: [1, 2, 3, 4, 5], teacher: '', capacity: '', active: 1, kind: 'community', cycle: 'month', months: 1 });
  IX = null;
}
async function init() {
  await IDB.open();
  for (const t of TABLES) S[t] = await IDB.all(t);
  CFG = { ...DEF_CFG, ...((await IDB.get('meta', 'cfg')) || {}) };
  META = { ...META, ...((await IDB.get('meta', 'meta')) || {}) };
  const fresh = !(await IDB.get('meta', 'cfg'));
  if (fresh) { await IDB.put('meta', CFG); if (!S.plans.length) await seed(); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  $('#mask').onclick = closeSheet;
  window.addEventListener('online', () => syncNow());
  window.addEventListener('offline', () => setSync('off'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); if (META.pinHash && num(META.lockMin) === 0) lockApp(); return; }
    if (META.pinHash && !isLocked() && Date.now() - hiddenAt > num(META.lockMin) * 60000) lockApp();
    if (!isLocked()) { IX = null; render(); syncNow(); }
  });
  setInterval(() => syncNow(), 5 * 60 * 1000);
  applyBrand();
  if (META.setupDone === undefined) META.setupDone = (!fresh && (CFG.scriptUrl || S.members.length)) ? 1 : 0;
  render();
  PEND_CODE = new URLSearchParams(location.search).get('c') || '';
  if (PEND_CODE) history.replaceState(null, '', location.pathname); // không để mã nằm trên thanh địa chỉ
  if (!META.setupDone) {
    if (PEND_CODE && parseCode(PEND_CODE)) { if (isIOS && !isStandalone()) showInstallHelp(PEND_CODE); else useHere(); }
    else showLogin();
  }
  else if (!META.pinHash) showPinSetup();
  else lockApp();
  syncNow();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(r => { r.update(); setInterval(() => r.update(), 30 * 60 * 1000); }).catch(() => { });
    // có bản mới: tải lại 1 lần (trừ khi đang mở form để không mất dữ liệu đang nhập)
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !window._reloaded && !$('#sheet').classList.contains('open')) { window._reloaded = 1; location.reload(); } });
  }
}

window.App = {
  previewColor, pickLogo, clearLogo, logoPreview, fontPreview, faceEnable, faceDisable, faceUnlock, codeInput, pasteCode, copyText, useHere, connCode: () => makeCode(CFG.scriptUrl, CFG.key), quitForm, cancelQuit, returnForm,
  cardClass, segPick, classCycle,
  offForm, offCalc, freezeForm, freezeCalc, endFreeze, planUnit,
  doLogin, localMode, showPinSetup, savePin, lockApp, tryPin, forgotPin, verifyForgot, signOut, securityForm, setLockMin, hideLock,
  go, push, back, render, closeSheet, submitSheet, fmtMoney, syncNow, delRec,
  classForm, attend, toggleAtt, addToAttend, filterPick, memberForm, formAvatar, changeAvatar, quickAttend, delAtt,
  cardForm, cardPlanChange, pickProof, receiptForm, expenseForm, planForm, saveSettings, saveSync,
  exportExcel, reminder, makeReminder, shareRem, copyRem, backup, restore,
  syncInfo: () => push('sync'),
  _dbg: { S, save, byId, toggleAtt, meta: () => META, nextReceipt },
  _t: { cardInfo, memberState, remindList, isOff, suggestPrice, effCard, pending: () => pendingCount() },
  // chỉ vẽ lại danh sách + bộ lọc, giữ nguyên ô tìm kiếm để bàn phím iPhone không bị đổi về chữ sau mỗi phím
  memSearch: q => { UI.memQ = q; const t = document.createElement('div'); t.innerHTML = VIEWS.members();
    ['#memlist', '.chips'].forEach(sel => { const n = t.querySelector(sel), o = document.querySelector('main ' + sel); if (n && o) o.innerHTML = n.innerHTML; }); hydrate(); },
  memFilter: f => { UI.memFilter = f; render(); },
  moneyTab: t => { UI.moneyTab = t; render(); },
  shiftMonth: n => { UI.month = addMonths(UI.month + '-01', n).slice(0, 7); render(); },
  setMonth: v => { if (v) { UI.month = v; render(); } },
  shiftDate: n => { UI.attDate = addDays(UI.attDate, n); render(); },
  setAttDate: v => { if (v) { UI.attDate = v; render(); } },
  setRp: (k, v) => { UI.rp = k; const d = today(); UI.rpVal = v || (k === 'month' ? monthKey(d) : k === 'quarter' ? d.slice(0, 4) + '-Q' + Math.ceil(+d.slice(5, 7) / 3) : d.slice(0, 4)); render(); },
  setGroup: v => { UI.s1aGroup = v; },
};
init().catch(e => { document.body.innerHTML = '<div style="padding:30px">Không khởi động được: ' + esc(e.message) + '</div>'; });
