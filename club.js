'use strict';
/* ============================================================
 * 구단 운영 모드
 * - 은퇴한 내 선수(명예의 전당)만으로 선수단 구성
 * - 4-3-3 베스트 11 자동 선발, 능력치 기반 자동 경기
 * ============================================================ */

const ROSTER_KEY = 'soccer-player-sim-roster';
const CLUB_KEY = 'soccer-player-sim-club';
const FORMATION = [
  { pos: 'GK', n: 1 }, { pos: 'DF', n: 4 }, { pos: 'MF', n: 3 }, { pos: 'FW', n: 3 },
];
const EMPTY_SLOT = 25;        // 빈 자리 능력치
const OUT_OF_POS = 12;        // 포지션 외 출전 페널티
const MAX_ROSTER = 23;
const clubFacPrice = (lv) => 800 * (lv + 1);
const prizeOf = (tier) => Math.round(300 * Math.pow(1.6, (lgBase(tier) - 49) / 6));   // 시즌 상금 기준 (만원)

let R = [];     // 명예의 전당 (내가 키운 선수)
let C = null;   // 구단 상태

function loadClub() {
  try { R = JSON.parse(localStorage.getItem(ROSTER_KEY)) || []; } catch (e) { R = []; }
  try { C = JSON.parse(localStorage.getItem(CLUB_KEY)); } catch (e) { C = null; }
  if (C && C.clubs.length < NT * 8) migrateClubLeagues();
}
// 예전 3부 리그 구단 데이터를 6부 체계로 변환
function migrateClubLeagues() {
  const fresh = newClubs();
  const wasOld3 = C.clubs.length === 24;
  const mapT = (t) => (wasOld3 ? OLD_TIER_MAP[t] : t);
  C.clubs.forEach((old) => {
    if (old.me) return;
    const n = fresh.find((c) => c.name === old.name);
    if (n) { n.tier = mapT(old.tier); n.str = old.str; }
  });
  const meOld = C.clubs[C.myId];
  const me = fresh.filter((c) => c.tier === START_TIER).pop();
  me.name = C.name; me.me = true; me.tier = mapT(meOld.tier);
  C.clubs = fresh; C.myId = me.id;
  startClubSeason();
  clubLog('🌍 리그 개편! 해외 리그가 추가되어 이번 시즌을 새로 시작합니다.', 'gold');
  saveClub();
}
function saveClub() {
  localStorage.setItem(ROSTER_KEY, JSON.stringify(R));
  if (C) localStorage.setItem(CLUB_KEY, JSON.stringify(C));
}

/* 은퇴 시 game.js에서 호출 */
function addLegend(p) {
  loadClub();
  R.push({ ...p, inSquad: R.filter((x) => x.inSquad).length < MAX_ROSTER });
  saveClub();
}

/* ---------------- 구단 생성 / 시즌 ---------------- */
function newClubState(name) {
  const clubs = newClubs();
  const me = clubs.filter((c) => c.tier === START_TIER).pop();   // 국내 최하위 리그 마지막 구단 자리에서 창단
  me.name = name; me.me = true;
  C = { name, myId: me.id, clubs, season: 1, round: 1, money: 500, facility: 0, fixtures: null, table: null, ps: {}, log: [], history: [], trophies: [] };
  startClubSeason();
  absorbFund();
  clubLog(`🏟 ${name} 창단! ${lgLabel(START_TIER)}에서 출발합니다.`, 'gold');
  saveClub();
}
// 은퇴 선수들이 남긴 구단 운영 자금 입금
function absorbFund() {
  const f = +localStorage.getItem(FUND_KEY) || 0;
  if (f > 0 && C) {
    C.money += f; localStorage.removeItem(FUND_KEY);
    clubLog(`💰 은퇴 선수 기부금 ${money(f)}원이 구단 자금으로 입금됐습니다!`, 'gold');
    saveClub();
  }
}
function myClubObj() { return C.clubs[C.myId]; }

function startClubSeason() {
  const tier = myClubObj().tier;
  const teams = C.clubs.filter((c) => c.tier === tier).map((c) => c.id);
  const rounds = [];
  const arr = teams.slice();
  for (let r = 0; r < arr.length - 1; r++) {
    const pairs = [];
    for (let i = 0; i < arr.length / 2; i++) pairs.push([arr[i], arr[arr.length - 1 - i]]);
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  C.fixtures = rounds.concat(rounds.map((r) => r.map(([a, b]) => [b, a])));
  C.table = {};
  teams.forEach((id) => (C.table[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
  C.ps = {};
  C.round = 1;
}

/* ---------------- 선수단 / 베스트 11 ---------------- */
function squad() { return R.filter((p) => p.inSquad); }

function bestEleven() {
  const pool = squad().slice().sort((a, b) => b.ovr - a.ovr);
  const used = new Set();
  const slots = [];
  FORMATION.forEach((f) => {
    for (let i = 0; i < f.n; i++) {
      const p = pool.find((x) => !used.has(x.id) && x.pos === f.pos);
      if (p) { used.add(p.id); slots.push({ pos: f.pos, p, val: p.ovr, natural: true }); }
      else slots.push({ pos: f.pos, p: null, val: EMPTY_SLOT });
    }
  });
  // 빈 자리는 남은 선수로 포지션 변경 출전 (GK는 필드플레이어로 대체 시 큰 페널티)
  slots.forEach((s) => {
    if (s.p) return;
    const p = pool.find((x) => !used.has(x.id));
    if (!p) return;
    used.add(p.id);
    const pen = s.pos === 'GK' || p.pos === 'GK' ? OUT_OF_POS * 2 : OUT_OF_POS;
    s.p = p; s.val = Math.max(EMPTY_SLOT, p.ovr - pen); s.natural = false;
  });
  const bench = pool.filter((x) => !used.has(x.id));
  return { slots, bench };
}

function teamStrength(xi = bestEleven()) {
  const avg = xi.slots.reduce((a, s) => a + s.val, 0) / xi.slots.length;
  const depth = Math.min(xi.bench.length, 7) * 0.3;     // 벤치 뎁스 보너스
  return Math.round(avg + depth + (C ? C.facility : 0));
}

/* ---------------- 경기 진행 ---------------- */
function clubRecord(id, gf, ga) {
  const t = C.table[id];
  t.p++; t.gf += gf; t.ga += ga;
  if (gf > ga) { t.w++; t.pts += 3; } else if (gf === ga) { t.d++; t.pts += 1; } else t.l++;
}
function clubTable() {
  return Object.entries(C.table).map(([id, t]) => ({ id: +id, ...t }))
    .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
}
function weightedPick(list, wfn) {
  const tot = list.reduce((a, x) => a + wfn(x), 0);
  if (tot <= 0) return null;
  let r = Math.random() * tot;
  for (const x of list) { r -= wfn(x); if (r <= 0) return x; }
  return list[list.length - 1];
}

function playClubRound() {
  if (C.round > WEEKS_PER_SEASON) return;
  const xi = bestEleven();
  const myStr = teamStrength(xi);
  for (const [h, a] of C.fixtures[C.round - 1]) {
    if (h !== C.myId && a !== C.myId) {
      const [gh, ga] = simScore(C.clubs[h].str, C.clubs[a].str, true);
      clubRecord(h, gh, ga); clubRecord(a, ga, gh);
      continue;
    }
    const home = h === C.myId;
    const opp = C.clubs[home ? a : h];
    const [gf, ga] = simScore(myStr, opp.str, home);
    clubRecord(C.myId, gf, ga); clubRecord(opp.id, ga, gf);

    // 득점자 / 도움
    const players = xi.slots.filter((s) => s.p);
    const scorers = [];
    const myGoals = [];
    for (let i = 0; i < gf; i++) {
      const sc = weightedPick(players, (s) => ({ FW: 5, MF: 2, DF: 0.6, GK: 0 }[s.pos]) * (s.p.stats.sho || 40));
      if (!sc) continue;
      const as = weightedPick(players.filter((s) => s !== sc), (s) => ({ FW: 1.5, MF: 3, DF: 1, GK: 0.2 }[s.pos]) * (s.p.stats.pas || 40));
      stat(sc.p.id).g++;
      sc.p.clubGoals = (sc.p.clubGoals || 0) + 1;
      const hasAs = as && Math.random() < 0.75;
      if (hasAs) stat(as.p.id).a++;
      scorers.push(sc.p.name);
      myGoals.push({ scorer: sc.p.name, mine: true, assist: hasAs ? as.p.name : null, assistMine: hasAs });
    }
    players.forEach((s) => stat(s.p.id).apps++);
    const res = gf > ga ? '승' : gf === ga ? '무' : '패';
    const sc = scorers.length ? ` ⚽ ${Object.entries(scorers.reduce((m, n) => ((m[n] = (m[n] || 0) + 1), m), {})).map(([n, c]) => (c > 1 ? `${n}(${c})` : n)).join(', ')}` : '';
    clubLog(`[${C.round}R] ${home ? '홈' : '원정'} vs ${opp.name} ${gf}:${ga} ${res}${sc}`, gf > ga ? 'good' : gf < ga ? 'bad' : '');
    C.money += gf > ga ? 60 : gf === ga ? 25 : 10;   // 경기 수입
    const oppGoals = Array.from({ length: ga }, () => ({ scorer: randName(), assist: Math.random() < 0.6 ? randName() : null }));
    const chance = players.filter((s) => s.pos !== 'GK');
    CLUB_LAST = {
      homeName: home ? C.name : opp.name, awayName: home ? opp.name : C.name,
      homeGoals: home ? myGoals : oppGoals, awayGoals: home ? oppGoals : myGoals,
      homeMine: home, awayMine: !home, meTeam: home ? 'home' : 'away', meSlot: -1,
      chances: chance.length ? Array.from({ length: rint(1, 3) }, () => ({ team: home ? 'home' : 'away', name: pick(chance).p.name, mine: true })) : [],
      sub: `구단 시즌 ${C.season} · ${C.round}라운드 · 팀 전력 ${myStr} vs ${opp.str}`,
      footer: `${C.name} ${gf > ga ? '승리! 🎉' : gf === ga ? '무승부' : '패배'}`,
    };
  }
  C.round++;
  if (C.round > WEEKS_PER_SEASON) endClubSeason();
}
let CLUB_LAST = null;
let CLUB_RUNNING = false;
async function playClubRounds(n) {
  if (CLUB_RUNNING) return;
  CLUB_RUNNING = true; LIVE.skipAll = false;
  try {
    const season = C.season;
    for (let i = 0; i < n && C.season === season; i++) {
      CLUB_LAST = null;
      playClubRound();
      saveClub();
      render();
      if (CLUB_LAST && WATCH !== 'off') await playLive(CLUB_LAST);
    }
  } finally { CLUB_RUNNING = false; saveClub(); render(); }
}
function stat(id) { return (C.ps[id] = C.ps[id] || { g: 0, a: 0, apps: 0 }); }

function endClubSeason() {
  const table = clubTable();
  const rank = table.findIndex((t) => t.id === C.myId) + 1;
  const me = myClubObj();
  const lg = leagueOf(me.tier);
  const prize = Math.round(prizeOf(me.tier) * (1 + (8 - rank) * 0.15));
  C.money += prize;
  const top = Object.entries(C.ps).sort((a, b) => b[1].g - a[1].g)[0];
  const topP = top && R.find((p) => p.id === top[0]);
  const notes = [];
  if (rank === 1) { C.trophies.push(`시즌${C.season} ${lgLabel(me.tier)} 우승`); notes.push(`🏆 ${lgLabel(me.tier)} 우승!`); }

  // 승강: 각 리그 1위 승격 / 8위 강등 (다른 리그는 전력 기반)
  const result = {};
  LEAGUES.forEach(({ tier }) => {
    const order = tier === me.tier ? table.map((t) => t.id)
      : C.clubs.filter((x) => x.tier === tier).map((x) => ({ id: x.id, v: x.str + rnd(-6, 6) })).sort((a, b) => b.v - a.v).map((x) => x.id);
    result[tier] = { top: order[0], bottom: order[order.length - 1] };
  });
  LEAGUES.filter((l) => l.up).forEach(({ tier: lo, up: hi }) => {
    const up = C.clubs[result[lo].top], down = C.clubs[result[hi].bottom];
    up.tier = hi; down.tier = lo;
    if (!up.me) up.str += 4;
    if (!down.me) down.str -= 4;
    if (up.me) notes.push(`🎉 ${lgLabel(hi)} 승격!`);
    if (down.me) notes.push(`😢 ${lgLabel(lo)} 강등...`);
  });
  C.clubs.forEach((x) => { if (!x.me) x.str = Math.round(clamp(x.str + rnd(-1.5, 1.5), leagueOf(x.tier).base - 8, leagueOf(x.tier).base + 8)); });

  C.history.push({ season: C.season, tier: me.tier, league: lgLabel(me.tier), rank, str: teamStrength(), top: topP ? `${topP.name} ${top[1].g}골` : '-' });
  clubLog(`===== 시즌${C.season} 종료: ${lgLabel(me.tier)} ${rank}위 · 상금 ${money(prize)}원 ${notes.join(' ')} =====`, 'gold');
  showModal(`구단 시즌 ${C.season} 종료`, `
    <p><b>${C.name}</b> (${lgLabel(me.tier)}) 최종 <b>${rank}위</b></p>
    <p>상금 ${money(prize)}원 · 득점 1위 ${topP ? `${topP.name} (${top[1].g}골)` : '-'}</p>
    ${notes.length ? `<p class="gold">${notes.join('<br>')}</p>` : ''}`, [
    { label: '다음 시즌으로', fn: () => { hideModal(); render(); } },
  ]);
  C.season++;
  startClubSeason();
}

function clubLog(text, cls = '') {
  C.log.unshift({ t: `S${C.season} ${Math.min(C.round, WEEKS_PER_SEASON)}R`, text, cls });
  if (C.log.length > 200) C.log.length = 200;
}

/* ---------------- 화면 ---------------- */
function showView(v) {
  VIEW = v;
  if (v === 'club') loadClub();
  render();
}

function renderClub() {
  loadClubIfNeeded();
  absorbFund();
  const el = $('#screen-club');
  if (!C) {
    el.innerHTML = `
      <div class="card create">
        <h2>🏟 구단 운영</h2>
        <p class="muted">내가 키운 선수들만으로 구단을 꾸려 리그에 도전합니다. 경기는 선수 능력치로 자동 진행됩니다.</p>
        <p>명예의 전당 선수: <b>${R.length}명</b></p>
        ${R.length ? '' : '<p class="muted small">아직 은퇴한 선수가 없습니다. 선수를 키워 은퇴시키면 전성기 능력치로 자동 등록됩니다. "⚡ 자동 육성"을 쓰면 빠르게 모을 수 있어요.</p>'}
        <label>구단 이름<input id="in-club" maxlength="14" placeholder="예: 진수 유나이티드" /></label>
        <button id="btn-club-create" class="primary big" ${R.length ? '' : 'disabled'}>구단 창단</button>
      </div>`;
    return;
  }
  const xi = bestEleven();
  const str = teamStrength(xi);
  const me = myClubObj();
  const t = clubTable();
  const fx = C.fixtures[C.round - 1] && C.fixtures[C.round - 1].find(([h, a]) => h === C.myId || a === C.myId);
  const opp = fx && C.clubs[fx[0] === C.myId ? fx[1] : fx[0]];
  const fl = C.facility;

  el.innerHTML = `
  <div class="layout">
    <aside class="card profile">
      <div class="avatar">🏟</div>
      <h2>${C.name}</h2>
      <div class="muted">${lgLabel(me.tier)} · 시즌 ${C.season}</div>
      <div class="ovr-box"><span>팀 전력</span><strong>${str}</strong><small>리그 평균 ${leagueOf(me.tier).base}</small></div>
      <ul class="kv">
        <li><span class="muted">구단 자금</span><b>${money(C.money)}원</b></li>
        <li><span class="muted">선수단</span><b>${squad().length} / ${MAX_ROSTER}명</b></li>
        <li><span class="muted">팀 훈련장</span><b>${fl}단계 (+${fl})</b></li>
        <li><span class="muted">우승</span><b>${C.trophies.length}회</b></li>
      </ul>
      <button class="primary" data-club="facility" style="width:100%" ${fl >= 10 || C.money < clubFacPrice(fl) ? 'disabled' : ''}>${fl >= 10 ? '훈련장 최고 단계' : `팀 훈련장 업그레이드 (${money(clubFacPrice(fl))}원)`}</button>
      <h3>베스트 11 (4-3-3)</h3>
      <ul class="xi">${xi.slots.map((s) => `<li class="${s.p ? (s.natural ? '' : 'warn') : 'empty'}"><span class="tag">${s.pos}</span><span>${s.p ? s.p.name : '빈 자리'}${s.p && !s.natural ? ` <small>(${s.p.pos}→${s.pos})</small>` : ''}</span><b>${s.val}</b></li>`).join('')}</ul>
      <p class="muted small">빈 자리는 능력치 ${EMPTY_SLOT}로 계산됩니다. 선수를 더 키워 채우세요.</p>
    </aside>
    <main class="main">
      <div class="mini"><b>${C.name}</b> <span>전력 <b class="gold-t">${str}</b></span> <span>${lgLabel(me.tier)}</span> <span>💰${money(C.money)}</span></div>
      <div class="card week-head">
        <div><div class="muted">시즌 ${C.season} · ${lgLabel(me.tier)}</div><h2>${C.round}라운드 / ${WEEKS_PER_SEASON}</h2></div>
        <div class="next-match">${opp ? `다음 경기: <b>${fx[0] === C.myId ? '홈' : '원정'} vs ${opp.name}</b> (전력 ${opp.str})` : '-'}</div>
      </div>
      <div class="card">
        <div class="run-row sticky">
          <button class="primary" data-club="round">▶ 다음 경기</button>
          <button class="primary" data-club="season">⏩ 시즌 끝까지</button>
        </div>
        <label class="chk">📺 경기 관전
          <select id="club-watch">
            <option value="mine" ${WATCH !== 'off' ? 'selected' : ''}>켜기</option>
            <option value="off" ${WATCH === 'off' ? 'selected' : ''}>끄기</option>
          </select>
        </label>
        <div class="muted small">경기는 베스트 11의 능력치로 자동 진행됩니다. 리그 1위 승격 · 8위 강등.</div>
      </div>
      <div class="tabs">
        <button class="tab2 tab ${clubTab === 'log' ? 'active' : ''}" data-ctab="log">경기 기록</button>
        <button class="tab2 tab ${clubTab === 'table' ? 'active' : ''}" data-ctab="table">리그 순위</button>
        <button class="tab2 tab ${clubTab === 'roster' ? 'active' : ''}" data-ctab="roster">선수단 (${R.length})</button>
        <button class="tab2 tab ${clubTab === 'hist' ? 'active' : ''}" data-ctab="hist">구단 역사</button>
      </div>
      <div class="card">${clubTabBody(t)}</div>
    </main>
  </div>`;
}

let clubTab = 'log';
function clubTabBody(t) {
  if (clubTab === 'log') return C.log.length ? `<ul class="log">${C.log.map((l) => `<li class="${l.cls}"><span class="wk">${l.t}</span>${l.text}</li>`).join('')}</ul>` : '<p class="muted">아직 경기가 없습니다.</p>';
  if (clubTab === 'table') {
    return `<div class="tscroll"><table><thead><tr><th>#</th><th class="l">구단</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득실</th><th>승점</th><th>전력</th></tr></thead><tbody>${t.map((r, i) => `
      <tr class="${r.id === C.myId ? 'me' : ''}"><td>${i + 1}</td><td class="l">${C.clubs[r.id].name}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga}</td><td><b>${r.pts}</b></td><td>${r.id === C.myId ? teamStrength() : C.clubs[r.id].str}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (clubTab === 'roster') {
    const rows = R.slice().sort((a, b) => b.ovr - a.ovr).map((p) => {
      const s = C.ps[p.id] || { g: 0, a: 0, apps: 0 };
      return `<tr class="${p.inSquad ? '' : 'out'}"><td>${p.pos}</td><td class="l">${p.name}<br><small class="muted">${p.grade || ''} · 전성기 ${p.peakAge || '-'}세</small></td><td><b>${p.ovr}</b></td>
        <td>${s.apps}</td><td>${s.g}</td><td>${s.a}</td><td>${p.clubGoals || 0}</td><td>${p.goals}</td>
        <td><button class="ghost" data-toggle="${p.id}">${p.inSquad ? '제외' : '복귀'}</button></td></tr>`;
    }).join('');
    return R.length ? `<p class="muted small">은퇴한 내 선수들이 전성기 능력치로 등록됩니다. 제외한 선수는 경기에 나가지 않습니다.</p>
      <table><thead><tr><th>포지션</th><th class="l">이름</th><th>OVR</th><th>시즌 경기</th><th>시즌 골</th><th>시즌 도움</th><th>구단 통산골</th><th>현역 통산골</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">선수가 없습니다.</p>';
  }
  return C.history.length ? `<table><thead><tr><th>시즌</th><th class="l">리그</th><th>순위</th><th>팀 전력</th><th class="l">득점 1위</th></tr></thead><tbody>${C.history.map((h) => `<tr><td>${h.season}</td><td class="l">${h.league}</td><td>${h.rank}위</td><td>${h.str}</td><td class="l">${h.top}</td></tr>`).join('')}</tbody></table>
    ${C.trophies.length ? `<ul class="log">${C.trophies.map((x) => `<li class="gold">🏆 ${x}</li>`).join('')}</ul>` : ''}` : '<p class="muted">아직 완료된 시즌이 없습니다.</p>';
}

let clubLoaded = false;
function loadClubIfNeeded() { if (!clubLoaded) { loadClub(); clubLoaded = true; } }

/* ---------------- 이벤트 ---------------- */
$('#screen-club').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.id === 'btn-club-create') {
    newClubState($('#in-club').value.trim() || '마이 유나이티드');
  } else if (b.dataset.club === 'round') {
    playClubRounds(1); return;
  } else if (b.dataset.club === 'season') {
    playClubRounds(WEEKS_PER_SEASON); return;
  } else if (b.dataset.club === 'facility') {
    const pr = clubFacPrice(C.facility);
    if (C.money < pr) return;
    C.money -= pr; C.facility++;
    clubLog(`🏗 팀 훈련장 ${C.facility}단계 업그레이드 (-${money(pr)}원)`, 'good');
  } else if (b.dataset.ctab) {
    clubTab = b.dataset.ctab;
  } else if (b.dataset.toggle) {
    const p = R.find((x) => x.id === b.dataset.toggle);
    if (!p.inSquad && squad().length >= MAX_ROSTER) return;
    p.inSquad = !p.inSquad;
  } else return;
  saveClub();
  render();
});
$('#screen-club').addEventListener('change', (e) => { if (e.target.id === 'club-watch') setWatch(e.target.value); });
$('#btn-view').addEventListener('click', () => showView(VIEW === 'club' ? 'player' : 'club'));

/* ---------------- 초기화 (모든 스크립트 로드 후) ---------------- */
curRoll = rollProspect();
renderProspect();
load();
render();
// 시즌 종료 모달이 떠 있는 상태에서 새로고침한 경우 복구
if (S && S.pending) showPending();
