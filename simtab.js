// 아이템 시뮬레이터 탭: 실투력 시트 '<Items Simulator>'를 그대로 옮김
// 계산식은 시트와 같고(model_sim.js), 시트 칸에 넣을 값만 화면에서 고름. 계산기 탭의 지금 세팅이 '교체 전'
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
  const AV_ROWS = Array.from({ length: 14 }, (_, i) => 26 + i);   // 아바타 액세서리 26~39
  const ACC_ROWS = Array.from({ length: 12 }, (_, i) => 43 + i);  // 일반 액세서리 43~54
  const SET_ROWS = [26, 27, 28, 29, 30];
  // 일반 액세서리 중 계산기 탭(Main) 입력과 같아야 하는 칸: 지금 낀 것은 계산기 값을 그대로 씀(시트도 다르면 계산을 멈춤)
  const ACC_SYNC = { S45: 'G27', S47: 'G28', S53: 'G29', S51: 'G30' };
  const accNow = () => { const inp = APP.inputs(), o = {}; for (const [c, m] of Object.entries(ACC_SYNC)) { const v = inp[m]; o[c] = v && v !== '해당사항 없음' ? v : '미착용'; } return o; };
  const syncAcc = () => { if (st) Object.assign(st, accNow()); };
  // 지금 포스 스킬: 사이트는 계산기의 육참골단 등급을 늘 미사용으로 두니 육참골단은 못 고름(고르면 시트가 계산을 멈춤)
  const noYuk = (o) => !/육참골단/.test(String(o));                          // 아바타 세트 효과(지금 AA·AC, 바꿀 것 AD·AF)
  // 도핑류: 시트 J24~J32, 계산기 칸(지금 값 보여 주기·채우기)
  const DOPE = [[24, 'J17'], [25, 'J18'], [26, 'J19'], [27, 'J20'], [28, 'J21'], [29, 'J22'], [30, 'J23'], [31, null], [32, null]];
  // 섹션: 교체하기 칸(시트 W6이 세는 12개 + 이하용 하의)
  // 교체하기를 켰을 때 꼭 골라야 하는 칸(비우면 시트가 계산을 멈춤): [칸, 이름]
  const REQ = {
    title: [['G24', '바꿀 칭호'], ['G25', '바꿀 스위칭 칭호']],
    force: [['E29', '지금 포스 스킬'], ['G29', '바꿀 포스 스킬']],
    arti: [['G33', '바꿀 아티팩트 세트']],
    weapon: [['H47', '지금 해방 단계'], ['L46', '바꿀 무기 종류'], ['L47', '바꿀 해방 단계'], ['L48', '바꿀 강화']],
    aset: [['J67', '바꿀 방어구 세트']],
    swbot: [['U89', '바꿀 방어구 종류'], ['U90', '바꿀 강화'], ['U91', '바꿀 재련 단계']],
  };
  for (const a of ARMOR) REQ[a.id] = [[a.cur[2], '지금 재련 단계'], [a.nu[0], '바꿀 방어구 종류'], [a.nu[1], '바꿀 강화'], [a.nu[2], '바꿀 재련 단계']];
  const SECS = [
    { id: 'free', t: '옵션 변화량 직접 입력' },
    { id: 'title', t: '칭호', on: 'G22' },
    { id: 'dope', t: '도핑류', on: 'L22' },
    { id: 'force', t: '포스 스킬', on: 'G27' },
    { id: 'arti', t: '아티팩트', on: 'G31' },
    { id: 'pet', t: '펫 격려', on: 'G35' },
    { id: 'weapon', t: '무기', on: 'J44' },
    { id: 'aset', t: '방어구 세트 효과', on: 'J64' },
    ...ARMOR.map(a => ({ id: a.id, t: '방어구 ' + a.t, on: a.on, armor: a })),
    { id: 'swbot', t: 'HP 50% 이하용 하의', on: 'S87', sw: true },
    { id: 'acc', t: '아바타·액세서리', on: 'V23' },
  ];

  // ---------- 저장 ----------
  let store = {};
  try { store = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { store = {}; }
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { /* 무시 */ } };
  // 처음 값: 체크는 끔(세트 효과 활성화·쿨감 계산 제외·계산하기는 켬), 숫자는 빈칸, 아바타·액세서리는 미착용, 나머지 목록은 빈칸(= 그대로)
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
  let st = null, stKey = null;
  function load() {
    const k = APP.key();
    if (S.state() !== 'ready') return; // 칸 목록(계산식)을 받은 뒤에만
    if (st && stKey === k) return;
    stKey = k;
    st = Object.assign(neutral(), (store[k] && store[k].c) || {});
    st.X7 = true; // 시트 '계산하기': 시뮬레이터는 늘 계산
    if (/육참골단/.test(String(st.E29 || ''))) st.E29 = '';
    syncAcc();
  }
  function put(c, v) { st[c] = v; store[stKey] = { c: Object.assign({}, st), t: Date.now() }; save(); }

  // ---------- 값 읽기 ----------
  let book = null;
  const get = (c) => S.get(IS, c);
  const txt = (c) => { const v = get(c); return v == null ? '' : String(v).trim(); };
  const num = (v) => typeof v === 'number' && isFinite(v) ? v : null;
  const dirOf = (d, eps) => d == null || !isFinite(d) || Math.abs(d) <= eps ? '' : d > 0 ? 'up' : 'down';
  const sgnPct = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(d)}%`;
  // 시트 입력 칸만 넘김(지금 값을 보여 주는 수식 칸은 덮어쓰지 않음)
  function compute() { syncAcc(); const I = S.inputs(), o = {}; for (const [c, v] of Object.entries(st)) if (c in I) o[c] = (typeof v === 'string' && /^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) ? Number(v) : v; book = S.book(o); }

  // ---------- 입력 칸 ----------
  const kindOf = (c) => S.inputs()[c];
  // 목록 칸: 시트 드롭다운 그대로(다른 칸에 따라 바뀜). 빈칸 = 그대로/비움
  function sel(c, opt = {}) {
    const s = el('select', { 'data-sim': c, 'aria-label': opt.aria || '' });
    s.onchange = () => {
      const v = s.selectedOptions[0] && s.selectedOptions[0]._v;
      if (v === MANUAL_V && opt.onManual) { opt.onManual(); return; }
      put(c, v === undefined ? s.value : v); changed();
    };
    s._fill = () => {
      const cur = st[c];
      s.hidden = !!(opt.direct && opt.direct());
      const list = (S.options(c) || []).filter(opt.filter || (() => true));
      // 카트리지 이름·단계는 계산기 탭처럼 효과를 같이 보여 줌(값은 시트 이름 그대로)
      const cartNames = !!(opt.cart && opt.cart() && CART), lvType = opt.lvType ? opt.lvType() : null;
      const text = (o) => cartNames ? CART.label(o) : (lvType && CART) ? CART.level(lvType, o) : String(o);
      s.textContent = '';
      const blank = el('option', { value: '', text: opt.blank || '—' }); blank._v = ''; s.append(blank);
      let hit = cur === '' || cur == null;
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
    };
    s._fill();
    return s;
  }
  function numIn(c, opt = {}) {
    const i = el('input', { type: 'text', inputmode: 'decimal', class: 'num sim-num', 'data-sim': c, 'aria-label': opt.aria || '', placeholder: opt.ph || '0' });
    i.value = st[c] == null ? '' : String(st[c]);
    i.oninput = () => {
      const t = i.value.trim().replace(/^\+/, '');
      if (t === '' || /^-?(\d+(\.\d*)?|\.\d+)$/.test(t)) { i.classList.remove('bad'); put(c, t === '' ? '' : opt.map ? opt.map(t) : t); changed(); } else i.classList.add('bad');
    };
    if (opt.onBlur) i.addEventListener('blur', () => opt.onBlur(i));
    i._fill = () => { if (opt.direct) i.hidden = !opt.direct(); if (document.activeElement !== i) i.value = st[c] == null ? '' : String(st[c]); };
    if (opt.direct) i.hidden = !opt.direct();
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
    i = numIn(c, { aria: opt.aria, ph: '수치', direct, map, onBlur: (inp) => { if (inp.value.trim() === '' && kind() !== 'entry-direct' && MANUAL.has(c)) { MANUAL.delete(c); refill(); } } });
    return el('span', { class: 'sim-val' }, s, i);
  }
  function chk(c, label) {
    const i = el('input', { type: 'checkbox', 'data-sim': c });
    i.checked = st[c] === true;
    i.onchange = () => { put(c, i.checked); changed(); };
    i._fill = () => { i.checked = st[c] === true; };
    return el('label', { class: 'sim-chk' }, i, el('span', { text: label }));
  }
  const show = (c) => { const n = el('span', { class: 'sim-cur', 'data-show': c }); n._fill = () => { n.textContent = txt(c) || '—'; }; n._fill(); return n; };
  const lab = (c, fb) => { const n = el('span', { class: 'sim-lab', 'data-lab': c }); n._fill = () => { n.textContent = txt(c) || fb || ''; }; n._fill(); return n; };
  // 지금 → 바꿀 것 한 줄
  const pair = (label, cur, nu) => el('div', { class: 'sim-pair' }, typeof label === 'string' ? el('span', { class: 'sim-lab', text: label }) : label,
    el('div', { class: 'sim-pv' }, el('span', { class: 'sim-side' }, el('small', { text: '지금' }), cur), el('span', { class: 'sim-arrow', 'aria-hidden': 'true', text: '→' }), el('span', { class: 'sim-side' }, el('small', { text: '바꿀 것' }), nu)));

  // 옵션 줄(범주·옵션·수치): 지금 / 바꿀 것. 채운 줄 + 빈 줄 하나(최소 3줄)까지 보여 줌
  function optRows(rows, cols, nuCols, curShowOnly, minN) {
    const box = el('div', { class: 'sim-opts' });
    const filled = (r) => [...cols, ...nuCols].some(c => st[c + r] !== '' && st[c + r] != null) || (curShowOnly && txt(cols[0] + r));
    let n = 0; rows.forEach((r, i) => { if (filled(r)) n = i + 1; });
    const showN = Math.min(rows.length, Math.max(3, n + 1, minN || 0));
    box.append(el('div', { class: 'sim-opt-h' }, el('span', { text: '지금 (범주 · 옵션 · 수치)' }), el('span', { text: '바꿀 것' })));
    rows.slice(0, showN).forEach((r) => {
      // 범주가 카트리지면 옵션 칸은 카트리지 이름(효과를 같이), 수치 칸은 단계(게임에 보이는 수치를 같이)
      const cell = (cs, k, aria, blank) => {
        const c = cs[k] + r, catC = cs[0] + r, optC = cs[1] + r;
        const isCart = () => /카트리지/.test(String(st[catC] || ''));
        if (k === 1) return sel(c, { aria, blank, cart: isCart });
        if (k === 2) return valIn(c, { aria, blank, lvType: () => (isCart() ? st[optC] : null) });
        return sel(c, { aria, blank });
      };
      const curP = curShowOnly ? el('div', { class: 'sim-opt-c' }, ...cols.map(c => show(c + r))) : el('div', { class: 'sim-opt-c' }, ...cols.map((c, k) => cell(cols, k, `지금 ${r - rows[0] + 1}번 줄 ${['범주', '옵션', '수치'][k]}`)));
      const nuP = el('div', { class: 'sim-opt-c' }, ...nuCols.map((c, k) => cell(nuCols, k, `바꿀 것 ${r - rows[0] + 1}번 줄 ${['범주', '옵션', '수치'][k]}`, k === 0 ? '— 그대로' : '—')));
      box.append(el('div', { class: 'sim-opt-r' }, curP, nuP));
    });
    if (showN < rows.length) {
      const more = el('button', { type: 'button', class: 'btn sm sim-more', text: '줄 더 보기' });
      more.onclick = () => box.replaceWith(optRows(rows, cols, nuCols, curShowOnly, showN + 1));
      box.append(more);
    }
    return box;
  }

  // ---------- 섹션 본문 ----------
  function body(sec) {
    const b = el('div', { class: 'sim-body' });
    if (sec.id === 'free') {
      for (const g of FREE) b.append(el('div', { class: 'sim-free' }, ...g.map(([c, l, p]) => el('label', { class: 'sim-f' }, lab(l), el('span', { class: 'sim-fin' }, numIn(c, { aria: '' }), p ? el('span', { class: 'suffix', text: '%' }) : null)))));
    } else if (sec.id === 'title') {
      b.append(pair('칭호', show('E24'), sel('G24')), pair('스위칭 칭호', show('E25'), sel('G25')));
    } else if (sec.id === 'dope') {
      const inp = APP.inputs();
      for (const [r, mc] of DOPE) b.append(pair(lab('J' + r), el('span', { class: 'sim-cur', text: mc ? String(inp[mc] ?? '—') : '—' }), sel('L' + r)));
    } else if (sec.id === 'force') {
      b.append(pair('포스 스킬', sel('E29', { filter: noYuk }), sel('G29')));
    } else if (sec.id === 'arti') {
      b.append(pair('아티팩트 세트', show('E33'), sel('G33')));
    } else if (sec.id === 'pet') {
      b.append(el('p', { class: 'av-hint', text: '바꿀 펫 격려 설정이에요. 켜면 계산기 탭의 지금 설정으로 먼저 채워요' }));
      b.append(el('div', { class: 'sim-pair' }, lab('E37'), sel('I37')), el('div', { class: 'sim-pair' }, lab('E38'), sel('I38')));
      for (const r of [39, 40]) b.append(el('div', { class: 'sim-pair' }, el('span', { class: 'sim-lab', text: `비전의 원석 ${r - 38}` }), el('span', { class: 'sim-pv' }, sel('G' + r), el('span', { class: 'sim-fin' }, numIn('I' + r), el('span', { class: 'suffix', text: '%' })))));
    } else if (sec.id === 'weapon') {
      b.append(pair(lab('F46'), show('H46'), sel('L46')), pair(lab('F47'), sel('H47'), sel('L47')), pair(lab('F48'), show('H48'), sel('L48')));
      b.append(el('p', { class: 'av-hint', text: '옵션 줄: 바꿀 것을 비우면 그대로, 해당사항 없음은 그 옵션 빼기, 미장착은 카트리지 빼기. 카트리지를 안 넣으면 계산기 탭의 카트리지를 써요' }));
      b.append(optRows([50, 51, 52, 53, 54, 55, 56, 57, 58, 59], ['F', 'G', 'I'], ['J', 'K', 'M']));
    } else if (sec.id === 'aset') {
      b.append(pair('방어구 세트', show('F67'), sel('J67')));
    } else if (sec.armor) {
      const a = sec.armor;
      b.append(pair('방어구 종류', show(a.cur[0]), sel(a.nu[0])), pair('강화', show(a.cur[1]), sel(a.nu[1])), pair('재련 단계', sel(a.cur[2]), sel(a.nu[2])));
      b.append(el('p', { class: 'av-hint', text: '옵션 줄: 바꿀 것을 비우면 그대로, 해당사항 없음은 그 옵션 빼기, 미장착은 카트리지 빼기' }));
      b.append(optRows([76, 77, 78, 79, 80, 81, 82, 83, 84, 85], a.oc, a.on2));
      // 테네브로스 3번 줄(HP 20% 이하 피해): 테네브로스일 때만 시트가 안내 문구를 띄움
      const tl = txt(a.teneLab[0]) || txt(a.teneLab[1]);
      if (tl) b.append(el('p', { class: 'av-hint', text: tl }), pair('테네 3번 줄 (%)', numIn(a.tene[0]), numIn(a.tene[1], { ph: '그대로' })));
    } else if (sec.id === 'swbot') {
      b.append(el('p', { class: 'av-hint', text: '하의 스위칭을 켠 세팅에서만 써요. 지금 이하용 하의는 계산기 탭(하의 스위칭)에 넣은 값이에요' }));
      b.append(pair(lab('O89'), show('Q89'), sel('U89')), pair(lab('O90'), show('Q90'), sel('U90')), pair(lab('O91'), show('Q91'), sel('U91')));
      b.append(optRows([93, 94, 95, 96, 97, 98, 99, 100, 101, 102], ['O', 'P', 'R'], ['S', 'T', 'V'], true));
    } else if (sec.id === 'acc') {
      b.append(el('p', { class: 'av-hint', text: '지금 끼고 있는 것과 바꿀 것을 골라 주세요. 세트 효과는 고른 아이템으로 시트가 알아서 묶어요' }));
      b.append(el('h4', { class: 'sim-h4', text: '아바타 액세서리' }));
      for (const r of AV_ROWS) b.append(pair(el('span', { class: 'sim-lab' }, lab('Q' + r), show('Y' + r)), sel('S' + r), sel('V' + r)));
      const sets = el('div', { class: 'sim-sets' }, el('h4', { class: 'sim-h4', text: '세트 효과 켜기' }));
      for (const r of SET_ROWS) {
        const a = el('span', {}, chk('AC' + r, ''), show('AA' + r)), d = el('span', {}, chk('AF' + r, ''), show('AD' + r));
        sets.append(el('div', { class: 'sim-set-r' }, a, el('span', { class: 'sim-arrow', 'aria-hidden': 'true', text: '→' }), d));
      }
      // 시트 AB32:AE57 세트효과 종류 · 장착중 · 교체후 (무기도 세트 부위로 셈)
      const cnt = el('table', { class: 'sim-st sim-setcnt', 'data-show': 'AB33' });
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
      cnt._fill();
      sets.append(cnt);
      b.append(sets);
      b.append(el('h4', { class: 'sim-h4', text: '일반 액세서리' }));
      b.append(el('p', { class: 'av-hint', text: '얼굴(상)·얼굴(하)·귀걸이·반지1의 지금 낀 것은 계산기 탭 값을 그대로 써요' }));
      for (const r of ACC_ROWS) {
        const c = 'S' + r, cur = ACC_SYNC[c] ? el('span', { class: 'sim-cur', 'data-show': c }) : sel(c);
        if (ACC_SYNC[c]) { cur._fill = () => { cur.textContent = st[c] || '미착용'; }; cur._fill(); }
        b.append(pair(el('span', { class: 'sim-lab' }, lab('Q' + r), show('Y' + r)), cur, sel('V' + r)));
      }
      b.append(pair('아트마 세트', el('span', { class: 'sim-pv2' }, show('S55'), show('U55')), el('span', { class: 'sim-pv2' }, sel('V55'), sel('X55'))));
    }
    return b;
  }

  // 교체하기를 켜면 바꿀 칸이 비었을 때 지금 값으로 채움(시트에서 손으로 옮겨 적던 것)
  function fillNew(sec) {
    const set = (c, v) => { if ((st[c] === '' || st[c] == null || st[c] === '미착용') && v != null && v !== '') st[c] = v; };
    const g = (c) => get(c);
    const inp = APP.inputs();
    syncAcc();
    if (sec.id === 'title') { set('G24', g('E24')); set('G25', g('E25')); }
    if (sec.id === 'dope') for (const [r, mc] of DOPE) if (mc) set('L' + r, inp[mc]);
    if (sec.id === 'force') set('G29', st.E29);
    if (sec.id === 'arti') set('G33', g('E33'));
    if (sec.id === 'pet') { set('I37', inp.H15); set('I38', inp.H16); set('G39', inp.F17); set('G40', inp.F18); if (inp.H17 != null) set('I39', String(+(inp.H17 * 100).toFixed(4))); if (inp.H18 != null) set('I40', String(+(inp.H18 * 100).toFixed(4))); }
    if (sec.id === 'weapon') { set('L46', g('H46')); set('L47', st.H47); set('L48', g('H48')); }
    if (sec.id === 'aset') set('J67', g('F67'));
    if (sec.armor) { const a = sec.armor; set(a.nu[0], g(a.cur[0])); set(a.nu[1], g(a.cur[1])); set(a.nu[2], st[a.cur[2]]); }
    if (sec.id === 'swbot') { set('U89', g('Q89')); set('U90', g('Q90')); set('U91', g('Q91')); }
    if (sec.id === 'acc') { for (const r of [...AV_ROWS, ...ACC_ROWS]) if (st['V' + r] === '미착용' && st['S' + r] !== '미착용') st['V' + r] = st['S' + r]; set('V55', g('S55')); set('X55', g('U55')); }
    store[stKey] = { c: Object.assign({}, st), t: Date.now() }; save();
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
      const same = opts.filter(o => o.startsWith(set));
      const pick = same.filter(o => magic ? /\(마/.test(o) : /\(물/.test(o));
      if (pick.length === 1) return pick[0];
      if (same.length === 1) return same[0];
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
    store[stKey] = { c: Object.assign({}, st), t: Date.now() }; save();
    const lines = [];
    if (!has) lines.push('아바타 탭에 지금 착용이 없어요. 아바타 탭에서 장비창 사진을 읽거나 직접 골라 주세요');
    else lines.push(`아바타 탭에서 ${got.length}칸을 가져왔어요`);
    if (miss.length) lines.push(`시트 목록에 없어서 미착용으로 둔 것: ${miss.join(', ')}`);
    lines.push('얼굴(상)·얼굴(하)·귀걸이·반지1 일반 악세, 무기·방어구 종류·강화·카트리지, 칭호, 아티팩트, 아트마는 계산기 탭 값을 그대로 써요');
    lines.push('지금 포스 스킬, 무기 해방 단계, 방어구 재련 단계, 나머지 일반 악세는 계산기에 없는 값이라 직접 골라 주세요');
    importMsg = lines;
    renderForm(); changed();
  }

  // 시트 안내 문구에 나오는 칸 주소(예: M50)를 화면 이름으로: '무기 옵션 1번 줄 바꿀 수치'
  function cellName(col, row) {
    const part = (cols, i) => (cols.indexOf(col) >= 0 ? `${i === 0 ? '지금' : '바꿀'} ${['범주', '옵션', '수치'][cols.indexOf(col)]}` : null);
    const optRow = (name, r0, cur, nu) => { const n = row - r0 + 1; const p = part(cur, 0) || part(nu, 1); return p ? `${name} 옵션 ${n}번 줄 ${p}` : null; };
    if (row >= 50 && row <= 59) return optRow('무기', 50, ['F', 'G', 'I'], ['J', 'K', 'M']);
    if (row >= 76 && row <= 85) for (const a of ARMOR) { const r = optRow('방어구 ' + a.t, 76, a.oc, a.on2); if (r) return r; }
    if (row >= 93 && row <= 102) return optRow('HP 50% 이하용 하의', 93, [], ['S', 'T', 'V']);
    for (const list of Object.values(REQ)) for (const [c, nm] of list) if (c === col + row) return nm;
    return null;
  }

  // ---------- 화면 ----------
  const open = new Set(['free']);
  function renderForm() {
    const box = $('#simForm'); if (!box) return;
    box.textContent = '';
    const imp = el('button', { type: 'button', class: 'btn sm', text: '지금 세팅 가져오기' });
    imp.onclick = importNow;
    const bar = el('div', { class: 'sim-import' }, imp, el('span', { class: 'av-hint', text: '아바타 탭에서 고른 아바타·일반 악세 하의를 \'지금\' 칸에 채워요' }));
    box.append(bar);
    if (importMsg) box.append(el('div', { class: 'sim-import-msg', role: 'status' }, ...importMsg.map(t => el('p', { text: t }))));
    for (const sec of SECS) {
      if (sec.sw && !APP.swOn()) continue;
      const d = el('details', { class: 'sim-sec' + (sec.on && st[sec.on] === true ? ' on' : ''), 'data-sec': sec.id });
      if (open.has(sec.id)) d.open = true;
      const sm = el('summary', {}, el('span', { class: 'sim-sec-t', text: sec.t }));
      if (sec.on) {
        const i = el('input', { type: 'checkbox', 'aria-label': `${sec.t} 교체하기` });
        i.checked = st[sec.on] === true;
        i.onclick = (e) => e.stopPropagation();
        i.onchange = () => { put(sec.on, i.checked); if (i.checked) { fillNew(sec); open.add(sec.id); } d.classList.toggle('on', i.checked); changed(true); };
        sm.append(el('label', { class: 'sim-on', onclick: (e) => e.stopPropagation() }, i, el('span', { text: '교체하기' })));
      }
      d.append(sm);
      d.addEventListener('toggle', () => { if (d.open) { open.add(sec.id); if (!d.querySelector('.sim-body')) { d.append(body(sec)); markNeed(); } } else open.delete(sec.id); });
      if (d.open) d.append(body(sec));
      box.append(d);
    }
  }
  // 값이 바뀐 뒤: 목록·지금 값·이름을 다시 채움(다른 칸에 따라 목록이 바뀜)
  function refill() {
    for (const n of document.querySelectorAll('#simForm [data-sim], #simForm [data-show], #simForm [data-lab]')) if (n._fill) n._fill();
  }
  function paintResult() {
    const r = $('#simResult'); if (!r) return;
    r.textContent = '';
    if (S.state() === 'loading' || S.state() === 'none') { r.append(el('p', { class: 'av-hint', text: '시트 계산식을 받는 중이에요…' })); return; }
    if (S.state() === 'error') { r.append(el('p', { class: 'av-warn', text: '시트 계산식을 받지 못했어요. 새로고침해 주세요' })); return; }
    const before = num(get('G3')), after = num(get('R12'));
    const miss = missing();
    if (miss.length) {
      r.append(el('p', { class: 'av-warn', text: '아래 칸을 골라야 계산돼요' }), el('ul', { class: 'sim-miss' }, ...miss.map(m => el('li', { text: m }))));
    }
    const msg = miss.length ? '' : txt('K18').replace(/^[A-Z]{1,3}\d+:\s*/, '').replace(/\b([A-Z]{1,2})(\d{2,3})\b/g, (m0, col, row) => cellName(col, +row) || m0);
    const cpBox = el('div', { class: 'sim-cp' },
      el('div', {}, el('span', { text: '지금' }), el('b', { text: before != null ? fmtInt(before) : '—' })),
      el('div', {}, el('span', { text: '바꾸면' }), el('b', { class: after != null && before ? dirOf(after - before, 0.5) : '', text: after != null ? fmtInt(after) : '—' })));
    r.append(cpBox);
    if (after != null && before) {
      const d = after - before, same = Math.abs(d) < 0.5;
      r.append(el('p', { class: 'sim-delta ' + (same ? '' : d > 0 ? 'up' : 'down'), text: same ? '지금과 같아요' : `${d > 0 ? '▲' : '▼'} ${fmtInt(Math.abs(d))} (${sgnPct(d / before)})` }));
    }
    if (msg) r.append(el('p', { class: 'av-warn', text: msg }));
    // 오르면 빨강(up), 내리면 파랑(down)
    const row = (k, v, cls) => v ? el('div', { class: 'sim-kv' }, el('span', { text: k }), el('b', { class: cls || '', text: v })) : null;
    const pc = (c) => { const v = num(get(c)); return v == null ? '' : sgnPct(v); };
    const pcRow = (k, c) => row(k, pc(c), dirOf(num(get(c)), 0.00005));
    const o17 = num(get('O17'));
    r.append(el('div', { class: 'sim-kvs' },
      pcRow('DPS 상승량', 'K13'), pcRow('스킬 사용 가동률', 'O13'),
      pcRow(`${txt('K16') || '강렬스킬'} 실뎀`, 'K17'), pcRow(`${txt('L16') || '초월스킬'} 실뎀`, 'L17'),
      pcRow('HP 50% 초과 적', 'N15'), pcRow('HP 50% 이하 적', 'N17'),
      row('강렬 : 초월 점유율', txt('M17')), row('쿨가속', o17 != null ? `${o17.toFixed(2)}배와 같은 성능` : '', o17 != null ? dirOf(o17 - 1, 0.005) : ''),
      row('교체 항목', `${txt('V6')} ${txt('W6') || 0}개`)));
    // 스탯 비교(시트 AJ~AP)
    const det = el('details', { class: 'sim-stats' }, el('summary', { text: '스탯 비교 (교체 전 → 후)' }));
    const tb = el('tbody');
    for (let rr = 10; rr <= 35; rr++) {
      const name = txt('AJ' + rr); if (!name) continue;
      const a = get('AN' + rr), b2 = get('AP' + rr);
      const f = (v) => v == null || v === '' ? '' : typeof v !== 'number' ? String(v) : rr <= 13 ? fmtInt(v) : (v * 100).toFixed(2) + '%';
      if (a == null && b2 == null) { tb.append(el('tr', { class: 'sim-st-h' }, el('th', { colspan: '3', scope: 'colgroup', text: name }))); continue; }
      const ch = f(a) !== f(b2);
      // 바뀐 줄: 수치가 오르면 빨강, 내리면 파랑(숫자가 아니면 굵게만)
      const dir = ch && typeof a === 'number' && typeof b2 === 'number' ? dirOf(b2 - a, 0) : '';
      tb.append(el('tr', { class: ch ? 'chg' : '' }, el('th', { scope: 'row', text: name }), el('td', { text: f(a) }), el('td', { class: dir, text: f(b2) })));
    }
    det.append(el('table', { class: 'sim-st' }, el('thead', null, el('tr', null, el('th', { scope: 'col', text: '스탯' }), el('th', { scope: 'col', text: '교체 전' }), el('th', { scope: 'col', text: '교체 후' }))), tb));
    r.append(det);
  }
  // 켠 섹션에서 아직 안 고른 칸
  function missing() {
    const out = [];
    for (const sec of SECS) {
      if (!sec.on || st[sec.on] !== true || !REQ[sec.id] || (sec.sw && !APP.swOn())) continue;
      const names = REQ[sec.id].filter(([c]) => st[c] === '' || st[c] == null).map(([, n]) => n);
      if (names.length) out.push(`${sec.t}: ${names.join(', ')}`);
    }
    return out;
  }
  function markNeed() {
    const need = new Set();
    for (const sec of SECS) if (sec.on && st[sec.on] === true && REQ[sec.id]) for (const [c] of REQ[sec.id]) if (st[c] === '' || st[c] == null) need.add(c);
    for (const n of document.querySelectorAll('#simForm select[data-sim]')) n.classList.toggle('need', need.has(n.getAttribute('data-sim')));
  }
  // 휴대폰: 결과가 폼 아래라 화면 아래에 한 줄 요약을 띄움(누르면 결과로)
  function paintBar() {
    const bar = $('#simBar'); if (!bar) return;
    const before = num(get('G3')), after = num(get('R12'));
    bar.textContent = '';
    if (!visible() || S.state() !== 'ready') { bar.hidden = true; return; }
    bar.hidden = false;
    const miss = missing().length;
    const d = after != null && before ? after - before : null;
    bar.append(el('span', { class: 'sim-bar-l', text: '바꾸면' }), el('b', { text: miss ? '골라야 할 칸이 있어요' : after != null ? fmtInt(after) : '—' }));
    if (!miss && d != null && Math.abs(d) >= 0.5) bar.append(el('em', { class: d > 0 ? 'up' : 'down', text: sgnPct(d / before) }));
  }
  function paintOpts() {
    const b = $('#simOpts'); if (!b) return;
    b.textContent = '';
    b.append(el('div', { class: 'sim-pair' }, el('span', { class: 'sim-lab', text: '크리·극대 보뎀 치환' }), sel('T7')));
    b.append(chk('N12', '쿨감 계산 제외하기'), el('p', { class: 'av-hint', text: '켜면 평균 데미지 기준 DPS, 끄면 쿨감까지 넣은 대략의 DPS예요. 직업마다 쿨감 효율이 달라서 켜 두는 걸 추천해요(시트 설명)' }));
    const clr = el('button', { type: 'button', class: 'btn sm', text: '모두 지우기' });
    clr.onclick = () => { st = Object.assign(neutral(), { X7: true }); store[stKey] = { c: Object.assign({}, st), t: Date.now() }; save(); renderForm(); paintOpts(); changed(true); };
    b.append(clr);
  }
  let t = 0;
  function changed(full) {
    clearTimeout(t);
    t = setTimeout(() => { compute(); if (full) renderForm(); refill(); markNeed(); paintResult(); paintBar(); }, 150);
  }

  // ---------- 머리말 탭 ----------
  const visible = () => document.body.classList.contains('view-sim');
  async function enter() {
    paintResult();
    const ok = await S.ensure();
    if (!ok) { paintResult(); return; }
    load(); compute(); renderForm(); paintOpts(); refill(); markNeed(); paintResult(); paintBar();
  }
  function setSimView(on) {
    const v = $('#simView'); if (!v) return;
    document.body.classList.toggle('view-sim', on); v.hidden = !on;
    if (!on) { const bar = $('#simBar'); if (bar) bar.hidden = true; }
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
  // 계산기 탭 값이 바뀌면(캐릭터 바꿈 포함) 다시 계산
  APP.onRefresh(() => {
    if (!visible() || S.state() !== 'ready') return;
    const k = APP.key(); if (k !== stKey) { load(); compute(); renderForm(); paintOpts(); refill(); paintResult(); return; }
    changed();
  });
  if (new URLSearchParams(location.search).has('sim')) setSimView(true);
  root.SilSim = { show: () => setSimView(true), state: () => st };
})(window);
