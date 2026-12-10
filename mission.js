'use strict';
/* ============================================================
 * 시즌 목표 미션 · 성장 리포트 · 은퇴 커리어 타임라인
 * ============================================================ */

/* ---------------- 시즌 목표 ---------------- */
// 진행값을 돌려주는 함수들. live=true 는 시즌 중 달성 즉시 확정되는 누적형 목표
const MISSION_TYPES = {
  goals:   { icon: '⚽', live: true,  txt: (n) => `리그 ${n}골`, val: () => S.ss.goals },
  assists: { icon: '🅰', live: true,  txt: (n) => `리그 ${n}도움`, val: () => S.ss.assists },
  points:  { icon: '🔥', live: true,  txt: (n) => `공격포인트 ${n}개`, val: () => S.ss.goals + S.ss.assists },
  cs:      { icon: '🧤', live: true,  txt: (n) => `무실점 ${n}경기`, val: () => S.ss.cleanSheets },
  apps:    { icon: '👟', live: true,  txt: (n) => `${n}경기 출전`, val: () => S.ss.apps },
  motm:    { icon: '⭐', live: true,  txt: (n) => `경기 MVP ${n}회`, val: () => S.ss.motm },
  rating:  { icon: '📈', live: false, txt: (n) => `평균 평점 ${n.toFixed(1)} 이상`, val: () => (S.ss.apps ? +(S.ss.ratingSum / S.ss.apps).toFixed(2) : 0) },
  rank:    { icon: '🏆', live: false, txt: (n) => (n === 1 ? '리그 우승' : `리그 ${n}위 이내`), val: () => myRank(), lower: true },
};
function myRank() { return sortedTable().findIndex((t) => t.id === S.clubId) + 1; }

function makeMissions() {
  const d = clamp(ovr() - lgBase(club().tier), -10, 15);
  const r = (v, lo, hi) => Math.round(clamp(v, lo, hi));
  const posGoal = {
    FW: { type: 'goals', n: r(6 + d * 0.35, 3, 14) },
    MF: pick([{ type: 'points', n: r(5 + d * 0.25, 3, 10) }, { type: 'assists', n: r(3 + d * 0.15, 2, 7) }]),
    DF: { type: 'cs', n: r(2 + d * 0.12, 1, 5) },
    GK: { type: 'cs', n: r(2.5 + d * 0.15, 1, 6) },
  }[S.pos];
  const pool = [
    { type: 'apps', n: d >= 0 ? 11 : 8 },
    { type: 'rating', n: +clamp(6.5 + d * 0.03, 6.2, 7.4).toFixed(1) },
    { type: 'rank', n: d >= 6 ? 1 : d >= 2 ? 3 : d >= -3 ? 4 : 6 },
    { type: 'motm', n: d >= 5 ? 2 : 1 },
  ];
  const picks = [];
  while (picks.length < 2) { const p = pick(pool); if (!picks.includes(p)) picks.push(p); }
  S.missions = [posGoal, ...picks].map((x) => ({ ...x, done: false }));
  S.missionSeason = S.season;
}
function missionReward(m) {
  const cash = Math.max(300, Math.round(S.salary * 0.08));
  S.money += cash;
  S.reputation += 3;
  addTrust(4);
  const ks = (typeof growable === 'function' ? growable() : []);
  const k = ks.length ? pick(ks) : pick(keyStats());
  S.stats[k] = clamp(S.stats[k] + 1, 1, 99);
  const nm = STATS.find((s) => s.key === k).name;
  return `보너스 ${money(cash)}원 · ${nm} +1 · 감독 신뢰 ↑`;
}
function completeMission(m) {
  m.done = true;
  const rw = missionReward(m);
  const t = MISSION_TYPES[m.type];
  addLog(`🎯 시즌 목표 달성! ${t.icon} ${t.txt(m.n)} → ${rw}`, 'gold');
  if (!FAST) toast(`🎯 목표 달성! ${t.txt(m.n)}`, 'gold');
  return rw;
}
// 시즌 중 매주 (누적형만)
function checkMissionsLive() {
  if (!S.missions || S.missionSeason !== S.season) return;
  S.missions.forEach((m) => { const t = MISSION_TYPES[m.type]; if (!m.done && t.live && t.val() >= m.n) completeMission(m); });
}
// 시즌 종료 시 전부 판정. 결산 화면용 html 반환
function finishMissions() {
  if (!S.missions || S.missionSeason !== S.season) return '';
  S.missions.forEach((m) => {
    const t = MISSION_TYPES[m.type];
    if (m.done) return;
    const v = t.val();
    if (t.lower ? v > 0 && v <= m.n : v >= m.n) completeMission(m);
  });
  const ok = S.missions.filter((m) => m.done).length;
  let perfect = '';
  if (ok === S.missions.length) {
    keyStats().forEach((k) => (S.stats[k] = clamp(S.stats[k] + 1, 1, 99)));
    S.reputation += 8; S.morale = clamp(S.morale + 10, 0, 100);
    addLog('🌟 완벽한 시즌! 시즌 목표 전부 달성 → 주요 능력치 전부 +1', 'gold');
    news(`${S.name}, 완벽한 시즌… 목표 전부 달성하며 한 단계 성장`);
    perfect = '<p class="gold">🌟 완벽한 시즌! 주요 능력치 전부 +1</p>';
  } else if (ok === 0) {
    addTrust(-5);
    addLog('😓 시즌 목표를 하나도 달성하지 못했습니다. 감독 신뢰 하락', 'bad');
  }
  return `<h3>🎯 시즌 목표 ${ok}/${S.missions.length}</h3><ul class="mis-list">${S.missions.map((m) => `<li class="${m.done ? 'ok' : 'no'}">${m.done ? '✅' : '❌'} ${MISSION_TYPES[m.type].txt(m.n)} <small>(${fmtVal(m)})</small></li>`).join('')}</ul>${perfect}`;
}
function fmtVal(m) { const v = MISSION_TYPES[m.type].val(); return m.type === 'rank' ? `${v}위` : m.type === 'rating' ? v.toFixed(2) : v; }
function renderMissions() {
  const box = $('#missions');
  if (!box) return;
  if (!S.missions || S.missionSeason !== S.season || S.retired) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const done = S.missions.filter((m) => m.done).length;
  box.innerHTML = `<div class="mis-head"><b>🎯 시즌 ${S.season} 목표</b><small>${done}/${S.missions.length} 달성 · 전부 달성 시 주요 능력치 +1</small></div>
    ${S.missions.map((m) => {
      const t = MISSION_TYPES[m.type];
      const v = t.val();
      const pct = m.done ? 100 : t.lower ? (v && v <= m.n ? 100 : clamp(100 - (v - m.n) * 15, 5, 95)) : m.type === 'rating' ? clamp((v / m.n) * 100, 0, 100) : clamp((v / m.n) * 100, 0, 100);
      return `<div class="mis ${m.done ? 'done' : ''}"><span>${t.icon} ${t.txt(m.n)}</span><div class="bar"><i style="width:${pct}%"></i></div><b>${m.done ? '✅' : fmtVal(m)}</b></div>`;
    }).join('')}`;
}

/* ---------------- 성장 리포트 (반기 요약용) ---------------- */
function growthReport(before, ovr0) {
  if (!before) return '';
  const rows = STATS.filter((s) => S.stats[s.key] !== before[s.key]).map((s) => {
    const d = Math.round((S.stats[s.key] - before[s.key]) * 10) / 10;
    return `<span class="gchip ${d > 0 ? 'up' : 'down'}">${s.name} ${d > 0 ? '+' : ''}${d}</span>`;
  });
  const o = ovr();
  return `<div class="growth"><div class="g-ovr">OVR <b>${ovr0}</b> → <b class="${o > ovr0 ? 'up' : ''}">${o}</b>${o > ovr0 ? ` <em>▲${o - ovr0}</em>` : ''}</div>${rows.length ? `<div class="gchips">${rows.join('')}</div>` : '<small class="muted">능력치 변화 없음</small>'}</div>`;
}

/* ---------------- 은퇴 커리어 타임라인 ---------------- */
function careerTimeline() {
  const ev = [];
  const firstAbroad = S.career.findIndex((c) => c.tier >= 7);
  S.career.forEach((c, i) => {
    const tags = [];
    if (i === 0) tags.push('🌱 프로 데뷔');
    if (i === firstAbroad) tags.push('✈ 해외 진출');
    if (i > 0 && S.career[i - 1].club !== c.club && i !== firstAbroad) tags.push('🔁 이적');
    S.trophies.filter((t) => t.startsWith(`시즌${c.season} `)).forEach((t) => tags.push(t.replace(/^시즌\d+ \(\d+세\) /, '')));
    ev.push({ age: c.age, club: c.club, league: c.league || '', goals: c.goals, assists: c.assists, ovr: c.ovr, tags });
  });
  const maxO = Math.max(...ev.map((e) => e.ovr), 1);
  return `<div class="timeline">${ev.map((e) => `<div class="tl ${e.tags.length > 1 ? 'big' : ''}">
      <div class="tl-age">${e.age}세</div>
      <div class="tl-body"><b>${e.club}</b> <small class="muted">${e.league}</small>
        <div class="tl-bar"><i style="width:${(e.ovr / maxO) * 100}%"></i><span>OVR ${e.ovr} · ${e.goals}골 ${e.assists}도움</span></div>
        ${e.tags.length ? `<div class="tl-tags">${e.tags.map((t) => `<span>${t}</span>`).join('')}</div>` : ''}
      </div></div>`).join('')}</div>`;
}
