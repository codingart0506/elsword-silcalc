// 소켓 최적화 탭: 실투력 시트 '소켓 최적화'를 그대로 옮김
// 바꿀 소켓을 고르고(지금 옵션·수치), 마법석 기준 수치(방어구 한 칸)를 정하면
// 고른 소켓을 방어구 한 칸 단위로 나눠(무기·무기 아바타는 한 칸이 방어구 두 칸) 한 칸씩 실투력이 가장 많이 오르는 옵션을 차례로 넣음
(function (root) {
  'use strict';
  const APP = root.SilApp;
  if (!APP || typeof document === 'undefined') return;
  const { el, fmtInt } = APP;
  const $ = (s) => document.querySelector(s);
  const LS = 'silcalc.sock.v2';

  // 옵션: 시트 O49:U55(스탯 묶음 = 크리, 극대, 보뎀, 모스뎀, 강렬, 초월)와 AR49:AY55(방어구 한 칸 수치 목록)
  const OPTS = [
    { k: 'crit', t: '크리티컬', s: '크리', vec: [1, 0, 0, 0, 0, 0], vals: [6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5] },
    { k: 'max', t: '극대화', s: '극대', vec: [0, 1, 0, 0, 0, 0], vals: [6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5] },
    { k: 'boss', t: '보뎀', s: '보뎀', vec: [0, 0, 1, 0, 0, 0], vals: [3, 2.5, 2, 1.5, 1.2, 0.9, 0.7, 0.5] },
    { k: 'all', t: '모스뎀', s: '모스뎀', vec: [0, 0, 0, 1, 0, 0], vals: [2, 1.5, 1.2, 0.9, 0.7, 0.5, 0.4, 0.3] },
    { k: 'str', t: '강렬스뎀', s: '강렬', vec: [0, 0, 0, 0, 1, 0], vals: [2.5, 2, 1.6, 1.2, 1, 0.8, 0.6, 0.4] },
    { k: 'brv', t: '초월스뎀', s: '초월', vec: [0, 0, 0, 0, 0, 1], vals: [2.5, 2, 1.6, 1.2, 1, 0.8, 0.6, 0.4] },
    { k: 'both', t: '유강강초', s: '유강강초', vec: [0, 0, 0, 0, 1, 1], vals: [2, 1.5, 1.2, 0.9, 0.7, 0.5, 0.4, 0.3] },
  ];
  const OPT = Object.fromEntries(OPTS.map(o => [o.k, o]));
  // 한 칸마다 고르는 순서(점수가 같으면 앞쪽): 시트 AB:AH = 크리, 극대, 보뎀, 모스뎀, 초월, 강렬, 유강강초
  const PICK = ['crit', 'max', 'boss', 'all', 'brv', 'str', 'both'];
  // 마법석 기준 수치 기본값: 시트 <Main> AI10:AO10
  const DEF_K = { crit: 6, max: 6, boss: 3, all: 2, brv: 2.5, str: 2.5, both: 2 };
  // 계산기 칸: 크리·극대는 스탯창 값이라 점감 전 원래 수치로 더하고 뺌(시트 C440·C418)
  const CELLS = ['C17', 'C19', 'C21', 'C33', 'C29', 'C30'];
  const STAT_NAMES = ['크리티컬', '극대화', '보뎀', '모스뎀', '강렬스뎀', '초월스뎀'];
  // 소켓: 시트 A10:B43(이름·배율). 배율 = 방어구 몇 칸에 해당하는지
  const PARTS = [
    { p: '무기', n: 6, m: 2 }, { p: '상의', n: 5, m: 1 }, { p: '하의', n: 5, m: 1 }, { p: '장갑', n: 5, m: 1 }, { p: '신발', n: 5, m: 1 },
    { p: '무기 아바타', n: 2, m: 2 }, { p: '한벌압', n: 1, m: 1 }, { p: '레압', n: 5, m: 1 },
  ];
  const SOCKS = [];
  for (const P of PARTS) for (let i = 1; i <= P.n; i++) SOCKS.push({ id: P.p + i, p: P.p, i, m: P.m, name: `${P.p} ${i}` });

  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  const fmtN = (v) => String(+(+v).toFixed(2));
  const pctTxt = (v, d = 2) => (v * 100).toFixed(d) + '%';

  // ---------- 저장(세팅마다) ----------
  let all = {};
  try { all = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { all = {}; }
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(all)); } catch (e) { /* 못 남겨도 됨 */ } };
  function cfg() {
    const k = APP.key() || 'default';
    const c = all[k] = all[k] || {};
    c.on = c.on || {}; c.opt = c.opt || {}; c.val = c.val || {};
    if (!c.K) c.K = Object.assign({}, DEF_K);
    return c;
  }
  const Kof = (c, k) => { const v = c.K[k]; return v === '' || v == null ? null : Number(v); };

  // ---------- 계산 ----------
  // 고른 소켓을 뺀 값(base)에서 시작해, 방어구 한 칸씩 가장 많이 오르는 옵션을 넣음(시트 V:AA 누적, AB:AH 점수, AJ 고른 옵션)
  function check(c) {
    const miss = APP.missing ? APP.missing() : [];
    if (miss.length) return { err: '계산기 탭에서 세팅을 먼저 채워 주세요' };
    const cpNow = APP.cpWith({});
    if (!(cpNow > 0)) return { err: APP.swOn && APP.swOn() ? '하의 스위칭 계산을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요' : '계산기 입력을 확인해 주세요' };
    const picked = SOCKS.filter(s => c.on[s.id]);
    for (const s of picked) {
      const o = c.opt[s.id] || '';
      if (!o) return { err: `${s.name} 지금 옵션을 골라 주세요` };
      if (o !== 'none' && !(Number(c.val[s.id]) > 0)) return { err: `${s.name} 지금 수치를 골라 주세요` };
    }
    if (picked.length && !OPTS.some(o => Kof(c, o.k) > 0)) return { err: '추천할 마법석 기준 수치를 하나 이상 골라 주세요' };
    return { cpNow, picked };
  }
  function prep(c, picked) {
    const inp = APP.inputs();
    const w = CELLS.map(a => Number(inp[a]) || 0);
    const raw = CELLS.map((a, i) => APP.rawOf(a, w[i]));
    const rem = [0, 0, 0, 0, 0, 0];
    for (const s of picked) {
      const o = OPT[c.opt[s.id]]; if (!o) continue;
      const v = Number(c.val[s.id]) / 100;
      o.vec.forEach((x, i) => { rem[i] += v * x; });
    }
    const over = (u) => {
      const o = {};
      CELLS.forEach((a, i) => { o[a] = APP.addRaw(a, w[i], u[i] - rem[i]); });
      return o;
    };
    return { w, raw, rem, over };
  }
  async function solve(c, tick) {
    const ck = check(c); if (ck.err) return ck;
    const { cpNow, picked } = ck;
    const N = picked.reduce((a, s) => a + s.m, 0);
    if (!N) return { cpNow, N: 0, picked };
    const P = prep(c, picked);
    if (P.rem.some((x, i) => x > P.raw[i] + 1e-10)) return { err: '고른 소켓 수치 합계가 계산기 스탯보다 커요. 지금 옵션·수치를 확인해 주세요' };
    const score = (u) => APP.cpWith(P.over(u));
    let u = [0, 0, 0, 0, 0, 0];
    const picks = [];
    for (let t = 0; t < N; t++) {
      let best = -Infinity, bk = null, bu = null;
      for (const k of PICK) {
        const K = Kof(c, k); if (K == null || !(K >= 0)) continue;
        const v = OPT[k].vec, cand = u.map((x, i) => x + K / 100 * v[i]);
        const sc = score(cand);
        if (sc > best) { best = sc; bk = k; bu = cand; }
      }
      if (!bk) break;
      u = bu; picks.push(bk);
      if (tick) await tick(t + 1, N);
    }
    const over = P.over(u), cpNew = APP.cpWith(over);
    const cnt = {}; for (const k of picks) cnt[k] = (cnt[k] || 0) + 1;
    return { cpNow, cpNew, N, picked, picks, cnt, over, w: P.w, K: Object.fromEntries(OPTS.map(o => [o.k, Kof(c, o.k)])) };
  }

  // 소켓마다 넣는 예: 지금 옵션·수치가 추천과 같으면 그대로 두고, 남은 칸을 무기(두 칸짜리)부터 채움
  function place(c, r) {
    const left = Object.assign({}, r.cnt), out = new Map();
    const take = (s, k) => { left[k] -= s.m; out.set(s.id, { k, v: r.K[k] * s.m }); };
    for (const s of r.picked) {
      const k = c.opt[s.id];
      if (OPT[k] && (left[k] || 0) >= s.m && Math.abs(Number(c.val[s.id]) - r.K[k] * s.m) < 1e-9) take(s, k);
    }
    const rest = r.picked.filter(s => !out.has(s.id)).sort((a, b) => b.m - a.m);
    for (const s of rest) {
      const cur = c.opt[s.id];
      const ks = PICK.filter(k => (left[k] || 0) >= s.m);
      if (ks.length) { take(s, ks.includes(cur) ? cur : ks.sort((a, b) => left[b] - left[a])[0]); continue; }
      // 두 칸짜리인데 같은 옵션이 두 칸 남지 않음: 반반으로 적어 둠
      const ks1 = PICK.filter(k => (left[k] || 0) > 0);
      if (ks1.length >= 2) { const a = ks1[0], b = ks1[1]; left[a]--; left[b]--; out.set(s.id, { split: [a, b] }); }
      else if (ks1.length === 1) { take(s, ks1[0]); }
    }
    return out;
  }

  // ---------- 화면 ----------
  let res = null, stale = true, busy = false, runSeq = 0;
  const optLabel = (k) => k === 'none' ? '해당없음' : (OPT[k] ? OPT[k].t : '');
  function sel(opts, value, label, onchange) {
    const s = el('select', { 'aria-label': label });
    for (const [v, t] of opts) { const o = el('option', { value: v, text: t }); if (String(v) === String(value ?? '')) o.selected = true; s.append(o); }
    s.onchange = () => onchange(s.value);
    return s;
  }
  function changed() { stale = true; res = null; save(); paintResult(); schedule(); }
  function renderForm() {
    const box = $('#skSocks'); if (!box) return;
    const c = cfg();
    box.textContent = '';
    for (const P of PARTS) {
      const list = SOCKS.filter(s => s.p === P.p);
      const onN = list.filter(s => c.on[s.id]).length;
      const allOn = el('input', { type: 'checkbox', 'aria-label': `${P.p} 소켓 전부 바꾸기` });
      allOn.checked = onN === list.length; allOn.indeterminate = onN > 0 && onN < list.length;
      allOn.onchange = () => { for (const s of list) c.on[s.id] = allOn.checked; renderForm(); changed(); };
      const part = el('div', { class: 'sk-part' },
        el('div', { class: 'sk-part-h' },
          el('label', { class: 'sk-chk' }, allOn, el('b', { text: P.p })),
          el('span', { class: 'sk-part-m', text: P.m === 2 ? '한 칸 = 방어구 2칸' : '' })));
      for (const s of list) {
        const on = el('input', { type: 'checkbox', 'aria-label': `${s.name} 바꾸기` }); on.checked = !!c.on[s.id];
        on.onchange = () => { c.on[s.id] = on.checked; renderForm(); changed(); };
        const k = c.opt[s.id] || '';
        const oSel = sel([['', '옵션']].concat(OPTS.map(o => [o.k, o.t]), [['none', '해당없음']]), k, `${s.name} 지금 옵션`, (v) => {
          c.opt[s.id] = v; const o = OPT[v]; c.val[s.id] = o ? o.vals[0] * s.m : ''; c.on[s.id] = !!v; renderForm(); changed();
        });
        const o = OPT[k];
        const vSel = sel([['', o ? '수치' : '-']].concat(o ? o.vals.map(v => [v * s.m, fmtN(v * s.m)]) : []), c.val[s.id], `${s.name} 지금 수치`, (v) => { c.val[s.id] = v === '' ? '' : Number(v); changed(); });
        vSel.disabled = !o;
        part.append(el('div', { class: 'sk-row' + (c.on[s.id] ? ' on' : '') }, el('label', { class: 'sk-chk' }, on, el('span', { text: String(s.i) })), oSel, vSel));
      }
      box.append(part);
    }
    const picked = SOCKS.filter(s => c.on[s.id]);
    const sum = $('#skPickSum'); if (sum) sum.textContent = picked.length ? `${picked.length}칸 선택 · 방어구 기준 ${picked.reduce((a, s) => a + s.m, 0)}칸` : '바꿀 소켓을 골라 주세요';
    const kb = $('#skK'); if (kb) {
      kb.textContent = '';
      for (const o of OPTS) {
        kb.append(el('label', { class: 'sk-k' }, el('span', { text: o.t }),
          sel([['', '안 씀']].concat(o.vals.map(v => [v, fmtN(v)])), c.K[o.k], `${o.t} 마법석 기준 수치`, (v) => { c.K[o.k] = v === '' ? '' : Number(v); changed(); })));
      }
    }
  }
  function paintResult() {
    const box = $('#skResult'); if (!box) return;
    box.textContent = '';
    const btn = $('#btnSkRun'); if (btn) { btn.disabled = busy; btn.textContent = busy ? '계산하는 중' : '최적화 계산하기'; }
    if (!res) return;
    if (res.err) { box.append(el('p', { class: 'sk-msg warn', text: res.err })); return; }
    if (!res.N) { box.append(el('p', { class: 'sk-msg', text: '바꿀 소켓을 고르면 추천 배분을 보여 줘요' })); return; }
    const c = cfg(), d = res.cpNew / res.cpNow - 1;
    box.append(el('div', { class: 'sk-cp' },
      el('div', null, el('span', { text: '현재 실투력' }), el('b', { text: fmtInt(res.cpNow) })),
      el('div', null, el('span', { text: '추천 실투력' }), el('b', { text: fmtInt(res.cpNew) })),
      el('div', null, el('span', { text: '변화' }), el('b', { class: d > 5e-6 ? 'up' : d < -5e-6 ? 'down' : '', text: `${d >= 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(2)}%` }))));
    // 추천 배분(방어구 기준 칸 수)
    const t1 = el('table', { class: 'opt-table sk-table' }, el('thead', null, el('tr', null, el('th', { scope: 'col', text: '옵션' }), el('th', { scope: 'col', text: '한 칸' }), el('th', { scope: 'col', text: '추천 칸 수' }), el('th', { scope: 'col', text: '수치 합계' }))));
    const b1 = el('tbody'); t1.append(b1);
    for (const o of OPTS) {
      const K = res.K[o.k], n = res.cnt[o.k] || 0;
      if (K == null && !n) continue;
      b1.append(el('tr', n ? null : { class: 'sk-zero' }, el('th', { scope: 'row', text: o.t }), el('td', { text: K == null ? '안 씀' : fmtN(K) }), el('td', { class: n ? 'opt-best' : '', text: `${n}칸` }), el('td', { text: n ? fmtN(n * K) : '-' })));
    }
    box.append(el('h3', { class: 'sk-h', text: '추천 배분 (방어구 기준 칸 수)' }), t1);
    // 교체 후 스탯
    const t2 = el('table', { class: 'opt-table sk-table' }, el('thead', null, el('tr', null, el('th', { scope: 'col', text: '스탯' }), el('th', { scope: 'col', text: '현재' }), el('th', { scope: 'col', text: '추천' }), el('th', { scope: 'col', text: '변화' }))));
    const b2 = el('tbody'); t2.append(b2);
    CELLS.forEach((a, i) => {
      const now = res.w[i], nw = res.over[a], dd = nw - now;
      if (Math.abs(dd) < 5e-7 && !(i < 3)) return;
      b2.append(el('tr', null, el('th', { scope: 'row', text: STAT_NAMES[i] }), el('td', { text: pctTxt(now) }), el('td', { class: 'opt-best', text: pctTxt(nw) }),
        el('td', { class: dd > 5e-7 ? 'up' : dd < -5e-7 ? 'down' : 'same', text: Math.abs(dd) < 5e-7 ? '-' : `${dd > 0 ? '+' : '−'}${(Math.abs(dd) * 100).toFixed(2)}%p` })));
    });
    box.append(el('h3', { class: 'sk-h', text: '교체 후 스탯 (스탯창)' }), t2);
    // 소켓마다 넣는 예
    const pl = place(c, res), ul = el('ul', { class: 'sk-place' });
    for (const s of res.picked) {
      const a = pl.get(s.id), cur = c.opt[s.id];
      const curT = cur === 'none' ? '빈 칸' : `${optLabel(cur)} ${fmtN(c.val[s.id])}`;
      let nt = '-', same = false;
      if (a && a.split) nt = `${OPT[a.split[0]].t}·${OPT[a.split[1]].t} 반반(두 칸짜리라 한쪽으로 몰아도 돼요)`;
      else if (a) { nt = `${OPT[a.k].t} ${fmtN(a.v)}`; same = a.k === cur && Math.abs(a.v - Number(c.val[s.id])) < 1e-9; }
      ul.append(el('li', same ? { class: 'same' } : null, el('span', { class: 'n', text: s.name }), el('span', { class: 'v', text: same ? `${nt} 그대로` : `${curT} → ${nt}` })));
    }
    box.append(el('h3', { class: 'sk-h', text: '소켓마다 넣는 예' }), ul);
    if (APP.swOn && APP.swOn()) box.append(el('p', { class: 'av-hint', text: '하의 스위칭을 켠 세팅이라 체력 50% 초과·이하 두 구간을 같이 계산했어요' }));
  }
  let schT = 0;
  function schedule() { clearTimeout(schT); if (!visible()) return; schT = setTimeout(run, 500); }
  async function run() {
    if (!visible()) return;
    const my = ++runSeq; busy = true; paintResult();
    const c = cfg();
    let r;
    try {
      r = await solve(c, async (t) => { if (t % 3 === 0) await new Promise(f => setTimeout(f, 0)); if (my !== runSeq) throw new Error('stale'); });
    } catch (e) { if (my !== runSeq) return; console.error(e); r = { err: '계산하다 문제가 생겼어요' }; }
    if (my !== runSeq) return;
    busy = false; res = r; stale = false; paintResult();
  }

  // ---------- 머리말 탭 ----------
  const visible = () => document.body.classList.contains('view-sock');
  function setSkView(on) {
    const v = $('#skView'); if (!v) return;
    document.body.classList.toggle('view-sock', on); v.hidden = !on;
    if (on) {
      document.body.classList.remove('view-avatar', 'view-rank', 'view-admin', 'view-optchg');
      for (const id of ['avView', 'rankView', 'adminView', 'ocView']) { const x = document.getElementById(id); if (x) x.hidden = true; }
      for (const b of document.querySelectorAll('#views button[data-view]')) b.setAttribute('aria-current', b.dataset.view === 'sock' ? 'page' : 'false');
      renderForm(); paintResult(); if (stale || !res) schedule();
      window.scrollTo(0, 0);
    }
  }
  const nav = document.getElementById('views');
  if (nav && $('#skView')) {
    nav.addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) setSkView(b.dataset.view === 'sock'); });
    const b = nav.querySelector('[data-view="sock"]'); if (b) b.hidden = false;
  }
  const rb = $('#btnSkRun'); if (rb) rb.onclick = () => run();
  let lastKey = APP.key();
  APP.onRefresh(() => { const k = APP.key(); if (k !== lastKey) { lastKey = k; if (visible()) renderForm(); } stale = true; res = null; if (visible()) { paintResult(); schedule(); } });
  if (new URLSearchParams(location.search).has('sock')) setSkView(true);

  // 다른 화면(크극 최적화·만크극·아바타 추천)이 쓰는 값: 마법석 기준 수치, 고른 소켓의 지금 옵션별 칸 수(방어구 기준)
  // 보뎀은 방어구 한 칸 3 이상이면 힘트마, 그 밑이면 사냥석으로 셈
  function info() {
    const c = cfg(), K = (k, d) => { const v = Kof(c, k); return v > 0 ? v : d; };
    const picked = SOCKS.filter(s => c.on[s.id] && c.opt[s.id]);
    let units = null;
    if (picked.length) {
      units = { crit: 0, max: 0, boss: 0, boss2: 0 };
      for (const s of picked) {
        const k = c.opt[s.id];
        if (k === 'crit' || k === 'max') units[k] += s.m;
        else if (k === 'boss') units[Number(c.val[s.id]) / s.m >= 3 - 1e-9 ? 'boss' : 'boss2'] += s.m;
      }
    }
    return { v: { crit: K('crit', 6), max: K('max', 6), boss: K('boss', 3), boss2: 2.5 }, units };
  }
  root.SilSock = { info, solve: (c) => solve(c || cfg()), cfg, SOCKS, OPTS, show: () => setSkView(true) };
})(typeof window !== 'undefined' ? window : globalThis);
