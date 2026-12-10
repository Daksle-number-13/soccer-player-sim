'use strict';
/* ============================================================
 * 실시간 경기 관전 화면
 * - 피치 위 22명 + 공 움직임, 분 단위 중계, 골 연출, 속도 조절
 * ============================================================ */

const WATCH_KEY = 'soccer-player-sim-watch';
const LIVE = { speed: 1, skipAll: false, finish: null };
let WATCH = localStorage.getItem(WATCH_KEY) || 'mine';   // 'mine' | 'all' | 'off'
function setWatch(v) { WATCH = v; localStorage.setItem(WATCH_KEY, v); }

const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황'];
const GIVEN = ['민준', '서준', '도윤', '예준', '시우', '하준', '지호', '주원', '지훈', '건우', '우진', '현우', '선우', '유준', '은호', '태윤', '재원', '승민'];
const randName = () => pick(SURNAMES) + pick(GIVEN);

// 4-3-3 기본 위치 (홈팀 기준, 왼쪽 → 오른쪽 공격)
const SHAPE = [[6, 50], [22, 18], [20, 40], [20, 60], [22, 82], [38, 30], [36, 50], [38, 70], [52, 20], [55, 50], [52, 80]];

/* m = { homeName, awayName, homeGoals:[{scorer, assist, mine}], awayGoals:[...], highlight, chances:[{team,name,mine}], footer } */
function buildTimeline(m) {
  const used = new Set();
  const minute = (lo = 2, hi = 90) => { let x; do { x = rint(lo, hi); } while (used.has(x)); used.add(x); return x; };
  const ev = [];
  m.homeGoals.forEach((g) => ev.push({ min: minute(), team: 'home', type: 'goal', ...g }));
  m.awayGoals.forEach((g) => ev.push({ min: minute(), team: 'away', type: 'goal', ...g }));
  (m.chances || []).forEach((c) => ev.push({ min: minute(), type: pick(['save', 'miss', 'post']), ...c }));
  const extra = rint(4, 7);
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

function playLive(m) {
  return new Promise((resolve) => {
    const ov = $('#live');
    const ev = buildTimeline(m);
    let min = 0, hs = 0, as = 0, done = false, timer = null;
    $('#lv-home').textContent = m.homeName;
    $('#lv-away').textContent = m.awayName;
    $('#lv-home').classList.toggle('me', !!m.homeMine);
    $('#lv-away').classList.toggle('me', !!m.awayMine);
    $('#lv-score').textContent = '0 : 0';
    $('#lv-feed').innerHTML = '';
    $('#lv-sub').textContent = m.sub || '';
    $('#lv-speed').textContent = `속도 x${LIVE.speed}`;

    // 선수 점 배치
    const pitch = $('#lv-pitch');
    pitch.querySelectorAll('.dot').forEach((d) => d.remove());
    const dots = [];
    SHAPE.forEach(([x, y], i) => {
      ['home', 'away'].forEach((team) => {
        const d = document.createElement('div');
        d.className = `dot ${team}${team === m.meTeam && i === m.meSlot ? ' star' : ''}`;
        pitch.appendChild(d);
        dots.push({ el: d, bx: team === 'home' ? x : 100 - x, by: y });
      });
    });
    const ball = $('#lv-ball');
    let bx = 50, by = 50;
    const place = () => {
      ball.style.left = `${bx}%`; ball.style.top = `${by}%`;
      const shift = (bx - 50) * 0.35;
      dots.forEach((d) => {
        d.el.style.left = `${clamp(d.bx + shift + rnd(-2, 2), 2, 98)}%`;
        d.el.style.top = `${clamp(d.by + (by - 50) * 0.15 + rnd(-3, 3), 4, 96)}%`;
      });
    };
    place();
    ov.classList.remove('hidden');

    const feed = (html, cls = '') => {
      const li = document.createElement('li');
      li.className = cls;
      li.innerHTML = `<span class="wk">${min}'</span>${html}`;
      $('#lv-feed').prepend(li);
    };
    const flash = (text, mine) => {
      const f = $('#lv-flash');
      f.textContent = text;
      f.classList.remove('show', 'mine'); void f.offsetWidth;
      f.classList.add('show'); if (mine) f.classList.add('mine');
      if (mine && navigator.vibrate) navigator.vibrate([80, 40, 120]);
    };

    const choiceBox = $('#lv-choice');
    choiceBox.classList.add('hidden');
    const applyRes = (res) => {
      if (!res) return;
      const myHome = m.meTeam === 'home';
      if (res.gf) { if (myHome) hs++; else as++; }
      if (res.ga) { if (myHome) as++; else hs++; }
      $('#lv-score').textContent = `${hs} : ${as}`;
      if (m.footer) m.footer = m.footer; // applyMoment가 평점 갱신
    };
    const finish = () => {
      if (done) return;
      done = true; clearTimeout(timer);
      choiceBox.classList.add('hidden');
      if (m.moment && !m.moment.done) { const r = applyMoment(m, null); applyRes(r); if (r) feed(r.text, r.ok ? 'gold' : 'bad'); }
      // 남은 이벤트 즉시 반영
      ev.filter((e) => e.min > min && e.type === 'goal').forEach((e) => { if (e.team === 'home') hs++; else as++; });
      min = 90;
      $('#lv-score').textContent = `${hs} : ${as}`;
      $('#lv-min').textContent = '종료';
      $('#lv-prog').style.width = '100%';
      feed(`<b>종료 휘슬!</b> 최종 스코어 ${hs} : ${as}`, 'gold');
      if (m.footer) feed(m.footer, 'gold');
      $('#lv-skip').textContent = '닫기';
      $('#lv-skip').onclick = close;
      timer = setTimeout(close, LIVE.skipAll ? 0 : 1800 / LIVE.speed);
    };
    const close = () => { clearTimeout(timer); ov.classList.add('hidden'); LIVE.finish = null; resolve(); };
    LIVE.finish = finish;
    $('#lv-skip').textContent = '결과 보기';
    $('#lv-skip').onclick = finish;

    const tick = () => {
      if (done) return;
      min++;
      $('#lv-min').textContent = `${min}'`;
      $('#lv-prog').style.width = `${(min / 90) * 100}%`;
      if (min === 45) feed('— 전반 종료 —', 'muted');
      // 결정적 순간: 경기를 멈추고 선택
      if (m.moment && !m.moment.done && min === m.moment.min) {
        const mo = m.moment;
        const def = MOMENTS[mo.type];
        const myDir = m.meTeam === 'home' ? 1 : -1;
        const attack = !['def', 'pksave'].includes(def.choices[0].kind);
        bx = 50 + (attack ? myDir : -myDir) * 36; by = rnd(35, 65);
        place();
        pitch.classList.add('slow');
        choiceBox.innerHTML = `<div class="q">${min}' ${def.q}</div><div class="opts">${def.choices.map((c, i) => `<button data-i="${i}">${c.label}<small>성공률 약 ${Math.round(choiceProb(c) * 100)}%</small></button>`).join('')}</div><div class="timer"></div>`;
        choiceBox.classList.remove('hidden');
        if (navigator.vibrate) navigator.vibrate(60);
        let auto = null;
        const choose = (i) => {
          clearTimeout(auto);
          choiceBox.classList.add('hidden');
          pitch.classList.remove('slow');
          const r = applyMoment(m, i);
          if (!r) return;
          const myDir2 = m.meTeam === 'home' ? 1 : -1;
          if (r.gf) { bx = myDir2 > 0 ? 97 : 3; by = 50; flash(r.mine ? 'GOAL!! ⭐' : 'GOAL!', true); }
          else if (r.ga) { bx = myDir2 > 0 ? 3 : 97; by = 50; flash('실점…', false); }
          else if (r.ok && !attack) flash('SAVE!', true);
          place();
          applyRes(r);
          feed(r.text, r.ok ? 'gold' : 'bad');
          if (done) return;
          timer = setTimeout(tick, 1300 / LIVE.speed);
        };
        choiceBox.querySelectorAll('button').forEach((b) => (b.onclick = () => choose(+b.dataset.i)));
        auto = setTimeout(() => choose(null), 8000);
        return;
      }
      const next = ev.find((e) => e.min >= min);
      const now = ev.filter((e) => e.min === min);
      if (now.length) {
        now.forEach((e) => {
          const dir = e.team === 'home' ? 1 : -1;
          if (e.type === 'goal') {
            bx = dir > 0 ? 97 : 3; by = rnd(44, 56);
            if (e.team === 'home') hs++; else as++;
            $('#lv-score').textContent = `${hs} : ${as}`;
            flash(e.mine ? 'GOAL!! ⭐' : 'GOAL!', e.mine || (e.team === m.meTeam));
            feed(evText(e, m), e.mine ? 'gold' : e.team === m.meTeam ? 'good' : 'bad');
          } else {
            bx = 50 + dir * rnd(32, 44); by = rnd(25, 75);
            feed(evText(e, m), e.mine ? 'gold' : '');
          }
        });
      } else if (next && next.min - min <= 3 && next.team) {
        const dir = next.team === 'home' ? 1 : -1;
        bx = clamp(50 + dir * (12 + 26 * (1 - (next.min - min) / 3)) + rnd(-4, 4), 5, 95);
        by = clamp(by + rnd(-12, 12), 15, 85);
      } else {
        const prevGoal = ev.find((e) => e.min === min - 1 && e.type === 'goal');
        if (prevGoal) { bx = 50; by = 50; }
        else { bx = clamp(bx + rnd(-14, 14), 15, 85); by = clamp(by + rnd(-16, 16), 10, 90); }
      }
      place();
      if (min >= 90) { finish(); return; }
      timer = setTimeout(tick, (now.some((e) => e.type === 'goal') ? 900 : 110) / LIVE.speed);
    };
    if (LIVE.skipAll) finish(); else timer = setTimeout(tick, 400 / LIVE.speed);
  });
}

$('#lv-speed').addEventListener('click', () => {
  LIVE.speed = LIVE.speed === 1 ? 2 : LIVE.speed === 2 ? 4 : 1;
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
