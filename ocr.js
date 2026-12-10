/* 화면인식: 캡처(화면 공유/붙여넣기/파일) → 전처리 → Tesseract → 스탯 매칭 */
(function (root) {
  'use strict';

  // 시트 C열 항목 ↔ 게임 상세 능력치 이름(별칭). kind: int(정수) / pct(퍼센트)
  const FIELDS = [
    { cell: 'C11', kind: 'int', names: ['마법 공격력', '물리 공격력'] },
    { cell: 'C12', kind: 'int', names: [], rangeMaxOf: 'C11' },
    { cell: 'C14', kind: 'pct', names: ['적응력'] },
    { cell: 'C15', kind: 'pct', names: ['초적응력'] },
    { cell: 'C17', kind: 'pct', names: ['크리티컬 확률'] },
    { cell: 'C18', kind: 'pct', names: ['크리티컬 데미지'] },
    { cell: 'C19', kind: 'pct', names: ['극대화'] },
    { cell: 'C20', kind: 'pct', names: ['양극화 : 타격/피격 데미지 증가', '양극화'] },
    { cell: 'C21', kind: 'pct', names: ['보스에게 주는 피해 증가'] },
    { cell: 'C22', kind: 'pct', names: ['공격시 추가 지속 피해'] },
    { cell: 'C24', kind: 'pct', names: ['체력 50% 초과인 적 공격시 데미지 증가', '체력 50% 초과 적 공격시 데미지'] },
    { cell: 'C25', kind: 'pct', names: ['체력 50% 이하인 적 공격시 데미지 증가', '체력 50% 이하 적 공격시 데미지'] },
    { cell: 'C26', kind: 'pct', names: ['체력 100% 이하인 적 공격시 데미지 증가', 'HP 100% 이하 적 공격시 데미지'] },
    { cell: 'C29', kind: 'pct', names: ['강렬한 스킬 데미지 증가'] },
    { cell: 'C30', kind: 'pct', names: ['초월한 스킬 데미지 증가'] },
    { cell: 'C31', kind: 'pct', names: ['강렬한 스킬 재사용 시간 감소'] },
    { cell: 'C32', kind: 'pct', names: ['초월한 스킬 재사용 시간 감소'] },
    { cell: 'C33', kind: 'pct', names: ['모든 스킬 데미지 증가'] },
    { cell: 'C34', kind: 'pct', names: ['스킬 사용시 재사용 시간 초기화 확률'] },
    { cell: 'C35', kind: 'pct', names: ['동작속도'] },
    // 계산에 안 쓰는 항목: 비슷한 이름으로 잘못 붙지 않도록 먼저 걸러냄
    { cell: null, names: ['HP', '경험치 획득량 증가', 'ED 획득량 증가', '아이템 드랍률 증가', '일반 몬스터에게 주는 피해 증가',
      '이동속도', '데미지 감소', '보스에게 받는 피해 감소', '전투력', '수비력', '공명도',
      // '즐겨찾기만 보기'를 끈 전체 상세 스탯 창에만 나오는 줄: 특히 '강인한'은 '강렬한'과 비슷해서 먼저 걸러야 함
      '물리 방어력', '마법 방어력', '적 물리 방어력 무시', '적 마법 방어력 무시', '추가 데미지', '더블 어택',
      '일반 커맨드 공격 데미지 증가', '액티브 스킬 데미지 증가', '액티브 스킬 재사용 시간 감소',
      '강인한 스킬 데미지 증가', '강인한 스킬 재사용 시간 감소', '하이퍼 스킬 데미지 증가',
      // 아래쪽 '파티 버프' 칸: 내 스탯이 아님('모든 스킬 데미지 증가'와 끝이 같아서 걸러야 함)
      '파티원의 모든 스킬 데미지 증가', '파티원의 마법 공격력 증가', '파티원의 물리 공격력 증가'] },
  ];

  // ---------- 문자열 정규화 / 유사도 ----------
  const NUMKO = { '10': '십', '20': '이십', '30': '삼십', '40': '사십', '50': '오십', '60': '육십', '70': '칠십', '80': '팔십', '90': '구십', '100': '백' };
  const hpTok = (t) => String(t).replace(/(?:(?:체\s*[력럭렉]|HP|hp)\s*)?(\d)\s*(\d)?\s*(\d)?\s*[%％]\s*(초\s*과|이\s*하)(?=\s*[인적])/g, (m, d1, d2, d3, w) => '체력' + (NUMKO[d1 + (d2 || '') + (d3 || '')] || (d1 + (d2 || '') + (d3 || ''))) + w.replace(/\s/g, ''));
  const HPRE = /체력(십|이십|삼십|사십|오십|육십|칠십|팔십|구십|백|\d+)(초과|이하)/;
  function norm(s) {
    return String(s)
      .replace(/대미지/g, '데미지')
      .replace(/(?:(?:체\s*[력럭렉]|HP|hp)\s*)?(\d)\s*(\d)?\s*(\d)?\s*[%％]\s*(초\s*과|이\s*하)(?=\s*[인적])/g, (m, d1, d2, d3, w) => '체력' + (NUMKO[d1 + (d2 || '') + (d3 || '')] || (d1 + (d2 || '') + (d3 || ''))) + w.replace(/\s/g, ''))
      .replace(/[\s:：·•.,'"`|_\-–—()\[\]{}<>]/g, '')
      .replace(/[^가-힣A-Za-z0-9/]/g, '')
      .toUpperCase();
  }
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  // 라벨 후보 문자열 s 의 "끝부분"이 이름 name 과 얼마나 닮았는지 (0~1)
  function suffixScore(s, name) {
    if (!s || !name) return 0;
    if (s.endsWith(name)) return 1 + name.length / 100; // 긴 이름 우선(초적응력 > 적응력)
    let best = 0;
    for (let k = Math.max(1, name.length - 2); k <= name.length + 2; k++) {
      if (k > s.length) break;
      const tail = s.slice(s.length - k);
      const sc = 1 - lev(tail, name) / Math.max(tail.length, name.length);
      if (sc > best) best = sc;
    }
    return best;
  }
  const NORM_NAMES = FIELDS.map(f => ({ f, names: f.names.map(norm) }));
  function matchField(label) {
    const s = norm(label);
    const ls = HPRE.exec(s);
    let best = null;
    for (const { f, names } of NORM_NAMES) for (const nm of names) {
      const ns = HPRE.exec(nm);
      if ((ls || ns) && (!ls || !ns || ls[0] !== ns[0])) continue;
      const sc = suffixScore(s, nm);
      // '파티원의 …' 줄은 이름 앞이 '파티원의'라서 건너뜀(글자가 조금 틀려 읽혀도)
      if (f.cell && /파티|티원|원의|원외/.test(s.slice(Math.max(0, s.length - nm.length - 4), Math.max(0, s.length - nm.length)))) continue;
      const need = nm.length <= 3 ? 0.99 : nm.length <= 5 ? 0.75 : 0.68;
      if (sc >= need && (!best || sc > best.score)) best = { field: f, score: sc };
    }
    return best;
  }

  // ---------- 숫자 ----------
  const NUM_RE = /(\d{1,3}(?:[,.]\d{3})+(?![\d])|\d+(?:[.,]\d+)?)\s*(%|％)?/g;
  function toValue(raw, pctSign, kind) {
    let s = raw;
    if (kind === 'int') {
      s = s.replace(/[,.](?=\d{3}(\D|$))/g, '');
      const n = parseInt(s.replace(/[^\d]/g, ''), 10);
      return Number.isFinite(n) ? n : null;
    }
    s = s.replace(',', '.');
    // 소수점을 놓친 경우("73.70%" → "7370%"): 이 창의 % 수치는 늘 소수 둘째 자리까지 표시
    if (pctSign && /^\d{3,}$/.test(s)) s = s.slice(0, -2) + '.' + s.slice(-2);
    // '%'를 '96'·'9'로 잘못 읽은 경우: 게임은 소수 둘째 자리까지만 표시
    if (!pctSign) { const m = /^(\d+)\.(\d{2})\d+$/.exec(s); if (m) s = m[1] + '.' + m[2]; }
    let n = parseFloat(s);
    if (!Number.isFinite(n)) return null;
    return +(n / 100).toFixed(6);
  }

  // 한 줄 텍스트 → [{label, raw, pct, rangeMax}]
  function splitPairs(text) {
    // 라벨 내부 숫자(50%, 100%)는 미리 치환해 숫자로 오인하지 않게 함
    const t = hpTok(text);
    const out = []; let last = 0; let m;
    NUM_RE.lastIndex = 0;
    while ((m = NUM_RE.exec(t))) {
      const label = t.slice(last, m.index);
      const item = { label, raw: m[1], pct: !!m[2], idx: m.index };
      // 범위 "12,345 ~ 67,890"
      const after = t.slice(NUM_RE.lastIndex);
      const rm = /^\s*[~∼〜\-–]\s*(\d{1,3}(?:[,.]\d{3})+|\d+)/.exec(after);
      if (rm) { item.rangeMax = rm[1]; NUM_RE.lastIndex += rm[0].length; }
      out.push(item);
      last = NUM_RE.lastIndex;
    }
    return out;
  }

  // 상세 스탯 창의 한 줄에 나란히 있는 두 칸(왼쪽, 오른쪽). 마우스 커서가 이름을 가렸을 때 옆 칸으로 추정
  const ROW_PAIRS = [['C14', 'C15'], ['C17', 'C18'], ['C19', 'C20'], ['C29', 'C30'], ['C31', 'C32'], ['C33', 'C34']];
  const RIGHT_OF = {}, LEFT_OF = {};
  for (const [l, r] of ROW_PAIRS) { RIGHT_OF[l] = r; LEFT_OF[r] = l; }
  const FIELD_OF = {};
  for (const f of FIELDS) if (f.cell) FIELD_OF[f.cell] = f;

  // 체력 조건 세 줄(50% 초과 / 50% 이하 / 100% 이하): 이름의 50%·100%가 깨져 읽혀도 '초과·이하'와 줄 순서로 칸을 정함
  function parseHpRows(rows) {
    const cand = [];
    rows.forEach((r, i) => {
      const t = String(r.text);
      if (!/공\s*격|데\s*미\s*지/.test(t)) return;
      const over = /[초조]\s*[과괴]/.test(t), under = /이\s*[하히]\s*[인일적]/.test(t);
      if (!over && !under && !/적\s*공\s*격/.test(t)) return;
      const ms = [...t.matchAll(/(\d{1,3}[.,]\d{2})\s*[%％]?/g)];
      if (!ms.length) return;
      const m = ms[ms.length - 1], value = toValue(m[1], true, 'pct');
      if (value === null || value > 5) return;
      const head = t.slice(0, m.index);
      const cell = over && !under ? 'C24' : !under ? null : /1\s*[0Oo]\s*[0Oo]|백/.test(head) ? 'C26' : 'C25';
      cand.push({ i, cell, value, text: t.trim(), conf: r.conf, raw: m[1] });
    });
    const out = {};
    // 세 줄이 연달아 있으면 순서대로(초과 → 이하 → 100% 이하)
    for (let k = 0; k + 2 < cand.length; k++) {
      const a = cand[k], b = cand[k + 1], c = cand[k + 2];
      if (b.i - a.i <= 2 && c.i - b.i <= 2) {
        ['C24', 'C25', 'C26'].forEach((cell, j) => { const x = [a, b, c][j]; out[cell] = Object.assign({}, x, { cell, strong: true }); });
        return out;
      }
    }
    for (const x of cand) if (x.cell && !out[x.cell]) out[x.cell] = Object.assign({}, x);
    return out;
  }

  // 행 목록 → 항목별 인식값
  // 공격력 줄 이름에 남은 '물리'/'마법'(커서에 일부 가려져도 이 두 글자는 보통 남음)
  const atkKind = (s) => { const t = norm(s || ''); return /마법/.test(t) ? '마법' : /물리/.test(t) ? '물리' : null; };
  // % 칸이 가질 수 있는 최댓값(넘으면 잘못 읽은 값)
  const MAXV = { C14: 1, C15: 1, C17: 1, C19: 1, C20: 1, C24: 2, C25: 2, C26: 2, C31: 1, C32: 1, C34: 1 };
  function parseRows(rows) {
    const found = {}, atk = [], guess = [];
    const put = (cell, value, info) => {
      if (value === null) return;
      if (cell === 'C11') atk.push(Object.assign({ cell, value }, info));
      if (!found[cell] || info.score > found[cell].score) found[cell] = Object.assign({ cell, value }, info);
    };
    for (const row of rows) {
      const conf = row.conf != null ? row.conf : 100;
      const items = [];
      let pending = '';
      for (const p of splitPairs(row.text)) {
        const label = (pending + p.label);
        const mf = matchField(label);
        // 숫자 바로 앞에 %가 붙어 있으면(커서가 숫자를 가려 '6'을 '%'로 읽는 등) 그 값은 믿지 않음
        // '159781~195740'처럼 범위로 읽힌 숫자는 스탯 값이 아님(공격력 범위 창이 옆 칸 줄과 겹쳐 '물리 공격력 159781~195740'로 읽히는 등)
        items.push({ p, mf, label, bad: /[%％]\s*$/.test(p.label) || p.rangeMax != null });
        if (mf) pending = '';
        else {
          // 숫자가 라벨 일부였을 수 있음(예: 오인식) → 다음 숫자 라벨에 이어붙임
          pending = label + p.raw;
          if (pending.length > 40) pending = pending.slice(-40);
        }
      }
      // 이름과 값 사이 잡티가 숫자로 읽힌 경우("…재사용 시간 감소 4 34.00%"): % 칸인데 이름 바로 뒤 숫자가 %도 소수점도 없는
      // 한두 자리 수이고, 바로 뒤에 이름 없이 'xx.xx%' 값이 붙어 있으면 그 둘을 한 값으로 봄.
      // 앞자리가 떨어져 읽힌 것("8 4.80%" → 84.80%)일 수도 있어서, 이어 붙인 값이 말이 되면(정수부 세 자리 이하, 칸 최댓값 이하) 이어 붙이고 아니면 뒤 값만 씀
      for (let i = 0; i + 1 < items.length; i++) {
        const a = items[i], b = items[i + 1];
        if (!a.mf || !a.mf.field.cell || a.mf.field.kind !== 'pct' || a.p.pct || !/^\d{1,2}$/.test(a.p.raw)) continue;
        if (b.mf || !b.p.pct || !/^\d{1,3}[.,]\d{2}$/.test(b.p.raw) || /[가-힣A-Za-z]/.test(b.p.label)) continue;
        const joined = a.p.raw + b.p.raw, jv = toValue(joined, true, 'pct'), mx = MAXV[a.mf.field.cell];
        const useJoin = /^\d{1,3}[.,]/.test(joined) && jv !== null && (mx == null || jv <= mx);
        a.p = Object.assign({}, b.p, { raw: useJoin ? joined : b.p.raw });
        a.fixed = true; b.bad = true;
      }
      // % 칸 값은 늘 'xx.xx%'로 찍힘: %도 소수점도 없는 한두 자리 숫자만 남았으면(가려진 칸의 잡티 '적응력 . 1 예 …') 값으로 안 씀
      for (const it of items) if (!it.fixed && !it.p.pct && /^\d{1,2}$/.test(it.p.raw) && (!it.mf || it.mf.field.kind === 'pct')) it.bad = true;
      const cellOf = (it) => it.mf ? it.mf.field.cell : null;
      const baseScore = (it) => { const f = it.mf.field; let sc = it.mf.score * (0.5 + conf / 200); if (f.kind === 'pct' && !it.p.pct) sc *= 0.85; if (it.fixed) sc *= 0.9; return sc; };
      const take = (it, cell, sc, how) => { it.as = cell; it.sc = sc; it.how = how; };
      for (const it of items) if (it.mf && it.mf.field.cell && !it.bad) take(it, it.mf.field.cell, baseScore(it));
      // 1) 같은 줄에 같은 항목이 두 번(커서가 '초'를 가린 '초적응력' → '적응력'): 짝 칸으로
      for (let i = 0; i + 1 < items.length; i++) {
        const a = items[i], b = items[i + 1], c = cellOf(a);
        if (!c || c !== cellOf(b)) continue;
        if (RIGHT_OF[c]) take(b, RIGHT_OF[c], baseScore(b) * 0.9, 'pair');
        else if (LEFT_OF[c]) take(a, LEFT_OF[c], baseScore(a) * 0.9, 'pair');
      }
      // 2) 한쪽 이름만 읽히고 옆 칸 이름이 가려졌을 때: 옆 칸 값으로 추정(이름으로 찾은 값이 없을 때만 씀)
      const weak = (it) => !it.mf || (it.mf.score < 0.95 && !it.as);
      const fits = (it, cell) => !it.bad && (FIELD_OF[cell].kind === 'pct' ? it.p.pct : !it.p.pct);
      items.forEach((it, i) => {
        const c = it.as || cellOf(it); if (!c || !it.mf || it.mf.score < 0.9) return;
        if (RIGHT_OF[c]) for (let j = i + 1; j < items.length; j++) {
          const o = items[j]; if (!weak(o)) break;
          if (fits(o, RIGHT_OF[c])) { guess.push({ cell: RIGHT_OF[c], it: o, score: baseScore(it) * 0.8, row }); break; }
        }
        if (LEFT_OF[c]) for (let j = i - 1; j >= 0; j--) {
          const o = items[j]; if (!weak(o)) break;
          if (fits(o, LEFT_OF[c])) { guess.push({ cell: LEFT_OF[c], it: o, score: baseScore(it) * 0.8, row }); break; }
        }
      });
      // 3) 공격력 이름이 일부 가려진 경우: '물리'/'마법'이 남아 있고 % 없는 큰 정수
      for (const it of items) {
        if (it.as || it.bad || it.p.pct) continue;
        const t = norm(it.label);
        if (/물리|마법/.test(t) && !/타입|범위/.test(t)) { const v = toValue(it.p.raw, false, 'int'); if (v >= 1000) guess.push({ cell: 'C11', it, value: v, score: 0.6, row }); }
      }
      for (const it of items) {
        if (!it.as) continue;
        const f = FIELD_OF[it.as];
        const v = toValue(it.p.raw, it.p.pct, f.kind);
        put(it.as, v, { score: it.sc, text: row.text.trim(), conf, label: f.names[0] || f.cell, guessed: !!it.how, kind: it.as === 'C11' ? atkKind(it.label) : undefined, raw: it.p.raw });
        if (it.p.rangeMax && it.as === 'C11') put('C12', toValue(it.p.rangeMax, false, 'int'), { score: it.sc, text: row.text.trim(), conf, label: '극대화 범위 최댓값' });
      }
    }
    for (const g of guess) {
      if (found[g.cell]) continue;
      const f = FIELD_OF[g.cell];
      const v = g.value != null ? g.value : toValue(g.it.p.raw, g.it.p.pct, f.kind);
      if (v === null) continue;
      if (g.cell === 'C11') { atk.push({ cell: 'C11', value: v, score: g.score, text: g.row.text.trim(), conf: g.row.conf, label: f.names[0], guessed: true, kind: atkKind(g.it.label) }); continue; }
      found[g.cell] = { cell: g.cell, value: v, score: g.score, text: g.row.text.trim(), conf: g.row.conf, label: f.names[0] || f.cell, guessed: true, raw: g.it.p.raw };
    }
    // 체력 조건 세 줄은 따로 한 번 더 확인: 못 찾은 칸은 채우고, 세 줄을 순서로 확실히 찾았으면 그 값을 씀
    const hp = parseHpRows(rows);
    for (const cell of ['C24', 'C25', 'C26']) {
      const h = hp[cell]; if (!h) continue;
      const cur = found[cell];
      if (cur && !h.strong) continue;
      if (cur && cur.value === h.value) continue;
      found[cell] = { cell, value: h.value, score: cur ? Math.max(cur.score, 0.9) : 0.9, text: h.text, conf: h.conf, label: FIELD_OF[cell].names[0], guessed: !h.strong, raw: h.raw };
    }
    // 물리·마법 공격력이 둘 다 보이면(둘 다 즐겨찾기) 높은 쪽이 주 공격력
    if (atk.length) {
      const top = Math.max(...atk.map(a => a.score));
      const ok = atk.filter(a => a.score >= top * 0.8 || !found.C11);
      found.C11 = ok.reduce((m, a) => (a.value > m.value ? a : m), ok[0]);
    }
    // '크리티컬 확률'의 '확률'이 안 읽혀 '크리티컬 91.84%'만 남은 줄 → 100% 이하면 크리티컬 확률
    if (!found.C17) for (const row of rows) {
      for (const p of splitPairs(row.text)) {
        const lab = norm(p.label);
        if (!/크리티컬$/.test(lab) || /데미지|대미지/.test(lab) || !p.pct) continue;
        const v = toValue(p.raw, true, 'pct');
        if (v !== null && v > 0 && v <= 1) { found.C17 = { cell: 'C17', value: v, score: 0.8, text: row.text.trim(), conf: row.conf, label: '크리티컬 확률', guessed: true, raw: p.raw }; break; }
      }
      if (found.C17) break;
    }
    // 범위를 크게 벗어난 % 값은 버림(소수점을 놓쳐 100배가 된 값 등) — 다른 칸에서 다시 채우도록
    for (const [c, mx] of Object.entries(MAXV)) if (found[c] && found[c].value > mx) delete found[c];
    // 관리자 확인용: 공격력 후보(물리/마법) 목록. 계산기 쪽은 안 씀
    Object.defineProperty(found, 'atk', { value: atk.map(a => ({ value: a.value, score: a.score, kind: a.kind || null })), enumerable: false, configurable: true });
    return found;
  }

  // ---------- 단어 → 행 재구성 (라벨과 값이 멀리 떨어진 표 형태 대응) ----------
  function wordsToRows(words) {
    const ws = words.filter(w => w.text && w.text.trim()).map(w => ({
      text: w.text, conf: w.confidence, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1,
      cy: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0,
    })).sort((a, b) => a.cy - b.cy);
    // 글자 높이 중앙값 기준으로, 세로 중심이 가장 가까운 줄에 붙임(제목줄과 섞이지 않게)
    const hs = ws.map(w => w.h).sort((a, b) => a - b), H = hs.length ? hs[hs.length >> 1] : 10;
    const tol = H * 0.5;
    const rows = [];
    for (const w of ws) {
      let r = null, dmin = Infinity;
      for (const row of rows) { const d = Math.abs(row.cy - w.cy); if (d < dmin) { dmin = d; r = row; } }
      if (r && dmin < tol) { r.items.push(w); r.sum += w.cy; r.cy = r.sum / r.items.length; r.h = Math.max(r.h, w.h); }
      else rows.push({ cy: w.cy, sum: w.cy, h: w.h, items: [w] });
    }
    return rows.sort((a, b) => a.cy - b.cy).map(r => {
      r.items.sort((a, b) => a.x0 - b.x0);
      const conf = r.items.reduce((s, w) => s + w.conf, 0) / r.items.length;
      return { text: r.items.map(w => w.text).join(' '), conf, y: r.cy,
        x0: Math.min(...r.items.map(w => w.x0)), x1: Math.max(...r.items.map(w => w.x1)),
        y0: Math.min(...r.items.map(w => w.y0)), y1: Math.max(...r.items.map(w => w.y1)) };
    });
  }
  // 1차(한글) 인식 단어 중 숫자 단어를, 숫자 전용 2차 인식 결과로 교체/보충
  function boxOverlap(a, b) {
    const ix = Math.max(0, Math.min(a.bbox.x1, b.bbox.x1) - Math.max(a.bbox.x0, b.bbox.x0));
    const iy = Math.max(0, Math.min(a.bbox.y1, b.bbox.y1) - Math.max(a.bbox.y0, b.bbox.y0));
    const areaB = Math.max(1, (b.bbox.x1 - b.bbox.x0) * (b.bbox.y1 - b.bbox.y0));
    return ix * iy / areaB;
  }
  const HANGUL = /[\uAC00-\uD7A3\u3131-\u318E]/;
  // long에서 바로 옆과 같은 숫자 하나를 빼면 short가 되는지(같은 숫자가 둘 붙은 곳을 하나로 읽음)
  function dupDrop(long, short) {
    if (long.length !== short.length + 1) return false;
    for (let i = 1; i < long.length; i++) if (long[i] === long[i - 1] && long.slice(0, i) + long.slice(i + 1) === short) return true;
    return false;
  }
  function mergeDigitPass(w1, w2) {
    const digits = w2.filter(b => /\d/.test(b.text));
    const used = new Set(), out = [];
    for (const a of w1) {
      if (/\d/.test(a.text) && !HANGUL.test(a.text)) {
        const ov = [];
        digits.forEach((b, i) => { if (boxOverlap(a, b) > 0.5) { ov.push(b); used.add(i); } });
        if (ov.length) {
          ov.sort((x, y) => x.bbox.x0 - y.bbox.x0);
          const t2 = ov.map(b => b.text).join('');
          // 살펴보기 창의 ▲▼ 화살표를 숫자 전용 인식이 '4' 따위로 읽는 경우: 1차가 깔끔하면 1차를 믿음
          const d1 = a.text.replace(/\D/g, ''), d2 = t2.replace(/\D/g, '');
          if (/^[\d.,]+%?$/.test(a.text) && d2.length > d1.length && d2.startsWith(d1)) { out.push(a); continue; }
          // 1차가 숫자만 또렷하게(확신 80 이상) 읽었는데 숫자 전용 인식은 확신이 낮게(60 미만) 다른 숫자를 내면 1차를 믿음
          // (예: '111.80%'를 숫자 전용 인식이 '1' 하나를 빠뜨려 '11.80%'(확신 11)로 읽음)
          if (/^[\d.,]+%?$/.test(a.text) && d1 !== d2 && a.confidence >= 80 && Math.min(...ov.map(b => b.confidence)) < 60) { out.push(a); continue; }
          // 숫자 전용 인식이 같은 숫자가 둘 붙은 곳('11', '77')을 하나로 읽은 경우(157711 → 15771): 1차가 숫자만 또렷하게 읽었으면 1차를 믿음
          if (/^[\d.,]+%?$/.test(a.text) && a.confidence >= 70 && dupDrop(d1, d2)) { out.push(a); continue; }
          out.push(Object.assign({}, a, { text: t2, confidence: Math.min(...ov.map(b => b.confidence)) }));
          continue;
        }
      }
      out.push(a);
    }
    digits.forEach((b, i) => {
      if (!used.has(i) && !w1.some(a => HANGUL.test(a.text) && boxOverlap(b, a) > 0.3)) out.push(b);
    });
    return out;
  }
  function collectWords(data) {
    if (data.words && data.words.length) return data.words;
    const out = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) out.push(w);
    return out;
  }

  // ---------- 전체 화면에서 상세 스탯 창 위치 찾기 ----------
  const ANCHORS = ['크리티컬', '극대화', '양극화', '적응력', '강렬한', '초월한', '재사용', '데미지', '피해', '공격력', '스킬', '능력치', '체력', '확률', '동작속도', '획득량'].map(norm);
  function locatePanel(words) {
    const hits = words.filter(w => { const t = norm(w.text); return t.length >= 2 && ANCHORS.some(k => t.includes(k) || (k.length >= 3 && k.includes(t) && t.length >= 2)); })
      .map(w => ({ x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, cx: (w.bbox.x0 + w.bbox.x1) / 2, cy: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 }));
    if (hits.length < 4) return null;
    const hs = hits.map(h => h.h).sort((a, b) => a - b), rowH = hs[hs.length >> 1] * 2.1;
    const R = rowH * 12;
    // 가장 빽빽한 단어에서 시작해 가까운 단어를 이어 붙임
    let seed = 0, best = -1;
    hits.forEach((h, i) => { const n = hits.filter(o => Math.hypot(o.cx - h.cx, o.cy - h.cy) < R).length; if (n > best) { best = n; seed = i; } });
    const inSet = new Set([seed]); let grew = true;
    while (grew) {
      grew = false;
      hits.forEach((h, i) => { if (!inSet.has(i) && [...inSet].some(j => Math.abs(hits[j].cx - h.cx) < R && Math.abs(hits[j].cy - h.cy) < rowH * 4)) { inSet.add(i); grew = true; } });
    }
    const set = [...inSet].map(i => hits[i]);
    if (set.length < 4) return null;
    const x0 = Math.min(...set.map(h => h.x0)), x1 = Math.max(...set.map(h => h.x1));
    const y0 = Math.min(...set.map(h => h.y0)), y1 = Math.max(...set.map(h => h.y1));
    const W = x1 - x0;
    // 상세 스탯 창은 폭이 줄 높이의 약 24배·높이 약 23배로 일정함 → 이름이 덜 잡혀도 오른쪽 칸·아래 줄이 잘리지 않게
    return { x: x0 - W * 0.06 - rowH, y: y0 - rowH * 2.5, w: Math.max(W * 1.45 + rowH, rowH * 28), h: Math.max((y1 - y0) + rowH * 5, rowH * 24) };
  }

  // ---------- 브라우저 전용 ----------
  const SMALL_PITCH = 19; // 상세 스탯 줄 간격(원본 px)이 이보다 작으면 '글자가 작은 사진'
  const isBrowser = typeof document !== 'undefined';
  function preprocess(src, rect, opts) {
    opts = opts || {};
    const r = rect || { x: 0, y: 0, w: src.width, h: src.height };
    const scale = opts.scale || (r.h < 900 ? Math.min(3, 1800 / Math.max(r.h, 1)) : 1.5);
    const c = document.createElement('canvas');
    c.width = Math.round(r.w * scale); c.height = Math.round(r.h * scale);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    let sum = 0; const n = d.length / 4; const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // 컬러 글자(노랑·초록 수치)도 살리도록 채널 최댓값 사용
      const v = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      lum[i] = v; sum += v;
    }
    const mean = sum / n, dark = mean < 128;
    // 밝기 분포로 대비 늘리기
    const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[lum[i] | 0]++;
    let lo = 0, hi = 255, acc = 0;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.02) { lo = i; break; } }
    acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.01) { hi = i; break; } }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < n; i++) {
      let v = (lum[i] - lo) / span * 255; v = v < 0 ? 0 : v > 255 ? 255 : v;
      if (dark) v = 255 - v; // 검은 바탕 흰 글씨 → 흰 바탕 검은 글씨
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    c._scale = scale;
    return c;
  }

  // 1차: 한글 라벨(kor, PSM 6) / 2차: 숫자 전용(eng + 화이트리스트, PSM 11)
  let workersP = null;
  function baseUrl(p) { return new URL(p, document.baseURI).href; }
  function getWorkers(onProgress) {
    if (!workersP) {
      const T = root.Tesseract;
      if (!T) return Promise.reject(new Error('OCR 라이브러리를 불러오지 못했어요'));
      // 직접 호스팅판: 엔진·학습 데이터를 jsDelivr에서 받음(브라우저가 캐시)
      if (root.SIL_CDN) {
        const o = (tag) => ({ logger: (m) => onProgress && onProgress(Object.assign({ tag }, m)) });
        workersP = Promise.all([
          T.createWorker(['kor'], 1, o('kor')).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; }),
          T.createWorker(['eng'], 1, o('eng')).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789.,%~' }); return w; }),
        ]).catch((e) => { workersP = null; throw e; });
        return workersP;
      }
      // 학습 데이터는 .js 파일(base64)로 두고, 워커 안에서 fetch를 가로채 넘겨줌
      // (.gz 파일을 못 올리는 호스팅에서도 동작)
      const base = baseUrl('vendor/');
      const wrap = [
        'self.SIL_BASE=' + JSON.stringify(base) + ';',
        'const _fetch=self.fetch.bind(self);',
        'self.fetch=async function(u,o){const m=/\\/(\\w+)\\.traineddata(\\.gz)?$/.exec(String(u));',
        ' if(m){importScripts(self.SIL_BASE+"lang/"+m[1]+".js");const s=atob(self.SIL_TD[m[1]]);delete self.SIL_TD[m[1]];',
        ' const a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Response(a);}',
        ' return _fetch(u,o);};',
        'importScripts(self.SIL_BASE+"worker.min.js");',
      ].join('\n');
      const workerPath = URL.createObjectURL(new Blob([wrap], { type: 'text/javascript' }));
      const opt = (tag) => ({
        workerPath, workerBlobURL: false, corePath: baseUrl('vendor/core/'), langPath: baseUrl('vendor/lang'),
        gzip: true, cacheMethod: 'none', logger: (m) => onProgress && onProgress(Object.assign({ tag }, m)),
      });
      workersP = Promise.all([
        T.createWorker(['kor'], 1, opt('kor')).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; }),
        T.createWorker(['eng'], 1, opt('eng')).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789.,%~' }); return w; }),
      ]).catch((e) => { workersP = null; throw e; });
    }
    return workersP;
  }
  // src: 원본 캔버스, rect: 사용자가 고른 영역(없으면 자동으로 능력치 창을 찾음)
  async function recognize(src, rect, onProgress, opts) {
    opts = opts || {};
    const [A, B] = await getWorkers(onProgress);
    let used = rect || null, auto = false, allRows = [];
    if (!used && src.width * src.height > 700 * 500) {
      onProgress && onProgress({ tag: 'kor', status: '능력치 창 찾는 중', progress: 0 });
      const s1 = Math.min(1.5, 2600 / src.width);
      const pre1 = preprocess(src, null, { scale: s1 });
      await A.setParameters({ tessedit_pageseg_mode: '11' });
      try {
        const r0 = await A.recognize(pre1, {}, { blocks: true });
        const w0 = collectWords(r0.data);
        allRows = wordsToRows(w0);
        const loc = locatePanel(w0);
        if (loc) {
          const x = Math.max(0, loc.x / s1), y = Math.max(0, loc.y / s1);
          used = { x, y, w: Math.min(src.width - x, loc.w / s1), h: Math.min(src.height - y, loc.h / s1) };
          auto = true;
        }
      } finally { await A.setParameters({ tessedit_pageseg_mode: '6' }); }
    }
    const pre = preprocess(src, used, opts.scale ? { scale: opts.scale } : null);
    const [r1, r2] = await Promise.all([A.recognize(pre, {}, { blocks: true, text: true }), B.recognize(pre, {}, { blocks: true })]);
    const words = mergeDigitPass(collectWords(r1.data), collectWords(r2.data));
    const rows = wordsToRows(words);
    const found = parseRows(rows);
    // 글자 크기: 상세 스탯 줄 사이 간격(원본 사진 px). 게임 화면 1920 기준 약 27px, 1366이면 19px쯤
    const ys = rows.filter(r => /\d+[.,]\d\d\s*%/.test(r.text)).map(r => r.y).sort((a, b) => a - b);
    const gaps = []; for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > 2) gaps.push(ys[i] - ys[i - 1]);
    gaps.sort((a, b) => a - b);
    const pitch = gaps.length >= 3 ? gaps[gaps.length >> 1] / pre._scale : null;
    let atkAll = found.atk || [];
    const atkOf = () => atkAll.map(a => a.value).concat(found.C11 ? [found.C11.value] : []).filter(v => v > 0);
    let rng = findRangeMax(rows, atkOf()) || findRangeMax(allRows, atkOf());
    // 공격력 설명 창(범위)이 상세 스탯 창 위에 떠 있는데 전체 화면 읽기에서 글자가 깨진 경우: 창 위쪽을 넓혀 다시 읽으면 읽힘
    const tipHint = !rng && allRows.some(r => /범[^\d]{0,8}위|베\s*이\s*스\s*가/.test(String(r.text)));
    let upRng = null;
    // 창 위치를 짧게 잡아 위쪽(공격력·적응력) 또는 아래쪽(스킬 칸) 줄이 잘린 경우: 잘린 쪽만 넓혀 한 번 더 읽고 빈 칸만 채움
    // ('즐겨찾기만 보기'를 끈 전체 창은 줄이 많아 창이 길고, 공격력 설명 창이 창 윗부분을 덮기도 함)
    if (auto && used) {
      const ext = [];
      if (!found.C11 || !found.C14 || tipHint) ext.push({ y: used.y - used.h * 0.35, h: used.h * 0.8, up: true });
      if (['C29', 'C30', 'C31', 'C32', 'C33'].some(c => !found[c])) ext.push({ y: used.y + used.h * 0.5, h: used.h * 0.8 });
      for (const e of ext) {
        const y = Math.max(0, e.y), h = Math.min(src.height - y, e.h + Math.min(0, e.y));
        if (h < used.h * 0.2) continue;
        const r2 = await recognize(src, { x: used.x, y, w: used.w, h }, null, { noVerify: true });
        for (const [k, f] of Object.entries(r2.found)) if (!found[k] && k !== 'C12') found[k] = f;
        if (e.up && r2.found.C12) upRng = { value: r2.found.C12.value, text: r2.found.C12.text };
        atkAll = atkAll.concat(r2.atk || []);
      }
    }
    // 창 안 가운데 줄을 못 읽은 경우(예: 옆에 붙은 다른 창 글자와 줄이 섞여 '극대화'가 'ㅋ 대 화'로 깨짐):
    // 상세 스탯 창 폭만큼만 잘라 읽기, 배율 1.35배·1.7배로 읽기를 차례로 해 보고, 두 번 같은 값이 나온 칸만 채움
    // (한 번만 읽힌 값은 앞자리가 빠지는 등 틀릴 수 있어서 안 씀). 대부분 칸을 읽었을 때만(상세 스탯 창이 맞을 때)
    if (auto && used && !opts.noVerify) {
      const CORE = ['C11', 'C14', 'C15', 'C17', 'C18', 'C19', 'C20', 'C21', 'C22', 'C24', 'C25', 'C26', 'C29', 'C30', 'C31', 'C32', 'C33'];
      let miss = CORE.filter(c => !found[c]);
      if (miss.length && CORE.length - miss.length >= 8) {
        onProgress && onProgress({ tag: 'kor', status: '빠진 칸을 한 번 더 읽는 중', progress: 0 });
        const eq = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
        const plan = [];
        if (pitch && used.w > pitch * 26.5) plan.push([{ x: used.x, y: used.y, w: pitch * 26, h: used.h }, null]); // 창 폭 ≈ 줄 간격 23~24배
        plan.push([used, pre._scale * 1.35], [used, pre._scale * 1.7]);
        const reads = [], tight = plan[0][1] === null;
        for (const [rect, sc] of plan) {
          const r5 = await recognize(src, rect, null, sc ? { scale: sc, noVerify: true } : { noVerify: true });
          reads.push(r5.found); atkAll = atkAll.concat(r5.atk || []);
          if (reads.length < 2) continue;
          for (const k of miss) {
            // 창 폭만 잘라 읽은 값(원래 배율)이 있으면 그 값과 같은 값만 씀: 흐린 사진은 배율을 키우면 앞자리를 똑같이 빼먹기도 해서(30.50% → 0.50%)
            const vals = (tight ? (reads[0][k] ? [reads[0][k]] : []) : reads.map(f => f[k]).filter(Boolean));
            const others = reads.slice(tight ? 1 : 0).map(f => f[k]).filter(Boolean);
            const hit = vals.find(a => (tight ? others : vals).filter(b => b !== a && eq(a.value, b.value)).length >= 1);
            if (hit) found[k] = Object.assign({}, hit, { score: Math.min(hit.score, 0.79), refill: true }); // '확인 필요'로 보이게
          }
          miss = miss.filter(c => !found[c]);
          if (!miss.length) break;
        }
      }
    }
    Object.defineProperty(found, 'atk', { value: atkAll, enumerable: false, configurable: true });
    const atkV = atkOf();
    if (!rng) rng = findRangeMax(rows, atkV) || findRangeMax(allRows, atkV);
    // 위쪽을 다시 읽어 찾은 범위: 최댓값은 공격력의 1~3배쯤
    if (!rng && upRng && (!atkV.length || atkV.some(k => upRng.value >= k * 0.95 && upRng.value <= k * 3))) rng = upRng;
    if (rng) found.C12 = { cell: 'C12', value: rng.value, score: 1, conf: 90, text: rng.text, label: '극대화 범위 최댓값' };
    else delete found.C12;
    // 범위 창에 적힌 쪽(물리/마법) 공격력이 범위와 안 맞으면(자리 하나를 빠뜨리거나 더 읽어 10배쯤 차이) '확인 필요'로 낮춤.
    // 공격력 칸은 범위 창 쪽 공격력을 씀(높은 쪽을 고르는데, 주 공격력을 잘못 읽어 낮게 나오면 반대 공격력이 들어가서)
    if (rng) {
      const rk = /마\s*법/.test(rng.text) ? '마법' : /물\s*리/.test(rng.text) ? '물리' : null;
      const fit = (v) => rng.value >= v * 0.95 && rng.value <= v * 3;
      // '살펴보기' 창은 숫자 뒤에 ▲▼(내 스탯과 비교)가 붙는데, 이걸 숫자로 읽어 공격력 끝에 한 자리가 더 붙는 경우(138710▲ → 1387104):
      // 범위와 안 맞고 끝자리를 떼면 맞으면 뗀 값을 씀('확인 필요')
      const cut = (a) => a && (!rk || !a.kind || a.kind === rk) && !fit(a.value) && a.value >= 1e5 && fit(Math.floor(a.value / 10));
      for (const a of atkAll.slice()) if (cut(a)) atkAll.push(Object.assign({}, a, { value: Math.floor(a.value / 10), score: Math.min(a.score, 0.79), cut: true }));
      if (cut(found.C11)) found.C11 = Object.assign({}, found.C11, { value: Math.floor(found.C11.value / 10), score: Math.min(found.C11.score, 0.79), cut: true });
      if (rk) {
        for (const a of atkAll) if (a.kind === rk && !fit(a.value)) a.score = Math.min(a.score, 0.5);
        const mine = atkAll.filter(a => a.kind === rk && fit(a.value)).sort((a, b) => b.score - a.score)[0];
        if (mine && found.C11 && found.C11.kind !== rk) found.C11 = Object.assign({}, found.C11, { value: mine.value, score: Math.min(found.C11.score, mine.score), kind: rk });
        else if (found.C11 && found.C11.kind === rk && !fit(found.C11.value)) found.C11 = Object.assign({}, found.C11, { score: Math.min(found.C11.score, 0.5) });
        // 범위 쪽(물리/마법) 공격력을 못 찾았는데, 공격력 이름이 마우스 커서에 가려 깨진 경우('마 법 공 2 놀 152157'):
        // 같은 줄에서 '마법'/'물리' 바로 뒤(12글자 안)에 오는 큰 정수가 범위와 맞으면 그 값을 씀('확인 필요'로)
        if (!mine && !(found.C11 && found.C11.kind === rk && fit(found.C11.value))) {
          const re = new RegExp((rk === '마법' ? '마\\s*법' : '물\\s*리') + '[^%~∼〜]{0,12}?(?<![\\d.,~∼〜])(\\d{4,7})(?!\\s*[\\d.,%~∼〜\\-–])');
          for (const row of rows) {
            if (/범\s*위/.test(String(row.text))) continue; // 공격력 범위 창 줄은 빼고
            const m = re.exec(String(row.text)); if (!m) continue;
            const v = Number(m[1]);
            if (!fit(v) || v > rng.value) continue;
            found.C11 = { cell: 'C11', value: v, score: 0.79, text: String(row.text).trim(), conf: row.conf, label: rk + ' 공격력', guessed: true, kind: rk, raw: m[1], fromRange: true };
            atkAll.push({ value: v, score: 0.79, kind: rk });
            break;
          }
        }
      }
    }
    // 글자가 작게 찍힌 사진(줄 간격 SMALL_PITCH px 미만, 게임 화면 1366 미만쯤): 숫자를 비슷한 숫자로 잘못 읽기 쉬움.
    // 배율을 바꿔 같은 곳을 한 번 더 읽고, 두 번 값이 다른 칸은 비움(빨간 칸으로 직접 넣게). 매번 똑같이 틀리는 건 못 잡으므로 화면에서 '확인 필요'로도 표시
    const small = pitch !== null && pitch < SMALL_PITCH;
    const doubt = [], cand = {}; // cand: 비운 칸마다 여러 번 읽은 값들(관리자 확인에서 올린 값이 그중 하나인지 봄)
    const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
    // 게임은 %를 소수 둘째 자리까지 보여 줌. 공격력은 범위 최댓값보다 클 수 없음
    const sane = (k, f) => {
      if (!f) return false;
      const pct = FIELD_OF[k] && FIELD_OF[k].kind === 'pct';
      if (pct && f.raw != null && !/^\d{1,3}[.,]\d{2}$/.test(String(f.raw).trim())) return false;
      if (pct && Math.abs(f.value * 1e4 - Math.round(f.value * 1e4)) > 1e-6) return false;
      if (MAXV[k] != null && f.value > MAXV[k]) return false;
      if (k === 'C11' && found.C12 && f.value > found.C12.value) return false;
      return true;
    };
    if (small && !opts.noVerify) {
      onProgress && onProgress({ tag: 'kor', status: '글자가 작아서 한 번 더 읽는 중', progress: 0 });
      const areas = [used || { x: 0, y: 0, w: src.width, h: src.height }];
      const again = {};
      for (const a of areas) {
        const r3 = await recognize(src, a, null, { scale: pre._scale * 1.35, noVerify: true });
        for (const [k, f] of Object.entries(r3.found)) if (!again[k]) again[k] = f;
      }
      // 범위 창과 맞춰 고른 공격력(fromRange)은 다시 읽은 값으로 바꾸지 않음
      const diffK = Object.keys(found).filter(k => again[k] && !same(again[k].value, found[k].value) && !(k === 'C11' && found[k].fromRange));
      if (diffK.length) {
        // 두 번 값이 다르면 배율을 한 번 더 바꿔 세 번째로 읽음. 두 값 중 하나가 형식이 깨졌거나 말이 안 되는 값(예: 79.809%, 범위보다 큰 공격력)이고
        // 나머지 하나를 세 번째도 똑같이 읽었을 때만 그 값을 씀(점수를 낮춰 '확인 필요'로 보이게).
        // 둘 다 멀쩡한데 다르면(3↔8 같은 헷갈림) 어느 쪽인지 알 수 없어서 지금처럼 비움
        onProgress && onProgress({ tag: 'kor', status: '값이 달라서 한 번 더 확인하는 중', progress: 0 });
        const third = {};
        for (const a of areas) {
          const r4 = await recognize(src, a, null, { scale: pre._scale * 1.7, noVerify: true });
          for (const [k, f] of Object.entries(r4.found)) if (!third[k]) third[k] = f;
        }
        for (const k of diffK) {
          const f = found[k], b = again[k], c = third[k];
          const pick = sane(k, f) && !sane(k, b) && sane(k, c) && same(c.value, f.value) ? f
            : sane(k, b) && !sane(k, f) && sane(k, c) && same(c.value, b.value) ? b : null;
          if (pick) found[k] = Object.assign({}, pick, { score: Math.min(pick.score, 0.79), voted: true });
          else { doubt.push(k); cand[k] = [...new Set([f, b, c].filter(x => sane(k, x)).map(x => x.value))]; delete found[k]; }
        }
      }
    }
    // 글자가 보통 크기인 사진: 흐리게 읽힌 칸(점수 0.8 미만)이 있으면 배율 1.35배로 한 번 더 읽고, 값이 다르면 1.7배로 세 번째 읽어
    // 셋 중 두 번 같은(형식이 멀쩡한) 값을 씀(점수는 낮춰 '확인 필요'로). 앞자리 '1'이 빠지는 실수(117.02% → 17.02%)를 잡음.
    // 맞는 값이 안 나오면 처음 값 그대로
    if (!small && !opts.noVerify && used) {
      const lowK = Object.keys(found).filter(k => k !== 'C12' && k !== 'C35' && found[k] && found[k].score < 0.8 && !(k === 'C11' && found[k].fromRange) && !found[k].refill);
      if (lowK.length) {
        onProgress && onProgress({ tag: 'kor', status: '흐린 칸을 한 번 더 읽는 중', progress: 0 });
        const readAt = async (m) => (await recognize(src, used, null, { scale: pre._scale * m, noVerify: true })).found;
        const again = await readAt(1.35);
        const diffK = lowK.filter(k => again[k] && !same(again[k].value, found[k].value));
        if (diffK.length) {
          const third = await readAt(1.7);
          for (const k of diffK) {
            const cands = [found[k], again[k], third[k]].filter(f => sane(k, f));
            const pick = cands.find(a => cands.filter(b => same(a.value, b.value)).length >= 2);
            if (pick && !same(pick.value, found[k].value)) found[k] = Object.assign({}, pick, { score: Math.min(pick.score, 0.79), voted: true });
          }
        }
      }
    }
    return { rows, allRows, found, atk: found.atk || [], text: r1.data.text, rect: used, auto, pitch, small, doubt, cand };
  }

  // 공격력에 마우스를 올리면 뜨는 툴팁: "[물리 공격력 범위] 162558~198673" → 오른쪽(최댓값)
  function findRangeMax(rows, atkV) {
    const RE = /(\d[\d,.]{3,})\s*[~∼〜\-]\s*(\d[\d,.]{3,})/;
    for (let i = 0; i < rows.length; i++) {
      if (!/범\s*위/.test(rows[i].text)) continue;
      for (const r of [rows[i], rows[i + 1], rows[i + 2]]) {
        if (!r) continue;
        const m = RE.exec(r.text);
        if (m) {
          const a = parseInt(m[1].replace(/[,.]/g, ''), 10), da = m[1].replace(/[,.]/g, '');
          let b = parseInt(m[2].replace(/[,.]/g, ''), 10);
          // 최댓값 뒤에 옆 글자가 숫자로 붙어 읽힌 경우("173199~2108510324212"): 최솟값과 자릿수를 맞춰 앞부분만
          // (극대화가 낮으면 범위가 넓어서 최댓값이 최솟값의 2배를 넘기도 함 → 4배까지 봄)
          const db = m[2].replace(/[,.]/g, '');
          const txt = rows[i].text.trim() + ' ' + (r === rows[i] ? '' : r.text.trim());
          // 사진에서 읽은 공격력이 있으면 그걸로 먼저 맞춰 봄: 최댓값은 공격력의 1~3배쯤.
          // 최솟값 앞자리가 옆 창 글자와 섞여 짧게 읽히면("175472"→"5472") 최솟값 기준으로는 멀쩡한 최댓값을 잘라 버려서
          if (atkV && atkV.length) {
            const okK = (v) => v > 0 && atkV.some(k => v >= k * 0.95 && v <= k * 3);
            for (const v of [b].concat(db.length > da.length ? [da.length, da.length + 1].map(n => parseInt(db.slice(0, n), 10)) : [])) if (okK(v)) return { value: v, text: txt };
          }
          if (db.length > da.length) for (const n of [da.length, da.length + 1]) { const c = parseInt(db.slice(0, n), 10); if (c >= a && c <= a * 4) { b = c; break; } }
          if (b >= a && b <= a * 4 && b > 0) return { value: b, text: txt };
        }
      }
    }
    return null;
  }

  // 캐릭터 창 칭호 띠(파란 바탕 흰 글씨): 초상화 위치 기준으로 잘라 따로 읽음
  // 캐릭터 창 맨 위 칸(Lv 오른쪽)의 캐릭터 이름. 한글·영어·숫자만 남김
  async function readName(src, por, onProgress) {
    const k = por.s;
    const x0 = Math.round(por.x + k * 1.78), x1 = Math.round(por.x + k * 3.72);
    const y0 = Math.round(por.y + k * 0.05), y1 = Math.round(por.y + k * 0.31);
    if (x0 < 0 || y0 < 0 || x1 > src.width || y1 > src.height) return '';
    const w = x1 - x0, h = y1 - y0, sc = Math.max(2, 90 / h);
    const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    g.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) { const v = 255 - Math.min(d[i], d[i + 1], d[i + 2]); if (v > 140) dark++; d[i] = d[i + 1] = d[i + 2] = v > 140 ? 255 : v < 90 ? 0 : v; }
    // 이름 칸이 아니거나(밝은 바탕) 가려진 경우
    if (dark < d.length / 4 * 0.5) return '';
    g.putImageData(img, 0, 0);
    const clean = (t) => String(t || '').replace(/[^\uAC00-\uD7A3A-Za-z0-9]/g, '');
    const [A, B] = await getWorkers(onProgress);
    let t = '';
    await A.setParameters({ tessedit_pageseg_mode: '7' });
    try { t = clean((await A.recognize(c)).data.text); }
    finally { await A.setParameters({ tessedit_pageseg_mode: '6' }); }
    // 한글이 없으면 영어 이름일 수 있어 영어로 한 번 더
    if (!/[\uAC00-\uD7A3]/.test(t)) {
      await B.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' });
      try { const e = clean((await B.recognize(c)).data.text); if (e.length >= 2) t = e; }
      finally { await B.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789.,%~' }); }
    }
    // 한 글자 닉네임(예: '염')도 있음: 한글 한 글자는 그대로 받음
    return (t.length >= 2 || /^[\uAC00-\uD7A3]$/.test(t)) && t.length <= 16 ? t : '';
  }
  async function readTitle(src, por, onProgress) {
    const [A] = await getWorkers(onProgress);
    const k = por.s;
    const x0 = Math.round(por.x + k * 4.05), x1 = Math.round(por.x + k * 6.2);
    const y0 = Math.round(por.y + k * 0.8), y1 = Math.round(por.y + k * 1.14);
    if (x0 < 0 || y0 < 0 || x1 > src.width || y1 > src.height) return '';
    const w = x1 - x0, h = y1 - y0, sc = Math.max(2, 90 / h);
    const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    g.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const v = 255 - Math.min(d[i], d[i + 1], d[i + 2]); d[i] = d[i + 1] = d[i + 2] = v > 140 ? 255 : v < 90 ? 0 : v; }
    g.putImageData(img, 0, 0);
    let t = '';
    await A.setParameters({ tessedit_pageseg_mode: '7' });
    try { t = ((await A.recognize(c)).data.text || '').trim(); }
    finally { await A.setParameters({ tessedit_pageseg_mode: '6' }); }
    // 한글이 거의 없으면 영어 칭호(Dogma 등)일 수 있어 영어로 한 번 더
    if ((t.match(/[\uAC00-\uD7A3]/g) || []).length < 2) {
      const [, B] = await getWorkers(onProgress);
      await B.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '' });
      try { const e = ((await B.recognize(c)).data.text || '').trim(); if (/[A-Za-z]{3,}/.test(e)) t = e; }
      finally { await B.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789.,%~' }); }
    }
    return t;
  }

  // 화면 공유
  let stream = null, video = null;
  async function startShare() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) throw new Error('이 브라우저는 화면 공유를 지원하지 않아요');
    // 크기를 지정하지 않아야 화면을 줄이거나 늘리지 않고 원래 해상도로 받음
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5, max: 15 }, resizeMode: 'none', cursor: 'never' }, audio: false });
    const track = stream.getVideoTracks()[0];
    // 글자 화질 우선(움직임보다 선명도) → 크롬이 해상도를 낮추지 않게
    try { track.contentHint = 'text'; } catch (e) { /* 무시 */ }
    video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play();
    track.addEventListener('ended', () => { stream = null; root.dispatchEvent && root.dispatchEvent(new Event('sil-share-ended')); });
    return stream;
  }
  function sharing() { return !!stream; }
  const nextFrame = () => new Promise((res) => {
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => res());
    else setTimeout(res, 250);
  });
  async function grabFrame() {
    if (!video || !stream) throw new Error('화면 공유 중이 아니에요');
    if (video.readyState < 2) await new Promise(r => video.addEventListener('loadeddata', r, { once: true }));
    // 방금 바뀐 화면이 완전히 들어오도록 새 프레임 두 장을 기다림
    await nextFrame(); await nextFrame();
    const track = stream.getVideoTracks()[0];
    if (root.ImageCapture && track) {
      try {
        const bmp = await new root.ImageCapture(track).grabFrame();
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0); return c;
      } catch (e) { /* 아래 방식으로 */ }
    }
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0); return c;
  }
  function stopShare() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
  function imageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob); const im = new Image();
      im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); URL.revokeObjectURL(url); resolve(c); };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 열 수 없어요')); };
      im.src = url;
    });
  }

  // 화면 글자 줄들 중 목록의 이름과 같은 것 찾기 (칭호 이름 등). 짧은 이름은 정확히 같아야 함
  function findName(rows, names) {
    let best = null;
    for (const r of rows) {
      const t = norm(r.text);
      for (const n of names) {
        const k = norm(n); if (k.length < 2) continue;
        let sc = 0;
        if (t === k) sc = 1.02;
        else if (t.includes(k)) sc = 1;
        else if (k.length >= 4) {
          for (let L = k.length - 1; L <= k.length + 1; L++) for (let i = 0; i + L <= t.length; i++) {
            const part = t.slice(i, i + L); const v = 1 - lev(part, k) / Math.max(L, k.length); if (v > sc) sc = v;
          }
        }
        const need = k.length <= 3 ? 1 : 0.8;
        if (sc >= need && (!best || sc > best.score)) best = { name: n, score: sc, text: r.text };
      }
    }
    return best;
  }

  const api = { parseHpRows, findName, readTitle, readName, findRangeMax, FIELDS, norm, matchField, splitPairs, parseRows, wordsToRows, collectWords, mergeDigitPass, locatePanel, toValue,
    preprocess, recognize, getWorkers, startShare, grabFrame, stopShare, sharing, imageFromBlob };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SilOCR = api;
})(typeof window !== 'undefined' ? window : globalThis);
