/* ------------------------------------------------------------------ *
 *  Timer + Scramble + Stats (pure logic, no DOM init here)
 * ------------------------------------------------------------------ */

// WCA-style scramble: 6 faces, avoid repeating same axis consecutively
const FACES = ['U','D','R','L','F','B'];
const AXIS  = { U:0, D:0, R:1, L:1, F:2, B:2 };
const MODS  = ['', "'", '2'];

export function generateScramble(length = 20){
  const moves = [];
  let lastAxis = -1, lastLastAxis = -1;
  for (let i=0; i<length; i++){
    let face, ax;
    do {
      face = FACES[Math.floor(Math.random()*6)];
      ax = AXIS[face];
    } while (ax === lastAxis || (ax === lastLastAxis && isOpposite(face, moves[moves.length-1])));
    const mod = MODS[Math.floor(Math.random()*3)];
    moves.push(face + mod);
    lastLastAxis = lastAxis;
    lastAxis = ax;
  }
  return moves;
}

function isOpposite(f1, f2){
  if (!f1 || !f2) return false;
  const pairs = { U:'D', D:'U', R:'L', L:'R', F:'B', B:'F' };
  return pairs[f1[0]] === f2[0];
}

/* ---------------- Timer state machine ---------------- */
// states: idle -> inspect -> ready -> running -> finished
export class Timer {
  constructor(){
    this.state = 'idle';
    this.startTs = 0;
    this.elapsed = 0;
    this.inspectStart = 0;
    this.handlers = {};
  }
  on(ev, fn){ this.handlers[ev] = fn; }
  emit(ev, data){ if (this.handlers[ev]) this.handlers[ev](data); }

  getElapsed(){
    if (this.state === 'running') return performance.now() - this.startTs;
    return this.elapsed;
  }

  pressDown(){
    if (this.state === 'idle' || this.state === 'finished'){
      this.state = 'inspect';
      this.inspectStart = performance.now();
      this.emit('state', this.state);
    } else if (this.state === 'ready'){
      // holding during ready -> nothing (already inspecting look)
    }
  }

  release(){
    if (this.state === 'inspect'){
      this.state = 'running';
      this.startTs = performance.now();
      this.emit('state', this.state);
    }
  }

  // tap (quick press+release) to stop a running timer
  stop(){
    if (this.state === 'running'){
      this.elapsed = performance.now() - this.startTs;
      this.state = 'finished';
      this.emit('solve', this.elapsed);   // record first so the UI can show it
      this.emit('state', this.state);
      return this.elapsed;
    }
    return null;
  }

  resetToIdle(){
    this.state = 'idle';
    this.elapsed = 0;
    this.emit('state', this.state);
  }
}

/* ---------------- Stats ---------------- */
export function formatTime(ms){
  if (ms == null) return '—';
  if (!isFinite(ms)) return 'DNF';
  const totalSec = ms/1000;
  const m = Math.floor(totalSec/60);
  const s = totalSec - m*60;
  const ss = s.toFixed(2).padStart(5,'0');
  return m > 0 ? `${m}:${ss}` : `${ss}`;
}

// effective time in ms for an entry {time, penalty}; DNF -> Infinity
export function effectiveTime(entry){
  if (!entry) return null;
  if (entry.penalty === 'dnf') return Infinity;
  if (entry.penalty === '+2') return entry.time + 2000;
  return entry.time;
}
export function isDNF(entry){ return entry && entry.penalty === 'dnf'; }

export function calcStats(entries){
  const count = entries.length;
  const eff = entries.map(effectiveTime).filter(t => t != null);
  const valid = eff.filter(t => isFinite(t));
  const best = valid.length ? Math.min(...valid) : null;
  return {
    count,
    best,
    ao5:  averageOf(entries, 5),
    ao12: averageOf(entries, 12),
  };
}

// WCA average of n: drop best & worst; 2+ DNFs in the window -> average is DNF (Infinity)
function averageOf(entries, n){
  if (entries.length < n) return null;
  const last = entries.slice(-n);
  const eff = last.map(effectiveTime);
  const dnfCount = eff.filter(t => !isFinite(t)).length;
  if (dnfCount >= 2) return Infinity; // DNF average
  // sort with DNF (Infinity) as worst
  const sorted = [...eff].sort((a,b)=>a-b);
  // drop worst (a DNF, if any, sits at Infinity) and best
  const trimmed = sorted.slice(1, n-1);
  const sum = trimmed.reduce((a,b)=>a+b,0);
  return sum / trimmed.length;
}
