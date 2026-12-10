'use strict';
/* ============================================================
 * 축구선수 키우기 - 시뮬레이션 웹게임
 * 모든 구단/리그는 가상입니다.
 * ============================================================ */

const SAVE_KEY = 'soccer-player-sim-v1';
const WEEKS_PER_SEASON = 14;          // 8팀 더블 라운드로빈
const START_AGE = 17;
const FORCE_RETIRE_AGE = 38;
const HALF = 7;                       // 반기 = 7주
const RESERVE = 200;                  // 자동 지출 시 남겨둘 최소 자금(만원)

const STATS = [
  { key: 'spd', name: '속도' },
  { key: 'sho', name: '슈팅' },
  { key: 'pas', name: '패스' },
  { key: 'dri', name: '드리블' },
  { key: 'def', name: '수비' },
  { key: 'phy', name: '피지컬' },
  { key: 'gk',  name: '골키핑' },
];

// 포지션별 OVR 가중치
const POS_WEIGHTS = {
  FW: { spd: .22, sho: .34, pas: .10, dri: .22, def: .02, phy: .10, gk: 0 },
  MF: { spd: .14, sho: .14, pas: .32, dri: .22, def: .10, phy: .08, gk: 0 },
  DF: { spd: .16, sho: .02, pas: .12, dri: .06, def: .42, phy: .22, gk: 0 },
  GK: { spd: .04, sho: 0,   pas: .08, dri: 0,   def: .08, phy: .10, gk: .70 },
};
const POS_NAME = { FW: '공격수', MF: '미드필더', DF: '수비수', GK: '골키퍼' };

// 리그 목록. 구단의 tier 값 = 리그 id. up = 승격 대상 리그 id (없으면 최상위)
// 국내 1~6부는 가상 리그, 해외는 실제 리그/구단명 (실존 선수는 없음)
const LEAGUES = [
  { tier: 1, country: '국내', name: '엘리트 프리미어', base: 78, up: null },
  { tier: 2, country: '국내', name: '슈퍼 디비전', base: 72, up: 1 },
  { tier: 3, country: '국내', name: '마스터즈 리그', base: 66, up: 2 },
  { tier: 4, country: '국내', name: '챌린지 리그', base: 60, up: 3 },
  { tier: 5, country: '국내', name: '세미프로 리그', base: 54, up: 4 },
  { tier: 6, country: '국내', name: '아마추어 리그', base: 49, up: 5 },
  { tier: 7, country: '잉글랜드', name: '프리미어리그', base: 86, up: null, pay: 1.3 },
  { tier: 8, country: '잉글랜드', name: '챔피언십', base: 73, up: 7 },
  { tier: 9, country: '스페인', name: '라리가', base: 85, up: null, pay: 1.2 },
  { tier: 10, country: '스페인', name: '라리가2', base: 70, up: 9 },
  { tier: 11, country: '독일', name: '분데스리가', base: 83, up: null, pay: 1.1 },
  { tier: 12, country: '독일', name: '2. 분데스리가', base: 70, up: 11 },
  { tier: 13, country: '이탈리아', name: '세리에A', base: 83, up: null, pay: 1.1 },
  { tier: 14, country: '이탈리아', name: '세리에B', base: 69, up: 13 },
  { tier: 15, country: '프랑스', name: '리그1', base: 80, up: null },
  { tier: 16, country: '프랑스', name: '리그2', base: 66, up: 15 },
  { tier: 17, country: '네덜란드', name: '에레디비시', base: 75, up: null },
  { tier: 18, country: '포르투갈', name: '프리메이라 리가', base: 75, up: null },
  { tier: 19, country: '사우디', name: '사우디 프로리그', base: 74, up: null, pay: 2.5 },
  { tier: 20, country: '미국', name: 'MLS', base: 70, up: null, pay: 1.3 },
  { tier: 21, country: '일본', name: 'J1리그', base: 68, up: null },
];
const NT = LEAGUES.length;
const START_TIER = 6;                                         // 국내 최하위 리그에서 시작
const lgBase = (t) => leagueOf(t).base;
const tierScore = (t) => clamp((lgBase(t) - 44) / 13, 0.3, 3.3);   // 리그 수준 (명성·수입 배율)
const lgLabel = (t) => { const l = leagueOf(t); return l.country === '국내' ? l.name : `${l.country} ${l.name}`; };
const CLUB_NAMES = [
  ['로열 크라운 FC', '엠파이어 시티', '타이탄즈 유나이티드', '피닉스 FC', '오로라 SC', '레전드 애슬레틱', '코메트 스타즈', '아틀라스 FC'],
  ['블루웨이브 FC', '레드드래곤즈', '골든이글스', '실버호크 유나이티드', '스톰라이더스', '아이언울브즈', '선라이즈 시티', '나이트폭스'],
  ['스틸시티 FC', '블레이즈 유나이티드', '라이온하트 SC', '노스윈드 FC', '캐슬록 시티', '에메랄드 FC', '볼케이노 SC', '글래시어 유나이티드'],
  ['그린밸리 FC', '하버포트 SC', '마운틴베어스', '코스탈 유나이티드', '리버사이드 FC', '썬더볼트', '크림슨로즈', '스카이라인 SC'],
  ['항구도시 FC', '기찻길 유나이티드', '시장골목 SC', '산들바람 FC', '등대 시티', '해바라기 FC', '반딧불 SC', '은하수 유나이티드'],
  ['동네축구단 FC', '청춘 유나이티드', '새싹 시티', '들판 레인저스', '바닷가 FC', '언덕 원더러스', '작은별 SC', '푸른숲 FC'],
  ['맨체스터 시티', '아스널', '리버풀', '첼시', '맨체스터 유나이티드', '토트넘', '뉴캐슬', '애스턴 빌라'],
  ['리즈 유나이티드', '레스터 시티', '사우샘프턴', '번리', '셰필드 유나이티드', '노리치 시티', '미들즈브러', '웨스트브롬'],
  ['레알 마드리드', '바르셀로나', '아틀레티코 마드리드', '지로나', '아틀레틱 빌바오', '레알 소시에다드', '레알 베티스', '세비야'],
  ['에스파뇰', '레알 사라고사', '스포르팅 히혼', '레알 오비에도', '말라가', '그라나다', '카디스', '엘체'],
  ['바이에른 뮌헨', '레버쿠젠', '도르트문트', '라이프치히', '슈투트가르트', '프랑크푸르트', '볼프스부르크', '프라이부르크'],
  ['함부르크', '쾰른', '샬케 04', '헤르타 베를린', '뒤셀도르프', '하노버 96', '뉘른베르크', '카이저슬라우테른'],
  ['인테르', 'AC 밀란', '유벤투스', '나폴리', '아탈란타', 'AS 로마', '라치오', '피오렌티나'],
  ['삼프도리아', '팔레르모', '바리', '브레시아', '스페치아', '크레모네세', '레체', '살레르니타나'],
  ['파리 생제르맹', '마르세유', '모나코', '릴', '리옹', '니스', '랑스', '렌'],
  ['생테티엔', '보르도', '캉', '메스', '아작시오', '바스티아', '그르노블', '아미앵'],
  ['아약스', 'PSV', '페예노르트', 'AZ 알크마르', '트벤테', '위트레흐트', '헤이렌베인', '흐로닝언'],
  ['벤피카', 'FC 포르투', '스포르팅 CP', '브라가', '비토리아 기마랑이스', '보아비스타', '리우 아브', '파말리캉'],
  ['알 힐랄', '알 나스르', '알 이티하드', '알 아흘리', '알 샤밥', '알 타원', '알 에티파크', '알 파테흐'],
  ['LA 갤럭시', '인터 마이애미', 'LAFC', '시애틀 사운더스', '애틀랜타 유나이티드', '뉴욕 레드불스', '콜럼버스 크루', '포틀랜드 팀버스'],
  ['가와사키 프론탈레', '요코하마 F. 마리노스', '우라와 레즈', '가시마 앤틀러스', '비셀 고베', '감바 오사카', '나고야 그램퍼스', '산프레체 히로시마'],
];
const OLD_TIER_MAP = { 1: 2, 2: 4, 3: 6 };      // 3부 체계 저장 데이터 변환용

const TRAININGS = [
  { id: 'spd', name: '스프린트 훈련', desc: '속도 ↑', stat: ['spd'], fat: 14 },
  { id: 'sho', name: '슈팅 훈련', desc: '슈팅 ↑', stat: ['sho'], fat: 12 },
  { id: 'pas', name: '패스 훈련', desc: '패스 ↑', stat: ['pas'], fat: 10 },
  { id: 'dri', name: '드리블 훈련', desc: '드리블 ↑', stat: ['dri'], fat: 12 },
  { id: 'def', name: '수비 전술', desc: '수비 ↑', stat: ['def'], fat: 12 },
  { id: 'phy', name: '웨이트 트레이닝', desc: '피지컬 ↑', stat: ['phy'], fat: 16 },
  { id: 'gk',  name: '골키퍼 훈련', desc: '골키핑 ↑', stat: ['gk'], fat: 12 },
  { id: 'balance', name: '밸런스 훈련', desc: '주요 능력치 3종 순환', stat: 'cycle', fat: 12 },
  { id: 'maintain', name: '컨디션 관리', desc: '가벼운 훈련+회복, 노화 완화', stat: 'cycle', fat: 4, mult: 0.35, maintain: true },
  { id: 'hard', name: '고강도 종합훈련', desc: '주요 능력치 전체 ↑ / 피로↑↑ 부상위험', stat: 'key', fat: 30, mult: 0.75 },
  { id: 'rest', name: '휴식', desc: '컨디션 크게 회복, 사기 ↑', rest: true, hidden: true },
];

const SHOP = [
  { id: 'boots', name: '프로 축구화', price: 300, desc: '훈련 효율 +10% (영구)', once: true },
  { id: 'nutri', name: '전속 영양사', price: 800, desc: '매주 컨디션 회복 +6 (영구)', once: true },
  { id: 'coach', name: '개인 코치 계약', price: 1500, desc: '훈련 효율 +20% (영구)', once: true },
  { id: 'camp', name: '해외 전지훈련', price: 600, desc: '즉시 주요 능력치 +2, 컨디션 -20' },
  { id: 'spa', name: '재활 센터 이용', price: 150, desc: '컨디션 +40, 부상 1주 단축' },
  { id: 'pr', name: '언론 인터뷰 진행', price: 100, desc: '사기 +15, 명성 +3' },
];
const facilityPrice = (lv) => 1500 * Math.pow(2, lv);   // 개인 훈련소 업그레이드 (최대 5단계)

/* ---------------- 유틸 ---------------- */
const $ = (s) => document.querySelector(s);
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function poisson(l) { let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }
const money = (v) => v >= 10000 ? `${(v / 10000).toFixed(1)}억` : `${Math.round(v).toLocaleString()}만`;

/* ---------------- 상태 ---------------- */
let S = null;
let VIEW = 'player';   // 'player' | 'club'
let FAST = false;       // 자동 육성 중에는 렌더링/저장 생략
let LAST_MATCHES = [];  // 관전용 이번 주 경기 데이터
let RUNNING = false;    // 경기 진행(관전) 중 중복 클릭 방지
let INTERACTIVE = false; // 결정적 순간을 사용자가 직접 선택하는 모드
let DEFER_END = false;   // 관전 후에 시즌 종료 처리

function newClubs() {
  const clubs = [];
  LEAGUES.forEach((lg, li) => {
    CLUB_NAMES[li].forEach((name, i) => {
      clubs.push({ id: clubs.length, name, tier: lg.tier, str: Math.round(lg.base + 5 - i * 1.4 + rnd(-1.5, 1.5)) });
    });
  });
  return clubs;
}

/* ---------------- 유망주 생성 (무작위) ---------------- */
function rollProspect() {
  const off = {};
  STATS.forEach((s) => (off[s.key] = rint(-9, 9)));
  const special = pick(STATS.filter((s) => s.key !== 'gk')).key;   // 특기 능력치
  off[special] += 9;
  let pot = 58 + rnd(0, 16) + rnd(0, 16);
  if (Math.random() < 0.06) pot += rint(4, 8);                     // 초특급 유망주
  return { off, special, potRoll: Math.round(pot), traits: rollTraits() };
}
function buildProspect(roll, pos, style) {
  const base = { spd: 40, sho: 40, pas: 40, dri: 40, def: 40, phy: 40, gk: 20 };
  const w = POS_WEIGHTS[pos];
  const stats = {};
  for (const s of STATS) stats[s.key] = clamp(Math.round(base[s.key] + w[s.key] * 30 + roll.off[s.key]), 15, 75);
  if (pos === 'GK') { stats.gk = clamp(52 + roll.off.gk, 38, 72); stats.sho = clamp(24 + Math.round(roll.off.sho / 2), 12, 40); }
  else stats.gk = clamp(18 + Math.round(roll.off.gk / 2), 8, 30);
  const potential = clamp(roll.potRoll + { talent: 5, hard: -1, iron: -2 }[style], 55, 99);
  return { stats, potential, special: roll.special, traits: roll.traits || rollTraits() };
}
function potGrade(p) { return p >= 92 ? 'S' : p >= 86 ? 'A' : p >= 79 ? 'B' : p >= 72 ? 'C' : 'D'; }

function newGame(name, pos, style, roll) {
  const pr = buildProspect(roll || rollProspect(), pos, style);
  const stats = pr.stats;
  const clubs = newClubs();
  const startClub = pick(clubs.filter((c) => c.tier === START_TIER).slice(3));
  S = {
    name, pos, style,
    age: START_AGE, season: 1, week: 1,
    stats,
    potential: pr.potential, special: pr.special, traits: pr.traits, trust: 50, rival: null, bold: false, skills: [], ach: {}, news: [],
    plan: null, planHalf: null, planAuto: false, autoSpend: true,
    facility: 0, invest: 0, campHalf: null,
    cond: 90, morale: 60, injury: 0,
    money: 100, salary: 1200, contract: 2,
    reputation: 0,
    clubId: startClub.id,
    clubs,
    items: {},
    table: null, fixtures: null,
    ss: null, // 시즌 기록
    career: [],
    trophies: [],
    log: [],
    retired: false,
  };
  S.rival = newRival();
  startSeason();
  addLog(`${name} 선수가 ${startClub.name}에 입단했습니다! 연봉 ${money(S.salary)}원, 계약 ${S.contract}년.`, 'gold');
  save();
}

function club(id = S.clubId) { return S.clubs[id]; }
function leagueOf(tier) { return LEAGUES.find((l) => l.tier === tier); }

function ovr(stats = S.stats, pos = S.pos) {
  const w = POS_WEIGHTS[pos];
  let v = 0;
  for (const k in w) v += stats[k] * w[k];
  return Math.round(v);
}
function keyStats() {
  const w = POS_WEIGHTS[S.pos];
  return Object.keys(w).sort((a, b) => w[b] - w[a]).slice(0, 3);
}

/* ---------------- 시즌 / 일정 ---------------- */
function startSeason() {
  const tier = club().tier;
  const teams = S.clubs.filter((c) => c.tier === tier).map((c) => c.id);
  // 원형 라운드로빈 (8팀 → 7라운드 x 2)
  const rounds = [];
  const arr = teams.slice();
  for (let r = 0; r < arr.length - 1; r++) {
    const pairs = [];
    for (let i = 0; i < arr.length / 2; i++) pairs.push([arr[i], arr[arr.length - 1 - i]]);
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  const second = rounds.map((r) => r.map(([a, b]) => [b, a]));
  S.fixtures = rounds.concat(second);
  S.table = {};
  teams.forEach((id) => (S.table[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
  S.ss = { apps: 0, goals: 0, assists: 0, ratingSum: 0, cleanSheets: 0, motm: 0 };
  S.week = 1;
  S.cup = cupQualified() ? { alive: true, met: [], result: null } : null;
  if (S.season > 1 || S.career.length) lifeSeason();
  if (S.rival && ovr() - S.rival.ovr >= 5) {
    S.rival = newRival(true);
    addLog(`🆕 구단이 새 경쟁자 ${S.rival.name}(OVR ${S.rival.ovr})을(를) 영입했습니다. 주전 경쟁 시작!`, 'bad');
  }
  if (S.cup) addLog(`🏆 ${club().name}, 이번 시즌 UEFA 챔피언스리그 출전!`, 'gold');
  makeMissions();
}

function myFixture(week = S.week) {
  const round = S.fixtures[week - 1];
  if (!round) return null;
  for (const [h, a] of round) {
    if (h === S.clubId) return { home: true, opp: a };
    if (a === S.clubId) return { home: false, opp: h };
  }
  return null;
}

function simScore(strA, strB, homeA) {
  const diff = strA - strB + (homeA ? 2 : -2);
  const la = clamp(1.35 * Math.exp(diff / 14), 0.2, 4.5);
  const lb = clamp(1.35 * Math.exp(-diff / 14), 0.2, 4.5);
  return [poisson(la), poisson(lb)];
}

function record(id, gf, ga) {
  const t = S.table[id];
  t.p++; t.gf += gf; t.ga += ga;
  if (gf > ga) { t.w++; t.pts += 3; } else if (gf === ga) { t.d++; t.pts += 1; } else t.l++;
}

function sortedTable() {
  return Object.entries(S.table)
    .map(([id, t]) => ({ id: +id, ...t }))
    .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
}

/* ---------------- 주간 진행 ---------------- */
function trainMult() {
  let m = 1;
  if (S.style === 'hard') m *= 1.25;
  if (S.items.boots) m *= 1.1;
  if (S.items.coach) m *= 1.2;
  if (hasT('worker')) m *= 1.12;
  m *= 1 + 0.08 * (S.facility || 0);
  m *= 0.7 + S.morale / 200;          // 사기 영향 (0.7 ~ 1.2)
  return m;
}

function growStat(k, amount) {
  // 잠재력에 가까울수록, 나이가 많을수록 성장 둔화
  const cur = ovr();
  const room = clamp((S.potential - cur) / 20, 0.08, 1.3);
  let ageF = S.age <= 21 ? 1.25 : S.age <= 25 ? 1 : S.age <= 29 ? 0.6 : 0.25;
  if (S.age <= 21 && hasT('early')) ageF *= 1.2;
  if (S.age <= 21 && hasT('late')) ageF *= 0.85;
  if (S.age >= 26 && hasT('late')) ageF *= 1.25;
  const capF = S.stats[k] >= 90 ? 0.35 : 1;
  const g = amount * room * ageF * capF;
  S.stats[k] = clamp(+(S.stats[k] + g).toFixed(2), 1, 99);
  return g;
}

function doWeek(trainId) {
  if (S.retired) return;
  const t = TRAININGS.find((x) => x.id === trainId);
  const before = { ...S.stats };
  LAST_MATCHES = [];
  const moraleBefore = S.morale;
  const ovrBefore = ovr();
  const msgs = [];

  if (S.injury > 0) {
    S.cond = clamp(S.cond + 25, 0, 100);
    msgs.push(`부상 재활 중... (남은 기간 ${S.injury}주)`);
  } else if (t.rest) {
    S.cond = clamp(S.cond + 38, 0, 100);
    S.morale = clamp(S.morale + 6, 0, 100);
    msgs.push('충분히 휴식했습니다. 컨디션 회복!');
  } else {
    const condF = S.cond < 30 ? 0.5 : 1;
    const gs = growable().length ? growable() : keyStats();
    const targets = t.stat === 'key' ? gs : t.stat === 'cycle' ? [gs[S.week % gs.length]] : t.stat;
    const mult = (t.mult || 1) * trainMult() * condF;
    targets.forEach((k) => growStat(k, rnd(0.9, 1.7) * mult));
    let fat = t.fat;
    if (S.style === 'iron') fat *= 0.75;
    S.cond = clamp(S.cond - fat, 0, 100);
    // 부상 체크
    let risk = (t.id === 'hard' ? 0.06 : 0.015) + (S.cond < 25 ? 0.10 : 0);
    if (S.style === 'iron') risk *= 0.5;
    if (hasT('glass')) risk *= 1.6;
    risk *= lifeInjuryMult();
    if (Math.random() < risk) injure(msgs);
  }
  if (S.items.nutri) S.cond = clamp(S.cond + 6, 0, 100);
  lifeWeekly();
  if (t.maintain || (S.plan === 'maintain' && t.rest)) S.maintainWeeks = (S.maintainWeeks || 0) + 1;

  const gains = STATS.map((s) => {
    const d = S.stats[s.key] - before[s.key];
    return d >= 0.05 ? `${s.name} +${d.toFixed(1)}` : null;
  }).filter(Boolean);
  if (gains.length) msgs.push(`${t.name}: ${gains.join(', ')}`);

  if (msgs.length) addLog(msgs.join(' / '));
  if (ovr() > ovrBefore) { addLog(`OVR 상승! ${ovrBefore} → ${ovr()}`, 'good'); toast(`📈 OVR ${ovrBefore} → <b>${ovr()}</b>`, 'good'); }

  playCupWeek();
  playMatchWeek();
  randomEvent();

  // 주급 지급
  S.money += S.salary / 52;
  if (S.autoSpend) autoSpend();
  S.cond = clamp(S.cond + 8, 0, 100);   // 기본 자연 회복
  if (S.injury > 0) S.injury--;
  weeklyRival();
  if (hasT('mental') && S.morale < moraleBefore) S.morale += (moraleBefore - S.morale) / 2;

  checkSkills(); checkAchGeneral(); checkMissionsLive();
  if (S.week > WEEKS_PER_SEASON && !DEFER_END) endSeason();
  save();
  render();
}

/* ---------------- 반기 훈련 계획 ---------------- */
function halfKey() { return `${S.season}-${S.week <= HALF ? 1 : 2}`; }
function needPlan() { return !S.retired && !S.pending && S.planHalf !== halfKey(); }
function planList() {
  return TRAININGS.filter((t) => !t.hidden && !(t.id === 'gk' && S.pos !== 'GK') && !(S.pos === 'GK' && t.id === 'sho'));
}
const CAP = 90;   // 이 이상은 성장 효율이 크게 떨어지는 구간
function growable() {
  // 성장 여지가 있는 주요 능력치 (상한 근접 제외)
  return keyStats().filter((k) => S.stats[k] < CAP);
}
function recommendPlan() {
  const name = (k) => STATS.find((s) => s.key === k).name;
  const ks = growable();
  const room = S.potential - ovr();
  // 1) 모든 주요 능력치가 상한 근처이거나 잠재력 한계 도달 → 유지·회복
  if (!ks.length || room <= 1) {
    return { id: 'maintain', reason: !ks.length ? '주요 능력치가 모두 최상급(90+)입니다. 더 올리기보다 컨디션 관리와 노화 방지가 이득입니다.'
      : `잠재력(${S.potential})에 거의 도달했습니다. 무리한 훈련보다 컨디션 관리로 경기력을 유지하세요.` };
  }
  // 2) 30대: 노화로 떨어지는 속도·피지컬·드리블 중 주요 능력치가 있으면 그것, 아니면 유지
  if (S.age >= 30) {
    const decay = ['spd', 'phy', 'dri'].filter((k) => ks.includes(k)).sort((a, b) => S.stats[a] - S.stats[b])[0];
    if (decay && S.age < 33) return { id: decay, reason: `30대부터 ${name(decay)}이(가) 떨어집니다. 지금은 ${name(decay)} 유지 훈련이 효율적입니다.` };
    return { id: 'maintain', reason: '베테랑 시기입니다. 컨디션 관리 훈련이 노화 속도를 늦춰줍니다.' };
  }
  // 3) 성장 가능한 주요 능력치 중 가장 낮은 것
  const vals = ks.map((k) => S.stats[k]);
  const avg = vals.reduce((x, y) => x + y, 0) / vals.length;
  const low = ks.reduce((x, y) => (S.stats[x] <= S.stats[y] ? x : y));
  if (ks.length === 1 || S.stats[low] < avg - 4) return { id: low, reason: `성장 여지가 있는 주요 능력치 중 ${name(low)}(${Math.floor(S.stats[low])})이(가) 가장 낮습니다. 여기에 집중하는 게 OVR 상승에 가장 효율적입니다.` };
  if (S.age <= 23 && (S.style === 'iron' || S.items.nutri) && S.cond >= 60) return { id: 'hard', reason: '어리고 회복력이 좋아 고강도 훈련으로 빠르게 성장할 시기입니다.' };
  return { id: 'balance', reason: `성장 가능한 주요 능력치(${ks.map(name).join('·')})를 골고루 올리는 밸런스 훈련을 추천합니다.` };
}
function setPlan(id, auto) {
  S.plan = id; S.planHalf = halfKey();
  const t = TRAININGS.find((x) => x.id === id);
  addLog(`📋 ${S.week <= HALF ? '상반기' : '하반기'} 훈련 계획: ${t.name}${auto ? ' (자동 추천)' : ''}`);
  save(); render();
}
function weekAction() {
  if (S.injury > 0) return 'rest';
  const t = TRAININGS.find((x) => x.id === S.plan);
  if (S.cond < 35 || (t.id === 'hard' && S.cond < 55) || (t.maintain && S.cond < 70)) return 'rest';   // 컨디션 관리: 자동 휴식
  return S.plan;
}
function runWeeks(n) {
  for (let i = 0; i < n; i++) {
    if (S.retired || S.pending) break;
    if (needPlan()) {
      if (S.planAuto) setPlan(recommendPlan().id, true); else break;
    }
    doWeek(weekAction());
  }
  if (!S.pending && !S.retired && needPlan() && S.planAuto) setPlan(recommendPlan().id, true);
  render();
}

// 버튼용: 한 주씩 진행하면서 경기 관전
async function playWeeks(n) {
  if (RUNNING) return;
  RUNNING = true; LIVE.skipAll = false;
  const summary = [];
  const before = { ...S.stats }, ovr0 = ovr();
  try {
    for (let i = 0; i < n; i++) {
      if (S.retired || S.pending) break;
      if (needPlan()) { if (S.planAuto) setPlan(recommendPlan().id, true); else break; }
      INTERACTIVE = true; DEFER_END = true;
      try { doWeek(weekAction()); } finally { INTERACTIVE = false; DEFER_END = false; }
      for (const m of LAST_MATCHES.slice()) {
        if (n > 1) await quickCard(m, i + 1, n);   // 반기 진행: 관전 설정과 무관하게 경기마다 결과 카드          // 반기 진행: 경기별 결과 카드
        else if (WATCH === 'all' || (WATCH === 'mine' && m.played)) await playLive(m);
        if (m.moment && !m.moment.done) applyMoment(m, null);   // 관전 안 한 경기는 자동 선택
        afterMatch(m);
        if (n > 1 && !m.cup) summary.push(summaryLine(m));
      }
      if (S.week > WEEKS_PER_SEASON && !S.pending) { endSeason(); break; }
      save(); render();
      await maybeDrama();
    }
    if (!S.pending && !S.retired && needPlan() && S.planAuto) setPlan(recommendPlan().id, true);
  } finally { RUNNING = false; render(); }
  if (n > 1 && summary.length && !S.pending) halfSummary(summary, growthReport(before, ovr0));
}
function summaryLine(m) {
  const c = m.ctx;
  const gf = c ? c.gf : (m.meTeam === 'home' ? m.homeGoals.length : m.awayGoals.length);
  const ga = c ? c.ga : (m.meTeam === 'home' ? m.awayGoals.length : m.homeGoals.length);
  const opp = m.meTeam === 'home' ? m.awayName : m.homeName;
  const g = m.played ? (m.homeMine ? m.homeGoals : m.awayGoals).filter((x) => x.mine).length + (m.momentGoal || 0) : 0;
  return { res: gf - ga, g: m.myGoals || 0, a: m.myAssists || 0, r: m.played && c ? c.rating : (m.rating || 0),
    line: `${m.sub.split(' · ')[1] || ''} vs ${opp} ${gf}:${ga} — ${m.played ? `평점 ${c ? c.rating : m.rating}${m.myGoals ? ` ⚽${m.myGoals}` : ''}${m.myAssists ? ` 🅰${m.myAssists}` : ''}` : m.roleTxt}` };
}

/* ---------------- 자동 육성 (은퇴까지 한 번에) ---------------- */
function autoCareer() {
  FAST = true;
  S.planAuto = true; S.autoSpend = true;
  if (S.pending) hideModal();
  let guard = 0;
  try {
    while (!S.retired && guard++ < 3000) {
      if (S.pending) {
        const peakOvr = S.peak ? S.peak.ovr : 0;
        if (S.pending.force || (S.age >= 33 && ovr() < peakOvr - 6)) { retire(); break; }
        const offers = S.pending.offers.slice().sort((a, b) => lgBase(S.clubs[b.clubId].tier) - lgBase(S.clubs[a.clubId].tier) || b.salary - a.salary);
        const o = offers[0];
        if (o && lgBase(S.clubs[o.clubId].tier) >= lgBase(club().tier)) transfer(o);
        else { if (S.contract <= 0) { S.salary = S.pending.renew.salary; S.contract = S.pending.renew.years; } nextSeason(); }
        continue;
      }
      runWeeks(HALF);
    }
  } finally { FAST = false; }
  hideModal();
  save();
  retire();   // 결산 화면 표시 (이미 은퇴 처리됨 → 명예의 전당 중복 등록 없음)
}

/* ---------------- 자동 지출 (아이템·훈련소·투자) ---------------- */
function autoSpend() {
  const spend = (price, label) => { S.money -= price; addLog(`🤖 자동 지출: ${label} (-${money(price)}원)`); };
  for (const id of ['boots', 'nutri', 'coach']) {
    const it = SHOP.find((x) => x.id === id);
    if (!S.items[id] && S.money - it.price >= RESERVE) { S.items[id] = true; spend(it.price, it.name); return; }
  }
  if ((S.facility || 0) < 5 && S.money - facilityPrice(S.facility) >= RESERVE) {
    spend(facilityPrice(S.facility), `개인 훈련소 ${S.facility + 1}단계`); S.facility++; return;
  }
  if ((S.injury > 0 || S.cond < 30) && S.money >= 150 + RESERVE) {
    spend(150, '재활 센터'); S.cond = clamp(S.cond + 40, 0, 100); S.injury = Math.max(0, S.injury - 1); return;
  }
  if (S.campHalf !== halfKey() && S.money >= 3000 && S.cond >= 60) {
    spend(600, '해외 전지훈련'); S.campHalf = halfKey();
    keyStats().forEach((k) => growStat(k, 2 / 0.9)); S.cond = clamp(S.cond - 20, 0, 100); return;
  }
  if (autoLife()) return;
  const keep = (S.facility || 0) < 5 ? facilityPrice(S.facility) + RESERVE : 3000;   // 다음 훈련소 업그레이드 자금은 남겨둠
  if (S.money > keep + 2000) {
    const v = Math.round((S.money - keep) * 0.5);
    S.money -= v; S.invest += v; addLog(`🤖 자동 투자: ${money(v)}원 펀드 입금 (총 ${money(S.invest)}원)`);
  }
}
function investReturn() {
  if (!S.invest) return null;
  const r = rnd(-0.12, 0.25);
  const d = Math.round(S.invest * r);
  S.invest += d;
  return `💹 투자 수익률 ${(r * 100).toFixed(1)}% (${d < 0 ? '-' : '+'}${money(Math.abs(d))}원) · 투자 잔액 ${money(S.invest)}원`;
}

function injure(msgs) {
  const w = life().medical ? rint(1, 2) : rint(1, 4);
  S.injury = w;
  S.morale = clamp(S.morale - 10, 0, 100);
  const kind = pick(['햄스트링', '발목 염좌', '종아리 근육', '무릎 타박상', '허벅지 근육']);
  msgs.push(`⚠ ${kind} 부상! ${w}주 결장 예상`);
  toast(`🚑 ${kind} 부상 (${w}주)`, 'bad');
}

function selectionChance() {
  if (S.injury > 0) return 0;
  // 주전 경쟁자와의 능력 차 + 감독 신뢰도 + 팀 수준 대비 실력
  const diff = ovr() - S.rival.ovr + (S.trust - 50) / 8;
  let p = 1 / (1 + Math.exp(-(diff + 1.5) / 2.5));
  const gap = ovr() - club().str;
  if (gap < -8) p *= clamp(1 + (gap + 8) / 12, 0.2, 1);
  p += (S.morale - 50) / 400;
  if (S.cond < 35) p -= 0.25;
  return clamp(p, 0.03, 0.97);
}

function playMatchWeek() {
  const fx = myFixture();
  // 다른 경기 시뮬레이션
  for (const [h, a] of S.fixtures[S.week - 1]) {
    if (h === S.clubId || a === S.clubId) continue;
    const [gh, ga] = simScore(S.clubs[h].str, S.clubs[a].str, true);
    record(h, gh, ga); record(a, ga, gh);
  }
  if (fx) {
    const opp = S.clubs[fx.opp];
    const r = playMyGame(opp, fx.home, `[${S.week}R]`, `시즌 ${S.season} · ${S.week}라운드`);
    record(S.clubId, r.gf, r.ga); record(opp.id, r.ga, r.gf);
    const lm = LAST_MATCHES[LAST_MATCHES.length - 1];
    if (lm && lm.ctx) lm.ctx.recorded = true;
  }
  S.week++;
}

// 내 팀 경기 1개 (리그/컵 공용). 결과 {gf, ga, role, myStr}
function playMyGame(opp, home, label, subLabel, cupInfo) {
  const myClub = club();
  const r = Math.random();
  const p = selectionChance();
  let role = 'bench';
  if (r < p) role = 'start';
  else if (r < p + (1 - p) * 0.45 && S.injury === 0) role = 'sub';

  let myStr = myClub.str;
  const myOvr = ovr();
  const condF = (S.cond - 60) / 20;
  if (role === 'start') myStr += (myOvr - myClub.str) * 0.25 + condF + (cupInfo && hasT('big') ? 3 : 0);
  if (role === 'sub') myStr += (myOvr - myClub.str) * 0.08;

  const [gf, ga] = simScore(myStr, opp.str, home);
  const res = gf > ga ? '승' : gf === ga ? '무' : '패';
  let line = `${label} ${home ? '홈' : '원정'} vs ${opp.name} ${gf}:${ga} ${res}`;
  let cls = gf > ga ? 'good' : gf < ga ? 'bad' : '';
  const fx = { home };

  if (role === 'bench') {
    line += S.injury > 0 ? ' — 부상으로 결장' : ' — 벤치 대기 (출전 못함)';
    S.morale = clamp(S.morale - (S.injury > 0 ? 0 : 3), 0, 100);
    addLog(line, cls);
    LAST_MATCHES.push(matchView(fx, opp, gf, ga, role, 0, 0, null, 0, subLabel, cupInfo));
    return { gf, ga, role, myStr };
  }

  // 개인 기록
  const minutes = role === 'start' ? 90 : rint(15, 35);
  const share = minutes / 90;
  const scoreP = { FW: 0.38, MF: 0.16, DF: 0.06, GK: 0 }[S.pos] * (S.stats.sho / 65) * share;
  const assistP = { FW: 0.2, MF: 0.3, DF: 0.1, GK: 0.02 }[S.pos] * (S.stats.pas / 65) * share;
  let goals = 0, assists = 0;
  for (let i = 0; i < gf; i++) {
    const x = Math.random();
    if (x < scoreP) goals++;
    else if (x < scoreP + assistP) assists++;
  }
  let rating = 6.2 + (myOvr - opp.str) * 0.03 + goals * 1.0 + assists * 0.6 + (gf - ga) * 0.15 + rnd(-0.6, 0.6) + condF * 0.1;
  if ((S.pos === 'DF' || S.pos === 'GK') && role === 'start') {
    rating += ga === 0 ? 0.9 : -ga * 0.25;
    if (ga === 0) S.ss.cleanSheets++;
  }
  rating = clamp(+rating.toFixed(1), 3.5, 10);
  addTrust(rating >= 7.5 ? 4 : rating >= 7 ? 2 : rating < 6 ? -3 : 0.5);
  if (S.bold) {
    S.bold = false;
    if (goals > 0) { S.reputation += 5; toast('🔥 약속을 지켰다!', 'gold'); }
    else { S.morale = clamp(S.morale - 8, 0, 100); S.reputation = Math.max(0, S.reputation - 3); }
  }

  S.ss.apps++; S.ss.goals += goals; S.ss.assists += assists; S.ss.ratingSum += rating;
  S.cond = clamp(S.cond - (role === 'start' ? 14 : 6) * (S.style === 'iron' ? 0.75 : 1), 0, 100);
  S.reputation += (Math.max(0, rating - 6.5) * tierScore(myClub.tier) * 0.6 + goals * 0.5) * (cupInfo ? 2 : 1);
  S.morale = clamp(S.morale + (rating >= 7.5 ? 6 : rating < 6 ? -5 : 1) + (gf > ga ? 2 : gf < ga ? -2 : 0), 0, 100);

  // 경기 경험치
  keyStats().forEach((k) => growStat(k, (rating - 5.5) * 0.12 * share));

  const detail = [];
  detail.push(role === 'start' ? '선발' : `교체 ${minutes}분`);
  if (goals) detail.push(`⚽${goals}골`);
  if (assists) detail.push(`🅰${assists}도움`);
  detail.push(`평점 ${rating}`);
  line += ` — ${detail.join(' ')}`;
  if (rating >= 8.5) { S.ss.motm++; line += ' ⭐ 경기 MVP!'; cls = 'gold'; toast('⭐ 경기 MVP!', 'gold'); }
  addLog(line, cls);
  const logRef = S.log[0];
  const mv = matchView(fx, opp, gf, ga, role, goals, assists, rating, minutes, subLabel, cupInfo);
  mv.logRef = logRef;
  // 결정적 순간 (리그 경기만)
  if (!cupInfo) {
    mv.moment = maybeMoment(role);
    mv.ctx = { gf, ga, oppId: opp.id, recorded: false, league: true, rating };
    if (mv.moment && !INTERACTIVE) applyMoment(mv, null);
  }
  if (!INTERACTIVE) afterMatch(mv);
  LAST_MATCHES.push(mv);
  const fin = mv.ctx || { gf, ga };

  // 경기 중 부상
  if (Math.random() < (S.cond < 25 ? 0.08 : 0.02) * (S.style === 'iron' ? 0.5 : 1) * (hasT('glass') ? 1.6 : 1) * lifeInjuryMult()) {
    const m = []; injure(m); addLog(m.join(''), 'bad');
  }
  return { gf: fin.gf, ga: fin.ga, role, myStr };
}

/* ---------------- 챔피언스리그 (상위 리그 강팀만 출전) ---------------- */
const CUP_ROUNDS = { 3: '16강', 6: '8강', 9: '4강', 12: '결승' };
function cupQualified() {
  const c = club();
  const lg = leagueOf(c.tier);
  if (lg.base < 74 || lg.country === '사우디' || lg.country === '미국' || lg.country === '일본') return false;
  const rank = S.clubs.filter((x) => x.tier === c.tier).sort((a, b) => b.str - a.str).findIndex((x) => x.id === c.id);
  return rank < (lg.base >= 82 ? 4 : 2);
}
function playCupWeek() {
  const name = CUP_ROUNDS[S.week];
  if (!S.cup || !S.cup.alive || !name) return;
  const pool = S.clubs.filter((x) => x.id !== S.clubId && leagueOf(x.tier).base >= 74 && !['사우디', '미국', '일본'].includes(leagueOf(x.tier).country) && !S.cup.met.includes(x.id))
    .sort((a, b) => b.str - a.str);
  const strongN = { '16강': 24, '8강': 14, '4강': 9, '결승': 5 }[name];
  const opp = pick(pool.slice(0, strongN));
  S.cup.met.push(opp.id);
  const label = `[🏆 챔스 ${name}]`;
  const home = name === '결승' ? Math.random() < 0.5 : Math.random() < 0.5;
  const r = playMyGame(opp, home, label, `UEFA 챔피언스리그 ${name}`, { name: '챔피언스리그', round: name });
  let win = r.gf > r.ga;
  if (r.gf === r.ga) {
    win = Math.random() < clamp(0.5 + (r.myStr - opp.str) * 0.02, 0.2, 0.8);
    addLog(`${label} 승부차기 ${win ? '승리! 🎯' : '패배... 😭'}`, win ? 'good' : 'bad');
    const lm = LAST_MATCHES[LAST_MATCHES.length - 1];
    if (lm) lm.footer += ` · 승부차기 ${win ? '승리!' : '패배'}`;
  }
  if (!win) { S.cup.alive = false; S.cup.result = name; addLog(`챔피언스리그 ${name} 탈락`, 'bad'); return; }
  if (name === '결승') {
    S.cup.alive = false; S.cup.result = '우승';
    S.trophies.push(`시즌${S.season} (${S.age}세) 🏆 UEFA 챔피언스리그 우승 (${club().name})`);
    S.reputation += 40; S.money += 500; S.morale = 100;
    addLog('🏆🏆 UEFA 챔피언스리그 우승!! 유럽 정상에 올랐습니다!', 'gold');
    news(`🏆 ${club().name} 유럽 정상! ${S.name}, 빅이어를 들어 올리다`);
    confetti('🏆');
    toast('🏆 챔피언스리그 우승!!', 'gold');
  } else {
    addLog(`챔피언스리그 ${name} 통과! 다음 라운드 진출`, 'good');
    toast(`🏆 챔스 ${name} 통과!`, 'good');
  }
}

/* ---------------- 월드컵 (4시즌마다, 국가대표만) ---------------- */
const WC_TEAMS = ['브라질', '아르헨티나', '프랑스', '잉글랜드', '스페인', '독일', '포르투갈', '네덜란드', '이탈리아', '벨기에', '크로아티아', '우루과이', '일본', '미국', '멕시코', '모로코', '세네갈', '스위스', '덴마크', '콜롬비아'];
const WC_STR = { 브라질: 86, 아르헨티나: 86, 프랑스: 87, 잉글랜드: 85, 스페인: 86, 독일: 84, 포르투갈: 84, 네덜란드: 83, 이탈리아: 82, 벨기에: 81, 크로아티아: 81, 우루과이: 80, 일본: 77, 미국: 77, 멕시코: 77, 모로코: 78, 세네갈: 77, 스위스: 78, 덴마크: 79, 콜롬비아: 79 };
function playWorldCup() {
  const myOvr = ovr();
  const korea = clamp(70 + (myOvr - 70) * 0.35 + rnd(-2, 2), 68, 84);
  const lines = [];
  let goalsTot = 0, pts = 0;
  const opps = WC_TEAMS.slice().sort(() => Math.random() - 0.5);
  const g = opps.slice(0, 3);
  const play = (opp, ko) => {
    const [a, b] = simScore(korea, WC_STR[opp], false);
    let my = 0;
    for (let i = 0; i < a; i++) if (Math.random() < { FW: 0.35, MF: 0.15, DF: 0.05, GK: 0 }[S.pos]) my++;
    goalsTot += my;
    let win = a > b;
    let pk = '';
    if (ko && a === b) { win = Math.random() < 0.5; pk = win ? ' (승부차기 승)' : ' (승부차기 패)'; }
    lines.push(`대한민국 ${a}:${b} ${opp}${pk}${my ? ` — ${S.name} ⚽${my}` : ''}`);
    return { a, b, win };
  };
  lines.push('<b>조별리그</b>');
  g.forEach((o) => { const r = play(o, false); pts += r.a > r.b ? 3 : r.a === r.b ? 1 : 0; });
  let stage = '조별리그 탈락';
  if (pts >= 4 || (pts === 3 && Math.random() < 0.5)) {
    stage = '16강';
    const ko = opps.slice(3).sort((a, b) => WC_STR[a] - WC_STR[b]);
    const steps = ['16강', '8강', '4강', '결승'];
    for (let i = 0; i < steps.length; i++) {
      lines.push(`<b>${steps[i]}</b>`);
      const r = play(ko[Math.min(ko.length - 1, 3 + i * 4 + rint(0, 3))], true);
      if (!r.win) { stage = steps[i] === '결승' ? '준우승' : `${steps[i]}`; break; }
      stage = steps[i] === '결승' ? '우승' : steps[i + 1];
    }
  }
  const title = stage === '우승' ? '🏆 월드컵 우승!!' : stage === '준우승' ? '🥈 월드컵 준우승' : stage === '조별리그 탈락' ? '조별리그 탈락' : `${stage} 진출`;
  S.trophies.push(`시즌${S.season} (${S.age}세) 🌍 월드컵 ${stage === '조별리그 탈락' ? '출전' : stage}${goalsTot ? ` · ${goalsTot}골` : ''}`);
  if (stage === '우승') news(`🌍 대한민국 월드컵 우승!! ${S.name} ${goalsTot}골, 국민 영웅 등극`);
  else if (['4강', '준우승'].includes(stage)) news(`대한민국 월드컵 ${stage}! ${S.name} 활약 빛났다`);
  S.reputation += { '우승': 60, '준우승': 35, '4강': 20, '8강': 12, '16강': 6 }[stage] || 3;
  addLog(`🌍 월드컵: 대한민국 ${title}${goalsTot ? ` (${S.name} ${goalsTot}골)` : ''}`, 'gold');
  return `<h3>🌍 월드컵 — ${title}</h3><p class="small">${lines.join('<br>')}</p>`;
}

// 관전 화면용 경기 데이터 만들기
function matchView(fx, opp, gf, ga, role, goals, assists, rating, minutes, subLabel, cupInfo) {
  const myGoals = [];
  for (let i = 0; i < gf; i++) {
    const mine = i < goals;
    const g = { scorer: mine ? S.name : randName(), mine };
    if (!mine && i - goals < assists) { g.assist = S.name; g.assistMine = true; }
    else if (Math.random() < 0.6) g.assist = randName();
    myGoals.push(g);
  }
  const oppGoals = Array.from({ length: ga }, () => ({ scorer: randName(), assist: Math.random() < 0.6 ? randName() : null }));
  const meTeam = fx.home ? 'home' : 'away';
  const chances = role === 'bench' ? [] : Array.from({ length: rint(0, 2) }, () => ({ team: meTeam, name: S.name, mine: true }));
  const roleTxt = role === 'start' ? '선발' : role === 'sub' ? `교체 ${minutes}분` : S.injury > 0 ? '부상 결장' : '벤치';
  return {
    homeName: fx.home ? club().name : opp.name, awayName: fx.home ? opp.name : club().name,
    homeGoals: fx.home ? myGoals : oppGoals, awayGoals: fx.home ? oppGoals : myGoals,
    homeMine: fx.home, awayMine: !fx.home, meTeam,
    meSlot: role === 'bench' ? -1 : { GK: 0, DF: 2, MF: 6, FW: 9 }[S.pos],
    chances, played: role !== 'bench',
    sub: `${subLabel} · ${S.name} ${roleTxt}`, cup: !!cupInfo, roleTxt, myGoals: goals, myAssists: assists, rating,
    footer: role === 'bench' ? `${S.name}: ${roleTxt}` : `${S.name}: ${roleTxt} · 평점 <b>${rating}</b>${goals ? ` · ⚽${goals}` : ''}${assists ? ` · 🅰${assists}` : ''}`,
  };
}

function randomEvent() {
  if (Math.random() > 0.12) return;
  const ev = pick([
    () => { const v = Math.round(rint(30, 120) * tierScore(club().tier) * (hasT('star') ? 2 : 1)); S.money += v; addLog(`📣 지역 광고 촬영 제안! 수입 ${money(v)}원`, 'good'); },
    () => { S.morale = clamp(S.morale + 10, 0, 100); addLog('💌 팬레터가 쏟아졌습니다. 사기 +10', 'good'); },
    () => { S.morale = clamp(S.morale - 8, 0, 100); addLog('📰 언론의 혹평 기사... 사기 -8', 'bad'); },
    () => { const k = pick(keyStats()); growStat(k, 2); addLog(`💡 베테랑 선배의 조언! ${STATS.find((s) => s.key === k).name} 향상`, 'good'); },
    () => { S.cond = clamp(S.cond - 15, 0, 100); addLog('🤒 감기 기운... 컨디션 -15', 'bad'); },
  ]);
  ev();
}

/* ---------------- 시즌 종료 ---------------- */
function endSeason() {
  const table = sortedTable();
  const rank = table.findIndex((t) => t.id === S.clubId) + 1;
  const c = club();
  const lg = leagueOf(c.tier);
  const avg = S.ss.apps ? +(S.ss.ratingSum / S.ss.apps).toFixed(2) : 0;
  const awards = [];

  if (rank === 1) { awards.push(`${lgLabel(c.tier)} 우승`); S.reputation += 10 * tierScore(c.tier); }
  // 득점왕/도움왕: 가상의 경쟁자 기록과 비교
  const rivalGoals = rint(10, 16);
  const rivalAssists = rint(6, 10);
  if (S.ss.goals > rivalGoals) awards.push(`${lgLabel(c.tier)} 득점왕 (${S.ss.goals}골)`);
  if (S.ss.assists > rivalAssists) awards.push(`${lgLabel(c.tier)} 도움왕 (${S.ss.assists}도움)`);
  if (S.ss.apps >= 8 && avg >= 7.6) awards.push(`${lgLabel(c.tier)} 시즌 MVP`);
  if (S.age <= 21 && S.ss.apps >= 7 && avg >= 7.0) awards.push(`${lgLabel(c.tier)} 영플레이어상`);
  const national = ovr() >= 76 && S.ss.apps >= 5 && avg >= 6.6;
  if (national && !S.capped) { awards.push('🇰🇷 국가대표 첫 발탁!'); S.capped = true; }
  if (S.cup && S.cup.result) awards.push(`UEFA 챔피언스리그 ${S.cup.result === '우승' ? '우승 🏆' : `${S.cup.result} 진출`}`);
  if (ovr() >= 84 && avg >= 7.3 && lgBase(c.tier) >= 82 && (rank === 1 || (S.cup && S.cup.result === '우승'))) awards.push('🥇 발롱도르 수상!');
  awards.filter((a) => !a.startsWith('UEFA 챔피언스리그 우승')).forEach((a) => S.trophies.push(`시즌${S.season} (${S.age}세) ${a}`));
  const wc = national && S.season % 4 === 0 ? playWorldCup() : '';
  const mis = finishMissions();
  awards.filter((a) => !a.startsWith('UEFA') || /우승|결승|4강/.test(a)).forEach((a) => news(a.includes('발롱도르') ? `🥇 ${S.name}, 발롱도르 수상! 세계 최고의 선수 등극` : a.includes('국가대표') ? `${S.name}, 생애 첫 태극마크` : a.includes('득점왕') ? `${S.name}, ${a}` : a.includes('MVP') ? `${S.name}, ${a} 선정` : a.includes('UEFA') && a.includes('우승') ? `${club().name} 유럽 정상! ${S.name} 챔스 우승` : / 우승$/.test(a) ? `${c.name}, ${a}! ${S.name} ${S.ss.goals ? `시즌 ${S.ss.goals}골 ${S.ss.assists}도움` : '평균 평점 ' + avg + ' 맹활약'}` : `${S.name} — ${a}`));
  S.reputation += awards.length * 5;

  if (!S.peak || ovr() >= S.peak.ovr) S.peak = { ovr: ovr(), stats: { ...S.stats }, age: S.age };
  S.career.push({
    season: S.season, age: S.age, club: c.name, tier: c.tier, league: lgLabel(c.tier), rank,
    apps: S.ss.apps, goals: S.ss.goals, assists: S.ss.assists, avg, ovr: ovr(),
  });

  const inv = investReturn();
  if (inv) addLog(inv, 'gold');

  // 승강
  const movers = [];
  promoteRelegate(rank, table, movers);

  // 노화 & 성장/하락
  S.age++;
  if (S.age >= 30) {
    let dec = (S.age >= 34 ? 2.2 : S.age >= 32 ? 1.4 : 0.7) * (hasT('late') ? 0.5 : hasT('early') ? 1.3 : 1);
    dec *= 1 - Math.min(0.4, (S.maintainWeeks || 0) / 14 * 0.4);   // 컨디션 관리 주차만큼 노화 완화 (최대 40%)
    if (S.life && S.life.perf) dec *= 0.6;                            // 퍼포먼스 센터
    S.maintainWeeks = 0;
    ['spd', 'phy', 'dri'].forEach((k) => (S.stats[k] = clamp(S.stats[k] - rnd(dec * 0.6, dec * 1.4), 1, 99)));
  }
  S.cond = 90; S.injury = 0;
  S.morale = clamp(S.morale + (awards.length ? 10 : 0), 30, 100);
  S.contract--;

  // 구단 전력 소폭 변동
  S.clubs.forEach((x) => (x.str = Math.round(clamp(x.str + rnd(-1.5, 1.5), leagueOf(x.tier).base - 8, leagueOf(x.tier).base + 8))));

  const summary = `
    <p><b>${c.name}</b> (${lgLabel(c.tier)}) 최종 <b>${rank}위</b></p>
    <p>출전 ${S.ss.apps}경기 · ${S.ss.goals}골 · ${S.ss.assists}도움 · 평균평점 ${avg || '-'}</p>
    ${movers.length ? `<p>${movers.join('<br>')}</p>` : ''}
    ${inv ? `<p>${inv}</p>` : ''}
    ${awards.length ? `<p class="gold">🏆 ${awards.join('<br>🏆 ')}</p>` : ''}
    ${wc}
    ${mis}
    <p class="muted">나이 ${S.age}세 · OVR ${ovr()} · 남은 계약 ${Math.max(S.contract, 0)}년</p>`;

  S.season++;
  S.pending = { summary, offers: S.age >= FORCE_RETIRE_AGE ? [] : makeOffers(), force: S.age >= FORCE_RETIRE_AGE };
  if (S.contract <= 0) { const r = offerFrom(club()); r.salary = Math.round(r.salary * 0.9); S.pending.renew = r; }
  save();
  showPending();
  if (awards.length || wc) confetti(awards.some((a) => a.includes('발롱도르')) ? '🥇' : '🎉');
}

function showPending() {
  const P = S.pending;
  if (P.force) { showModal(`시즌 ${S.season - 1} 종료`, P.summary + '<p>은퇴 나이가 되었습니다.</p>', [{ label: '은퇴식으로', fn: retire }]); return; }
  showSeasonEnd(P.summary, P.offers);
}

function promoteRelegate(myRank, myTable, movers) {
  // 각 리그: 1위 승격, 8위 강등. 내 리그 외에는 전력 + 랜덤으로 결정
  const result = {};
  LEAGUES.forEach(({ tier }) => {
    let order;
    if (tier === club().tier) order = myTable.map((t) => t.id);
    else order = S.clubs.filter((x) => x.tier === tier).map((x) => ({ id: x.id, v: x.str + rnd(-6, 6) })).sort((a, b) => b.v - a.v).map((x) => x.id);
    result[tier] = { top: order[0], bottom: order[order.length - 1] };
  });
  // 하위 리그 1위 ↔ 상위 리그 8위 (같은 나라 안에서)
  LEAGUES.filter((l) => l.up).forEach(({ tier: lo, up: hi }) => {
    const up = S.clubs[result[lo].top], down = S.clubs[result[hi].bottom];
    up.tier = hi; down.tier = lo;
    up.str += 4; down.str -= 4;
    if (up.id === S.clubId) movers.push(`🎉 ${up.name} ${lgLabel(hi)} 승격!`);
    if (down.id === S.clubId) movers.push(`😢 ${down.name} ${lgLabel(lo)} 강등...`);
  });
}

function makeOffers() {
  const myOvr = ovr();
  const cands = S.clubs.filter((c) => c.id !== S.clubId && myOvr + Math.min(S.reputation / 40, 6) >= c.str - 6);
  const shuffled = cands.map((c) => ({ c, v: lgBase(c.tier) + rnd(-5, 5) })).sort((a, b) => b.v - a.v).map((x) => x.c).slice(0, 6);
  const n = S.contract <= 0 ? 3 : (Math.random() < 0.5 ? rint(0, 2) : 0);
  const offers = shuffled.slice(0, n).map((c) => offerFrom(c));
  return offers;
}

function offerFrom(c) {
  const lg = leagueOf(c.tier);
  const tierMult = Math.pow(1.6, (lg.base - 49) / 6) * (lg.pay || 1);
  const base = Math.max(800, (ovr() - 45) * 120) * tierMult * (1 + S.reputation / 300);
  return { clubId: c.id, salary: Math.round(base * rnd(0.85, 1.2) / 10) * 10, years: rint(2, 4) };
}

function showSeasonEnd(summary, offers) {
  const actions = [];
  const cur = club();
  let body = summary;
  if (offers.length) body += '<h3>📩 이적 / 계약 제안</h3>';
  offers.forEach((o) => {
    const c = S.clubs[o.clubId];
    actions.push({
      html: `<b>${c.name}</b> <small>(${lgLabel(c.tier)} · 전력 ${c.str})</small><br>연봉 ${money(o.salary)}원 · ${o.years}년 계약`,
      cls: 'offer',
      fn: () => { transfer(o); },
    });
  });
  if (S.contract <= 0) {
    const renew = S.pending.renew;
    actions.push({ html: `<b>${cur.name} 재계약</b><br>연봉 ${money(renew.salary)}원 · ${renew.years}년`, cls: 'offer', fn: () => { S.salary = renew.salary; S.contract = renew.years; addLog(`${cur.name}와 재계약 (연봉 ${money(S.salary)}원)`, 'gold'); nextSeason(); } });
  } else {
    actions.push({ label: `${cur.name}에 잔류하기`, fn: nextSeason });
  }
  if (S.age >= 32) actions.push({ label: '현역 은퇴하기', fn: retire, cls: 'ghost danger' });
  showModal(`시즌 ${S.season - 1} 종료`, body, actions);
}

function transfer(o) {
  const c = S.clubs[o.clubId];
  const from = club().name;
  const abroad = leagueOf(c.tier).country !== '국내' && leagueOf(club().tier).country === '국내';
  S.clubId = c.id; S.salary = o.salary; S.contract = o.years;
  S.trust = 45; S.rival = newRival();
  addLog(`새 팀 주전 경쟁자: ${S.rival.name} (OVR ${S.rival.ovr})`);
  if (abroad) { toast(`✈ 해외 진출! ${c.name}`, 'gold'); confetti('✈'); }
  news(abroad ? `[오피셜] ${S.name}, ${c.name} 이적 확정! 유럽 무대 도전` : `[오피셜] ${S.name}, ${from} 떠나 ${c.name}행 (연봉 ${money(o.salary)}원)`);
  addLog(`✈ ${from} → ${c.name} (${lgLabel(c.tier)}) ${abroad ? '해외 진출!' : '이적!'} 연봉 ${money(o.salary)}원, ${o.years}년 계약`, 'gold');
  S.reputation += 3;
  nextSeason();
}

function nextSeason() {
  S.pending = null;
  hideModal();
  startSeason();
  addLog(`===== 시즌 ${S.season} 개막 (${S.age}세, ${club().name}) =====`, 'gold');
  if (S.planAuto) setPlan(recommendPlan().id, true);
  save(); render();
}

function retire() {
  const already = S.retired;
  S.retired = true;
  S.pending = null;
  hideModal();
  const tot = S.career.reduce((a, s) => ({ apps: a.apps + s.apps, goals: a.goals + s.goals, assists: a.assists + s.assists }), { apps: 0, goals: 0, assists: 0 });
  const peak = Math.max(...S.career.map((s) => s.ovr), ovr());
  const score = peak + S.trophies.length * 2 + S.reputation / 10;
  const grade = score >= 125 ? '🌟 전설 (Legend)' : score >= 105 ? '🏅 월드클래스' : score >= 90 ? '👍 리그 스타' : score >= 75 ? '⚽ 성실한 프로' : '🌱 언더독';
  if (!already) addLog(`${S.name} 선수 현역 은퇴. 등급: ${grade}`, 'gold');
  if (!S.legendAdded && typeof addLegend === 'function') {
    const pk = S.peak && S.peak.ovr >= ovr() ? S.peak : { ovr: ovr(), stats: { ...S.stats }, age: S.age };
    addLegend({
      id: `${Date.now()}-${rint(1000, 9999)}`, name: S.name, pos: S.pos, style: S.style,
      ovr: pk.ovr, stats: pk.stats, peakAge: pk.age, grade: grade.split(' ').slice(1).join(' ').replace(/[()]/g, ''),
      apps: tot.apps, goals: tot.goals, assists: tot.assists, trophies: S.trophies.length, seasons: S.career.length,
    });
    S.legendAdded = true;
  }
  if (!S.fundGiven) { S.fundGiven = legacyFund(); }
  if (FAST) { save(); return; }
  save(); render();
  showModal('은퇴 – 커리어 결산', `
    <div class="score">${grade}</div>
    <p>${S.career.length}시즌 · ${tot.apps}경기 · ${tot.goals}골 · ${tot.assists}도움</p>
    <p>최고 OVR ${peak} · 명성 ${Math.round(S.reputation)} · 수상 ${S.trophies.length}회</p>
    <p>모은 재산 ${money(S.money + (S.invest || 0))}원 (투자 포함)</p>
    <p class="gold">🏟 구단 운영 자금으로 ${money(S.fundGiven || 0)}원 기부</p>
    <h3>📜 커리어 타임라인</h3>${careerTimeline()}`, [
    { label: `🏟 구단 운영으로 (${S.name} 선수 영입 완료)`, fn: () => { hideModal(); showView('club'); } },
    { label: '새 선수로 다시 시작', cls: 'ghost', fn: () => { localStorage.removeItem(SAVE_KEY); location.reload(); } },
    { label: '기록 보기', fn: hideModal, cls: 'ghost' },
  ]);
}

/* ---------------- 상점 ---------------- */
function buy(id) {
  if (id.startsWith('life:')) { if (lifeBuy(id.slice(5))) { save(); render(); } return; }
  if (id === 'facility') {
    const pr = facilityPrice(S.facility);
    if (S.facility >= 5 || S.money < pr) return;
    S.money -= pr; S.facility++; addLog(`🏟 개인 훈련소 ${S.facility}단계 업그레이드 (-${money(pr)}원)`);
    save(); render(); return;
  }
  if (id === 'invest') { const v = Math.min(1000, Math.floor(S.money)); if (v <= 0) return; S.money -= v; S.invest += v; addLog(`💹 ${money(v)}원 투자`); save(); render(); return; }
  if (id === 'withdraw') { if (!S.invest) return; S.money += S.invest; addLog(`💹 투자금 ${money(S.invest)}원 회수`); S.invest = 0; save(); render(); return; }
  const it = SHOP.find((x) => x.id === id);
  if (S.money < it.price || (it.once && S.items[id])) return;
  S.money -= it.price;
  if (it.once) S.items[id] = true;
  if (id === 'camp') { keyStats().forEach((k) => growStat(k, 2 / 0.9)); S.cond = clamp(S.cond - 20, 0, 100); }
  if (id === 'spa') { S.cond = clamp(S.cond + 40, 0, 100); S.injury = Math.max(0, S.injury - 1); }
  if (id === 'pr') { S.morale = clamp(S.morale + 15, 0, 100); S.reputation += 3; }
  addLog(`🛒 ${it.name} 구매 (-${money(it.price)}원)`);
  save(); render();
}

/* ---------------- 저장 ---------------- */
function save() { if (S && !FAST) localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }
function load() {
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && d.stats) {
    S = d;
    const def = { facility: 0, invest: 0, autoSpend: true, planAuto: false, plan: null, planHalf: null, campHalf: null };
    for (const k in def) if (S[k] === undefined) S[k] = def[k];
    if (S.clubs.length < NT * 8) migrateLeagues();
    if (!S.traits) S.traits = rollTraits();
    if (S.trust === undefined) S.trust = 50;
    if (!S.rival) S.rival = newRival();
    if (!S.skills) S.skills = [];
    if (!S.ach) S.ach = {};
    if (!S.news) S.news = [];
    if (!S.retired && S.missionSeason !== S.season) makeMissions();
    return true;
  } } catch (e) { /* ignore */ }
  return false;
}
// 예전 3부 리그 저장 데이터를 6부 체계로 변환 (현재 시즌은 새로 시작)
function migrateLeagues() {
  const fresh = newClubs();
  const wasOld3 = S.clubs.length === 24;
  S.clubs.forEach((old) => {
    const n = fresh.find((c) => c.name === old.name);
    if (n) { n.tier = wasOld3 ? OLD_TIER_MAP[old.tier] : old.tier; n.str = old.str; }
  });
  const mine = fresh.find((c) => c.name === club().name);
  S.clubs = fresh;
  S.clubId = mine.id;
  S.pending = null;
  startSeason();
  S.planHalf = null;
  addLog('🌍 리그 개편! 해외 리그가 추가되어 이번 시즌을 새로 시작합니다.', 'gold');
}

function addLog(text, cls = '') {
  S.log.unshift({ t: `S${S.season} ${Math.min(S.week, WEEKS_PER_SEASON)}주`, text, cls });
  if (S.log.length > 200) S.log.length = 200;
}

/* ---------------- 렌더링 ---------------- */
function render() {
  if (FAST) return;
  $('#screen-club').classList.toggle('hidden', VIEW !== 'club');
  $('#btn-view').textContent = VIEW === 'club' ? '⚽ 선수 육성' : '🏟 구단 운영';
  $('#btn-reset').classList.toggle('hidden', VIEW === 'club');
  if (VIEW === 'club') { $('#screen-create').classList.add('hidden'); $('#screen-game').classList.add('hidden'); renderClub(); return; }
  if (!S) { $('#screen-create').classList.remove('hidden'); $('#screen-game').classList.add('hidden'); return; }
  $('#screen-create').classList.add('hidden');
  $('#screen-game').classList.remove('hidden');

  const c = club();
  const o = ovr();
  $('#p-card').innerHTML = renderCard();
  renderMissions();
  const tk = $('#ticker');
  if (S.news && S.news[0]) { tk.classList.remove('hidden'); tk.innerHTML = `<b>📰 ${S.news[0].paper}</b><span>${S.news[0].text}</span>`; } else tk.classList.add('hidden');
  $('#p-name').textContent = S.name;
  $('#p-sub').textContent = `${S.age}세 · ${POS_NAME[S.pos]} · ${{ talent: '천재형', hard: '노력형', iron: '철강왕' }[S.style]}`;
  $('#p-ovr').textContent = o;
  $('#p-pot').textContent = `잠재 ${S.potential}`;
  $('#p-traits').innerHTML = traitChips(S.traits);
  setBar('#b-trust', '#t-trust', S.trust, false, true);

  setBar('#b-cond', '#t-cond', S.cond);
  setBar('#b-mor', '#t-mor', S.morale, true);

  $('#p-info').innerHTML = [
    ['소속', `${c.name}`],
    ['리그', `${lgLabel(c.tier)} (전력 ${c.str})`],
    ['연봉 / 계약', `${money(S.salary)}원 / ${Math.max(S.contract, 0)}년`],
    ['보유 자금', `${money(S.money)}원`],
    ['투자 / 훈련소', `${money(S.invest || 0)}원 / ${S.facility || 0}단계`],
    ['집 / 차', `${HOUSES[life().house].name} / ${CARS[life().car].name}`],
    ['명성', Math.round(S.reputation)],
    ['주전 경쟁자', `${S.rival.name} (OVR ${Math.floor(S.rival.ovr)})`],
    ['상태', S.injury > 0 ? `🚑 부상 (${S.injury}주)` : S.retired ? '은퇴' : '정상'],
    ['선발 가능성', S.retired ? '-' : `${Math.round(selectionChance() * 100)}%`],
  ].map(([k, v]) => `<li><span class="muted">${k}</span><b>${v}</b></li>`).join('');

  const ks = keyStats();
  $('#p-stats').innerHTML = STATS.map((s) => {
    const v = S.stats[s.key];
    return `<li class="${ks.includes(s.key) ? 'key' : ''}"><span>${s.name}</span><div class="bar"><i style="width:${v}%"></i></div><b>${Math.floor(v)}</b></li>`;
  }).join('');

  // 주차 헤더
  $('#w-season').textContent = `시즌 ${S.pending ? S.season - 1 : S.season} · ${lgLabel(c.tier)}`;
  $('#w-title').textContent = S.retired ? '은퇴한 선수입니다' : S.pending ? '시즌 종료' : `${S.week}주차 / ${WEEKS_PER_SEASON}`;
  const fx = !S.retired && myFixture();
  $('#w-next').innerHTML = fx ? `다음 경기: <b>${fx.home ? '홈' : '원정'} vs ${S.clubs[fx.opp].name}</b> (전력 ${S.clubs[fx.opp].str})` : '-';

  // 훈련 계획
  const need = needPlan();
  const rec = S.retired ? null : recommendPlan();
  const half = S.week <= HALF ? '상반기' : '하반기';
  $('#plan-title').textContent = S.retired ? '훈련 계획' : need ? `${half} 훈련 계획을 고르세요` : `${half} 훈련 계획 (${half === '상반기' ? '1~7' : '8~14'}주)`;
  $('#plan-rec').innerHTML = rec ? `💡 추천: <b>${TRAININGS.find((t) => t.id === rec.id).name}</b> — ${rec.reason}` : '';
  $('#plan-rec').classList.toggle('hidden', !rec);
  $('#train-grid').innerHTML = planList().map((t) => {
    const sel = !need && S.plan === t.id;
    const dis = S.retired || !need;
    return `<button class="train ${sel ? 'selected' : ''}" data-train="${t.id}" ${dis && !sel ? 'disabled' : ''}><b>${t.name}${rec && rec.id === t.id ? '<span class="badge">추천</span>' : ''}</b><small>${t.desc} · 피로 ${t.fat}</small></button>`;
  }).join('');
  $('#chk-autoplan').checked = !!S.planAuto;
  $('#sel-watch').value = WATCH;
  $('#mini').innerHTML = `<b>${S.name}</b> <span class="pill">${S.pos}</span> <span>OVR <b class="gold-t">${o}</b></span> <span>컨디션 <b>${Math.round(S.cond)}</b></span> <span>💰${money(S.money)}</span>`;
  const left = S.week <= HALF ? HALF - S.week + 1 : WEEKS_PER_SEASON - S.week + 1;
  $('#btn-week').disabled = S.retired || !!S.pending || (need && !S.planAuto);
  $('#btn-half').disabled = $('#btn-week').disabled;
  $('#btn-auto').disabled = S.retired;
  $('#btn-half').textContent = `⏩ 반기 끝까지 (${Math.max(left, 0)}주)`;
  $('#train-hint').textContent = S.retired ? '' : need
    ? '반기마다 훈련 계획을 한 번 정합니다. 추천 계획을 고르거나 원하는 훈련을 고르세요.'
    : `컨디션이 낮으면 자동으로 휴식하고, 부상 중에는 재활합니다. 지금 컨디션 ${Math.round(S.cond)}.`;

  // 로그
  $('#log').innerHTML = S.log.map((l) => `<li class="${l.cls}"><span class="wk">${l.t}</span>${l.text}</li>`).join('');

  renderTable();
  renderShop();
  renderCareer();
}

function setBar(barSel, txtSel, v, blue, purple) {
  const el = $(barSel);
  el.style.width = `${v}%`;
  el.className = purple ? 'purple' : blue ? 'blue' : v < 30 ? 'bad' : v < 55 ? 'warn' : '';
  $(txtSel).textContent = Math.round(v);
}

function renderTable() {
  const rows = sortedTable().map((t, i) => `
    <tr class="${t.id === S.clubId ? 'me' : ''}"><td>${i + 1}</td><td class="l">${S.clubs[t.id].name}</td>
    <td>${t.p}</td><td>${t.w}</td><td>${t.d}</td><td>${t.l}</td><td>${t.gf - t.ga}</td><td><b>${t.pts}</b></td></tr>`).join('');
  const avg = S.ss.apps ? (S.ss.ratingSum / S.ss.apps).toFixed(2) : '-';
  $('#tab-table').innerHTML = `
    <h3>${lgLabel(club().tier)} 순위 <small class="muted">(1위 승격/우승 · 8위 강등)</small></h3>
    <table><thead><tr><th>#</th><th class="l">구단</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득실</th><th>승점</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="muted small">이번 시즌 내 기록: ${S.ss.apps}경기 · ${S.ss.goals}골 · ${S.ss.assists}도움 · 평균평점 ${avg}${S.pos === 'GK' || S.pos === 'DF' ? ` · 무실점 ${S.ss.cleanSheets}` : ''}</p>`;
}

function renderShop() {
  const fl = S.facility || 0;
  const extra = `
    <div class="item"><b>🏟 개인 훈련소 (${fl}/5단계)</b><p>단계당 훈련 효율 +8% (영구)</p><button class="primary" data-buy="facility" ${S.retired || fl >= 5 || S.money < facilityPrice(fl) ? 'disabled' : ''}>${fl >= 5 ? '최고 단계' : `${money(facilityPrice(fl))}원`}</button></div>
    <div class="item"><b>💹 투자 펀드</b><p>잔액 ${money(S.invest || 0)}원 · 시즌 종료마다 -12% ~ +25% 수익</p><button class="primary" data-buy="invest" ${S.retired || S.money < 1 ? 'disabled' : ''}>1,000만원 투자</button> <button class="ghost" data-buy="withdraw" ${!S.invest ? 'disabled' : ''}>전액 회수</button></div>`;
  $('#tab-shop').innerHTML = `<h3>상점 <small class="muted">보유 ${money(S.money)}원</small></h3>
    <label class="chk"><input type="checkbox" id="chk-autospend" ${S.autoSpend ? 'checked' : ''} /> 🤖 자동 지출 켜기 — 돈이 모이면 아이템 → 훈련소 → 재활/전지훈련 → 의료팀·집·차·퍼포먼스 센터·축구교실·기부 → 투자 순으로 알아서 사용 (최소 ${money(RESERVE)}원은 남김)</label>
    ${renderLifeShop()}
    <h3 style="margin-top:14px">🛒 훈련·관리 아이템</h3>
    <div class="shop-grid">${extra}${SHOP.map((it) => {
    const owned = it.once && S.items[it.id];
    const dis = S.retired || owned || S.money < it.price;
    return `<div class="item"><b>${it.name}</b><p>${it.desc}</p><button class="primary" data-buy="${it.id}" ${dis ? 'disabled' : ''}>${owned ? '보유 중' : `${money(it.price)}원`}</button></div>`;
  }).join('')}</div>`;
}

function renderCareer() {
  const rows = S.career.map((s) => `<tr><td>${s.season}</td><td>${s.age}</td><td class="l">${s.club}</td><td>${s.league || `${s.tier}부`} ${s.rank}위</td><td>${s.apps}</td><td>${s.goals}</td><td>${s.assists}</td><td>${s.avg || '-'}</td><td>${s.ovr}</td></tr>`).join('');
  $('#tab-career').innerHTML = `
    <h3>시즌별 기록</h3>
    ${S.career.length ? `<table><thead><tr><th>시즌</th><th>나이</th><th class="l">구단</th><th>순위</th><th>경기</th><th>골</th><th>도움</th><th>평점</th><th>OVR</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">아직 완료된 시즌이 없습니다.</p>'}
    <h3 style="margin-top:16px">🏆 수상 / 업적</h3>
    ${S.trophies.length ? `<ul class="log">${S.trophies.map((t) => `<li class="gold">${t}</li>`).join('')}</ul>` : '<p class="muted">아직 수상 기록이 없습니다.</p>'}
    ${renderAchNews()}`;
}

/* ---------------- 모달 ---------------- */
function showModal(title, body, actions) {
  $('#m-title').textContent = title;
  $('#m-body').innerHTML = body;
  const box = $('#m-actions');
  box.innerHTML = '';
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.className = a.cls || 'primary';
    if (a.html) b.innerHTML = a.html; else b.textContent = a.label;
    b.onclick = a.fn;
    box.appendChild(b);
  });
  $('#modal').classList.remove('hidden');
}
function hideModal() { $('#modal').classList.add('hidden'); }

/* ---------------- 이벤트 바인딩 ---------------- */
let selPos = 'FW', selStyle = 'talent';
function bindSelect(gridSel, attr, setter) {
  $(gridSel).addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $(gridSel).querySelectorAll('button').forEach((x) => x.classList.remove('selected'));
    b.classList.add('selected');
    setter(b.dataset[attr]);
  });
}
bindSelect('#pos-grid', 'pos', (v) => (selPos = v));
bindSelect('#style-grid', 'style', (v) => (selStyle = v));

let curRoll = null;   // 초기화는 club.js 마지막에서
let rerolls = 3;
function renderProspect() {
  const pr = buildProspect(curRoll, selPos, selStyle);
  const g = potGrade(pr.potential);
  $('#prospect').innerHTML = `
    <div class="row"><span>잠재력 <span class="grade g-${g}">${g}</span> <small class="muted">(${pr.potential})</small></span>
    <span>시작 OVR <b>${ovr(pr.stats, selPos)}</b></span></div>
    <div class="traits">${traitChips(pr.traits)}</div>
    <ul>${STATS.map((s) => `<li class="${s.key === pr.special ? 'sp' : ''}"><span>${s.name}${s.key === pr.special ? ' ★' : ''}</span><b>${pr.stats[s.key]}</b></li>`).join('')}</ul>`;
  $('#btn-reroll').textContent = `🎲 다시 뽑기 (남은 ${rerolls}회)`;
  $('#btn-reroll').disabled = rerolls <= 0;
}
$('#btn-reroll').addEventListener('click', () => { if (rerolls > 0) { rerolls--; curRoll = rollProspect(); renderProspect(); } });
$('#pos-grid').addEventListener('click', () => setTimeout(renderProspect));
$('#style-grid').addEventListener('click', () => setTimeout(renderProspect));

$('#btn-start').addEventListener('click', () => {
  const name = $('#in-name').value.trim() || '무명 유망주';
  newGame(name, selPos, selStyle, curRoll);
  render();
});
$('#train-grid').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-train]');
  if (b && !b.disabled && needPlan()) setPlan(b.dataset.train, false);
});
$('#chk-autoplan').addEventListener('change', (e) => {
  S.planAuto = e.target.checked;
  if (S.planAuto && needPlan()) setPlan(recommendPlan().id, true);
  save(); render();
});
$('#btn-week').addEventListener('click', () => playWeeks(1));
$('#sel-watch').addEventListener('change', (e) => setWatch(e.target.value));
$('#btn-auto').addEventListener('click', () => {
  showModal('⚡ 자동 육성', '<p>추천 훈련 계획·자동 지출·이적(상위 리그 우선)을 알아서 고르며 은퇴할 때까지 한 번에 진행합니다. 은퇴하면 구단 선수단에 자동 등록됩니다.</p>', [
    { label: '은퇴까지 자동 진행', fn: () => { hideModal(); autoCareer(); } },
    { label: '취소', cls: 'ghost', fn: hideModal },
  ]);
});
$('#btn-start-auto').addEventListener('click', () => {
  const name = $('#in-name').value.trim() || '무명 유망주';
  newGame(name, selPos, selStyle, curRoll);
  autoCareer();
});
$('#btn-half').addEventListener('click', () => playWeeks(S.week <= HALF ? HALF - S.week + 1 : WEEKS_PER_SEASON - S.week + 1));
$('#tab-shop').addEventListener('change', (e) => {
  if (e.target.id === 'chk-autospend') { S.autoSpend = e.target.checked; addLog(`🤖 자동 지출 ${S.autoSpend ? '켜짐' : '꺼짐'}`); save(); render(); }
});
$('#tab-shop').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-buy]');
  if (b && !b.disabled) buy(b.dataset.buy);
});
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('.tab'); if (!b) return;
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.tab-body').forEach((x) => x.classList.add('hidden'));
  $(`#tab-${b.dataset.tab}`).classList.remove('hidden');
});
$('#btn-save').addEventListener('click', () => { save(); if (S) { addLog('💾 저장 완료'); render(); } });
$('#btn-reset').addEventListener('click', () => {
  showModal('새 게임', '<p>현재 선수 기록이 모두 삭제됩니다. 새로 시작할까요?</p>', [
    { label: '삭제하고 새로 시작', cls: 'primary', fn: () => { localStorage.removeItem(SAVE_KEY); location.reload(); } },
    { label: '취소', cls: 'ghost', fn: hideModal },
  ]);
});

// 초기화는 마지막 스크립트(club.js)에서 실행
