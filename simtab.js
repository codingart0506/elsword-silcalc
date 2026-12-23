// 아이템 시뮬레이터 탭: 실투력 시트 '<Items Simulator>'를 그대로 옮김
// 계산식은 시트와 같고(model_sim.js), 시트 칸에 넣을 값만 화면에서 고름. 계산기 탭의 지금 세팅이 '교체 전'
// 화면은 장비판: 칸을 누르면 고르는 창이 열림(휴대폰은 아래에서 올라오고, PC는 오른쪽에 나옴)
// 시트의 '교체하기' 칸은 화면에 따로 없음: 그 묶음에서 바꾼 것이 있으면 켜고, 없으면 끔
(function (root) {
  'use strict';
  const APP = root.SilApp;
  const CART = APP && APP.cart || null; // 카트리지 이름·단계 보기 글자(계산기 탭과 같은 표기)
  const MANUAL_V = '\u0000manual'; // 목록의 '직접 입력…' 항목 값
  if (!APP || !APP.sim || typeof document === 'undefined') return;
  const { el, fmtInt } = APP;
  const S = APP.sim, IS = '<Items Simulator>';
  const $ = (s) => document.querySelector(s);
  const LS = 'silcalc.sim.v1';
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // ---------- 시트 배치 ----------
  // 옵션 변화량 직접 입력: [칸, 이름 칸, 퍼센트인지]
  const FREE = [
    [['E11', 'E10', 0], ['F11', 'F10', 1], ['G11', 'G10', 0], ['H11', 'H10', 1], ['I11', 'I10', 1]],
    [['E13', 'E12', 1], ['F13', 'F12', 1], ['G13', 'G12', 1], ['H13', 'H12', 1], ['I13', 'I12', 1], ['J13', 'J12', 1]],
    [['E15', 'E14', 1], ['G15', 'G14', 1], ['I15', 'I14', 1]],
    [['E17', 'E16', 1], ['F17', 'F16', 1], ['G17', 'G16', 1], ['H17', 'H16', 1], ['I17', 'I16', 1]],
    [['E19', 'E18', 1], ['F19', 'F18', 1]],
  ];
  // 방어구 부위: 교체하기 칸, 종류·강화·재련(지금 → 바꿀 것), 옵션 줄 열(지금 범주·옵션·수치 / 바꿀 것), 테네 3번 줄(지금·바꿀 것)
  const ARMOR = [
    { id: 'top', t: '상의', on: 'J70', cur: ['H72', 'H73', 'H74'], nu: ['L72', 'L73', 'L74'], oc: ['F', 'G', 'I'], on2: ['J', 'K', 'M'], tene: ['I86', 'M86'], teneLab: ['F86', 'J86'] },
    { id: 'bot', t: '하의', on: 'S70', cur: ['Q72', 'Q73', 'Q74'], nu: ['U72', 'U73', 'U74'], oc: ['O', 'P', 'R'], on2: ['S', 'T', 'V'], tene: ['R86', 'V86'], teneLab: ['O86', 'S86'] },
    { id: 'glv', t: '장갑', on: 'AB70', cur: ['Z72', 'Z73', 'Z74'], nu: ['AD72', 'AD73', 'AD74'], oc: ['X', 'Y', 'AA'], on2: ['AB', 'AC', 'AE'], tene: ['AA86', 'AE86'], teneLab: ['X86', 'AB86'] },
    { id: 'sho', t: '신발', on: 'AK70', cur: ['AI72', 'AI73', 'AI74'], nu: ['AM72', 'AM73', 'AM74'], oc: ['AG', 'AH', 'AJ'], on2: ['AK', 'AL', 'AN'], tene: ['AJ86', 'AN86'], teneLab: ['AG86', 'AK86'] },
  ];
  const seq = (a, n) => Array.from({ length: n }, (_, i) => a + i);
  const AV_ROWS = seq(26, 14);   // 아바타 액세서리 26~39
  const ACC_ROWS = seq(43, 12);  // 일반 액세서리 43~54
  const SET_ROWS = [26, 27, 28, 29, 30];
  const W_ROWS = seq(50, 10), A_ROWS = seq(76, 10), SW_ROWS = seq(93, 10); // 옵션 줄: 무기, 방어구, 이하용 하의
  // 일반 액세서리 중 계산기 탭(Main) 입력과 같아야 하는 칸: 지금 낀 것은 계산기 값을 그대로 씀(시트도 다르면 계산을 멈춤)
  const ACC_SYNC = { S45: 'G27', S47: 'G28', S53: 'G29', S51: 'G30' };
  const accNow = () => { const inp = APP.inputs(), o = {}; for (const [c, m] of Object.entries(ACC_SYNC)) { const v = inp[m]; o[c] = v && v !== '해당사항 없음' ? v : '미착용'; } return o; };
  // 지금 포스 스킬: 사이트는 계산기의 육참골단 등급을 늘 미사용으로 두니 육참골단은 못 고름(고르면 시트가 계산을 멈춤)
  const noYuk = (o) => !/육참골단/.test(String(o));
  // 도핑류: 시트 J24~J32, 계산기 칸(지금 값 보여 주기·채우기)
  const DOPE = [[24, 'J17'], [25, 'J18'], [26, 'J19'], [27, 'J20'], [28, 'J21'], [29, 'J22'], [30, 'J23'], [31, null], [32, null]];
  // 교체하기가 켜졌을 때 꼭 골라야 하는 칸(비우면 시트가 계산을 멈춤): [칸, 이름]
  const REQ = {
    title: [['G24', '바꿀 칭호'], ['G25', '바꿀 스위칭 칭호']],
    force: [['E29', '지금 포스 스킬'], ['G29', '바꿀 포스 스킬']],
    arti: [['G33', '바꿀 아티팩트 세트']],
    weapon: [['H47', '지금 해방 단계'], ['L46', '바꿀 무기 종류'], ['L47', '바꿀 해방 단계'], ['L48', '바꿀 강화']],
    aset: [['J67', '바꿀 방어구 세트']],
    swbot: [['U89', '바꿀 방어구 종류'], ['U90', '바꿀 강화'], ['U91', '바꿀 재련 단계']],
  };
  for (const a of ARMOR) REQ[a.id] = [[a.cur[2], '지금 재련 단계'], [a.nu[0], '바꿀 방어구 종류'], [a.nu[1], '바꿀 강화'], [a.nu[2], '바꿀 재련 단계']];
  // 묶음: 시트의 교체하기 칸(시트 W6이 세는 12개 + 이하용 하의). 직접 입력은 교체하기 칸이 없음(적으면 바로 반영)
  const SECS = [
    { id: 'free', t: '수치 직접 입력' },
    { id: 'title', t: '칭호', on: 'G22' },
    { id: 'dope', t: '도핑', on: 'L22' },
    { id: 'force', t: '포스 스킬', on: 'G27' },
    { id: 'arti', t: '아티팩트', on: 'G31' },
    { id: 'pet', t: '펫 격려', on: 'G35' },
    { id: 'weapon', t: '무기', on: 'J44' },
    { id: 'aset', t: '방어구 세트', on: 'J64' },
    ...ARMOR.map(a => ({ id: a.id, t: a.t, on: a.on, armor: a })),
    { id: 'swbot', t: 'HP 50% 이하용 하의', on: 'S87', sw: true },
    { id: 'acc', t: '악세·아바타', on: 'V23' },
  ];
  const secById = Object.fromEntries(SECS.map(s => [s.id, s]));

  // ---------- 저장 ----------
  let store = {};
  try { store = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { store = {}; }
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { /* 무시 */ } };
  // 처음 값: 체크는 끔(세트 효과 활성화·쿨감 계산 제외·계산하기는 켬), 숫자는 빈칸, 아바타·액세서리는 미착용, 나머지 목록은 빈칸
  function neutral() {
    const o = {};
    for (const [c, k] of Object.entries(S.inputs())) {
      if (c === 'M87') continue;
      if (k === 'bool') o[c] = /^A[CF]\d/.test(c) || c === 'N12' || c === 'X7';
      else if (k === 'num') o[c] = '';
      else o[c] = c === 'T7' ? '사용 안 함' : /^[SV](2[6-9]|3\d|4[3-9]|5[0-4])$/.test(c) ? '미착용' : '';
    }
    return o;
  }
  let st = null, stKey = null, nowSnap = {};
  let editing = null; // 고르는 창이 열려 있는 칸
  function load() {
    const k = APP.key();
    if (S.state() !== 'ready') return; // 칸 목록(계산식)을 받은 뒤에만
    if (st && stKey === k) return;
    stKey = k;
    st = Object.assign(neutral(), (store[k] && store[k].c) || {});
    nowSnap = Object.assign({}, (store[k] && store[k].n) || {});
    st.X7 = true; // 시트 '계산하기': 시뮬레이터는 늘 계산
    if (/육참골단/.test(String(st.E29 || ''))) st.E29 = '';
    editing = null;
    syncAcc();
  }
  const persist = () => { if (!st) return; store[stKey] = { c: Object.assign({}, st), n: Object.assign({}, nowSnap), t: Date.now() }; save(); };
  function put(c, v) { st[c] = v; persist(); }

  // ---------- 값 읽기 ----------
  let book = null;
  const get = (c) => S.get(IS, c);
  const str = (v) => v == null ? '' : String(v).trim();
  const same = (a, b) => str(a) === str(b);
  const txt = (c) => str(get(c));
  const num = (v) => typeof v === 'number' && isFinite(v) ? v : null;
  const dirOf = (d, eps) => d == null || !isFinite(d) || Math.abs(d) <= eps ? '' : d > 0 ? 'up' : 'down';
  const sgnPct = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(d)}%`;
  const pctStr = (v) => typeof v === 'number' && isFinite(v) ? String(+(v * 100).toFixed(4)) : '';

  // 계산기에서 오는 '지금' 값과 짝인 바꿀 칸. 손대지 않은 바꿀 칸(지금과 같던 칸)은 계산기 값이 바뀌면 따라감
  // (안 따라가면 계산기에서 강화를 올렸을 뿐인데 시뮬레이터에 '강화를 내린 것'처럼 가짜 변화가 생김)
  const PAIRS = [];
  const pairShow = (cur, nu) => PAIRS.push([cur, () => get(cur), nu]);
  const pairMain = (mc, nu, f) => PAIRS.push(['m' + mc, () => { const v = APP.inputs()[mc]; return f ? f(v) : v; }, nu]);
  pairShow('H46', 'L46'); pairShow('H48', 'L48'); pairShow('F67', 'J67');
  for (const a of ARMOR) { pairShow(a.cur[0], a.nu[0]); pairShow(a.cur[1], a.nu[1]); }
  pairShow('Q89', 'U89'); pairShow('Q90', 'U90'); pairShow('Q91', 'U91');
  for (const r of SW_ROWS) { pairShow('O' + r, 'S' + r); pairShow('P' + r, 'T' + r); pairShow('R' + r, 'V' + r); }
  pairShow('E24', 'G24'); pairShow('E25', 'G25'); pairShow('E33', 'G33'); pairShow('S55', 'V55'); pairShow('U55', 'X55');
  for (const [r, mc] of DOPE) if (mc) pairMain(mc, 'L' + r);
  pairMain('H15', 'I37'); pairMain('H16', 'I38'); pairMain('F17', 'G39'); pairMain('F18', 'G40'); pairMain('H17', 'I39', pctStr); pairMain('H18', 'I40', pctStr);
  function followNow() {
    let moved = false, dirty = false;
    for (const [k, cur, nu] of PAIRS) {
      const v = cur(), now = v == null ? '' : v, had = k in nowSnap, prev = nowSnap[k];
      if (had && !same(prev, now) && same(st[nu], prev)) { st[nu] = now; moved = true; }
      if (!had || !same(prev, now)) { nowSnap[k] = now; dirty = true; }
    }
    return { moved, dirty };
  }
  // 계산기의 일반 악세 4칸: 지금 칸을 계산기 값으로 맞추고, 손대지 않은 바꿀 칸도 같이 맞춤
  function syncAcc() {
    if (!st) return;
    for (const [c, v] of Object.entries(accNow())) {
      const old = st[c]; if (old === v) continue;
      const n = 'V' + c.slice(1);
      if (same(st[n], old)) st[n] = v;
      st[c] = v;
    }
  }
  // 시트 입력 칸만 넘김(지금 값을 보여 주는 수식 칸은 덮어쓰지 않음)
  function compute() {
    syncAcc();
    const run = () => { const I = S.inputs(), o = {}; for (const [c, v] of Object.entries(st)) if (c in I) o[c] = (typeof v === 'string' && /^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) ? Number(v) : v; book = S.book(o); };
    run();
    const f = followNow();
    if (f.moved) run();
    if (f.moved || f.dirty) persist();
  }

  // ---------- 작은 그림 ----------
  const ICON = {
    arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };
  const ico = (k) => { const s = el('span', { class: 'sc-ico', 'aria-hidden': 'true' }); s.innerHTML = ICON[k]; return s; };
  const arrow = () => { const a = ico('arrow'); a.classList.add('sc-arrow'); return a; };

  // ---------- 입력 칸 ----------
  // 칸에 값을 넣음. clear: 범주를 바꾸면 그 줄의 옵션·수치를 비움. follow: 지금 칸을 바꾸면 손대지 않은 바꿀 칸이 따라감
  function setCell(c, v, opt = {}) {
    const old = st[c];
    const can = !!opt.follow && (!opt.followIf || opt.followIf()); // 바꾸기 전 상태로 판단
    st[c] = v;
    if (opt.clear) for (const x of opt.clear) st[x] = '';
    if (can && (str(st[opt.follow]) === '' || same(st[opt.follow], old))) {
      st[opt.follow] = v;
      if (opt.followClear) for (const x of opt.followClear) st[x] = '';
    }
    persist(); changed();
  }
  // 목록 칸: 시트 드롭다운 그대로(다른 칸에 따라 바뀜). 빈칸 = 아직 안 고름
  function sel(c, opt = {}) {
    const s = el('select', { 'data-sim': c, 'data-fill': '', 'aria-label': opt.aria || '' });
    if (opt.ghost) s.classList.add('ghost');
    s.onchange = () => {
      const v = s.selectedOptions[0] && s.selectedOptions[0]._v;
      if (v === MANUAL_V && opt.onManual) { opt.onManual(); return; }
      setCell(c, v === undefined ? s.value : v, opt);
    };
    s._fill = () => {
      const cur = st[c];
      s.hidden = !!(opt.direct && opt.direct());
      const list = (S.options(c) || []).filter(opt.filter || (() => true));
      // 카트리지 이름·단계는 계산기 탭처럼 효과를 같이 보여 줌(값은 시트 이름 그대로)
      const cartNames = !!(opt.cart && opt.cart() && CART), lvType = opt.lvType ? opt.lvType() : null;
      const text = (o) => cartNames ? CART.label(o) : (lvType && CART) ? CART.level(lvType, o) : String(o);
      s.textContent = '';
      let hit = cur === '' || cur == null;
      if (!opt.noBlank || hit) { const blank = el('option', { value: '', text: opt.blank || '—' }); blank._v = ''; s.append(blank); }
      const groups = cartNames ? CART.groups.map(t => el('optgroup', { label: t })) : null;
      for (const o of list) {
        const n = el('option', { value: String(o), text: text(o) }); n._v = o;
        if (groups) { const gi = CART.group(o); if (gi < 0) s.append(n); else groups[gi].append(n); } else s.append(n);
        if (String(o) === String(cur)) hit = true;
      }
      if (groups) for (const gr of groups) if (gr.childElementCount) s.append(gr);
      if (!hit) { const n = el('option', { value: String(cur), text: `${text(cur)} (목록에 없음)` }); n._v = cur; s.append(n); }
      if (opt.manual && opt.manual()) { const n = el('option', { value: MANUAL_V, text: '직접 입력…' }); n._v = MANUAL_V; s.append(n); }
      s.value = cur == null ? '' : String(cur);
      if (opt.cmp) s.classList.toggle('on', !same(cur, opt.cmp()));
    };
    s._fill();
    return s;
  }
  function numIn(c, opt = {}) {
    const i = el('input', { type: 'text', inputmode: opt.neg && IOS ? 'text' : 'decimal', class: 'num sim-num', 'data-sim': c, 'data-fill': '', 'aria-label': opt.aria || '', placeholder: opt.ph || '0' });
    i.value = st[c] == null ? '' : String(st[c]);
    i.oninput = () => {
      const t = i.value.trim().replace(/^\+/, '').replace(/^[−–]/, '-');
      if (t === '' || /^-?(\d+(\.\d*)?|\.\d+)$/.test(t)) { i.classList.remove('bad'); setCell(c, t === '' ? '' : opt.map ? opt.map(t) : t, opt); } else i.classList.add('bad');
    };
    if (opt.onBlur) i.addEventListener('blur', () => opt.onBlur(i));
    i._fill = () => {
      if (opt.direct) i.hidden = !opt.direct();
      if (document.activeElement !== i) i.value = st[c] == null ? '' : String(st[c]);
      if (opt.cmp) i.classList.toggle('on', str(st[c]) !== '' && !same(st[c], opt.cmp()));
    };
    i._fill();
    return i;
  }
  // 옵션 줄 수치 칸: 시트가 '직접 적는 수치'로 받는 범주(옵션변환·칩·회로·소켓·추가 효과 등)는 숫자 칸, 카트리지 단계처럼 목록이 있으면 고르는 칸
  // 목록이 있는 칸(강수 수치·카트리지 단계 등)도 '직접 입력…'을 고르면 숫자 칸으로 바꿔 적을 수 있음. 비우고 나가면 다시 목록
  const MANUAL = new Set();
  function valIn(c, opt = {}) {
    const kind = () => S.entry(c);
    const list = () => S.options(c) || [];
    const typedOff = () => { const v = st[c]; return v !== '' && v != null && /^-?\d/.test(String(v)) && !list().some(o => String(o) === String(v)); };
    const direct = () => { const k = kind(); return k === 'entry-direct' || (typeof k === 'string' && /^entry-/.test(k) && k !== 'entry-none' && (MANUAL.has(c) || typedOff())); };
    // 카트리지 단계는 3처럼 적으면 시트 목록 이름(3레벨)으로 맞춤
    const map = (t) => { const hit = list().find(o => new RegExp('^' + t.replace('.', '\\.') + '\\s*레벨$').test(String(o))); return hit != null ? hit : t; };
    let i = null;
    const s = sel(c, Object.assign({}, opt, {
      direct,
      manual: () => { const k = kind(); return typeof k === 'string' && /^entry-/.test(k) && k !== 'entry-none' && k !== 'entry-direct' && list().length > 0; },
      onManual: () => { MANUAL.add(c); put(c, ''); refill(); if (i) i.focus(); },
    }));
    i = numIn(c, Object.assign({}, opt, { ph: '수치', direct, map, onBlur: (inp) => { if (inp.value.trim() === '' && kind() !== 'entry-direct' && MANUAL.has(c)) { MANUAL.delete(c); refill(); } } }));
    return el('span', { class: 'sim-val' }, s, i);
  }
  // 켜고 끄는 칸
  function chk(c, label, aria) {
    const i = el('input', { type: 'checkbox', 'data-sim': c, 'data-fill': '', 'aria-label': aria || label || '' });
    i.checked = st[c] === true;
    i.onchange = () => { put(c, i.checked); changed(); };
    i._fill = () => { i.checked = st[c] === true; };
    return el('label', { class: 'sc-sw' }, i, el('span', { class: 'sc-swt', 'aria-hidden': 'true' }), label ? el('span', { class: 'sc-swl', text: label }) : null);
  }
  const show = (c, fb) => { const n = el('span', { class: 'sim-cur', 'data-fill': '' }); n._fill = () => { n.textContent = txt(c) || fb || '—'; }; n._fill(); return n; };
  const lab = (c, fb) => { const n = el('span', { class: 'sim-lab', 'data-fill': '' }); n._fill = () => { n.textContent = txt(c) || fb || ''; }; n._fill(); return n; };
  const dyn = (f) => { const n = el('span', { class: 'sim-cur', 'data-fill': '' }); n._fill = () => { n.textContent = f() || '—'; }; n._fill(); return n; };
  // 한 줄: 이름 | 지금 → 바꿀 것
  const prow = (label, cur, nu) => el('div', { class: 'sc-prow' }, el('span', { class: 'sc-pl', text: label }), el('span', { class: 'sc-pc' }, cur), arrow(), el('span', { class: 'sc-pn' }, nu));
  // 이름이 긴 줄: 이름을 위에, 아래에 지금 → 바꿀 것
  const srow = (label, cur, nu) => el('div', { class: 'sc-srow' }, typeof label === 'string' ? el('span', { class: 'sc-sl', text: label }) : el('span', { class: 'sc-sl' }, label), el('div', { class: 'sc-sv' }, el('span', { class: 'sc-pc' }, cur), arrow(), el('span', { class: 'sc-pn' }, nu)));
  // 여러 줄 목록의 머리줄: 왼쪽이 지금, 오른쪽이 바꿀 것
  const colHead = (a, b) => el('div', { class: 'sc-colh', 'aria-hidden': 'true' }, el('span', { text: a }), el('span', {}), el('span', { text: b }));
  // 바꿀 칸이 넓어야 하는 줄: 이름과 지금 값을 위에, 바꿀 칸은 아래 한 줄을 다 씀
  const wrow = (label, cur, nu) => el('div', { class: 'sc-srow' }, el('span', { class: 'sc-sl', text: label }), el('span', { class: 'sc-wcur' }, el('small', { text: '지금 ' }), cur), nu);
  // 강화: − 숫자 + (숫자를 누르면 목록에서 바로 고를 수도 있음)
  function stepper(c, opt = {}) {
    const s = sel(c, opt);
    const w = el('span', { class: 'sc-step' });
    const step = (d) => {
      const list = (S.options(c) || []).filter(o => o !== '' && isFinite(Number(o))).sort((a, b) => Number(a) - Number(b));
      if (!list.length) return;
      let i = st[c] === '' || st[c] == null ? -1 : list.findIndex(o => Number(o) === Number(st[c]));
      if (i < 0) i = d > 0 ? -1 : list.length;
      const j = Math.min(list.length - 1, Math.max(0, i + d));
      if (j === i) return;
      setCell(c, list[j], opt); s._fill();
    };
    const btn = (d) => { const b = el('button', { type: 'button', class: 'sc-stepb', 'aria-label': `${opt.aria || ''} 한 단계 ${d > 0 ? '올리기' : '내리기'}`, text: d > 0 ? '+' : '−' }); b.onclick = () => step(d); return b; };
    const f0 = s._fill;
    s._fill = () => { f0(); w.classList.toggle('on', s.classList.contains('on')); };
    w.append(btn(-1), s, btn(1));
    s._fill();
    return w;
  }
  // 하나만 고르는 목록(바꿀 것): 시트 드롭다운 항목을 그대로 줄로 펼침
  function radios(c, opt = {}) {
    const box = el('div', { class: 'sc-radios', role: 'radiogroup', 'aria-label': opt.aria || '', 'data-fill': '' });
    box._fill = () => {
      const cur = st[c];
      const list = (S.options(c) || []).filter(opt.filter || (() => true));
      const items = list.slice();
      if (str(cur) !== '' && !list.some(o => same(o, cur))) items.push(cur);
      const sig = items.map(String).join('\u0001');
      if (box._sig !== sig) {
        box._sig = sig; box.textContent = '';
        for (const o of items) {
          const b = el('button', { type: 'button', role: 'radio', class: 'sc-radio' }, el('span', { text: String(o) + (list.some(x => same(x, o)) ? '' : ' (목록에 없음)') }), ico('check'));
          b._v = o;
          b.onclick = () => { setCell(c, o, opt); box._fill(); };
          box.append(b);
        }
      }
      const base = opt.cmp ? opt.cmp() : null;
      for (const b of box.children) {
        const on = same(b._v, cur);
        b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.classList.toggle('now', opt.cmp ? same(b._v, base) : false);
      }
    };
    box._fill();
    return box;
  }

  // ---------- 옵션 줄(범주·옵션·수치) ----------
  // 시트: 스탯 변화 = (바꿀 것 줄들의 합) − (지금 줄들의 합). 지금만 적으면 그 옵션을 뺀 것, 바꿀 것만 적으면 새로 붙인 것
  // 지금 줄을 적으면 바꿀 것도 같은 값으로 따라가므로(변화 없음), 달라지는 칸만 고치면 됨
  const trip = (cols, r) => cols.map(c => str(st[c + r])).join('\u0001');
  const tripShow = (cols, r) => cols.map(c => txt(c + r)).join('\u0001');
  const optDiffN = (o) => o.rows.filter(r => (o.showOnly ? tripShow(o.cols, r) : trip(o.cols, r)) !== trip(o.nuCols, r)).length;
  function optPair(o, r, i) {
    const cell = (cs, k, isCur) => {
      const c = cs[k] + r, catC = cs[0] + r, optC = cs[1] + r;
      const isCart = () => /카트리지/.test(String(st[catC] || ''));
      const aria = `${isCur ? '지금' : '바꿀 것'} ${i + 1}번 줄 ${['범주', '옵션', '수치'][k]}`;
      // 바꿀 것 줄이 아직 지금 줄과 똑같을 때만(손대지 않았을 때만) 따라감. 따로 고친 바꿀 것은 지금 줄을 고쳐도 그대로 둠
      const mirror = () => [0, 1, 2].every(j => same(st[o.cols[j] + r], st[o.nuCols[j] + r]));
      const base = { aria, blank: ['범주', '옵션', '수치'][k] };
      if (isCur) Object.assign(base, { follow: o.nuCols[k] + r, followIf: mirror });
      else base.cmp = () => (o.showOnly ? txt(o.cols[k] + r) : st[o.cols[k] + r]);
      if (k === 0) return sel(c, Object.assign(base, { clear: [cs[1] + r, cs[2] + r], followClear: isCur ? [o.nuCols[1] + r, o.nuCols[2] + r] : null }));
      if (k === 1) return sel(c, Object.assign(base, { cart: isCart }));
      return valIn(c, Object.assign(base, { lvType: () => (isCart() ? st[optC] : null) }));
    };
    const line = (isCur, cs) => el('div', { class: 'sc-oline' + (isCur ? '' : ' nu') }, el('span', { class: 'sc-otag', text: isCur ? '지금' : '바꿀 것' }),
      ...(isCur && o.showOnly ? cs.map(c => show(c + r)) : cs.map((c, k) => cell(cs, k, isCur))));
    return el('div', { class: 'sc-opair' }, line(true, o.cols), line(false, o.nuCols));
  }
  function optBlock(o, shown) {
    const box = el('div', { class: 'sc-opts' });
    box.append(el('h4', { class: 'sc-h4', text: '옵션도 바꾸기' }),
      el('p', { class: 'sc-sub', text: o.showOnly ? '지금 줄은 계산기 탭(하의 스위칭)에 넣은 옵션이에요. 달라지는 칸만 바꿀 것에서 고쳐요' : '달라지는 옵션만 적어요. 지금 줄을 적으면 바꿀 것도 같은 값으로 채워지니, 달라지는 칸만 고쳐요' }));
    const filled = (r) => [...(o.showOnly ? [] : o.cols), ...o.nuCols].some(c => str(st[c + r]) !== '') || (o.showOnly && o.cols.some(c => txt(c + r)));
    let n = 0; o.rows.forEach((r, i) => { if (filled(r)) n = i + 1; });
    const showN = Math.min(o.rows.length, Math.max(1, n, shown || 0));
    o.rows.slice(0, showN).forEach((r, i) => box.append(optPair(o, r, i)));
    if (showN < o.rows.length) {
      const more = el('button', { type: 'button', class: 'sc-add' }, ico('plus'), '옵션 줄 추가');
      more.onclick = () => { const nb = optBlock(o, showN + 1); box.replaceWith(nb); markNeed(); const f = nb.querySelectorAll('.sc-opair'); const last = f[f.length - 1]; const s0 = last && last.querySelector('select'); if (s0) s0.focus(); };
      box.append(more);
    }
    box.append(el('p', { class: 'sc-sub', text: '지금만 적고 바꿀 것을 비우면 그 옵션을 뺀 것으로, 바꿀 것만 적으면 새로 붙인 것으로 계산해요. 카트리지는 안 적으면 계산기 탭 것을 쓰고, 빼려면 바꿀 것에 미장착을 골라요' }));
    return box;
  }
  const clearOpts = (o) => { for (const r of o.rows) for (const c of [...(o.showOnly ? [] : o.cols), ...o.nuCols]) st[c + r] = ''; };
  const mirrorOpts = (o) => { for (const r of o.rows) o.nuCols.forEach((c, k) => { const v = o.showOnly ? get(o.cols[k] + r) : st[o.cols[k] + r]; st[c + r] = v == null ? '' : v; }); };

  // ---------- 칸(타일) ----------
  // cur: 지금 요약(없으면 none 글자), diff: 지금과 바꿀 것이 다른지, nu: 바꿀 것 요약, reset(hard): 바꿀 것을 지금으로 되돌림, body: 고르는 창 내용
  const isOn = (secId) => { const s = secById[secId]; return !s || !s.on ? true : st[s.on] === true; };
  const reqMiss = (secId) => (REQ[secId] || []).filter(([c]) => st[c] === '' || st[c] == null);
  const hint = (t) => el('p', { class: 'sc-sub', text: t });
  const lvTxt = (v) => { const s0 = str(v); return s0 === '' ? '—' : /^\d+(\.\d+)?$/.test(s0) ? s0 + '단계' : s0; };

  // 무기·방어구: 종류, 강화, 해방(재련) 단계, 옵션 줄
  function gearTile(o) {
    const curKind = () => txt(o.kind[0]), curEnh = () => txt(o.enh[0]);
    const curLvl = () => str(o.lvlIn ? st[o.lvl[0]] : get(o.lvl[0]));
    const d = () => ({
      kind: !same(st[o.kind[1]], curKind()), enh: !same(st[o.enh[1]], curEnh()), lvl: !same(st[o.lvl[1]], curLvl()), opt: optDiffN(o),
      tene: !!o.tene && str(st[o.tene[1]]) !== '' && !same(st[o.tene[1]], st[o.tene[0]]), // 바꿀 것을 비우면 지금 효과 그대로(시트 설명)
    });
    const lvRow = () => prow(o.lvl[2], o.lvlIn ? sel(o.lvl[0], { aria: `지금 ${o.lvl[2]} 단계`, follow: o.lvl[1], ghost: true, blank: '고르기' }) : show(o.lvl[0]), sel(o.lvl[1], { aria: `바꿀 ${o.lvl[2]} 단계`, cmp: curLvl, blank: '고르기' }));
    const enhRow = () => prow('강화', show(o.enh[0]), stepper(o.enh[1], { aria: '바꿀 강화', cmp: curEnh, blank: '고르기' }));
    return {
      id: o.id, g: 'gear', sec: o.sec, sw: !!o.sw, label: () => o.t, none: o.sw ? '없음' : '고르기',
      cur: () => (curKind() ? `${curKind()}${curEnh() !== '' ? ` ${curEnh()}강` : ''}` : ''),
      sub: () => (o.sw ? '하의 스위칭을 켠 세팅에서만 써요' : `지금 ${curKind() || '—'}${curEnh() !== '' ? ` ${curEnh()}강` : ''}`),
      diff: () => { const x = d(); return x.kind || x.enh || x.lvl || x.opt > 0 || x.tene; },
      nu: () => {
        const x = d(), p = [];
        if (x.kind || x.enh) p.push(`${str(st[o.kind[1]]) || '—'} ${str(st[o.enh[1]]) === '' ? '—' : str(st[o.enh[1]])}강`);
        if (x.lvl) p.push(`${o.lvl[2]} ${lvTxt(st[o.lvl[1]])}`);
        if (x.opt) p.push(`옵션 ${x.opt}줄`);
        if (x.tene) p.push('테네 3번 줄');
        return p.join(' · ');
      },
      reset: (hard) => {
        const v = (c) => { const x = get(c); return x == null ? '' : x; };
        st[o.kind[1]] = v(o.kind[0]); st[o.enh[1]] = v(o.enh[0]); st[o.lvl[1]] = o.lvlIn ? st[o.lvl[0]] : v(o.lvl[0]);
        if (hard && !o.showOnly) clearOpts(o); else mirrorOpts(o);
        if (o.tene) st[o.tene[1]] = '';
      },
      body: () => {
        const b = el('div', { class: 'sc-body' });
        b.append(prow('종류', show(o.kind[0]), sel(o.kind[1], { aria: '바꿀 종류', cmp: curKind, blank: '고르기' })));
        if (o.lvlFirst) b.append(lvRow(), enhRow()); else b.append(enhRow(), lvRow());
        if (o.tene) {
          // 테네브로스 3번 줄(HP 20% 이하 피해): 테네브로스일 때만 시트가 안내 문구를 띄움
          const box = el('div', { class: 'sc-tene', 'data-fill': '' });
          const note = el('p', { class: 'sc-sub' });
          box.append(prow('테네', numIn(o.tene[0], { aria: '지금 테네브로스 3번 줄 (%)', ph: '0' }), numIn(o.tene[1], { aria: '바꿀 테네브로스 3번 줄 (%)', ph: '그대로', cmp: () => st[o.tene[0]] })), note);
          box._fill = () => { const tl = txt(o.teneLab[0]) || txt(o.teneLab[1]); box.hidden = !tl; note.textContent = tl ? `${tl} · HP 20% 이하에서 피해 +2%인 옵션은 2, 없으면 0. 바꿀 것을 비우면 지금 효과 그대로예요` : ''; };
          box._fill(); b.append(box);
        }
        b.append(optBlock(o));
        return b;
      },
    };
  }
  // 하나만 고르는 칸(방어구 세트·아티팩트·포스 스킬)
  function choiceTile(o) {
    const curV = () => str(o.curIn ? st[o.cur] : get(o.cur));
    return {
      id: o.id, g: o.g, sec: o.sec, label: () => o.t, none: '고르기',
      cur: curV, sub: () => o.sub || '',
      diff: () => !same(st[o.nu], curV()), nu: () => str(st[o.nu]) || '—',
      reset: () => { st[o.nu] = o.curIn ? st[o.cur] : (get(o.cur) == null ? '' : get(o.cur)); },
      body: () => el('div', { class: 'sc-body' },
        el('div', { class: 'sc-now' }, el('span', { class: 'sc-pl', text: o.curIn ? '지금 쓰는 것' : '지금' }), o.curIn ? sel(o.cur, { aria: `지금 ${o.t}`, filter: o.curFilter, follow: o.nu, blank: '고르기' }) : show(o.cur)),
        el('span', { class: 'sc-pl', text: '바꿀 것' }), radios(o.nu, { aria: `바꿀 ${o.t}`, cmp: curV }),
        o.note ? hint(o.note) : null),
    };
  }
  const shortLab = (s0) => { const s1 = str(s0), m = /^액세서리\s*\((.+)\)$/.exec(s1); return m ? m[1] : s1.replace(/^액세서리\s*/, ''); };
  const SOCK_NOTE = '소켓·추가 효과가 달라지면 \'수치 직접 입력\'에 따로 적어 주세요';
  // 일반 악세 한 칸
  function accTile(r) {
    const c = 'S' + r, v = 'V' + r, synced = !!ACC_SYNC[c];
    const worn = () => (str(st[c]) !== '' && st[c] !== '미착용' ? String(st[c]) : '');
    return {
      id: 'acc' + r, g: 'acc', sec: 'acc', label: () => shortLab(txt('Q' + r)) || '악세', none: synced ? '미착용' : '고르기',
      cur: worn, sub: () => (synced ? '일반 악세 · 지금 낀 것은 계산기 탭에서 가져와요' : '일반 악세'),
      diff: () => !same(st[v], st[c]), nu: () => str(st[v]) || '미착용', curTxt: () => worn() || '미착용',
      reset: () => { st[v] = st[c]; },
      body: () => el('div', { class: 'sc-body' },
        el('div', { class: 'sc-now' }, el('span', { class: 'sc-pl', text: '지금 낀 것' }), synced ? dyn(() => str(st[c]) || '미착용') : sel(c, { aria: '지금 낀 것', follow: v, noBlank: true })),
        el('span', { class: 'sc-pl', text: '바꿀 것' }), radios(v, { aria: '바꿀 것', cmp: () => st[c] }),
        hint(SOCK_NOTE)),
    };
  }
  const TILES = [];
  TILES.push(gearTile({ id: 'weapon', t: '무기', sec: 'weapon', kind: ['H46', 'L46'], enh: ['H48', 'L48'], lvl: ['H47', 'L47', '해방'], lvlIn: true, lvlFirst: true, rows: W_ROWS, cols: ['F', 'G', 'I'], nuCols: ['J', 'K', 'M'] }));
  for (const a of ARMOR) TILES.push(gearTile({ id: a.id, t: a.t, sec: a.id, kind: [a.cur[0], a.nu[0]], enh: [a.cur[1], a.nu[1]], lvl: [a.cur[2], a.nu[2], '재련'], lvlIn: true, rows: A_ROWS, cols: a.oc, nuCols: a.on2, tene: a.tene, teneLab: a.teneLab }));
  TILES.push(choiceTile({ id: 'aset', g: 'gear', t: '방어구 세트', sec: 'aset', cur: 'F67', nu: 'J67' }));
  TILES.push(gearTile({ id: 'swbot', t: '이하용 하의', sec: 'swbot', sw: true, kind: ['Q89', 'U89'], enh: ['Q90', 'U90'], lvl: ['Q91', 'U91', '재련'], rows: SW_ROWS, cols: ['O', 'P', 'R'], nuCols: ['S', 'T', 'V'], showOnly: true }));
  for (const r of ACC_ROWS) TILES.push(accTile(r));
  TILES.push({
    id: 'atma', g: 'acc', sec: 'acc', label: () => '아트마', none: '미적용',
    cur: () => [txt('S55'), txt('U55')].filter(Boolean).join(' · '), sub: () => '아트마 액세서리 세트 효과 · 지금 값은 계산기 탭에서 가져와요',
    diff: () => !same(st.V55, get('S55')) || !same(st.X55, get('U55')), nu: () => [str(st.V55), str(st.X55)].filter(Boolean).join(' · ') || '—',
    reset: () => { st.V55 = get('S55') == null ? '' : get('S55'); st.X55 = get('U55') == null ? '' : get('U55'); },
    body: () => el('div', { class: 'sc-body' }, prow('종류', show('S55'), sel('V55', { aria: '바꿀 아트마 종류', cmp: () => get('S55'), noBlank: true })), prow('등급', show('U55'), sel('X55', { aria: '바꿀 아트마 등급', cmp: () => get('U55'), noBlank: true }))),
  });
  // 아바타 악세 14칸(한 창에서 같이 고름)
  TILES.push({
    id: 'avacc', g: 'av', sec: 'acc', label: () => '아바타 악세', none: `${AV_ROWS.length}칸 · 아직 안 골랐어요`,
    cur: () => { const n = AV_ROWS.filter(r => str(st['S' + r]) !== '' && st['S' + r] !== '미착용').length; return n ? `${AV_ROWS.length}칸 · ${n}칸 착용` : ''; },
    sub: () => '지금 끼고 있는 것과 바꿀 것을 골라요. 세트 효과는 고른 아이템으로 시트가 알아서 묶어요',
    diff: () => AV_ROWS.some(r => !same(st['V' + r], st['S' + r])), nu: () => `${AV_ROWS.filter(r => !same(st['V' + r], st['S' + r])).length}칸 바꿈`,
    reset: () => { for (const r of AV_ROWS) st['V' + r] = st['S' + r]; },
    body: () => {
      const b = el('div', { class: 'sc-body' });
      const imp = el('button', { type: 'button', class: 'sc-import', text: '아바타 탭의 지금 착용 가져오기' }); imp.onclick = importNow;
      b.append(imp, colHead('지금 낀 것', '바꿀 것'));
      for (const r of AV_ROWS) b.append(srow(lab('Q' + r), sel('S' + r, { aria: '지금 낀 것', follow: 'V' + r, noBlank: true }), sel('V' + r, { aria: '바꿀 것', cmp: () => st['S' + r], noBlank: true })));
      b.append(hint(SOCK_NOTE));
      return b;
    },
  });
  TILES.push({
    id: 'title', g: 'eff', sec: 'title', label: () => '칭호', none: '미착용',
    cur: () => [txt('E24'), txt('E25')].filter(Boolean).join(' · '), sub: () => '칭호와 스위칭 칭호 · 지금 값은 계산기 탭에서 가져와요',
    diff: () => !same(st.G24, get('E24')) || !same(st.G25, get('E25')), nu: () => [str(st.G24) || '—', str(st.G25) || '—'].join(' · '),
    reset: () => { st.G24 = get('E24') == null ? '' : get('E24'); st.G25 = get('E25') == null ? '' : get('E25'); },
    body: () => el('div', { class: 'sc-body' }, prow('칭호', show('E24'), sel('G24', { aria: '바꿀 칭호', cmp: () => get('E24'), blank: '고르기' })), prow('스위칭', show('E25'), sel('G25', { aria: '바꿀 스위칭 칭호', cmp: () => get('E25'), blank: '고르기' }))),
  });
  TILES.push(choiceTile({ id: 'force', g: 'eff', t: '포스 스킬', sec: 'force', cur: 'E29', curIn: true, curFilter: noYuk, nu: 'G29', sub: '지금 쓰는 포스 스킬은 계산기에 없는 값이라 직접 골라요' }));
  TILES.push(choiceTile({ id: 'arti', g: 'eff', t: '아티팩트', sec: 'arti', cur: 'E33', nu: 'G33', sub: '아티팩트 세트 · 지금 값은 계산기 탭에서 가져와요' }));
  {
    const inp = () => APP.inputs();
    const pc = (v) => (typeof v === 'number' && isFinite(v) ? `${+(v * 100).toFixed(2)}%` : '');
    const PET = [['I37', () => inp().H15], ['I38', () => inp().H16], ['G39', () => inp().F17], ['G40', () => inp().F18], ['I39', () => pctStr(inp().H17)], ['I40', () => pctStr(inp().H18)]];
    const numSame = (a, b) => (str(a) === '' && str(b) === '') || (str(a) !== '' && str(b) !== '' && Math.abs(Number(a) - Number(b)) < 1e-9);
    const petDiff = () => PET.filter(([c, f]) => (/^I(39|40)$/.test(c) ? !numSame(st[c], f()) : !same(st[c], f()))).length;
    TILES.push({
      id: 'pet', g: 'eff', sec: 'pet', label: () => '펫 격려', none: '미사용',
      cur: () => [pc(inp().H17), pc(inp().H18)].filter(Boolean).join(' · ') || str(inp().H15), sub: () => '바꿀 펫 격려 설정 · 지금 값은 계산기 탭 설정이에요',
      diff: () => petDiff() > 0, nu: () => `${petDiff()}곳 바꿈`,
      reset: () => { for (const [c, f] of PET) { const v = f(); st[c] = v == null ? '' : v; } },
      body: () => {
        const b = el('div', { class: 'sc-body' }, colHead('지금', '바꿀 것'));
        b.append(srow(lab('E37'), dyn(() => str(inp().H15)), sel('I37', { aria: '바꿀 값', cmp: () => inp().H15 })));
        b.append(srow(lab('E38'), dyn(() => str(inp().H16)), sel('I38', { aria: '바꿀 값', cmp: () => inp().H16 })));
        [[39, 'F17', 'H17'], [40, 'F18', 'H18']].forEach(([r, f, h], k) => b.append(wrow(`비전의 원석 ${k + 1}`, dyn(() => [str(inp()[f]), pc(inp()[h])].filter(Boolean).join(' ')),
          el('span', { class: 'sc-two' }, sel('G' + r, { aria: `바꿀 비전의 원석 ${k + 1}`, cmp: () => inp()[f] }), el('span', { class: 'sim-fin' }, numIn('I' + r, { aria: `바꿀 비전의 원석 ${k + 1} 수치 (%)`, cmp: () => pctStr(inp()[h]) }), el('span', { class: 'suffix', text: '%' }))))));
        return b;
      },
    });
    const applied = (v) => str(v) !== '' && !/^(미적용|미사용|미착용|해당사항 없음|사용 안 함)$/.test(str(v));
    const dopeDiff = () => DOPE.filter(([r, mc]) => str(st['L' + r]) !== '' && (!mc || !same(st['L' + r], inp()[mc]))).length; // 비우면 그대로
    TILES.push({
      id: 'dope', g: 'eff', sec: 'dope', label: () => '도핑', none: '없음',
      cur: () => { const n = DOPE.filter(([, mc]) => mc && applied(inp()[mc])).length; return n ? `${n}개 적용` : ''; },
      sub: () => '버프·비약·물약 같은 도핑류 · 지금 값은 계산기 탭에서 가져와요',
      diff: () => dopeDiff() > 0, nu: () => `${dopeDiff()}개 바꿈`,
      reset: () => { for (const [r, mc] of DOPE) { const v = mc ? inp()[mc] : ''; st['L' + r] = v == null ? '' : v; } },
      body: () => {
        const b = el('div', { class: 'sc-body' }, colHead('지금', '바꿀 것'));
        for (const [r, mc] of DOPE) b.append(srow(lab('J' + r), dyn(() => (mc ? str(inp()[mc]) : '')), sel('L' + r, { aria: '바꿀 값', cmp: () => (mc ? inp()[mc] : ''), blank: mc ? '—' : '그대로' })));
        return b;
      },
    });
  }
  TILES.push({
    id: 'sets', g: 'eff', sec: 'acc', label: () => '세트 효과', none: '세트 없음',
    cur: () => { const rows = SET_ROWS.filter(r => txt('AA' + r)); if (!rows.length) return ''; const n = rows.filter(r => st['AC' + r] !== true).length; return n ? `${n}개 꺼짐` : '모두 켜짐'; },
    sub: () => '아바타·악세 세트 효과를 켜고 꺼요. 세트는 고른 아이템으로 시트가 알아서 묶어요',
    diff: () => SET_ROWS.some(r => (st['AC' + r] === true) !== (st['AF' + r] === true)),
    nu: () => { const n = SET_ROWS.filter(r => st['AF' + r] !== true).length; return n ? `${n}개 꺼짐` : '모두 켜짐'; },
    reset: () => { for (const r of SET_ROWS) st['AF' + r] = st['AC' + r]; },
    body: () => {
      const b = el('div', { class: 'sc-body' });
      const none = el('p', { class: 'sc-sub', 'data-fill': '' });
      none._fill = () => { const any = SET_ROWS.some(r => txt('AA' + r) || txt('AD' + r)); none.hidden = any; none.textContent = any ? '' : '세트 효과가 있는 아바타·악세를 고르면 여기에 나와요'; };
      none._fill(); b.append(none);
      for (const r of SET_ROWS) {
        const row = el('div', { class: 'sc-setr', 'data-fill': '' },
          el('span', { class: 'sc-setc' }, el('small', { text: '지금' }), show('AA' + r, '없음'), chk('AC' + r, '', '지금 세트 효과 켜기')),
          arrow(),
          el('span', { class: 'sc-setc' }, el('small', { text: '바꿀 것' }), show('AD' + r, '없음'), chk('AF' + r, '', '바꿀 세트 효과 켜기')));
        row._fill = () => { row.hidden = !(txt('AA' + r) || txt('AD' + r)); };
        row._fill(); b.append(row);
      }
      // 시트 AB32:AE57 세트효과 종류 · 장착중 · 교체후 (무기도 세트 부위로 셈)
      const cnt = el('table', { class: 'sim-st sim-setcnt', 'data-fill': '' });
      cnt._fill = () => {
        cnt.textContent = '';
        const rows = [];
        for (let r = 33; r <= 57; r++) { const n = txt('AB' + r); if (n) rows.push([n, txt('AD' + r), txt('AE' + r)]); }
        cnt.hidden = !rows.length;
        if (!rows.length) return;
        const tb = el('tbody');
        for (const [n, a, d] of rows) {
          const x = Number(a), y = Number(d), dir = Number.isFinite(x) && Number.isFinite(y) && x !== y ? (y > x ? 'up' : 'down') : '';
          tb.append(el('tr', dir ? { class: 'chg' } : null, el('th', { scope: 'row', text: n }), el('td', { text: a || '0' }), el('td', dir ? { class: dir, text: d || '0' } : { text: d || '0' })));
        }
        cnt.append(el('thead', null, el('tr', null, el('th', { scope: 'col', text: txt('AB32') || '세트효과 종류' }), el('th', { scope: 'col', text: txt('AD32') || '장착중' }), el('th', { scope: 'col', text: txt('AE32') || '교체후' }))), tb);
      };
      cnt._fill(); b.append(cnt);
      return b;
    },
  });
  {
    const cells = FREE.flat().map(x => x[0]);
    const n = () => cells.filter(c => str(st[c]) !== '' && Number(st[c]) !== 0).length; // 0은 변화 없음
    TILES.push({
      id: 'free', g: 'eff', sec: 'free', label: () => '수치 직접 입력', none: '없음',
      cur: () => '', curTxt: () => '없음', sub: () => '위에서 못 고르는 변화(소켓·추가 효과 등)를 늘어난 만큼 직접 적어요. 줄어들면 −를 붙여요',
      diff: () => n() > 0, nu: () => `${n()}칸 입력`,
      reset: () => { for (const c of cells) st[c] = ''; },
      body: () => {
        const b = el('div', { class: 'sc-body' });
        for (const g of FREE) b.append(el('div', { class: 'sim-free' }, ...g.map(([c, l, p]) => el('label', { class: 'sim-f' }, lab(l), el('span', { class: 'sim-fin' }, numIn(c, { aria: '', neg: true }), p ? el('span', { class: 'suffix', text: '%' }) : null)))));
        return b;
      },
    });
  }
  const TILE = Object.fromEntries(TILES.map(t => [t.id, t]));
  for (const t of TILES) {
    t.changed = () => isOn(t.sec) && t.diff();
    t.need = () => { const s = secById[t.sec]; return !!(s && s.on && REQ[t.sec] && st[s.on] === true && reqMiss(t.sec).length); };
  }
  const shownTiles = () => TILES.filter(t => !t.sw || APP.swOn());
  const changedN = () => shownTiles().filter(t => t.changed()).length;

  // 고르는 창을 열 때: 꺼져 있던 묶음은 바꿀 것을 지금 값으로 맞춰 둠(시트에서 손으로 옮겨 적던 것). 지금 줄에 적은 옵션은 그대로 둠
  function prepare(sec) { for (const t of TILES) if (t.sec === sec.id) t.reset(false); }
  // 시트의 교체하기 칸: 바꾼 것이 없으면 끔. 켜는 것은 지금 고르고 있는 묶음만(안 건드린 묶음이 저절로 켜지지 않게)
  function syncOn() {
    const act = editing && TILE[editing] ? TILE[editing].sec : null;
    let ch = false;
    for (const sec of SECS) {
      if (!sec.on) continue;
      const d = TILES.some(t => t.sec === sec.id && t.diff());
      if (st[sec.on] === true && !d) { st[sec.on] = false; ch = true; }
      else if (st[sec.on] !== true && d && sec.id === act) { st[sec.on] = true; ch = true; }
    }
    if (ch) persist();
    return ch;
  }

  // ---------- 지금 세팅 가져오기 ----------
  // 아바타 탭에서 지금 착용으로 고른 부위 → 시트 아바타 액세서리 줄(26~39), 일반 악세 하의 → 49줄
  const AV_PART = { 26: '한벌', 27: '아바타5셋', 28: '무기', 29: '웨폰가드', 30: '서포트유닛', 31: '얼굴(상)', 32: '얼굴(중)', 33: '얼굴(하)', 34: '상의', 35: '하의', 36: '팔', 37: '귀걸이', 38: '목걸이', 39: '반지' };
  const flat = (x) => String(x).replace(/\s+/g, '');
  function editDist(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // 아바타 탭 이름 → 시트 목록 이름. 이름이 조금 다른 것(띄어쓰기·오타)과 물공/마공으로 나뉜 반지를 맞춤
  function matchName(name, list, magic) {
    if (!name) return null;
    const opts = list.filter(o => o !== '미착용');
    const v = String(name).replace(/ 5셋$/, '');
    const hit = opts.find(o => o === v) || opts.find(o => flat(o) === flat(v));
    if (hit) return hit;
    if (v.includes('/')) { // 영락/영성의 반지처럼 둘을 묶은 이름: 같은 세트에서 공격 종류(물/마)에 맞는 쪽
      const set = v.split(' : ')[0].trim();
      const sameSet = opts.filter(o => o.startsWith(set));
      const pick = sameSet.filter(o => magic ? /\(마/.test(o) : /\(물/.test(o));
      if (pick.length === 1) return pick[0];
      if (sameSet.length === 1) return sameSet[0];
      return null;
    }
    let best = null, bd = 3, tie = false;
    for (const o of opts) { const d = editDist(flat(o), flat(v)); if (d < bd) { bd = d; best = o; tie = false; } else if (d === bd) tie = true; }
    return best && !tie ? best : null;
  }
  let importMsg = null;
  function importNow() {
    const AV = root.SilAvatar;
    const now = AV && AV.wornNow ? AV.wornNow() : null;
    const has = now && (Object.values(now.worn).some(Boolean) || now.bottom);
    syncAcc();
    const got = [], miss = [];
    if (has) {
      const magic = /마법/.test(txt('AJ11'));
      const setRow = (r, name, label) => {
        const c = 'S' + r, v = 'V' + r, list = S.options(c) || [];
        const m = name ? matchName(name, list, magic) : '미착용';
        const old = st[c];
        if (!m) miss.push(`${label}(${name})`);
        st[c] = m || '미착용'; // 시트 목록에 없는 건 미착용(시트가 계산에 안 넣는 아이템)
        if (st[v] === '미착용' || st[v] === '' || st[v] == null || st[v] === old) st[v] = st[c]; // 바꿀 것을 안 건드렸으면 같이 맞춤
        if (name && m) got.push(label);
      };
      for (const [r, part] of Object.entries(AV_PART)) setRow(+r, now.worn[part] || '', txt('Q' + r) || part);
      setRow(49, now.bottom || '', '일반 악세 하의');
    }
    persist();
    const lines = [];
    if (!has) lines.push('아바타 탭에 지금 착용이 없어요. 아바타 탭에서 장비창 사진을 읽거나 직접 골라 주세요');
    else lines.push(`아바타 탭에서 ${got.length}칸을 가져왔어요`);
    if (miss.length) lines.push(`시트 목록에 없어서 미착용으로 둔 것: ${miss.join(', ')}`);
    lines.push('얼굴(상)·얼굴(하)·귀걸이·반지1 일반 악세, 무기·방어구 종류·강화·카트리지, 칭호, 아티팩트, 아트마는 계산기 탭 값을 그대로 써요');
    lines.push('지금 포스 스킬, 무기 해방 단계, 방어구 재련 단계, 나머지 일반 악세는 계산기에 없는 값이라 직접 골라 주세요');
    importMsg = lines;
    if (APP.toast) APP.toast(lines[0]);
    changed(true);
  }

  // 시트 안내 문구에 나오는 칸 주소(예: M50)를 화면 이름으로: '무기 옵션 1번 줄 바꿀 수치'
  function cellName(col, row) {
    const part = (cols, i) => (cols.indexOf(col) >= 0 ? `${i === 0 ? '지금' : '바꿀'} ${['범주', '옵션', '수치'][cols.indexOf(col)]}` : null);
    const optRow = (name, r0, cur, nu) => { const n = row - r0 + 1; const p = part(cur, 0) || part(nu, 1); return p ? `${name} 옵션 ${n}번 줄 ${p}` : null; };
    if (row >= 50 && row <= 59) return optRow('무기', 50, ['F', 'G', 'I'], ['J', 'K', 'M']);
    if (row >= 76 && row <= 85) for (const a of ARMOR) { const r = optRow(a.t, 76, a.oc, a.on2); if (r) return r; }
    if (row >= 93 && row <= 102) return optRow('HP 50% 이하용 하의', 93, [], ['S', 'T', 'V']);
    for (const list of Object.values(REQ)) for (const [c, nm] of list) if (c === col + row) return nm;
    return null;
  }

  // ---------- 장비판 ----------
  function tileEl(t) {
    const b = el('button', { type: 'button', class: 'sc-tile', 'data-tile': t.id, 'data-fill': '' });
    b.onclick = () => openEdit(t.id);
    b._fill = () => {
      const ch = t.changed(), need = t.need(), cur = t.cur();
      b.className = 'sc-tile' + (t.g === 'av' ? ' wide' : '') + (ch ? ' chg' : '') + (need ? ' need' : '') + (editing === t.id ? ' picked' : '');
      b.setAttribute('aria-expanded', editing === t.id ? 'true' : 'false');
      b.textContent = '';
      const old = t.curTxt ? t.curTxt() : (cur || t.none);
      const main = el('span', { class: 'sc-tm' }, el('span', { class: 'sc-tl', text: t.label() }));
      if (ch) main.append(el('span', { class: 'sc-told', text: `${old} →` }), el('span', { class: 'sc-tnew', text: t.nu() }));
      else main.append(el('span', { class: 'sc-tv' + (cur ? '' : ' empty'), text: cur || t.none }));
      if (need) main.append(el('span', { class: 'sc-tneed', text: '골라야 할 칸이 있어요' }));
      b.append(main);
      if (t.g === 'av') b.append(ico('chev'));
    };
    b._fill();
    return b;
  }
  function renderBoard() {
    const box = $('#simForm'); if (!box) return;
    box.textContent = '';
    const head = (t, note) => el('div', { class: 'sc-sech' }, el('h3', { text: t }), note ? el('span', { text: note }) : null);
    const grid = (g) => el('div', { class: 'sc-grid g-' + g }, ...shownTiles().filter(t => t.g === g).map(tileEl));
    box.append(head('장비'), grid('gear'));
    box.append(head('일반 악세', '5칸은 계산기에서 가져와요'), grid('acc'));
    const imp = el('button', { type: 'button', class: 'sc-import', text: '아바타 탭의 지금 착용 가져오기' }); imp.onclick = importNow;
    box.append(el('div', { class: 'sc-avrow' }, tileEl(TILE.avacc), imp));
    if (importMsg) box.append(el('div', { class: 'sim-import-msg', role: 'status' }, ...importMsg.map(t => el('p', { text: t }))));
    box.append(head('효과'), grid('eff'));
    box.append(el('p', { class: 'sc-sub sc-how' }, el('span', { class: 'm', text: '칸을 누르면 아래에서 고르는 창이 올라와요. ' }), el('span', { class: 'p', text: '칸을 누르면 오른쪽에서 바로 골라요. ' }), '바꾼 칸은 파란 테두리로 보여요'));
  }

  // ---------- 고르는 창 ----------
  let lastTile = null;
  function openEdit(id) {
    const t = TILE[id]; if (!t || !st) return;
    if (editing === id) { closeEdit(); return; }
    const sec = secById[t.sec];
    if (sec && sec.on && st[sec.on] !== true) { const was = JSON.stringify(st); prepare(sec); if (JSON.stringify(st) !== was) { persist(); compute(); } }
    editing = id; lastTile = id;
    renderEdit(); refill(); markNeed(); paintMini();
    const h = $('#simEdit .sc-etitle'); if (h) h.focus({ preventScroll: true });
  }
  function closeEdit() {
    const id = editing; if (!id) return;
    editing = null; renderEdit(); refill();
    const b = document.querySelector(`#simForm [data-tile="${id}"]`); if (b) b.focus({ preventScroll: true });
  }
  function renderEdit() {
    const box = $('#simEdit'), back = $('#simBack'), empty = $('#simEmpty'); if (!box) return;
    box.textContent = '';
    const t = editing ? TILE[editing] : null;
    box.hidden = !t; if (back) back.hidden = !t; if (empty) empty.hidden = !!t;
    document.body.classList.toggle('sc-open', !!t);
    if (!t) return;
    const x = el('button', { type: 'button', class: 'sc-x', 'aria-label': '닫기' }, ico('x')); x.onclick = closeEdit;
    const sub = el('p', { class: 'sc-sub', 'data-fill': '' });
    sub._fill = () => { sub.textContent = t.sub ? t.sub() : ''; sub.hidden = !sub.textContent; }; sub._fill();
    const body = el('div', { class: 'sc-ebody' }, t.body());
    const undo = el('button', { type: 'button', class: 'sc-btn', text: '되돌리기' });
    undo.onclick = () => { t.reset(true); persist(); body.textContent = ''; body.append(t.body()); changed(); };
    const done = el('button', { type: 'button', class: 'sc-btn pri', text: '완료' }); done.onclick = closeEdit;
    box.append(
      el('div', { class: 'sc-ehead' }, el('div', { class: 'sc-eh' }, el('h3', { class: 'sc-etitle', id: 'scEditT', tabindex: '-1', text: t.label() }), sub), x),
      el('div', { class: 'sc-mini', id: 'scMini' }),
      el('p', { class: 'sc-ewarn', id: 'scWarn', role: 'status', hidden: '' }),
      body,
      el('div', { class: 'sc-efoot' }, undo, done));
  }
  // 값이 바뀐 뒤: 목록·지금 값·이름·칸 글자를 다시 채움(다른 칸에 따라 목록이 바뀜)
  function refill() {
    for (const n of document.querySelectorAll('#simView [data-fill]')) if (n._fill) n._fill();
  }
  // 켠 묶음에서 아직 안 고른 칸
  function missing() {
    const out = [];
    for (const sec of SECS) {
      if (!sec.on || st[sec.on] !== true || !REQ[sec.id] || (sec.sw && !APP.swOn())) continue;
      const names = reqMiss(sec.id).map(([, n]) => n);
      if (names.length) out.push(`${sec.t}: ${names.join(', ')}`);
    }
    return out;
  }
  function markNeed() {
    const need = new Set();
    for (const sec of SECS) if (sec.on && st[sec.on] === true && REQ[sec.id]) for (const [c] of reqMiss(sec.id)) need.add(c);
    for (const n of document.querySelectorAll('#simEdit select[data-sim]')) n.classList.toggle('need', need.has(n.getAttribute('data-sim')));
  }
  // 고르는 창 안의 결과 한 줄(휴대폰: 창이 결과를 가리므로)과, 이 묶음에서 아직 안 고른 칸
  function paintMini() {
    const m = $('#scMini'), w = $('#scWarn'); if (!m || !editing) return;
    const miss = missing().length, stop = !miss && !!txt('K18') && !(num(get('R12')) > 0);
    const before = num(get('G3')), after = stop ? null : num(get('R12'));
    const d = after != null && before ? after - before : null;
    m.textContent = '';
    const r = el('span', { class: 'sc-minir' });
    if (miss) r.append(el('b', { class: 'warn', text: '골라야 할 칸이 있어요' }));
    else if (stop) r.append(el('b', { class: 'warn', text: '계산할 수 없어요' }));
    else { r.append(el('b', { text: after != null ? fmtInt(after) : '—' })); if (d != null && Math.abs(d) >= 0.5) r.append(el('em', { class: d > 0 ? 'up' : 'down', text: sgnPct(d / before) })); }
    m.append(el('span', { class: 'sc-sub', text: '바꾸면' }), r);
    const t = TILE[editing], s = secById[t.sec];
    const need = s && s.on && st[s.on] === true ? reqMiss(t.sec).map(([, n]) => n) : [];
    if (w) { w.hidden = !need.length; w.textContent = need.length ? `골라야 계산돼요: ${need.join(', ')}` : ''; }
  }

  // ---------- 결과 ----------
  let detail = false, allStats = false;
  function paintResult() {
    const r = $('#simResult'); if (!r) return;
    const card = r.closest('.sc-res'), view = $('#simView'), opts = $('#simOpts');
    r.textContent = '';
    if (card) card.classList.toggle('open', detail);
    if (view) view.classList.toggle('detail', detail);
    if (opts) opts.hidden = !detail || S.state() !== 'ready' || !st;
    if (S.state() === 'loading' || S.state() === 'none') { r.append(el('p', { class: 'av-hint', text: '시트 계산식을 받는 중이에요…' })); return; }
    if (S.state() === 'error') { r.append(el('p', { class: 'av-warn', text: '시트 계산식을 받지 못했어요. 새로고침해 주세요' })); return; }
    if (!st) return;
    const before = num(get('G3'));
    const miss = missing();
    const msg = miss.length ? '' : txt('K18').replace(/^[A-Z]{1,3}\d+:\s*/, '').replace(/\b([A-Z]{1,2})(\d{2,3})\b/g, (m0, col, row) => cellName(col, +row) || m0);
    const stop = !!msg && !(num(get('R12')) > 0); // 시트가 계산을 멈춤(안내 문구가 있고 결과가 0)
    const after = miss.length || stop ? null : num(get('R12'));
    const d = after != null && before ? after - before : null, flat0 = d != null && Math.abs(d) < 0.5;
    const cls = d == null || flat0 ? '' : d > 0 ? 'up' : 'down';
    r.append(el('div', { class: 'sc-cp' },
      el('div', {}, el('span', { text: '지금' }), el('b', { text: before != null ? fmtInt(before) : '—' })),
      arrow(),
      el('div', {}, el('span', { text: '바꾸면' }), el('b', { class: cls, text: after != null ? fmtInt(after) : '—' }))));
    const line = miss.length ? '골라야 할 칸이 있어요' : stop ? '계산할 수 없어요' : d == null ? '계산 결과가 없어요' : flat0 ? '지금과 같아요' : `${d > 0 ? '▲' : '▼'} ${fmtInt(Math.abs(d))} (${sgnPct(d / before)})`;
    const more = el('button', { type: 'button', class: 'sc-link', 'aria-expanded': detail ? 'true' : 'false', text: detail ? '접기' : '자세히 보기' });
    more.onclick = () => { detail = !detail; paintResult(); paintStats(); const b = $('#simResult .sc-link'); if (b) b.focus({ preventScroll: true }); };
    r.append(el('div', { class: 'sc-line' }, el('span', { class: 'sc-delta ' + (miss.length || stop ? 'warn' : cls), text: `${line} · 바꾼 칸 ${changedN()}개` }), more));
    if (miss.length) r.append(el('div', { class: 'av-warn' }, el('b', { text: '아래 칸을 골라야 계산돼요' }), el('ul', { class: 'sim-miss' }, ...miss.map(m => el('li', { text: m })))));
    if (msg) r.append(el('p', { class: 'av-warn', text: msg }));
    // 오르면 빨강(up), 내리면 파랑(down). 앞 4칸은 PC에서 늘 보이고, 나머지는 자세히 보기에서
    const kv = (k, v, c, x) => (v ? el('div', { class: 'sc-kv' + (x ? ' x' : '') }, el('span', { text: k }), el('b', { class: c || '', text: v })) : null);
    const pc = (c) => { const v = num(get(c)); return v == null ? '' : sgnPct(v); };
    const pk = (k, c, x) => kv(k, pc(c), dirOf(num(get(c)), 0.00005), x);
    const o17 = num(get('O17'));
    r.append(el('div', { class: 'sc-kvs' },
      pk('DPS 상승량', 'K13'), pk(`${txt('K16') || '강렬스킬'} 실뎀`, 'K17'), pk(`${txt('L16') || '초월스킬'} 실뎀`, 'L17'), pk('스킬 사용 가동률', 'O13'),
      pk('HP 50% 초과 적', 'N15', 1), pk('HP 50% 이하 적', 'N17', 1),
      kv('강렬 : 초월 점유율', txt('M17'), '', 1), kv('쿨가속', o17 != null ? `${o17.toFixed(2)}배와 같은 성능` : '', o17 != null ? dirOf(o17 - 1, 0.005) : '', 1)));
  }
  // 스탯 비교(시트 AJ~AP): 바뀐 스탯만 먼저, 전체는 눌러서
  function statRows() {
    const out = [];
    for (let rr = 10; rr <= 35; rr++) {
      const name = txt('AJ' + rr); if (!name) continue;
      const a = get('AN' + rr), b2 = get('AP' + rr);
      const f = (v) => v == null || v === '' ? '' : typeof v !== 'number' ? String(v) : rr <= 13 ? fmtInt(v) : (v * 100).toFixed(2) + '%';
      if (a == null && b2 == null) { out.push({ head: name }); continue; }
      const ch = f(a) !== f(b2);
      // 바뀐 줄: 수치가 오르면 빨강, 내리면 파랑(숫자가 아니면 굵게만)
      out.push({ name, a: f(a), b: f(b2), ch, dir: ch && typeof a === 'number' && typeof b2 === 'number' ? dirOf(b2 - a, 0) : '' });
    }
    return out;
  }
  function paintStats() {
    const box = $('#simStats'); if (!box) return;
    box.textContent = '';
    if (S.state() !== 'ready' || !st) { box.hidden = true; return; }
    box.hidden = false;
    const rows = statRows(), chg = rows.filter(x => x.ch);
    const tog = el('button', { type: 'button', class: 'sc-link', 'aria-expanded': allStats ? 'true' : 'false', text: allStats ? '바뀐 것만 보기' : '전체 스탯 보기' });
    tog.onclick = () => { allStats = !allStats; paintStats(); const b = $('#simStats .sc-link'); if (b) b.focus({ preventScroll: true }); };
    box.append(el('div', { class: 'sc-sth' }, el('h3', { text: chg.length ? `바뀐 스탯 ${chg.length}개` : '바뀐 스탯이 없어요' }), tog));
    const mark = (x) => (x.dir === 'up' ? '▲ ' : x.dir === 'down' ? '▼ ' : '');
    if (allStats) {
      const tb = el('tbody');
      for (const x of rows) {
        if (x.head) { tb.append(el('tr', { class: 'sim-st-h' }, el('th', { colspan: '3', scope: 'colgroup', text: x.head }))); continue; }
        tb.append(el('tr', { class: x.ch ? 'chg' : '' }, el('th', { scope: 'row', text: x.name }), el('td', { text: x.a }), el('td', { class: x.dir, text: x.b })));
      }
      box.append(el('table', { class: 'sim-st' }, el('thead', null, el('tr', null, el('th', { scope: 'col', text: '스탯' }), el('th', { scope: 'col', text: '지금' }), el('th', { scope: 'col', text: '바꾸면' }))), tb));
    } else if (chg.length) {
      box.append(el('div', { class: 'sc-stcells' }, ...chg.map(x => el('div', { class: 'sc-stc' }, el('span', { text: x.name }), el('small', { text: `${x.a} →` }), el('b', { class: x.dir, text: mark(x) + x.b })))));
    }
  }
  // 계산 설정·용어 설명(자세히 보기 안). 한 번만 그림: 값이 바뀔 때마다 다시 그리면 고르던 칸의 초점이 풀림
  function paintOpts() {
    const b = $('#simOpts'); if (!b) return;
    b.textContent = '';
    const GL = [
      ['스킬 사용 가동률', '쿨감·쿨초·쿨가속을 합쳐, 스킬을 얼마나 더 자주 쓸 수 있는지 본 값이에요. 10%면 이론상 스킬을 10% 더 써요'],
      ['강렬·초월스킬 실뎀', '그 스킬 종류의 피해 배율만 따로 떼어 본 상승률이에요'],
      ['HP 50% 초과·이하 적', '적 체력이 그 구간일 때의 피해 배율로 본 상승률이에요'],
      ['강렬 : 초월 점유율', '바꾸기 전 점유율이에요'],
    ];
    b.append(el('details', { class: 'sc-gloss' }, el('summary', { text: '용어 설명' }), el('dl', {}, ...GL.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]))));
    b.append(el('div', { class: 'sc-setrow' }, el('span', { class: 'sc-setl', text: '크리·극대 보뎀 치환' }), sel('T7', { aria: '크리·극대 보뎀 치환', noBlank: true })));
    b.append(el('div', { class: 'sc-setrow' }, el('span', { class: 'sc-setl' }, '쿨감 계산 제외하기', el('small', { text: '켜면 평균 데미지 기준, 끄면 쿨감까지 넣은 대략의 DPS예요. 직업마다 쿨감 효율이 달라서 켜 두는 걸 추천해요(시트 설명)' })), chk('N12', '', '쿨감 계산 제외하기')));
    const clr = el('button', { type: 'button', class: 'btn sm', text: '모두 지우기' });
    clr.onclick = () => { st = Object.assign(neutral(), { X7: true }); editing = null; importMsg = null; syncAcc(); persist(); paintOpts(); changed(true); };
    b.append(clr);
  }
  let tmr = 0;
  function changed(full) {
    clearTimeout(tmr);
    tmr = setTimeout(() => { if (!st) return; syncOn(); compute(); if (syncOn()) compute(); if (full) { renderBoard(); renderEdit(); } refill(); markNeed(); paintResult(); paintStats(); paintMini(); }, 150);
  }

  // ---------- 머리말 탭 ----------
  const visible = () => document.body.classList.contains('view-sim');
  function paintAll() { if (syncOn()) compute(); renderBoard(); renderEdit(); paintOpts(); refill(); markNeed(); paintResult(); paintStats(); paintMini(); }
  async function enter() {
    paintResult();
    const ok = await S.ensure();
    if (!ok) { paintResult(); return; }
    load(); compute(); paintAll();
  }
  function setSimView(on) {
    const v = $('#simView'); if (!v) return;
    document.body.classList.toggle('view-sim', on); v.hidden = !on;
    if (!on) { editing = null; document.body.classList.remove('sc-open'); const b = $('#simBack'); if (b) b.hidden = true; }
    if (on) {
      document.body.classList.remove('view-avatar', 'view-rank', 'view-admin', 'view-optchg', 'view-sock');
      for (const id of ['avView', 'rankView', 'adminView', 'ocView', 'skView']) { const x = document.getElementById(id); if (x) x.hidden = true; }
      for (const b of document.querySelectorAll('#views button[data-view]')) b.setAttribute('aria-current', b.dataset.view === 'sim' ? 'page' : 'false');
      enter(); window.scrollTo(0, 0);
    }
  }
  const nav = document.getElementById('views');
  if (nav && $('#simView')) {
    nav.addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) setSimView(b.dataset.view === 'sim'); });
    const b = nav.querySelector('[data-view="sim"]'); if (b) b.hidden = false;
  }
  { const b = $('#simBack'); if (b) b.addEventListener('click', closeEdit); }
  // Esc로 고르는 창 닫기(목록·입력 칸에서 누른 Esc는 그 칸의 것)
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editing && visible() && !/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName || '')) closeEdit(); });
  // 계산기 탭 값이 바뀌면(캐릭터 바꿈 포함) 다시 계산
  APP.onRefresh(() => {
    if (!visible() || S.state() !== 'ready') return;
    const k = APP.key(); if (k !== stKey) { load(); compute(); paintAll(); return; }
    changed(true);
  });
  if (new URLSearchParams(location.search).has('sim')) setSimView(true);
  root.SilSim = { show: () => setSimView(true), state: () => st, open: (id) => openEdit(id), close: closeEdit };
})(window);
