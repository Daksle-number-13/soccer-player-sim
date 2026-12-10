'use strict';
/* ============================================================
 * 실시간 경기 관전 화면
 * - 피치 위 22명 + 공 움직임, 분 단위 중계, 골 연출, 속도 조절
 * ============================================================ */

const WATCH_KEY = 'soccer-player-sim-watch';
const LIVE = { speed: +(localStorage.getItem('soccer-player-sim-speed') || 2), skipAll: false, finish: null };
let WATCH = localStorage.getItem(WATCH_KEY) || 'mine';   // 'mine' | 'all' | 'off'
function setWatch(v) { WATCH = v; localStorage.setItem(WATCH_KEY, v); }

const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황'];
const GIVEN = ['민준', '서준', '도윤', '예준', '시우', '하준', '지호', '주원', '지훈', '건우', '우진', '현우', '선우', '유준', '은호', '태윤', '재원', '승민'];
const randName = () => pick(SURNAMES) + pick(GIVEN);


/* m = { homeName, awayName, homeGoals:[{scorer, assist, mine}], awayGoals:[...], highlight, chances:[{team,name,mine}], footer } */
function buildTimeline(m) {
  const used = new Set();
  const minute = (lo = 2, hi = 90) => { let x; do { x = rint(lo, hi); } while (used.has(x)); used.add(x); return x; };
  const ev = [];
  m.homeGoals.forEach((g) => ev.push({ min: minute(), team: 'home', type: 'goal', ...g }));
  m.awayGoals.forEach((g) => ev.push({ min: minute(), team: 'away', type: 'goal', ...g }));
  (m.chances || []).forEach((c) => ev.push({ min: minute(), type: pick(['save', 'miss', 'post']), ...c }));
  const extra = rint(2, 4);
  for (let i = 0; i < extra; i++) {
    ev.push({ min: minute(), team: Math.random() < 0.5 ? 'home' : 'away', type: pick(['save', 'miss', 'corner', 'yellow', 'freekick']), name: randName() });
  }
  return ev.sort((a, b) => a.min - b.min);
}

function evText(e, m) {
  const tn = e.team === 'home' ? m.homeName : m.awayName;
  const who = e.mine ? `<b class="me">${e.name || e.scorer}</b>` : (e.name || e.scorer);
  switch (e.type) {
    case 'goal': return `⚽ <b>골!!</b> ${tn} — ${e.mine ? `<b class="me">${e.scorer}</b>` : e.scorer}${e.assist ? ` <small>(도움 ${e.assistMine ? `<b class="me">${e.assist}</b>` : e.assist})</small>` : ''}`;
    case 'save': return `🧤 ${who}의 슈팅! 골키퍼가 막아냅니다`;
    case 'miss': return `💨 ${who}의 슈팅이 골대를 빗나갑니다`;
    case 'post': return `🥅 ${who}의 슈팅이 골대를 맞고 나옵니다!`;
    case 'corner': return `🚩 ${tn} 코너킥 찬스`;
    case 'yellow': return `🟨 ${tn} ${who} 경고`;
    case 'freekick': return `🎯 ${tn} 위험 지역 프리킥`;
    default: return '';
  }
}

/* ============================================================
 * 경기 엔진 (캔버스): 대형 유지, 패스·드리블·슈팅, 하이라이트 재생
 * 좌표계: 가로 0~100, 세로 0~64. 홈팀은 오른쪽(x=100) 골대를 공격
 * ============================================================ */
const PW = 100, PH = 64, GOAL_Y0 = 28.4, GOAL_Y1 = 35.6;
// 4-3-3 기본 위치 (홈팀 기준, 자기 진영)
const FORM = [[4, 32], [18, 10], [16, 25], [16, 39], [18, 54], [32, 18], [30, 32], [32, 46], [44, 12], [46, 32], [44, 52]];

function playLive(m) {
  return new Promise((resolve) => {
    const ov = $('#live');
    const canvas = $('#lv-canvas');
    const ctx2 = canvas.getContext('2d');
    const choiceBox = $('#lv-choice');
    choiceBox.classList.add('hidden');
    const ev = buildTimeline(m);
    if (m.moment && !m.moment.done) ev.push({ min: m.moment.min, type: 'moment' });
    ev.sort((a, b) => a.min - b.min);

    // 헤더
    $('#lv-home').textContent = m.homeName;
    $('#lv-away').textContent = m.awayName;
    $('#lv-home').classList.toggle('me', !!m.homeMine);
    $('#lv-away').classList.toggle('me', !!m.awayMine);
    $('#lv-score').textContent = '0 : 0';
    $('#lv-feed').innerHTML = '';
    $('#lv-sub').textContent = m.sub || '';
    $('#lv-speed').textContent = `속도 x${LIVE.speed}`;
    $('#lv-skip').textContent = '결과 보기';

    /* ---------- 상태 ---------- */
    const dirOf = (team) => (team === 'home' ? 1 : -1);
    const goalX = (team) => (team === 'home' ? PW : 0);          // team이 공격하는 골대 x
    const P = [];
    ['home', 'away'].forEach((team) => FORM.forEach(([x, y], slot) => {
      const bx = team === 'home' ? x : PW - x;
      const by = team === 'home' ? y : PH - y;
      P.push({ team, slot, bx, by, x: bx, y: by, tx: bx, ty: by, me: team === m.meTeam && slot === m.meSlot });
    }));
    const teamP = (team) => P.filter((p) => p.team === team);
    const meP = P.find((p) => p.me) || null;
    const ball = { x: 50, y: 32, z: 0, owner: null, flight: null };
    let poss = Math.random() < 0.5 ? 'home' : 'away';
    let clock = 0, hs = 0, as = 0, evIdx = 0, done = false, raf = 0, last = performance.now();
    let queue = [];         // 하이라이트 동작 큐
    let action = null;      // 현재 동작
    let hold = 0;           // 정지(골 세리머니 등) 남은 시간
    let pausedForChoice = false, halfShown = false, highlight = false;
    let net = { team: null, t: 0 };   // 골망 흔들림
    let label = null;       // 화면에 띄울 이름 {text, t}
    let trail = [];

    const feed = (html, cls = '') => {
      const li = document.createElement('li');
      li.className = cls;
      li.innerHTML = `<span class="wk">${Math.min(90, Math.floor(clock))}'</span>${html}`;
      $('#lv-feed').prepend(li);
    };
    const flash = (text, mine) => {
      const f = $('#lv-flash');
      f.textContent = text;
      f.classList.remove('show', 'mine'); void f.offsetWidth;
      f.classList.add('show'); if (mine) f.classList.add('mine');
      if (mine && navigator.vibrate) navigator.vibrate([80, 40, 120]);
    };
    const setScore = () => { $('#lv-score').textContent = `${hs} : ${as}`; };

    /* ---------- 선수 선택 도우미 ---------- */
    const gk = (team) => P.find((p) => p.team === team && p.slot === 0);
    const nearest = (team, x, y, excl) => teamP(team).filter((p) => p !== excl && p.slot !== 0)
      .reduce((b, p) => ((p.x - x) ** 2 + (p.y - y) ** 2 < (b.x - x) ** 2 + (b.y - y) ** 2 ? p : b));
    const bySlots = (team, slots) => pick(teamP(team).filter((p) => slots.includes(p.slot)));
    const other = (team) => (team === 'home' ? 'away' : 'home');
    const owner = () => ball.owner;

    /* ---------- 동작 ---------- */
    // pass: 공중 이동 후 받는 선수 소유 / dribble: 소유자가 목표 지점까지 몰고 감 / shot: 골대로 / place: 공 배치
    function startAction(a) {
      action = a; a.t = 0;
      if (a.type === 'pass' || a.type === 'cross' || a.type === 'clear') {
        const from = owner() || { x: ball.x, y: ball.y };
        const to = a.to;
        let tx, ty;
        if (to.team) {
          // 받는 선수: 달려가는 지점이 있으면 그곳으로, 없으면 공격 방향으로 한 걸음 앞
          tx = clamp(to.runX !== undefined ? to.runX : to.x + dirOf(to.team) * 2.5, 2, 98);
          ty = clamp(to.runY !== undefined ? to.runY : to.y + rnd(-1.5, 1.5), 2, 62);
        } else { tx = a.x; ty = a.y; }
        const d = Math.hypot(tx - from.x, ty - from.y);
        const run = to.team ? Math.hypot(tx - to.x, ty - to.y) / 12 : 0;
        a.dur = Math.max(0.35, d / (a.type === 'cross' ? 30 : a.type === 'clear' ? 34 : 38), run);
        a.fx = ball.x; a.fy = ball.y; a.ex = tx; a.ey = ty;
        a.hgt = a.type === 'pass' ? Math.min(1.2, d / 40) : 3;
        if (to.team) { to.runX = tx; to.runY = ty; }
        ball.owner = null; ball.flight = a;
        trail = [];
      } else if (a.type === 'dribble') {
        a.dur = Math.max(0.5, Math.hypot(a.x - ball.x, a.y - ball.y) / 9);
        a.p = owner();
        if (a.p) { a.p.runX = a.x; a.p.runY = a.y; }
      } else if (a.type === 'shot') {
        const shooter = owner() || { x: ball.x, y: ball.y };
        a.fx = ball.x; a.fy = ball.y;
        a.ex = a.ex ?? goalX(a.team); a.ey = a.ey ?? rnd(GOAL_Y0 + 0.8, GOAL_Y1 - 0.8);
        a.dur = Math.max(0.35, Math.hypot(a.ex - shooter.x, a.ey - shooter.y) / 55);
        a.hgt = rnd(0.4, 1.6);
        ball.owner = null; ball.flight = a;
        trail = [];
        const keeper = gk(other(a.team));
        keeper.runX = keeper.x; keeper.runY = a.outcome === 'save' ? a.ey : a.ey + (Math.random() < 0.5 ? 3 : -3);
      } else if (a.type === 'wait') {
        a.dur = a.dur || 0.6;
      }
    }
    function endAction(a) {
      ball.flight = null;
      if (a.type === 'pass' || a.type === 'cross') {
        ball.x = a.ex; ball.y = a.ey;
        if (a.to && a.to.team) { ball.owner = a.to; poss = a.to.team; a.to.runX = undefined; }
      } else if (a.type === 'clear') {
        ball.x = a.ex; ball.y = a.ey;
        const r = nearest(a.team, ball.x, ball.y); ball.owner = r; poss = a.team;
      } else if (a.type === 'dribble') {
        if (a.p) a.p.runX = undefined;
      } else if (a.type === 'shot') {
        ball.x = a.ex; ball.y = a.ey;
        const def = other(a.team);
        const keeper = gk(def);
        keeper.runX = undefined;
        if (a.outcome === 'goal') {
          net = { team: a.team, t: 1 };
          ball.x = goalX(a.team) + dirOf(a.team) * 1.2;
        } else if (a.outcome === 'save') {
          ball.owner = keeper; poss = def;
        } else if (a.outcome === 'post') {
          ball.x = goalX(a.team) - dirOf(a.team) * rnd(8, 16); ball.y = rnd(18, 46);
          const r = nearest(def, ball.x, ball.y); ball.owner = r; poss = def;
        } else {
          ball.owner = keeper; poss = def;   // 골킥
        }
      }
      if (a.after) a.after();
    }

    /* ---------- 하이라이트 구성 ---------- */
    function gainBall(team) {
      if (owner() && owner().team === team) return;
      const r = nearest(team, ball.x, ball.y);
      ball.owner = r; poss = team; ball.flight = null;
    }
    function buildUp(team, finalPlayer, shotSpot) {
      // 중원 → 측면/전방 → 마무리 선수
      gainBall(team);
      const d = dirOf(team);
      const mid = bySlots(team, [5, 6, 7]);
      const wing = bySlots(team, [8, 10]);
      const seq = [];
      if (owner() !== mid) seq.push({ type: 'pass', to: mid });
      seq.push({ type: 'dribble', x: clamp(mid.x + d * rnd(6, 10), 8, 92), y: clamp(mid.y + rnd(-6, 6), 6, 58), lead: mid });
      if (wing !== finalPlayer) {
        seq.push({ type: 'pass', to: wing });
        seq.push({ type: 'dribble', x: goalX(team) - d * rnd(16, 22), y: wing.by < 32 ? rnd(8, 16) : rnd(48, 56), lead: wing });
      }
      seq.push({ type: 'pass', to: finalPlayer, spot: shotSpot });
      return seq;
    }
    function shooterFor(team, e) {
      if (e.mine && meP && meP.team === team) return meP;
      return bySlots(team, Math.random() < 0.75 ? [8, 9, 10] : [5, 6, 7]);
    }
    function shotSpotFor(team) {
      return { x: goalX(team) - dirOf(team) * rnd(9, 17), y: rnd(22, 42) };
    }
    function startEvent(e) {
      highlight = true;
      queue = [];
      const t = e.team;
      if (e.type === 'goal' || e.type === 'save' || e.type === 'miss' || e.type === 'post') {
        const shooter = shooterFor(t, e);
        const spot = shotSpotFor(t);
        shooter.runX = spot.x; shooter.runY = spot.y;
        const outcome = e.type;
        if (outcome === 'goal' || Math.random() < 0.35) queue.push(...buildUp(t, shooter, spot));
        else { gainBall(t); queue.push({ type: 'pass', to: shooter }); }
        const ey = outcome === 'miss' ? (Math.random() < 0.5 ? GOAL_Y0 - rnd(1.5, 5) : GOAL_Y1 + rnd(1.5, 5))
          : outcome === 'post' ? (Math.random() < 0.5 ? GOAL_Y0 : GOAL_Y1) : rnd(GOAL_Y0 + 0.8, GOAL_Y1 - 0.8);
        queue.push({ type: 'wait', dur: 0.25 });
        queue.push({ type: 'shot', team: t, outcome, ey, ex: goalX(t), shooter, after: () => resolveEvent(e, shooter) });
      } else if (e.type === 'corner') {
        gainBall(t);
        const cy = Math.random() < 0.5 ? 0.6 : PH - 0.6;
        queue.push({ type: 'dribble', x: goalX(t) - dirOf(t) * 6, y: cy > 32 ? 52 : 12 });
        queue.push({ type: 'wait', dur: 0.2, after: () => { ball.x = goalX(t) - dirOf(t) * 0.6; ball.y = cy; const tk = bySlots(t, [8, 10]); ball.owner = tk; tk.x = ball.x; tk.y = ball.y; feed(evText(e, m)); } });
        queue.push({ type: 'wait', dur: 0.5 });
        queue.push({ type: 'cross', to: { x: goalX(t) - dirOf(t) * 7, y: rnd(28, 36) }, x: goalX(t) - dirOf(t) * 7, y: rnd(28, 36) });
        queue.push({ type: 'clear', team: other(t), to: { x: 50, y: rnd(10, 54) }, x: 50 + dirOf(t) * -rnd(-5, 10), y: rnd(10, 54), after: () => { highlight = false; } });
      } else if (e.type === 'freekick' || e.type === 'yellow') {
        gainBall(t);
        queue.push({ type: 'wait', dur: 0.6, after: () => { feed(evText(e, m), e.type === 'yellow' ? '' : ''); } });
        if (e.type === 'freekick') {
          queue.push({ type: 'cross', to: { x: goalX(t) - dirOf(t) * 6, y: rnd(28, 36) }, x: goalX(t) - dirOf(t) * 6, y: rnd(28, 36) });
          queue.push({ type: 'wait', dur: 0.15, after: () => { const k = gk(other(t)); ball.owner = k; poss = other(t); highlight = false; } });
        } else queue.push({ type: 'wait', dur: 0.2, after: () => { highlight = false; } });
      } else if (e.type === 'moment') {
        startMoment(e);
      }
      if (queue.length) startAction(queue.shift());
    }
    function resolveEvent(e, shooter) {
      clock = Math.max(clock, e.min);
      if (e.type === 'goal') {
        if (e.team === 'home') hs++; else as++;
        setScore();
        flash(e.mine ? 'GOAL!! ⭐' : 'GOAL!', e.mine || e.team === m.meTeam);
        label = { text: e.scorer, t: 2 };
        feed(evText(e, m), e.mine ? 'gold' : e.team === m.meTeam ? 'good' : 'bad');
        hold = 1.6;
        queue.push({ type: 'wait', dur: 0.01, after: () => kickoff(other(e.team)) });
      } else {
        feed(evText({ ...e, name: e.name || randName() }, m), e.mine ? 'gold' : '');
        if (e.type === 'save') flash('SAVE!', e.team !== m.meTeam);
        hold = 0.6;
      }
      highlight = false;
    }
    function kickoff(team) {
      P.forEach((p) => { p.x = p.bx; p.y = p.by; p.runX = undefined; });
      ball.x = 50; ball.y = 32; ball.flight = null;
      const k = P.find((p) => p.team === team && p.slot === 9);
      k.x = 50 - dirOf(team) * 0.8; k.y = 32;
      ball.owner = k; poss = team;
      hold = 0.5;
    }

    /* ---------- 결정적 순간 (사용자 선택) ---------- */
    function startMoment(e) {
      const mo = m.moment;
      const def = MOMENTS[mo.type];
      const attack = !['def', 'pksave'].includes(def.choices[0].kind);
      const myTeam = m.meTeam, opp = other(myTeam);
      const me = meP || bySlots(myTeam, [9]);
      if (mo.type === 'pk') {
        queue.push({ type: 'wait', dur: 0.3, after: () => {
          P.forEach((p) => { if (Math.abs(p.x - goalX(myTeam)) < 18 && p !== me && p.slot !== 0) { p.x = goalX(myTeam) - dirOf(myTeam) * 20; } });
          ball.x = goalX(myTeam) - dirOf(myTeam) * 11; ball.y = 32; ball.owner = me; me.x = ball.x - dirOf(myTeam) * 1.5; me.y = 32; poss = myTeam;
          feed('🎯 페널티킥 선언!', 'gold');
        } });
        queue.push({ type: 'wait', dur: 0.4, after: () => askChoice(e, me, attack) });
        return;
      }
      if (mo.type === 'pksave') {
        const shooter = bySlots(opp, [9]);
        queue.push({ type: 'wait', dur: 0.3, after: () => {
          ball.x = goalX(opp) - dirOf(opp) * 11; ball.y = 32; ball.owner = shooter; shooter.x = ball.x - dirOf(opp) * 1.5; shooter.y = 32; poss = opp;
          feed('😱 상대 페널티킥!', 'bad');
        } });
        queue.push({ type: 'wait', dur: 0.4, after: () => askChoice(e, shooter, false) });
        return;
      }
      if (attack) {
        const spot = shotSpotFor(myTeam);
        me.runX = spot.x; me.runY = spot.y;
        queue.push(...buildUp(myTeam, me, spot));
        queue.push({ type: 'wait', dur: 0.15, after: () => askChoice(e, me, true) });
      } else {
        const att = bySlots(opp, [8, 9, 10]);
        const spot = { x: goalX(opp) - dirOf(opp) * rnd(14, 20), y: rnd(24, 40) };
        att.runX = spot.x; att.runY = spot.y;
        queue.push(...buildUp(opp, att, spot));
        queue.push({ type: 'wait', dur: 0.1, after: () => {
          if (me.slot !== 0) { me.runX = att.x + dirOf(opp) * 2.5; me.runY = att.y; }
          askChoice(e, att, false);
        } });
      }
    }
    function askChoice(e, actor, attack) {
      const mo = m.moment;
      if (!mo || mo.done) { highlight = false; return; }
      const def = MOMENTS[mo.type];
      pausedForChoice = true;
      clock = Math.max(clock, mo.min);
      const chs = momentChoices(mo.type);
      choiceBox.innerHTML = `<div class="q">${mo.min}' ${def.q}</div><div class="opts">${chs.map((c, i) => `<button data-i="${i}" class="${c.skill ? 'sk' : ''}">${c.label}<small>${c.skill ? '필살기 · ' : ''}성공률 약 ${Math.round(choiceProb(c) * 100)}%</small></button>`).join('')}</div><div class="timer"></div>`;
      choiceBox.classList.remove('hidden');
      if (navigator.vibrate) navigator.vibrate(60);
      let auto = null;
      const choose = (i) => {
        clearTimeout(auto);
        if (!pausedForChoice) return;
        pausedForChoice = false;
        choiceBox.classList.add('hidden');
        const r = applyMoment(m, i);
        if (!r) { highlight = false; return; }
        if (r.choice && r.choice.skill) { skillCutin({ icon: r.choice.icon, name: r.choice.skill }, '필살기 발동!'); hold = Math.max(hold, 1.2); }
        playMomentOutcome(r, actor, attack, r.choice);
      };
      choiceBox.querySelectorAll('button').forEach((b) => (b.onclick = () => choose(+b.dataset.i)));
      auto = setTimeout(() => choose(null), 8000);
      LIVE.choose = choose;
    }
    function playMomentOutcome(r, actor, attack, c) {
      const myTeam = m.meTeam, opp = other(myTeam);
      const done2 = (text, cls) => () => {
        if (r.gf) { if (myTeam === 'home') hs++; else as++; }
        if (r.ga) { if (myTeam === 'home') as++; else hs++; }
        setScore();
        if (r.gf) { flash(r.mine ? 'GOAL!! ⭐' : 'GOAL!', true); label = { text: r.mine ? S.name : '동료 득점', t: 2 }; hold = 1.6; queue.push({ type: 'wait', dur: 0.01, after: () => kickoff(opp) }); }
        else if (r.ga) { flash('실점…', false); hold = 1.4; queue.push({ type: 'wait', dur: 0.01, after: () => kickoff(myTeam) }); }
        else if (r.ok) flash(attack ? 'NICE!' : 'SAVE!', true);
        feed(text, cls);
        highlight = false;
      };
      const cls = r.ok ? 'gold' : 'bad';
      if (attack) {
        if (r.assist) {
          const mate = bySlots(myTeam, [8, 9, 10].filter((s) => !actor || s !== actor.slot));
          queue.push({ type: 'pass', to: mate });
          queue.push({ type: 'shot', team: myTeam, outcome: 'goal', ex: goalX(myTeam), ey: rnd(GOAL_Y0 + 1, GOAL_Y1 - 1), after: done2(r.text, cls) });
        } else if (c.kind === 'pass' || (!r.ok && c.kind === 'assist')) {
          queue.push({ type: 'clear', team: opp, to: { x: 50, y: 32 }, x: 50, y: rnd(12, 52), after: done2(r.text, cls) });
        } else {
          queue.push({ type: 'shot', team: myTeam, outcome: r.ok ? 'goal' : pick(['save', 'miss', 'post']), ex: goalX(myTeam),
            ey: r.ok ? rnd(GOAL_Y0 + 0.8, GOAL_Y1 - 0.8) : rnd(GOAL_Y0 - 3, GOAL_Y1 + 3), after: done2(r.text, cls) });
        }
      } else if (r.ga) {
        queue.push({ type: 'shot', team: opp, outcome: 'goal', ex: goalX(opp), ey: rnd(GOAL_Y0 + 0.8, GOAL_Y1 - 0.8), after: done2(r.text, cls) });
      } else if (c.kind === 'pksave') {
        queue.push({ type: 'shot', team: opp, outcome: 'save', ex: goalX(opp), ey: rnd(GOAL_Y0 + 0.8, GOAL_Y1 - 0.8), after: done2(r.text, cls) });
      } else {
        // 수비 성공: 공을 빼앗거나 키퍼가 잡음
        queue.push({ type: 'wait', dur: 0.3, after: () => {
          const taker = (meP && (meP.slot === 0 || Math.hypot(meP.x - ball.x, meP.y - ball.y) < 12)) ? meP : nearest(myTeam, ball.x, ball.y);
          ball.owner = taker; poss = myTeam; ball.flight = null;
          done2(r.text, cls)();
        } });
      }
      startAction(queue.shift());
    }

    /* ---------- 평상시 플레이 (이벤트 사이) ---------- */
    function ambient() {
      if (!owner()) { gainBall(poss); }
      const o = owner();
      const d = dirOf(o.team);
      const prog = (o.x - (o.team === 'home' ? 0 : PW)) * d;   // 전진 정도 0~100
      const r = Math.random();
      if (o.slot === 0) {
        // 골키퍼: 수비수/미드필더에게 빌드업
        startAction({ type: 'pass', to: bySlots(o.team, [1, 2, 3, 4, 5, 6, 7]) });
      } else if (r < 0.12 && prog > 30) {
        // 공을 빼앗김
        const t = nearest(other(o.team), o.x, o.y);
        if (Math.hypot(t.x - o.x, t.y - o.y) < 5) { ball.owner = t; poss = t.team; startAction({ type: 'wait', dur: 0.3 }); }
        else startAction({ type: 'pass', to: t });   // 패스가 끊김
      } else if (r < 0.42 && prog < 68) {
        startAction({ type: 'dribble', x: clamp(o.x + d * rnd(4, 9), 6, 94), y: clamp(o.y + rnd(-5, 5), 5, 59) });
      } else {
        const mates = teamP(o.team).filter((p) => p !== o && p.slot !== 0);
        const cands = mates.filter((p) => {
          const pp = (p.x - (o.team === 'home' ? 0 : PW)) * d;
          return Math.hypot(p.x - o.x, p.y - o.y) < 34 && (prog > 66 ? pp < prog : pp > prog - 12);
        });
        startAction({ type: 'pass', to: pick(cands.length ? cands : mates) });
      }
    }

    /* ---------- 선수 이동 ---------- */
    function updatePlayers(dt) {
      const bx = ball.flight ? ball.flight.ex : ball.x;
      const by = ball.flight ? ball.flight.ey : ball.y;
      const defTeam = other(poss);
      const press = owner() && owner().team === poss ? nearest(defTeam, ball.x, ball.y) : null;
      P.forEach((p) => {
        const d = dirOf(p.team);
        let tx, ty, spd = 13;
        if (p.slot === 0) {
          const gx = p.team === 'home' ? 2.5 : PW - 2.5;
          tx = gx + d * clamp(((bx - (p.team === 'home' ? 0 : PW)) * d) / 18, 0, 4);
          ty = 32 + (by - 32) * 0.18; spd = 9;
        } else {
          const attacking = p.team === poss;
          const push = attacking ? 10 + (p.slot >= 8 ? 8 : p.slot >= 5 ? 4 : 0) : -2;
          tx = p.bx + d * push + (bx - 50) * 0.58;
          ty = p.by + (by - 32) * 0.28;
          // 공격 시 공 근처 선수는 패스 받을 공간으로 움직임
          tx = clamp(tx, 3, 97); ty = clamp(ty, 3, 61);
        }
        if (p === press) { tx = ball.x - dirOf(defTeam) * -0.5 - d * 1.2; ty = ball.y; spd = 12.5; }
        if (p.runX !== undefined) { tx = p.runX; ty = p.runY; spd = 13; }
        if (p === owner() && action && action.type === 'dribble') { tx = action.x; ty = action.y; spd = 9; }
        const dx = tx - p.x, dy = ty - p.y;
        const dist = Math.hypot(dx, dy);
        const step = Math.min(dist, spd * dt);
        if (dist > 0.05) { p.x += (dx / dist) * step; p.y += (dy / dist) * step; }
      });
      if (owner()) {
        const o = owner();
        const d = dirOf(o.team);
        ball.x = o.x + d * 0.9; ball.y = o.y + 0.3; ball.z = 0;
      }
    }

    /* ---------- 그리기 ---------- */
    function draw() {
      const w = canvas.width, h = canvas.height;
      const sx = w / PW, sy = h / PH;
      ctx2.clearRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) { ctx2.fillStyle = i % 2 ? '#2a7f40' : '#2e8b46'; ctx2.fillRect((i * w) / 10, 0, w / 10 + 1, h); }
      ctx2.strokeStyle = 'rgba(255,255,255,.6)'; ctx2.lineWidth = Math.max(1, w / 400);
      ctx2.strokeRect(1, 1, w - 2, h - 2);
      ctx2.beginPath(); ctx2.moveTo(w / 2, 0); ctx2.lineTo(w / 2, h); ctx2.stroke();
      ctx2.beginPath(); ctx2.arc(w / 2, h / 2, 9 * sx, 0, Math.PI * 2); ctx2.stroke();
      [[0, 1], [PW, -1]].forEach(([gx, d]) => {
        ctx2.strokeRect(gx * sx - (d < 0 ? 16 * sx : 0), 13 * sy, 16 * sx, 38 * sy);
        ctx2.strokeRect(gx * sx - (d < 0 ? 5.5 * sx : 0), 24.5 * sy, 5.5 * sx, 15 * sy);
        ctx2.beginPath(); ctx2.arc((gx + d * 11) * sx, 32 * sy, 1.5, 0, Math.PI * 2); ctx2.fillStyle = 'rgba(255,255,255,.7)'; ctx2.fill();
        // 골대 + 골망
        const shake = net.team && goalX(net.team) === gx ? Math.sin(net.t * 40) * net.t * 2 : 0;
        ctx2.fillStyle = 'rgba(255,255,255,.18)';
        ctx2.fillRect(gx * sx - (d > 0 ? 2.2 * sx : 0) + shake, GOAL_Y0 * sy, 2.2 * sx, (GOAL_Y1 - GOAL_Y0) * sy);
        ctx2.strokeStyle = '#fff'; ctx2.lineWidth = Math.max(2, w / 260);
        ctx2.strokeRect(gx * sx - (d > 0 ? 2.2 * sx : 0), GOAL_Y0 * sy, 2.2 * sx, (GOAL_Y1 - GOAL_Y0) * sy);
        ctx2.strokeStyle = 'rgba(255,255,255,.6)'; ctx2.lineWidth = Math.max(1, w / 400);
      });
      // 패스 궤적
      if (trail.length > 1) {
        ctx2.strokeStyle = 'rgba(255,255,255,.35)'; ctx2.setLineDash([4, 4]); ctx2.beginPath();
        trail.forEach(([x, y], i) => (i ? ctx2.lineTo(x * sx, y * sy) : ctx2.moveTo(x * sx, y * sy)));
        ctx2.stroke(); ctx2.setLineDash([]);
      }
      // 선수
      const r = Math.max(5, w / 80);
      P.forEach((p) => {
        ctx2.beginPath(); ctx2.ellipse(p.x * sx, p.y * sy + r * 0.8, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); ctx2.fillStyle = 'rgba(0,0,0,.25)'; ctx2.fill();
        ctx2.beginPath(); ctx2.arc(p.x * sx, p.y * sy, p.me ? r * 1.25 : r, 0, Math.PI * 2);
        ctx2.fillStyle = p.me ? '#ffcc4d' : p.slot === 0 ? (p.team === 'home' ? '#1f6fbf' : '#b84040') : p.team === 'home' ? '#4aa3ff' : '#ff6b6b';
        ctx2.fill(); ctx2.lineWidth = 1.5; ctx2.strokeStyle = p === owner() ? '#fff' : 'rgba(0,0,0,.45)'; ctx2.stroke();
        if (p.me) {
          ctx2.font = `bold ${Math.max(10, w / 55)}px sans-serif`; ctx2.textAlign = 'center';
          ctx2.fillStyle = '#ffcc4d'; ctx2.fillText(S && S.name ? S.name : 'ME', p.x * sx, p.y * sy - r * 1.7);
        }
      });
      // 공 (높이 → 그림자와 크기)
      const br = Math.max(3, w / 160) * (1 + ball.z * 0.35);
      ctx2.beginPath(); ctx2.arc(ball.x * sx + ball.z * 4, ball.y * sy + ball.z * 6, br * 0.8, 0, Math.PI * 2); ctx2.fillStyle = 'rgba(0,0,0,.3)'; ctx2.fill();
      ctx2.beginPath(); ctx2.arc(ball.x * sx, ball.y * sy, br, 0, Math.PI * 2); ctx2.fillStyle = '#fff'; ctx2.fill();
      ctx2.lineWidth = 1; ctx2.strokeStyle = '#222'; ctx2.stroke();
      if (label && label.t > 0) {
        ctx2.font = `900 ${Math.max(14, w / 32)}px sans-serif`; ctx2.textAlign = 'center';
        ctx2.fillStyle = `rgba(255,255,255,${Math.min(1, label.t)})`;
        ctx2.fillText(`⚽ ${label.text}`, w / 2, h * 0.82);
      }
    }

    /* ---------- 메인 루프 ---------- */
    function step(now) {
      if (done) return;
      let dt = Math.min(0.05, (now - last) / 1000) * LIVE.speed; last = now;
      if (!pausedForChoice) {
        if (hold > 0) { hold -= dt; if (net.t > 0) net.t = Math.max(0, net.t - dt); }
        else {
          // 시계
          const nextE = ev[evIdx];
          const rate = 5.5;     // 평상시 분/초
          if (!highlight) clock += rate * dt;
          if (!halfShown && clock >= 45) { halfShown = true; feed('— 전반 종료 —', 'muted'); kickoff('away'); }
          if (!highlight && nextE && clock >= nextE.min - 0.8) { evIdx++; startEvent(nextE); }
          // 동작 진행
          if (action) {
            action.t += dt;
            const k = clamp(action.t / action.dur, 0, 1);
            if (ball.flight === action) {
              const e = action.type === 'shot' ? 1 - (1 - k) * (1 - k) : k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
              ball.x = action.fx + (action.ex - action.fx) * e;
              ball.y = action.fy + (action.ey - action.fy) * e;
              ball.z = Math.sin(Math.PI * k) * action.hgt;
              trail.push([ball.x, ball.y]); if (trail.length > 30) trail.shift();
            }
            if (k >= 1) { const a = action; action = null; endAction(a); }
          }
          if (!action) {
            if (queue.length) startAction(queue.shift());
            else if (!highlight) ambient();
          }
          updatePlayers(dt);
          if (label) label.t -= dt * 0.6;
          if (clock >= 90 && !highlight && evIdx >= ev.length) { finish(); return; }
        }
      }
      $('#lv-min').textContent = `${Math.min(90, Math.floor(clock))}'`;
      $('#lv-prog').style.width = `${Math.min(100, (clock / 90) * 100)}%`;
      draw();
      raf = requestAnimationFrame(step);
    }

    /* ---------- 종료 / 건너뛰기 ---------- */
    function finish() {
      if (done) return;
      done = true; cancelAnimationFrame(raf);
      choiceBox.classList.add('hidden');
      if (pausedForChoice || (m.moment && !m.moment.done)) {
        pausedForChoice = false;
        const r = applyMoment(m, null);
        if (r) {
          const myHome = m.meTeam === 'home';
          if (r.gf) { if (myHome) hs++; else as++; }
          if (r.ga) { if (myHome) as++; else hs++; }
          feed(r.text, r.ok ? 'gold' : 'bad');
        }
      }
      ev.slice(evIdx).filter((e) => e.type === 'goal').forEach((e) => { if (e.team === 'home') hs++; else as++; feed(evText(e, m), e.mine ? 'gold' : ''); });
      evIdx = ev.length;
      clock = 90; setScore();
      $('#lv-min').textContent = '종료';
      $('#lv-prog').style.width = '100%';
      feed(`<b>종료 휘슬!</b> 최종 스코어 ${hs} : ${as}`, 'gold');
      if (m.footer) feed(m.footer, 'gold');
      draw();
      $('#lv-skip').textContent = '닫기';
      $('#lv-skip').onclick = close;
      closeTimer = setTimeout(close, LIVE.skipAll ? 0 : 2200 / LIVE.speed);
    }
    let closeTimer = null;
    function close() { clearTimeout(closeTimer); ov.classList.add('hidden'); LIVE.finish = null; LIVE.choose = null; resolve(); }
    LIVE.finish = finish;
    $('#lv-skip').onclick = finish;

    // 캔버스 크기
    ov.classList.remove('hidden');
    const fit = () => {
      const cw = canvas.parentElement.clientWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(cw * dpr * (PH / PW));
      canvas.style.height = `${cw * (PH / PW)}px`;
    };
    fit();
    kickoff(poss);
    hold = 0.4;
    if (LIVE.skipAll) { finish(); return; }
    last = performance.now();
    raf = requestAnimationFrame(step);
  });
}

$('#lv-speed').addEventListener('click', () => {
  LIVE.speed = LIVE.speed === 1 ? 2 : LIVE.speed === 2 ? 4 : 1;
  localStorage.setItem('soccer-player-sim-speed', LIVE.speed);
  $('#lv-speed').textContent = `속도 x${LIVE.speed}`;
});
$('#lv-skipall').addEventListener('click', () => { LIVE.skipAll = true; if (LIVE.finish) LIVE.finish(); });

/* ---------------- 알림 토스트 ---------------- */
function toast(text, cls = '') {
  if (typeof FAST !== 'undefined' && FAST) return;
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast ${cls}`;
  t.innerHTML = text;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2700);
}

/* ---------------- 축하 연출 ---------------- */
function confetti(icon = '🎉') {
  if (typeof FAST !== 'undefined' && FAST) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const set = [icon, '🎉', '✨', '⚽', icon];
  for (let i = 0; i < 36; i++) {
    const e = document.createElement('span');
    e.textContent = pick(set);
    e.style.left = `${rnd(0, 100)}%`;
    e.style.animationDelay = `${rnd(0, 0.8)}s`;
    e.style.fontSize = `${rnd(18, 34)}px`;
    box.appendChild(e);
  }
  document.body.appendChild(box);
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
  setTimeout(() => box.remove(), 3600);
}

/* ---------------- 빠른 결과 카드 (반기 끝까지 진행용) ---------------- */
function quickCard(m, idx, total) {
  return new Promise((resolve) => {
    const ov = $('#quick');
    const box = $('#qk-box');
    const goals = [
      ...m.homeGoals.map((g) => ({ ...g, team: 'home' })),
      ...m.awayGoals.map((g) => ({ ...g, team: 'away' })),
    ].map((g) => ({ ...g, min: rint(3, 90) })).sort((a, b) => a.min - b.min);
    let hs = 0, as = 0, closed = false, timer = null;
    const render = () => {
      box.innerHTML = `
        <div class="qk-top"><span>${m.sub || ''}</span><span class="muted">${idx}/${total}</span></div>
        <div class="scoreboard">
          <span class="tname ${m.homeMine ? 'me' : ''}">${m.homeName}</span>
          <b id="qk-score">${hs} : ${as}</b>
          <span class="tname ${m.awayMine ? 'me' : ''}">${m.awayName}</span>
        </div>
        <ul class="qk-goals" id="qk-goals"></ul>
        <div id="qk-moment"></div>
        <div class="qk-foot" id="qk-foot"></div>
        <div class="live-actions qk-actions"><button class="ghost" id="qk-all">모두 건너뛰기</button><button class="primary" id="qk-next">다음 ▶</button></div>`;
      $('#qk-all').onclick = () => { LIVE.skipAll = true; close(); };
      $('#qk-next').onclick = close;
    };
    const close = () => {
      if (closed) return; closed = true; clearTimeout(timer);
      if (m.moment && !m.moment.done) applyMoment(m, null);
      ov.classList.add('hidden'); resolve();
    };
    if (LIVE.skipAll) { close(); return; }
    render();
    ov.classList.remove('hidden');
    const gl = $('#qk-goals');
    const addGoal = (g) => {
      if (g.team === 'home') hs++; else as++;
      $('#qk-score').textContent = `${hs} : ${as}`;
      $('#qk-score').classList.remove('bump'); void $('#qk-score').offsetWidth; $('#qk-score').classList.add('bump');
      const li = document.createElement('li');
      li.className = g.team === 'home' ? 'l' : 'r';
      li.innerHTML = `${g.min}' ⚽ ${g.mine ? `<b class="me">${g.scorer}</b>` : g.scorer}${g.assist ? ` <small>(${g.assistMine ? `<b class="me">${g.assist}</b>` : g.assist})</small>` : ''}`;
      gl.appendChild(li);
    };
    const finishCard = () => {
      if (closed) return;
      const myScore = m.meTeam === 'home' ? hs - as : as - hs;
      $('#qk-foot').innerHTML = `<div class="qk-res ${myScore > 0 ? 'win' : myScore < 0 ? 'lose' : 'draw'}">${myScore > 0 ? '승리' : myScore < 0 ? '패배' : '무승부'}</div>${m.footer ? `<div>${m.footer}</div>` : ''}`;
      timer = setTimeout(close, 2200 / LIVE.speed);
    };
    const step = (i) => {
      if (closed) return;
      // 결정적 순간이 이 시점 이전이면 먼저 선택
      if (m.moment && !m.moment.done && (i >= goals.length || goals[i].min > m.moment.min)) { askQuick(() => step(i)); return; }
      if (i >= goals.length) { finishCard(); return; }
      addGoal(goals[i]);
      timer = setTimeout(() => step(i + 1), 420 / LIVE.speed);
    };
    const askQuick = (next) => {
      const mo = m.moment;
      const def = MOMENTS[mo.type];
      const mb = $('#qk-moment');
      const chs = momentChoices(mo.type);
      mb.innerHTML = `<div class="choice"><div class="q">${mo.min}' ${def.q}</div><div class="opts">${chs.map((c, i) => `<button data-i="${i}" class="${c.skill ? 'sk' : ''}">${c.label}<small>${c.skill ? '필살기 · ' : ''}성공률 약 ${Math.round(choiceProb(c) * 100)}%</small></button>`).join('')}</div><div class="timer"></div></div>`;
      if (navigator.vibrate) navigator.vibrate(60);
      let auto = null;
      const choose = (i) => {
        clearTimeout(auto);
        if (mo.done) return;
        const r = applyMoment(m, i);
        if (r) {
          if (r.choice && r.choice.skill) skillCutin({ icon: r.choice.icon, name: r.choice.skill }, '필살기 발동!');
          if (r.gf) addGoal({ team: m.meTeam, min: mo.min, scorer: r.mine ? S.name : '동료', mine: r.mine, assist: r.assist ? S.name : null, assistMine: r.assist });
          if (r.ga) addGoal({ team: m.meTeam === 'home' ? 'away' : 'home', min: mo.min, scorer: randName() });
          mb.innerHTML = `<div class="qk-mres ${r.ok ? 'ok' : 'no'}">${r.text}</div>`;
          if (r.ok) confettiMini();
        }
        timer = setTimeout(next, 900 / LIVE.speed);
      };
      mb.querySelectorAll('button').forEach((b) => (b.onclick = () => choose(+b.dataset.i)));
      auto = setTimeout(() => choose(null), 8000);
    };
    timer = setTimeout(() => step(0), 350 / LIVE.speed);
  });
}
function confettiMini() { if (navigator.vibrate) navigator.vibrate([60, 30, 90]); }

// 반기 요약
function halfSummary(list, extra = '') {
  if (!list.length) return;
  let w = 0, d = 0, l = 0, g = 0, a = 0, rs = 0, n = 0;
  list.forEach((x) => { if (x.res > 0) w++; else if (x.res < 0) l++; else d++; g += x.g; a += x.a; if (x.r) { rs += x.r; n++; } });
  showModal('📊 반기 결과 요약', `
    <div class="score">${w}승 ${d}무 ${l}패</div>
    <p>내 기록: ${n}경기 출전 · ⚽ ${g}골 · 🅰 ${a}도움 · 평균 평점 ${n ? (rs / n).toFixed(2) : '-'}</p>
    ${extra}
    <ul class="log">${list.map((x) => `<li class="${x.res > 0 ? 'good' : x.res < 0 ? 'bad' : ''}">${x.line}</li>`).join('')}</ul>`,
  [{ label: '확인', fn: hideModal }]);
}
