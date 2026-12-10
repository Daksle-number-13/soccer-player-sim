'use strict';
/* ============================================================
 * 필살기 · 업적 · 뉴스 헤드라인 · 선수 카드
 * ============================================================ */

/* ---------------- 필살기 (능력치 조건으로 해금) ---------------- */
const SKILLS = {
  curl:     { name: '감아차기', icon: '🌙', need: { sho: 75 }, desc: '슈팅 선택지 성공률 +8%' },
  knuckle:  { name: '무회전 슛', icon: '💥', need: { sho: 85 }, desc: '프리킥·중거리 전용 필살기 선택지',
    add: { fk: { label: '💥 무회전 슛', stat: 'sho', base: 0.4, kind: 'goal' }, through: { label: '💥 무회전 중거리', stat: 'sho', base: 0.32, kind: 'goal' } } },
  marseille:{ name: '마르세유 턴', icon: '🌀', need: { dri: 80 }, desc: '1:1·돌파 전용 필살기 선택지',
    add: { one: { label: '🌀 마르세유 턴 후 마무리', stat: 'dri', base: 0.48, kind: 'goal' }, through: { label: '🌀 마르세유 턴 돌파', stat: 'dri', base: 0.44, kind: 'goal' } } },
  killpass: { name: '킬패스', icon: '🎯', need: { pas: 82 }, desc: '도움 선택지 성공률 +12%' },
  rocket:   { name: '로켓 스타트', icon: '🚀', need: { spd: 85 }, desc: '속도·드리블 선택지 +10%' },
  tower:    { name: '공중 장악', icon: '🗼', need: { phy: 82 }, desc: '헤딩·몸싸움 선택지 +12%' },
  bicycle:  { name: '바이시클킥', icon: '🤸', need: { sho: 80, dri: 75 }, desc: '헤딩 경합 전용 필살기 선택지',
    add: { header: { label: '🤸 바이시클킥', stat: 'sho', base: 0.3, kind: 'goal' } } },
  wall:     { name: '철벽 수비', icon: '🧱', need: { def: 82 }, desc: '수비 선택지 성공률 +12%' },
  slide:    { name: '태클 장인', icon: '🦵', need: { def: 88 }, desc: '수비 위기 전용 필살기 선택지',
    add: { counter: { label: '🦵 완벽한 슬라이딩 태클', stat: 'def', base: 0.72, kind: 'def' }, last: { label: '🦵 완벽한 슬라이딩 태클', stat: 'def', base: 0.7, kind: 'def' } } },
  cat:      { name: '고양이 반사신경', icon: '🐱', need: { gk: 82 }, desc: '골키퍼 선택지 성공률 +12%' },
  pkking:   { name: 'PK 장인', icon: '👑', need: { gk: 88 }, desc: 'PK 선방 확률 대폭 상승' },
};
const SKILL_BONUS = { curl: { sho: 0.08 }, killpass: { kind: 'assist', v: 0.12 }, rocket: { spd: 0.1, dri: 0.1 }, tower: { phy: 0.12 }, wall: { def: 0.12 }, cat: { gk: 0.12 } };
const hasSkill = (k) => S && S.skills && S.skills.includes(k);

function checkSkills() {
  if (!S.skills) S.skills = [];
  for (const [k, sk] of Object.entries(SKILLS)) {
    if (S.skills.includes(k)) continue;
    if (Object.entries(sk.need).every(([st, v]) => S.stats[st] >= v)) {
      S.skills.push(k);
      addLog(`🔓 필살기 해금: ${sk.icon} ${sk.name} — ${sk.desc}`, 'gold');
      news(`${S.name}, 신무기 '${sk.name}' 장착… "이제 막을 수 없다"`);
      if (!FAST) { skillCutin(sk); confetti(sk.icon); }
    }
  }
}
function skillBonus(c) {
  let b = 0;
  for (const k of S.skills || []) {
    const sb = SKILL_BONUS[k];
    if (!sb) continue;
    if (sb.kind && sb.kind === c.kind) b += sb.v;
    if (sb[c.stat]) b += sb[c.stat];
  }
  if (c.kind === 'pksave' && hasSkill('pkking')) b += 0.2;
  return b;
}
function momentChoices(type) {
  const base = MOMENTS[type].choices.slice();
  for (const k of S.skills || []) {
    const add = SKILLS[k].add && SKILLS[k].add[type];
    if (add) base.push({ ...add, skill: SKILLS[k].name, icon: SKILLS[k].icon });
  }
  return base;
}
let CUT_T = 0;   // 여러 개가 동시에 뜨면 순서대로 보여주기
function skillCutin(sk, text) {
  const now = Date.now(), at = Math.max(now, CUT_T);
  CUT_T = at + 1700;
  if (at > now) { setTimeout(() => showCutin(sk, text), at - now); return; }
  showCutin(sk, text);
}
function showCutin(sk, text) {
  const el = document.createElement('div');
  el.className = 'cutin';
  el.innerHTML = `<div class="cutin-bar"><span class="cutin-icon">${sk.icon}</span><div><small>${text || '필살기 해금!'}</small><b>${sk.name}</b></div></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/* ---------------- 업적 ---------------- */
const ACH = {
  debut:     { name: '프로 데뷔', icon: '👟' },
  firstGoal: { name: '데뷔골', icon: '⚽' },
  brace:     { name: '멀티골', icon: '✌' },
  hattrick:  { name: '해트트릭', icon: '🎩' },
  poker:     { name: '포트트릭 (4골)', icon: '🃏' },
  motm:      { name: '첫 경기 MVP', icon: '⭐' },
  perfect:   { name: '평점 10 만점', icon: '💯' },
  g50:       { name: '통산 50골', icon: '🥉' },
  g100:      { name: '통산 100골', icon: '🥈' },
  g200:      { name: '통산 200골', icon: '🥇' },
  a50:       { name: '통산 50도움', icon: '🅰' },
  app100:    { name: '100경기 출전', icon: '💪' },
  app300:    { name: '300경기 출전', icon: '🏛' },
  abroad:    { name: '해외 진출', icon: '✈' },
  topLeague: { name: '빅리그 입성', icon: '🌍' },
  title:     { name: '첫 리그 우승', icon: '🏆' },
  cl:        { name: '챔스 우승', icon: '🏆' },
  wc:        { name: '월드컵 우승', icon: '🌍' },
  ballon:    { name: '발롱도르', icon: '🥇' },
  ovr80:     { name: 'OVR 80 돌파', icon: '📈' },
  ovr90:     { name: 'OVR 90 돌파', icon: '🚀' },
  skills3:   { name: '필살기 3개 보유', icon: '🔓' },
  rich:      { name: '자산 100억', icon: '💰' },
  teen:      { name: '10대 득점왕', icon: '🌱' },
};
function unlockAch(k) {
  if (!S.ach) S.ach = {};
  if (S.ach[k]) return;
  S.ach[k] = { season: S.season, age: S.age };
  const a = ACH[k];
  addLog(`🏅 업적 달성: ${a.icon} ${a.name}`, 'gold');
  if (!FAST) { toast(`🏅 업적: ${a.icon} ${a.name}`, 'gold'); if (['hattrick', 'poker', 'g100', 'g200', 'perfect', 'cl', 'wc', 'ballon', 'ovr90'].includes(k)) confetti(a.icon); }
}
function careerTotals() {
  const t = S.career.reduce((a, s) => ({ apps: a.apps + s.apps, goals: a.goals + s.goals, assists: a.assists + s.assists }), { apps: 0, goals: 0, assists: 0 });
  t.apps += S.ss.apps; t.goals += S.ss.goals; t.assists += S.ss.assists;
  return t;
}
// 경기 1개가 끝난 뒤 (결정적 순간 반영 후)
function afterMatch(m) {
  if (!m || !m.played) return;
  const g = m.myGoals || 0, a = m.myAssists || 0;
  const rating = m.ctx ? m.ctx.rating : m.rating;
  unlockAch('debut');
  if (g >= 1) unlockAch('firstGoal');
  if (g >= 2) unlockAch('brace');
  if (g >= 3) { unlockAch('hattrick'); news(`${S.name}, 해트트릭 폭발! ${m.meTeam === 'home' ? m.awayName : m.homeName} 상대로 ${g}골`); }
  if (g >= 4) unlockAch('poker');
  if (rating >= 8.5) unlockAch('motm');
  if (rating >= 10) { unlockAch('perfect'); news(`평점 10점 만점! ${S.name}의 완벽한 경기`); }
  if (g >= 2 && g < 3 && Math.random() < 0.4) news(`${S.name} 멀티골… ${club().name} ${m.ctx && m.ctx.gf > m.ctx.ga ? '승리 견인' : '고군분투'}`);
  if (a >= 2) news(`${S.name}, 도움 ${a}개로 공격 지휘`);
  const t = careerTotals();
  if (t.goals >= 50) unlockAch('g50');
  if (t.goals >= 100) { if (!(S.ach || {}).g100) news(`${S.name}, 프로 통산 100호골 달성!`); unlockAch('g100'); }
  if (t.goals >= 200) unlockAch('g200');
  if (t.assists >= 50) unlockAch('a50');
  if (t.apps >= 100) unlockAch('app100');
  if (t.apps >= 300) unlockAch('app300');
}
function checkAchGeneral() {
  if (ovr() >= 80) unlockAch('ovr80');
  if (ovr() >= 90) unlockAch('ovr90');
  if ((S.skills || []).length >= 3) unlockAch('skills3');
  if (S.money + (S.invest || 0) >= 1000000) unlockAch('rich');
  if (leagueOf(club().tier).country !== '국내') unlockAch('abroad');
  if (lgBase(club().tier) >= 82) unlockAch('topLeague');
  const tr = S.trophies.join('|');
  if (S.trophies.some((x) => / 우승$/.test(x) && !x.includes('챔피언스') && !x.includes('월드컵'))) unlockAch('title');
  if (tr.includes('챔피언스리그 우승')) unlockAch('cl');
  if (tr.includes('월드컵 우승')) unlockAch('wc');
  if (tr.includes('발롱도르')) unlockAch('ballon');
  if (S.age <= 19 && tr.includes('득점왕')) unlockAch('teen');
}

/* ---------------- 뉴스 헤드라인 ---------------- */
const PAPERS = ['스포츠투데이', '풋볼데일리', '골닷뉴스', '그라운드저널', '킥오프신문'];
function news(text) {
  if (!S.news) S.news = [];
  S.news.unshift({ t: `S${S.season} ${Math.min(S.week, WEEKS_PER_SEASON)}주`, paper: pick(PAPERS), text });
  if (S.news.length > 40) S.news.length = 40;
}

/* ---------------- 선수 카드 (등급 + 레이더) ---------------- */
function cardTier(o) { return o >= 88 ? 'legend' : o >= 80 ? 'gold' : o >= 70 ? 'silver' : 'bronze'; }
function radarSVG(stats, keys) {
  const n = keys.length, cx = 60, cy = 60, R = 46;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  const ring = (v) => keys.map((_, i) => pt(i, v).join(',')).join(' ');
  const poly = keys.map((k, i) => pt(i, clamp(stats[k] / 100, 0.05, 1)).join(',')).join(' ');
  const labels = keys.map((k, i) => { const [x, y] = pt(i, 1.22); return `<text x="${x}" y="${y + 3}" text-anchor="middle">${STATS.find((s) => s.key === k).name}</text>`; }).join('');
  return `<svg viewBox="-8 -6 136 132" class="radar"><polygon points="${ring(1)}" class="r-bg"/><polygon points="${ring(0.66)}" class="r-bg"/><polygon points="${ring(0.33)}" class="r-bg"/><polygon points="${poly}" class="r-val"/>${labels}</svg>`;
}
function renderCard() {
  const o = ovr();
  const keys = S.pos === 'GK' ? ['gk', 'phy', 'pas', 'spd', 'def', 'dri'] : ['spd', 'sho', 'pas', 'dri', 'def', 'phy'];
  return `<div class="pcard ${cardTier(o)}">
    <div class="pc-top"><div><b class="pc-ovr">${o}</b><small>${S.pos}</small></div><div class="pc-skills">${(S.skills || []).map((k) => `<span title="${SKILLS[k].name}">${SKILLS[k].icon}</span>`).join('')}</div></div>
    ${radarSVG(S.stats, keys)}
    <div class="pc-name">${S.name}</div>
    <div class="pc-club">${club().name}</div>
  </div>`;
}
function renderAchNews() {
  const got = Object.keys(S.ach || {});
  return `
    <h3 style="margin-top:16px">🏅 업적 (${got.length}/${Object.keys(ACH).length})</h3>
    <div class="ach-grid">${Object.entries(ACH).map(([k, a]) => `<div class="ach ${S.ach && S.ach[k] ? 'on' : ''}"><span>${a.icon}</span><small>${a.name}${S.ach && S.ach[k] ? `<br><em>${S.ach[k].age}세</em>` : ''}</small></div>`).join('')}</div>
    <h3 style="margin-top:16px">🔓 필살기 (${(S.skills || []).length}/${Object.keys(SKILLS).length})</h3>
    <div class="ach-grid">${Object.entries(SKILLS).map(([k, sk]) => `<div class="ach ${hasSkill(k) ? 'on' : ''}" title="${sk.desc}"><span>${sk.icon}</span><small>${sk.name}<br><em>${Object.entries(sk.need).map(([st, v]) => `${STATS.find((x) => x.key === st).name} ${v}`).join(', ')}</em></small></div>`).join('')}</div>
    <h3 style="margin-top:16px">📰 뉴스</h3>
    ${(S.news || []).length ? `<ul class="log">${S.news.map((n) => `<li><span class="wk">${n.t}</span><b>[${n.paper}]</b> ${n.text}</li>`).join('')}</ul>` : '<p class="muted">아직 기사가 없습니다.</p>'}`;
}
