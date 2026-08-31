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
      this.emit('state', this.state);
      this.emit('solve', this.elapsed);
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
  if (ms == null || !isFinite(ms)) return '—';
  const totalSec = ms/1000;
  const m = Math.floor(totalSec/60);
  const s = totalSec - m*60;
  const ss = s.toFixed(2).padStart(5,'0');
  return m > 0 ? `${m}:${ss}` : `${ss}`;
}

export function calcStats(times){
  const count = times.length;
  const best = count ? Math.min(...times) : null;
  return {
    count,
    best,
    ao5:  averageOf(times, 5),
    ao12: averageOf(times, 12),
  };
}

function averageOf(times, n){
  if (times.length < n) return null;
  const last = times.slice(-n);
  // drop highest & lowest, average the rest
  const sorted = [...last].sort((a,b)=>a-b);
  const trimmed = sorted.slice(1, n-1);
  const sum = trimmed.reduce((a,b)=>a+b,0);
  return sum / trimmed.length;
}
