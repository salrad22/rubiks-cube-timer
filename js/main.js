import { cube } from './cube.js';
import { Timer, generateScramble, formatTime, calcStats } from './timer.js';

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
