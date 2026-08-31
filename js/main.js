import { cube } from './cube.js';
import { Timer, generateScramble, formatTime, calcStats } from './timer.js';
import { solve as solveCube } from './solver.js';
import { solvedState, applyMoves } from './model.js';

/* ---------------- DOM refs ---------------- */
const $ = id => document.getElementById(id);
const timerDisplay = $('timer-display');
const timerSec = $('timer-seconds');
const timerState = $('timer-state');
const scrambleEl = $('scramble');
const btnScramble = $('btn-scramble');
const btnReset = $('btn-reset');
const btnClear = $('btn-clear');
const statBest = $('stat-best');
const statAo5 = $('stat-ao5');
const statAo12 = $('stat-ao12');
const statCount = $('stat-count');
const solveList = $('solve-list');
const solveEmpty = $('solve-empty');

/* ---------------- State ---------------- */
const timer = new Timer();
let times = loadTimes();           // [{time, scramble, date}]
let currentScramble = null;
let isBusy = false;                // scrambling animation in progress
let inspectInterval = null;
let rafTimer = null;
let mode = 'timer';                // 'timer' | 'solve'

/* ---------------- Init ---------------- */
cube.init(document.getElementById('stage'));
cube.onSolved(() => { /* could auto-start something */ });
newScramble(true);                // generate + animate first scramble on load
renderStats();
renderList();

/* ---------------- Timer wiring ---------------- */
timer.on('state', onState);
timer.on('solve', onSolve);

function onState(state){
  timerDisplay.classList.remove('idle','inspecting','ready','running','finished');
  if (state === 'idle'){
    timerDisplay.classList.add('idle');
    timerSec.textContent = '00:00.00';
    timerState.textContent = 'Press & hold Space to inspect';
    stopInspectCountdown();
    stopTimerRAF();
  } else if (state === 'inspect'){
    timerDisplay.classList.add('inspecting');
    timerState.textContent = 'Inspect the cube…';
    startInspectCountdown();
  } else if (state === 'running'){
    timerDisplay.classList.add('running');
    timerState.textContent = 'Solve! Tap Space to stop';
    stopInspectCountdown();
    startTimerRAF();
  } else if (state === 'finished'){
    timerDisplay.classList.add('finished');
    timerSec.textContent = formatTime(timer.elapsed);
    timerState.textContent = 'Nice. Hold Space for next scramble';
    stopTimerRAF();
  }
}

function onSolve(t){
  times.push({ time:t, scramble: currentScramble, date: Date.now() });
  saveTimes();
  renderStats();
  renderList();
}

/* ---------------- Spacebar handling ---------------- */
let spaceDown = false;
window.addEventListener('keydown', e => {
  if (e.code !== 'Space') return;
  if (e.repeat) return;
  if (mode !== 'timer') return;          // spacebar only drives the timer
  e.preventDefault();
  if (spaceDown) return;
  spaceDown = true;

  // Slap-to-stop while running
  if (timer.state === 'running'){
    timer.stop();
    return;
  }
  // otherwise begin inspection
  if (timer.state === 'idle' || timer.state === 'finished'){
    timer.pressDown();
  }
});

window.addEventListener('keyup', e => {
  if (e.code !== 'Space') return;
  if (mode !== 'timer') return;
  e.preventDefault();
  spaceDown = false;
  if (timer.state === 'inspect'){
    timer.release();
  }
});

/* ---------------- Inspection countdown ---------------- */
function startInspectCountdown(){
  stopInspectCountdown();
  let left = 15;
  timerSec.textContent = String(left);
  inspectInterval = setInterval(() => {
    left--;
    if (left >= 0) timerSec.textContent = String(left);
    if (left <= 5) timerDisplay.classList.add('ready');
    if (left < 0){
      // over inspection -> just keep showing 0, allow release anytime
      timerSec.textContent = '0';
    }
  }, 1000);
}
function stopInspectCountdown(){
  if (inspectInterval){ clearInterval(inspectInterval); inspectInterval = null; }
}

/* ---------------- Running timer RAF ---------------- */
function startTimerRAF(){
  stopTimerRAF();
  const tick = () => {
    timerSec.textContent = formatTime(timer.getElapsed());
    rafTimer = requestAnimationFrame(tick);
  };
  tick();
}
function stopTimerRAF(){
  if (rafTimer){ cancelAnimationFrame(rafTimer); rafTimer = null; }
}

/* ---------------- Scramble ---------------- */
async function newScramble(animate = true){
  if (isBusy) return;
  isBusy = true;
  currentScramble = generateScramble(20);
  renderScramble(currentScramble);
  if (animate){
    btnScramble.disabled = true;
    await cube.runScramble(currentScramble);
    btnScramble.disabled = false;
  }
  isBusy = false;
}

function renderScramble(moves){
  scrambleEl.innerHTML = moves.map(m => {
    const base = m[0];
    const mod = m.slice(1);
    return `<span class="grp"><span class="m">${base}</span>${mod ? `<span class="m mod">${mod}</span>`:''}</span>`;
  }).join(' ');
}

btnScramble.addEventListener('click', () => {
  if (timer.state === 'running' || timer.state === 'inspect') return;
  timer.resetToIdle();
  newScramble(true);
});

btnReset.addEventListener('click', () => {
  if (timer.state === 'running' || timer.state === 'inspect') return;
  cube.reset();
  timer.resetToIdle();
  currentScramble = null;
  scrambleEl.textContent = '—';
});

btnClear.addEventListener('click', () => {
  if (!confirm('Clear session history?')) return;
  times = [];
  saveTimes();
  renderStats();
  renderList();
});

/* ---------------- Stats + list render ---------------- */
function renderStats(){
  const t = times.map(x => x.time);
  const s = calcStats(t);
  statBest.textContent = formatTime(s.best);
  statBest.classList.toggle('is-best', s.best != null);
  statAo5.textContent = formatTime(s.ao5);
  statAo12.textContent = formatTime(s.ao12);
  statCount.textContent = String(s.count);
}

function renderList(){
  solveList.innerHTML = '';
  if (times.length === 0){
    solveEmpty.style.display = 'block';
    return;
  }
  solveEmpty.style.display = 'none';
  const best = Math.min(...times.map(x=>x.time));
  // newest first
  [...times].reverse().forEach((entry, i) => {
    const realIdx = times.length - i;
    const li = document.createElement('li');
    if (entry.time === best) li.classList.add('best');
    li.innerHTML =
      `<span class="idx">${realIdx}</span>` +
      `<span class="time">${formatTime(entry.time)}</span>` +
      `<span class="sc" title="${(entry.scramble||[]).join(' ')}">${(entry.scramble||[]).join(' ')}</span>`;
    solveList.appendChild(li);
  });
}

/* ---------------- Persistence ---------------- */
function loadTimes(){
  try {
    const raw = localStorage.getItem('cubed:session');
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
function saveTimes(){
  try { localStorage.setItem('cubed:session', JSON.stringify(times)); } catch {}
}

/* ============================================================ *
 *  SOLVER MODE — beginner method with step replay
 * ============================================================ */
const timerView = $('timer-view');
const solveView = $('solve-view');
const modeToggle = $('mode-toggle');
const btnSolve = $('btn-solve');
const btnSolveScramble = $('btn-solve-scramble');
const solveIntro = $('solve-intro');
const stageList = $('stage-list');
const stageDetail = $('stage-detail');
const stageTitleEl = $('stage-title');
const stageStatusEl = $('stage-status');
const stageDescEl = $('stage-desc');
const stageMovesEl = $('stage-moves');
const btnPlayStage = $('btn-play-stage');
const btnPlayAll = $('btn-play-all');
const btnRestart = $('btn-restart');
const padGrid = $('pad-grid');

let solverStages = null;     // result stages array
let selectedStage = 0;       // index currently shown in detail
let playedUpTo = -1;          // last stage index fully played
let solveStartScramble = null;// scramble moves to restore on Restart
let solverBusy = false;

/* ----- mode switching ----- */
modeToggle.addEventListener('click', e => {
  const btn = e.target.closest('[data-mode]');
  if (!btn) return;
  setMode(btn.dataset.mode);
});
function setMode(m){
  if (mode === m) return;
  mode = m;
  modeToggle.querySelectorAll('.seg').forEach(s => s.classList.toggle('active', s.dataset.mode === m));
  timerView.hidden = (m !== 'timer');
  solveView.hidden = (m !== 'solve');
}

/* ----- build the manual turn pad ----- */
(function buildPad(){
  const faces = ['U','R','F','D','L','B'];
  for (const f of faces){
    for (const suf of ['', "'", '2']){
      const b = document.createElement('button');
      b.className = 'pad-btn';
      b.type = 'button';
      b.textContent = f + (suf === "'" ? "'" : (suf === '2' ? '2' : ''));
      b.addEventListener('click', () => { if (!solverBusy) cube.turn(f + suf); });
      padGrid.appendChild(b);
    }
  }
})();

/* ----- Solve-mode scramble ----- */
btnSolveScramble.addEventListener('click', async () => {
  if (solverBusy) return;
  solverBusy = true;
  cube.reset();
  const sc = generateScramble(22);
  currentScramble = sc;
  await cube.playSequence(sc, { speed: 75 });
  solverBusy = false;
  // clear any previous solution
  solverStages = null;
  stageList.hidden = true;
  stageList.innerHTML = '';
  stageDetail.hidden = true;
  solveIntro.hidden = false;
  btnPlayAll.disabled = false;
});

/* ----- Solve ----- */
btnSolve.addEventListener('click', () => {
  if (cube.isSolved()){
    alert('The cube is already solved. Scramble it first!');
    return;
  }
  let res;
  try { res = solveCube(cube.getState()); }
  catch(err){ alert('Could not solve this state: ' + err.message); return; }
  if (!res.solved){
    alert('Solver failed to produce a complete solution.');
    return;
  }
  solverStages = res.stages;
  // restore point: prefer the timer's scramble if it still matches the current state
  // (fast, ~20 moves); otherwise use the inverse of the full solution (always correct).
  const cur = currentScramble || [];
  const matchesScramble = cur.length > 0 && stateKey(cube.getState()) === stateKey(applyMoves(solvedState(), cur));
  solveStartScramble = matchesScramble ? cur : fullInverse(allStageMoves(solverStages));
  selectedStage = 0;
  playedUpTo = -1;
  solveIntro.hidden = true;
  stageList.hidden = false;
  renderStages();
  showStage(0);
});

function allStageMoves(stages){ return stages.flatMap(s => s.moves); }
function fullInverse(moves){
  return moves.slice().reverse().map(m =>
    m.length === 1 ? m + "'" :
    m[1] === "'" ? m[0] :
    m[0] + '2'
  );
}
function stateKey(s){
  return s.cp.join(',')+'|'+s.co.join(',')+'|'+s.ep.join(',')+'|'+s.eo.join(',');
}

function renderStages(){
  stageList.innerHTML = '';
  solverStages.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'stage-item';
    li.dataset.idx = i;
    if (i <= playedUpTo) li.classList.add('done');
    if (i === selectedStage) li.classList.add('current');
    li.innerHTML =
      `<span class="num">${i+1}</span>` +
      `<span class="meta"><span class="st-title">${s.title}</span>` +
      `<span class="st-sub">${s.moves.length} move${s.moves.length===1?'':'s'}</span></span>`;
    li.addEventListener('click', () => showStage(i));
    stageList.appendChild(li);
  });
}

function refreshStageStatus(){
  stageList.querySelectorAll('.stage-item').forEach((li, i) => {
    li.classList.toggle('done', i <= playedUpTo);
    li.classList.toggle('current', i === selectedStage);
  });
}

function showStage(i){
  if (!solverStages) return;
  selectedStage = i;
  const s = solverStages[i];
  stageDetail.hidden = false;
  stageTitleEl.textContent = s.title;
  stageDescEl.textContent = s.desc;
  stageStatusEl.textContent = i <= playedUpTo ? 'done' : (i === playedUpTo+1 ? 'next' : 'pending');
  stageStatusEl.className = 'stage-status' + (i <= playedUpTo ? ' done' : '');
  stageMovesEl.innerHTML = s.moves.map(m => `<span class="mv">${m}</span>`).join('');
  btnPlayStage.disabled = (i !== playedUpTo + 1);
  refreshStageStatus();
}

/* ----- Play a single stage ----- */
btnPlayStage.addEventListener('click', async () => {
  if (solverBusy || !solverStages) return;
  if (selectedStage !== playedUpTo + 1) return;
  await playStage(selectedStage, /*autoNext*/true);
});

async function playStage(i, autoNext){
  const s = solverStages[i];
  solverBusy = true;
  stageStatusEl.textContent = 'playing';
  stageStatusEl.className = 'stage-status playing';
  btnPlayStage.disabled = true;
  const moveEls = stageMovesEl.querySelectorAll('.mv');
  await cube.playSequence(s.moves, {
    speed: 150,
    onMove: (idx) => {
      moveEls.forEach((el, k) => {
        el.classList.toggle('active', k === idx);
        el.classList.toggle('done', k < idx);
      });
      stageMovesEl.scrollTop = stageMovesEl.scrollHeight;
    },
  });
  moveEls.forEach(el => { el.classList.remove('active'); el.classList.add('done'); });
  playedUpTo = i;
  stageStatusEl.textContent = 'done';
  stageStatusEl.className = 'stage-status done';
  refreshStageStatus();
  solverBusy = false;
  if (autoNext && i + 1 < solverStages.length){
    showStage(i + 1);
  } else if (i + 1 >= solverStages.length){
    // all done
    btnPlayAll.disabled = true;
    btnPlayStage.disabled = true;
  }
}

/* ----- Play all stages ----- */
btnPlayAll.addEventListener('click', async () => {
  if (solverBusy || !solverStages) return;
  // play from the next unplayed stage onwards
  for (let i = playedUpTo + 1; i < solverStages.length; i++){
    showStage(i);
    await playStage(i, false);
  }
  showStage(Math.max(0, solverStages.length - 1));
});

/* ----- Restart: reset cube to solved, re-apply the original scramble ----- */
btnRestart.addEventListener('click', async () => {
  if (solverBusy) return;
  if (!solveStartScramble){ return; }
  solverBusy = true;
  cube.reset();
  playedUpTo = -1;
  await cube.playSequence(solveStartScramble, { speed: 70 });
  solverBusy = false;
  // reset stage UI
  if (solverStages){
    solverStages.forEach(() => {});
    selectedStage = 0;
    renderStages();
    showStage(0);
    btnPlayAll.disabled = false;
  }
});
