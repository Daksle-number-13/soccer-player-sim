'use strict';
/* ============================================================
 * 선수 육성 깊이
 * - 성격(특성), 감독 신뢰도, 주전 경쟁자
 * - 경기 중 결정적 순간 선택 (1:1, PK, 프리킥, 수비 위기 …)
 * - 주간 드라마 이벤트 (선택에 따라 결과가 달라짐)
 * ============================================================ */

/* ---------------- 성격 (특성) ---------------- */
const TRAITS = {
  big:    { name: '빅게임 플레이어', icon: '🔥', desc: '챔스·월드컵·결정적 순간에 강함' },
  clutch: { name: '클러치', icon: '🎯', desc: '결정적 순간 성공률 +12%' },
  worker: { name: '훈련 벌레', icon: '🏋', desc: '훈련 효율 +12%' },
  early:  { name: '조기 성숙', icon: '🌱', desc: '21세까지 성장 +20%, 노화 빠름' },
  late:   { name: '대기만성', icon: '🍷', desc: '어릴 때 성장 -15%, 노화 절반' },
  mental: { name: '강철 멘탈', icon: '🧠', desc: '사기 하락 절반' },
  leader: { name: '리더십', icon: '🎖', desc: '감독 신뢰도 상승 1.5배' },
  star:   { name: '인기 스타', icon: '🌟', desc: '광고 수입 2배, 명성 보너스' },
  glass:  { name: '유리몸', icon: '🩹', desc: '부상 위험 1.6배 (단점)' },
  hot:    { name: '다혈질', icon: '😤', desc: '경고·신경전 잦음, 승부욕↑ (양날의 검)' },
};
const hasT = (k) => S && S.traits && S.traits.includes(k);
function rollTraits() {
  const keys = Object.keys(TRAITS);
  const a = pick(keys);
  let b; do { b = pick(keys); } while (b === a || (a === 'early' && b === 'late') || (a === 'late' && b === 'early'));
  return [a, b];
}
const traitChips = (arr) => (arr || []).map((k) => `<span class="trait" title="${TRAITS[k].desc}">${TRAITS[k].icon} ${TRAITS[k].name}</span>`).join('');

/* ---------------- 감독 신뢰도 / 주전 경쟁자 ---------------- */
function newRival(stronger) {
  const c = club();
  const base = stronger ? Math.max(c.str + 1, ovr() + rint(-1, 3)) : c.str + rnd(-4, 3);
  return { name: randName(), ovr: Math.round(clamp(base, 35, 93)), age: rint(19, 31) };
}
function addTrust(d) {
  if (d > 0 && hasT('leader')) d *= 1.5;
  S.trust = clamp(S.trust + d, 0, 100);
}
function weeklyRival() {
  const r = S.rival;
  r.ovr = clamp(r.ovr + (r.age < 24 ? 0.07 : r.age > 30 ? -0.05 : 0.01) + rnd(-0.05, 0.05), 30, 95);
}

/* ---------------- 결정적 순간 ---------------- */
// kind: goal(성공 시 내 골) / assist(성공 시 동료 골+내 도움) / def(실패 시 실점) / pk(골, 방향 맞추기) / pksave(실패 시 실점, 방향 맞추기)
const MOMENTS = {
  one: { q: '⚡ 골키퍼와 1:1 찬스!', who: ['FW', 'MF'], choices: [
    { label: '니어포스트 강슛', stat: 'sho', base: 0.42, kind: 'goal' },
    { label: '키퍼 키를 넘기는 칩슛', stat: 'dri', base: 0.36, kind: 'goal' },
    { label: '쇄도하는 동료에게 패스', stat: 'pas', base: 0.52, kind: 'assist' },
  ] },
  pk: { q: '🎯 페널티킥! 키커로 나섰다', who: ['FW', 'MF'], choices: [
    { label: '왼쪽 구석', stat: 'sho', kind: 'pk', dir: 0 },
    { label: '가운데 (파넨카)', stat: 'sho', kind: 'pk', dir: 1 },
    { label: '오른쪽 구석', stat: 'sho', kind: 'pk', dir: 2 },
  ] },
  header: { q: '🚩 코너킥, 문전 헤딩 경합!', who: ['FW', 'DF'], choices: [
    { label: '높이 뛰어 헤딩슛', stat: 'phy', base: 0.33, kind: 'goal' },
    { label: '니어로 쇄도', stat: 'spd', base: 0.30, kind: 'goal' },
    { label: '뒤로 흘려주기', stat: 'pas', base: 0.42, kind: 'assist' },
  ] },
  fk: { q: '🎯 아크 정면 프리킥!', who: ['MF', 'FW'], choices: [
    { label: '직접 감아차기', stat: 'sho', base: 0.24, kind: 'goal' },
    { label: '문전으로 크로스', stat: 'pas', base: 0.38, kind: 'assist' },
    { label: '짧게 주고 중거리슛', stat: 'dri', base: 0.28, kind: 'goal' },
  ] },
  through: { q: '👀 수비 뒷공간이 열렸다!', who: ['MF'], choices: [
    { label: '킬패스 찔러주기', stat: 'pas', base: 0.5, kind: 'assist' },
    { label: '직접 드리블 돌파', stat: 'dri', base: 0.34, kind: 'goal' },
    { label: '중거리 슈팅', stat: 'sho', base: 0.22, kind: 'goal' },
  ] },
  counter: { q: '🚨 상대 역습 2대1 위기!', who: ['DF', 'MF'], choices: [
    { label: '과감한 태클', stat: 'def', base: 0.55, kind: 'def' },
    { label: '지연 수비로 버티기', stat: 'phy', base: 0.6, kind: 'def' },
    { label: '전술적 파울 (경고 감수)', stat: 'def', base: 0.85, kind: 'def', yellow: true },
  ] },
  last: { q: '🚨 최후방 1대1, 상대 공격수 돌파!', who: ['DF'], choices: [
    { label: '어깨 싸움으로 밀어내기', stat: 'phy', base: 0.55, kind: 'def' },
    { label: '발 뻗어 슬라이딩', stat: 'def', base: 0.5, kind: 'def' },
    { label: '골문 쪽으로 몰기', stat: 'spd', base: 0.52, kind: 'def' },
  ] },
  pksave: { q: '🧤 상대 페널티킥! 어디로 뜰까?', who: ['GK'], choices: [
    { label: '왼쪽 다이빙', stat: 'gk', kind: 'pksave', dir: 0 },
    { label: '가운데 버티기', stat: 'gk', kind: 'pksave', dir: 1 },
    { label: '오른쪽 다이빙', stat: 'gk', kind: 'pksave', dir: 2 },
  ] },
  gk1: { q: '🧤 상대 공격수와 1대1!', who: ['GK'], choices: [
    { label: '각 좁히며 전진', stat: 'gk', base: 0.52, kind: 'def' },
    { label: '끝까지 기다리기', stat: 'gk', base: 0.48, kind: 'def' },
    { label: '몸 던져 슬라이딩', stat: 'spd', base: 0.45, kind: 'def' },
  ] },
};

function momentBonus() { return (hasT('clutch') ? 0.12 : 0) + (hasT('big') ? 0.05 : 0); }
function choiceProb(c) {
  if (c.kind === 'pk') return clamp(0.62 + (S.stats.sho - 65) / 200 + momentBonus() + (c.dir === 1 ? -0.05 : 0) + skillBonus(c), 0.3, 0.95);
  if (c.kind === 'pksave') return clamp(0.28 + (S.stats.gk - 65) / 250 + momentBonus() + skillBonus(c), 0.1, 0.8);
  return clamp(c.base + (S.stats[c.stat] - 65) / 150 + momentBonus() + skillBonus(c), 0.05, 0.95);
}

function maybeMoment(role) {
  const chance = role === 'start' ? 0.42 : 0.2;
  if (Math.random() > chance) return null;
  const types = Object.keys(MOMENTS).filter((k) => MOMENTS[k].who.includes(S.pos));
  if (!types.length) return null;
  const type = pick(types);
  return { type, min: rint(role === 'start' ? 15 : 70, 88), done: false };
}

/* 결정적 순간 적용. ctx = { gf, ga, oppId, recorded, rating } */
function applyMoment(m, idx) {
  const mo = m.moment;
  if (!mo || mo.done) return null;
  mo.done = true;
  const def = MOMENTS[mo.type];
  const choices = momentChoices(mo.type);
  if (idx == null) idx = choices.map(choiceProb).reduce((bi, p, i, a) => (p > a[bi] ? i : bi), 0);
  const c = choices[idx] || choices[0];
  const ctx = m.ctx;
  let ok = Math.random() < choiceProb(c);
  let text = '', gf = 0, ga = 0, dRating = 0, assist = false, mine = false;
  const nm = `<b class="me">${S.name}</b>`;
  if (c.kind === 'pk') {
    ok = Math.random() < choiceProb(c);
    text = ok ? `🎯 ${nm}의 페널티킥 — ${c.label}! 골!!` : `😱 ${nm}의 페널티킥 — 골키퍼에게 막힘!`;
    if (ok) { gf = 1; mine = true; dRating = 1.0; } else dRating = -0.5;
  } else if (c.kind === 'pksave') {
    text = ok ? `🧤 ${nm} 페널티킥 선방!! ${c.label} 적중!` : `${c.label}… 반대쪽으로 들어갑니다. 실점`;
    if (ok) dRating = 1.2; else { ga = 1; dRating = -0.3; }
  } else if (c.kind === 'def') {
    text = ok ? `🛡 ${nm}의 ${c.label}! 위기를 막아냅니다` : `💥 ${c.label} 실패… 실점 허용`;
    if (ok) dRating = 0.6; else { ga = 1; dRating = -0.6; }
    if (c.yellow) { text += ' 🟨 경고'; addTrust(-1); }
  } else if (c.kind === 'goal') {
    text = ok ? `⚽ ${nm}의 ${c.label}! 골!!!` : `😫 ${nm}의 ${c.label}… 아깝게 무산`;
    if (ok) { gf = 1; mine = true; dRating = 1.0; } else dRating = -0.15;
  } else {
    text = ok ? `🅰 ${nm}의 ${c.label}! 동료가 마무리, 골!` : `${nm}의 ${c.label}… 수비에 막힘`;
    if (ok) { gf = 1; assist = true; dRating = 0.6; } else dRating = -0.1;
  }
  if (hasT('hot') && Math.random() < 0.15) { text += ' 😤 흥분해서 경고'; addTrust(-2); }

  // 결과 반영
  if (ctx.recorded && ctx.league) { unrecord(S.clubId, ctx.gf, ctx.ga); unrecord(ctx.oppId, ctx.ga, ctx.gf); }
  ctx.gf += gf; ctx.ga += ga;
  if (ctx.recorded && ctx.league) { record(S.clubId, ctx.gf, ctx.ga); record(ctx.oppId, ctx.ga, ctx.gf); }
  if (mine) { S.ss.goals++; m.myGoals = (m.myGoals || 0) + 1; }
  if (assist) { S.ss.assists++; m.myAssists = (m.myAssists || 0) + 1; }
  S.ss.ratingSum += dRating;
  ctx.rating = clamp(+(ctx.rating + dRating).toFixed(1), 3.5, 10);
  S.reputation += ok ? 1.5 * tierScore(club().tier) : 0;
  addTrust(ok ? 3 : -1);
  S.morale = clamp(S.morale + (ok ? 5 : -2), 0, 100);
  if (ok && (mine || c.kind === 'pksave')) toast(mine ? '⚽ 결정적 골!' : '🧤 슈퍼 세이브!', 'gold');
  const plain = text.replace(/<[^>]+>/g, '');
  addLog(`  └ ${mo.min}' ${c.label} → ${plain}`, ok ? 'gold' : 'bad');
  m.footer = `${S.name}: ${m.roleTxt} · 평점 <b>${ctx.rating}</b>`;
  // 경기 기록 한 줄도 최종 스코어/평점으로 갱신
  if (m.logRef && (gf || ga || dRating)) {
    const res = (a, b) => (a > b ? '승' : a === b ? '무' : '패');
    const g0 = ctx.gf - gf, a0 = ctx.ga - ga;
    m.logRef.text = m.logRef.text
      .replace(`${g0}:${a0} ${res(g0, a0)}`, `${ctx.gf}:${ctx.ga} ${res(ctx.gf, ctx.ga)}`)
      .replace(/평점 [\d.]+/, `평점 ${ctx.rating}`);
    m.logRef.cls = ctx.gf > ctx.ga ? 'good' : ctx.gf < ctx.ga ? 'bad' : '';
  }
  if (c.skill && ok) news(`${S.name}의 필살기 '${c.skill}' 작렬! 관중석 기립`);
  return { ok, text, gf, ga, mine, assist, choice: c };
}
function unrecord(id, gf, ga) {
  const t = S.table[id];
  t.p--; t.gf -= gf; t.ga -= ga;
  if (gf > ga) { t.w--; t.pts -= 3; } else if (gf === ga) { t.d--; t.pts -= 1; } else t.l--;
}

/* ---------------- 주간 드라마 이벤트 ---------------- */
function choiceModal(title, body, options) {
  return new Promise((resolve) => {
    showModal(title, body, options.map((o, i) => ({ html: `<b>${o.label}</b>${o.hint ? `<br><small>${o.hint}</small>` : ''}`, cls: 'offer', fn: () => { hideModal(); resolve(i); } })));
  });
}
const DRAMA = [
  () => ({ t: '📸 광고 촬영 제안', b: `스포츠 브랜드가 ${S.name} 선수에게 광고 촬영을 제안했습니다.`, o: [
    { label: '수락한다', hint: '수입↑ 컨디션↓', fn: () => { const v = Math.round(rint(80, 200) * tierScore(club().tier) * (hasT('star') ? 2 : 1)); S.money += v; S.cond = clamp(S.cond - 15, 0, 100); return `광고 수입 ${money(v)}원! 대신 피곤합니다.`; } },
    { label: '축구에 집중한다', hint: '사기↑ 감독 신뢰↑', fn: () => { S.morale = clamp(S.morale + 5, 0, 100); addTrust(3); return '감독이 프로 의식을 칭찬했습니다.'; } },
  ] }),
  () => ({ t: '🗣 감독 면담', b: `감독이 ${S.name}을(를) 불렀습니다. "요즘 어떤가?"`, o: [
    { label: '출전 시간을 더 달라고 요구', hint: '도박: 선발 기회 or 신뢰 하락', fn: () => { if (Math.random() < 0.35 + (ovr() - S.rival.ovr) / 20) { addTrust(12); return '"좋아, 다음 경기 선발이다." 신뢰도 크게 상승!'; } addTrust(-8); return '"건방지군." 감독의 표정이 굳었습니다.'; } },
    { label: '"팀을 위해 뭐든 하겠습니다"', hint: '신뢰↑', fn: () => { addTrust(6); return '감독이 고개를 끄덕입니다.'; } },
    { label: '추가 개인 훈련을 요청', hint: '능력치↑ 컨디션↓', fn: () => { keyStats().forEach((k) => growStat(k, 1.2)); S.cond = clamp(S.cond - 12, 0, 100); addTrust(3); return '코치진이 특별 훈련을 붙여줬습니다.'; } },
  ] }),
  () => ({ t: '📱 SNS 악플 폭탄', b: '지난 경기 이후 SNS에 악성 댓글이 쏟아집니다.', o: [
    { label: '무시한다', hint: '사기 약간↓', fn: () => { S.morale = clamp(S.morale - (hasT('mental') ? 1 : 4), 0, 100); return '마음이 쓰리지만 참았습니다.'; } },
    { label: '정면으로 반박한다', hint: '도박: 명성↑ or 논란', fn: () => { if (Math.random() < 0.5) { S.reputation += 6; S.morale = clamp(S.morale + 6, 0, 100); return '사이다 반박! 팬들이 열광합니다.'; } addTrust(-5); S.morale = clamp(S.morale - 6, 0, 100); return '논란이 커졌습니다… 구단이 자제를 요청했습니다.'; } },
    { label: '팬 사인회를 연다', hint: '돈 -50만, 명성·사기↑', fn: () => { S.money -= 50; S.reputation += 4; S.morale = clamp(S.morale + 5, 0, 100); return '팬들과 직접 만나 분위기를 바꿨습니다.'; } },
  ] }),
  () => ({ t: '🎉 동료들의 파티 초대', b: '팀 동료들이 주말 파티에 초대했습니다.', o: [
    { label: '참석한다', hint: '사기↑↑ 컨디션↓', fn: () => { S.morale = clamp(S.morale + 12, 0, 100); S.cond = clamp(S.cond - 12, 0, 100); return '팀 분위기가 좋아졌습니다!'; } },
    { label: '자기관리를 택한다', hint: '컨디션↑ 신뢰↑', fn: () => { S.cond = clamp(S.cond + 8, 0, 100); addTrust(3); return '일찍 자고 다음 날 훈련에 집중했습니다.'; } },
  ] }),
  () => ({ t: '📰 빅클럽 관심 기사', b: `"${pick(S.clubs.filter((c) => lgBase(c.tier) > lgBase(club().tier))).name || '빅클럽'}, ${S.name} 영입 관심" 기사가 떴습니다.`, o: [
    { label: '"꿈의 무대죠" 관심 표명', hint: '명성↑ 감독 신뢰↓', fn: () => { S.reputation += 5; addTrust(-6); return '이적설이 커졌습니다. 감독은 불편한 기색입니다.'; } },
    { label: '"지금 팀에 집중합니다"', hint: '신뢰↑ 사기↑', fn: () => { addTrust(7); S.morale = clamp(S.morale + 3, 0, 100); return '팬과 구단이 충성심에 감동했습니다.'; } },
  ] }),
  () => ({ t: '⚔ 주전 경쟁자와 신경전', b: `주전 경쟁자 ${S.rival.name}이(가) 훈련장에서 도발합니다.`, o: [
    { label: '도발에 응수한다', hint: '사기↑ 신뢰↓', fn: () => { S.morale = clamp(S.morale + 8, 0, 100); addTrust(hasT('hot') ? -8 : -4); return '훈련장 분위기가 험악해졌습니다.'; } },
    { label: '실력으로 증명한다', hint: '훈련 보너스', fn: () => { keyStats().forEach((k) => growStat(k, 0.9)); addTrust(2); return '이를 악물고 훈련했습니다. 능력치 상승!'; } },
  ] }),
  () => ({ t: '🏫 유소년 클럽 방문 요청', b: '어릴 적 뛰던 유소년 클럽에서 방문을 요청했습니다.', o: [
    { label: '방문한다', hint: '명성·사기↑', fn: () => { S.reputation += 3; S.morale = clamp(S.morale + 8, 0, 100); S.cond = clamp(S.cond - 5, 0, 100); return '아이들의 환호에 초심을 되찾았습니다.'; } },
    { label: '정중히 거절하고 쉰다', hint: '컨디션↑', fn: () => { S.cond = clamp(S.cond + 12, 0, 100); return '푹 쉬었습니다.'; } },
  ] }),
  () => ({ t: '🎤 경기 전 기자회견', b: '기자가 묻습니다. "이번 경기 각오는?"', o: [
    { label: '"팀이 이기는 게 중요합니다"', hint: '신뢰↑', fn: () => { addTrust(3); return '모범 답안. 감독이 만족합니다.'; } },
    { label: '"제가 골 넣겠습니다"', hint: '명성↑ 사기↑ (못하면 역풍)', fn: () => { S.reputation += 4; S.morale = clamp(S.morale + 6, 0, 100); S.bold = true; return '헤드라인을 장식했습니다! 이제 증명할 차례.'; } },
  ] }),
  () => ({ t: '🧑‍🏫 레전드 선배의 특강', b: '은퇴한 레전드가 원포인트 레슨을 제안합니다. (비용 80만원)', o: [
    { label: '받는다 (-80만원)', hint: '특기 능력치↑↑', fn: () => { if (S.money < 80) return '돈이 부족해서 듣지 못했습니다…'; S.money -= 80; growStat(S.special || keyStats()[0], 3); return `특기 능력치가 크게 올랐습니다!`; } },
    { label: '괜찮습니다', fn: () => '다음 기회에.' },
  ] }),
];
async function maybeDrama() {
  if (FAST || Math.random() > 0.11) return;
  const d = pick(DRAMA)();
  const i = await choiceModal(d.t, `<p>${d.b}</p>`, d.o);
  const res = d.o[i].fn();
  addLog(`${d.t} → ${d.o[i].label}: ${res}`, 'gold');
  toast(res, 'gold');
  save(); render();
}
