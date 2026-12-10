'use strict';
/* ============================================================
 * 라이프스타일 & 커리어 투자 (후반부 돈 쓸 곳)
 * 집·차, 전담 의료팀, 퍼포먼스 센터, 유소년 축구교실, 자선 재단,
 * 은퇴 후 구단 운영 자금(기부금)
 * ============================================================ */
const FUND_KEY = 'soccer-player-sim-fund';
const HOUSES = [
  { name: '원룸', price: 0 }, { name: '아파트', price: 3000 }, { name: '고급 빌라', price: 12000 },
  { name: '펜트하우스', price: 40000 }, { name: '대저택', price: 120000 },
];
const CARS = [
  { name: '중고 경차', price: 0 }, { name: '세단', price: 1500 }, { name: 'SUV', price: 6000 },
  { name: '스포츠카', price: 25000 }, { name: '하이퍼카', price: 80000 },
];
const MEDICAL_FEE = 2500;      // 시즌마다
const PERF_PRICE = 20000;
const ACADEMY_PRICE = 30000;

function life() {
  if (!S.life) S.life = { house: 0, car: 0, medical: false, perf: false, academy: false, charity: 0, charityAward: false };
  return S.life;
}
function lifeInjuryMult() { return life().medical ? 0.65 : 1; }

// 매주
function lifeWeekly() {
  const L = life();
  S.cond = clamp(S.cond + L.house * 1.2 + (L.perf ? 3 : 0), 0, 100);
  S.morale = clamp(Math.max(S.morale + L.car * 0.3, 25 + L.house * 7), 0, 100);
}
// 시즌 시작
function lifeSeason() {
  const L = life();
  if (L.medical) {
    if (S.money >= MEDICAL_FEE) { S.money -= MEDICAL_FEE; addLog(`🩺 전담 의료팀 연간 계약 갱신 (-${money(MEDICAL_FEE)}원)`); }
    else { L.medical = false; addLog('🩺 자금 부족으로 전담 의료팀 계약이 해지됐습니다.', 'bad'); }
  }
  if (L.academy) { S.reputation += 8; S.morale = clamp(S.morale + 5, 0, 100); addLog('⚽ 유소년 축구교실 졸업생 배출! 명성 +8', 'good'); }
}

function lifeBuy(id, auto) {
  const L = life();
  const say = (t) => { addLog(`${auto ? '🤖 ' : ''}${t}`, 'gold'); if (!auto) toast(t, 'gold'); };
  if (id === 'house') {
    const nx = HOUSES[L.house + 1]; if (!nx || S.money < nx.price) return false;
    S.money -= nx.price; L.house++; S.reputation += L.house * 3; S.morale = clamp(S.morale + 10, 0, 100);
    say(`🏠 ${nx.name}(으)로 이사! (-${money(nx.price)}원)`); if (!auto && L.house >= 3) confetti('🏠');
  } else if (id === 'car') {
    const nx = CARS[L.car + 1]; if (!nx || S.money < nx.price) return false;
    S.money -= nx.price; L.car++; S.reputation += L.car * 4; S.morale = clamp(S.morale + 12, 0, 100);
    say(`🚗 ${nx.name} 구입! (-${money(nx.price)}원)`); if (!auto && L.car >= 3) confetti('🏎');
  } else if (id === 'medical') {
    if (L.medical || S.money < MEDICAL_FEE) return false;
    S.money -= MEDICAL_FEE; L.medical = true; say(`🩺 전담 의료팀 고용 (-${money(MEDICAL_FEE)}원/시즌)`);
  } else if (id === 'perf') {
    if (L.perf || S.money < PERF_PRICE) return false;
    S.money -= PERF_PRICE; L.perf = true; say(`🏋 개인 퍼포먼스 센터 설립! 노화 -40% (-${money(PERF_PRICE)}원)`);
  } else if (id === 'academy') {
    if (L.academy || S.money < ACADEMY_PRICE) return false;
    S.money -= ACADEMY_PRICE; L.academy = true; S.reputation += 15;
    say(`⚽ ${S.name} 유소년 축구교실 설립! (-${money(ACADEMY_PRICE)}원)`); if (!auto) confetti('⚽');
  } else if (id.startsWith('charity')) {
    const amt = +id.split(':')[1];
    if (S.money < amt) return false;
    S.money -= amt; L.charity += amt; S.reputation += amt / 350; S.morale = clamp(S.morale + 6, 0, 100);
    say(`💚 자선 재단에 ${money(amt)}원 기부 (누적 ${money(L.charity)}원)`);
    if (!L.charityAward && L.charity >= 30000) {
      L.charityAward = true; S.trophies.push(`시즌${S.season} (${S.age}세) 💚 올해의 자선 공로상`);
      addLog('💚 누적 기부 3억 돌파! 올해의 자선 공로상 수상', 'gold'); if (!auto) confetti('💚');
    }
  } else return false;
  return true;
}

// 자동 지출용: 하나라도 샀으면 true. 투자금도 끌어다 씀
function autoLife() {
  const L = life();
  const R = RESERVE * 3;
  const pool = () => S.money + (S.invest || 0);
  const take = (price) => {   // 현금이 모자라면 투자금에서 인출
    if (S.money >= price) return;
    const need = Math.min(S.invest, price - S.money + R);
    S.invest -= need; S.money += need;
    addLog(`🤖 투자금 ${money(need)}원 인출`);
  };
  const tryBuy = (id, price, mult) => { if (pool() >= price * mult + R) { take(price); return lifeBuy(id, true); } return false; };
  if (!L.medical && S.age >= 22 && tryBuy('medical', MEDICAL_FEE, 2)) return true;
  const h = HOUSES[L.house + 1];
  if (h && tryBuy('house', h.price, 1.5)) return true;
  const c = CARS[L.car + 1];
  if (c && L.car < L.house && tryBuy('car', c.price, 1.6)) return true;
  if (!L.perf && S.age >= 27 && tryBuy('perf', PERF_PRICE, 1.3)) return true;
  if (!L.academy && S.age >= 28 && tryBuy('academy', ACADEMY_PRICE, 1.3)) return true;
  if (!h && !c && L.perf && L.academy && pool() >= 150000 && Math.random() < 0.25) { take(10000); return lifeBuy('charity:10000', true); }
  return false;
}

function renderLifeShop() {
  const L = life();
  const h = HOUSES[L.house + 1], c = CARS[L.car + 1];
  const btn = (id, label, price, cond = true) => `<button class="primary" data-buy="life:${id}" ${S.retired || !cond || S.money < price ? 'disabled' : ''}>${label}</button>`;
  return `
    <h3 style="margin-top:6px">💎 라이프스타일 & 커리어 투자</h3>
    <div class="shop-grid">
      <div class="item"><b>🏠 집 — ${HOUSES[L.house].name}</b><p>단계마다 매주 컨디션 회복 +1.2, 사기 하한 상승, 명성↑</p>${h ? btn('house', `${h.name} (${money(h.price)}원)`, h.price) : '<button class="primary" disabled>최고 단계</button>'}</div>
      <div class="item"><b>🚗 차 — ${CARS[L.car].name}</b><p>구입 시 사기·명성 크게 상승, 매주 사기 보너스</p>${c ? btn('car', `${c.name} (${money(c.price)}원)`, c.price) : '<button class="primary" disabled>최고 단계</button>'}</div>
      <div class="item"><b>🩺 전담 의료팀 ${L.medical ? '(계약 중)' : ''}</b><p>부상 확률 -35%, 부상 기간 절반. 시즌마다 ${money(MEDICAL_FEE)}원</p>${btn('medical', L.medical ? '계약 중' : `고용 (${money(MEDICAL_FEE)}원)`, MEDICAL_FEE, !L.medical)}</div>
      <div class="item"><b>🏋 개인 퍼포먼스 센터</b><p>노화로 인한 능력치 하락 -40%, 매주 컨디션 +3 (영구)</p>${btn('perf', L.perf ? '보유 중' : `${money(PERF_PRICE)}원`, PERF_PRICE, !L.perf)}</div>
      <div class="item"><b>⚽ 유소년 축구교실 설립</b><p>매 시즌 명성 +8. 은퇴 후 구단 운영 자금 +2억 기부</p>${btn('academy', L.academy ? '운영 중' : `${money(ACADEMY_PRICE)}원`, ACADEMY_PRICE, !L.academy)}</div>
      <div class="item"><b>💚 자선 재단 기부</b><p>누적 ${money(L.charity)}원 · 명성·사기↑ · 누적 3억이면 자선 공로상</p>${btn('charity:1000', '1,000만원 기부', 1000)} ${btn('charity:10000', '1억 기부', 10000)}</div>
    </div>
    <p class="muted small">은퇴하면 보유 자산의 30%${L.academy ? ' + 축구교실 기부금 2억' : ''}이 구단 운영 자금으로 들어갑니다.</p>`;
}

// 은퇴 시 구단 운영 자금 적립
function legacyFund() {
  const L = life();
  const f = Math.round((S.money + (S.invest || 0)) * 0.3) + (L.academy ? 20000 : 0);
  if (f > 0) localStorage.setItem(FUND_KEY, String((+localStorage.getItem(FUND_KEY) || 0) + f));
  return f;
}
