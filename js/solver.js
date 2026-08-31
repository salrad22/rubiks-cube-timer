/* ------------------------------------------------------------------ *
 *  Beginner-method (layer-by-layer) Rubik's cube solver.
 *  Pure JS; depends only on model.js. Tested in Node.
 *
 *  Stages (white = D color, solved on the bottom — standard beginner):
 *   1. Daisy            – white edges around the yellow (U) centre
 *   2. White cross      – drop the petals to form the D cross
 *   3. White corners    – first layer
 *   4. Middle layer     – second layer edges
 *   5. Yellow cross     – orient U edges (OLL edges)
 *   6. Yellow corners   – orient U corners (OLL corners)
 *   7. Position corners – permute U corners (PLL corners)
 *   8. Position edges   – permute U edges (PLL edges)
 * ------------------------------------------------------------------ */
import {
  solvedState, applyMove, applyMove2, applyMoveInv, applyMoves,
  parseMove, isSolved, findCorner, findEdge, toFacelets,
  URF,UFL,ULB,UBR,DFR,DLF,DBL,DRB, UR,UF,UL,UB,DR,DF,DL,DB,FR,FL,BL,BR,
} from './model.js';

const FACES = ['U','R','F','D','L','B'];
const ALL_MOVES = [];
for (const f of FACES){ ALL_MOVES.push(f, f+"'", f+'2'); }

// apply one move token to a state
function applyTok(state, tok){
  const [f,a] = parseMove(tok);
  if (a===1) return applyMove(state,f);
  if (a===2) return applyMove2(state,f);
  return applyMoveInv(state,f);
}
function keyOf(s){ return s.cp.join('')+'|'+s.co.join('')+'|'+s.ep.join('')+'|'+s.eo.join(''); }

// y-rotation mapping of face letters: F->R->B->L->F
const Y_ORDER = ['F','R','B','L'];
function mapYFace(letter, k){
  if (letter==='U'||letter==='D') return letter;
  let idx = Y_ORDER.indexOf(letter);
  idx = (idx + k + 4) % 4;
  return Y_ORDER[idx];
}
function mapAlg(tokens, k){
  return tokens.map(t => mapYFace(t[0], k) + t.slice(1));
}

// side face (index) of a U-edge position
function sideFaceIdx(p){ return [1,2,4,5][p]; } // UR->R UF->F UL->L UB->B
// right neighbour around U (clockwise F->R->B->L->F)
function rightOf(face){ return ({2:1,1:5,5:4,4:2})[face]; }
function leftOf(face){ return ({2:4,4:5,5:1,1:2})[face]; }

/* ---------------- generic BFS ---------------- */
function bfsActions(start, actions, isGoal, maxDepth){
  const queue = [[start, []]];
  const seen = new Set([keyOf(start)]);
  while (queue.length){
    const [s, path] = queue.shift();
    if (isGoal(s)) return path;
    if (path.length >= maxDepth) continue;
    for (const a of actions){
      const ns = a.apply(s);
      const k = keyOf(ns);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([ns, [...path, a.name]]);
    }
  }
  return null;
}
function bfsMoves(start, isGoal, prune, maxDepth, allowed){
  const queue = [[start, []]];
  const seen = new Set([keyOf(start)]);
  while (queue.length){
    const [s, path] = queue.shift();
    if (isGoal(s)) return path;
    if (path.length >= maxDepth) continue;
    for (const m of allowed){
      const ns = applyTok(s, m);
      if (prune && !prune(ns)) continue;
      const k = keyOf(ns);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([ns, [...path, m]]);
    }
  }
  return null;
}

/* ============================================================ *
 *  STAGE 1 — DAISY
 * ============================================================ */
const D_EDGES = [DR,DF,DL,DB];

function isPetal(state, cubie){
  const p = findEdge(state, cubie);
  if (p < 0 || p > 3) return false;       // must be on a U-edge position
  return state.eo[p] === 0;                // white (D) sticker facing up
}
function petalsSet(state){
  return D_EDGES.filter(c => isPetal(state, c));
}

function solveDaisy(state){
  const moves = [];
  let s = state;
  const placed = new Set();
  for (const target of D_EDGES){
    if (placed.has(target)) continue;
    if (isPetal(s, target)){ placed.add(target); continue; }
    const placedArr = [...placed];
    const prune = (st) => placedArr.every(c => isPetal(st, c));
    const isGoal = (st) => isPetal(st, target);
    const seq = bfsMoves(s, isGoal, prune, 8, ALL_MOVES);
    if (!seq) throw new Error('daisy BFS failed for edge '+target);
    s = applyMoves(s, seq);
    moves.push(...seq);
    placed.add(target);
  }
  return { moves, state: s };
}

/* ============================================================ *
 *  STAGE 2 — WHITE CROSS (daisy -> D cross)
 * ============================================================ */
// non-D face of a D-edge cubie
const EDGE_NOND_FACE = { [DR]:1, [DF]:2, [DL]:4, [DB]:5 }; // R,F,L,B
// U-edge position whose side face == that face
const SIDE_TO_UPOS = { 1:0, 2:1, 4:2, 5:3 }; // R->UR F->UF L->UL B->UB

function solveCross(state){
  const moves = [];
  let s = state;
  for (const k of D_EDGES){
    // k is a petal; rotate U until at the U-position of its side face
    const sideFace = EDGE_NOND_FACE[k];
    const targetU = SIDE_TO_UPOS[sideFace];
    let guard = 0;
    while (findEdge(s, k) !== targetU){ s = applyTok(s,'U'); moves.push('U'); if(++guard>4) break; }
    // drop with 180° of the side face
    const f2tok = ({1:'R',2:'F',4:'L',5:'B'})[sideFace];
    s = applyTok(s, f2tok+'2'); moves.push(f2tok+'2');
  }
  return { moves, state: s };
}

/* ============================================================ *
 *  STAGE 3 — WHITE CORNERS (first layer)
 * ============================================================ */
// insertion alg per D-corner slot (preserves cross + other first-layer pieces)
const SLOT_ALG = {
  [DFR]: ["R","U","R'","U'"],
  [DLF]: ["L'","U'","L","U"],
  [DBL]: ["L","U","L'","U'"],
  [DRB]: ["R'","U'","R","U"],
};
const ABOVE_POS = { [DFR]:URF, [DLF]:UFL, [DBL]:ULB, [DRB]:UBR }; // k-4
const D_CORNERS = [DFR,DLF,DBL,DRB];

function cornerSolved(state, k){ return findCorner(state,k)===k && state.co[k]===0; }

function solveCorners(state){
  const moves = [];
  let s = state;
  for (const k of D_CORNERS){
    if (cornerSolved(s,k)) continue;
    // if stuck in D layer wrong, eject from its current slot
    let p = findCorner(s,k);
    if (p >= 4){
      s = applyMoves(s, SLOT_ALG[p]); moves.push(...SLOT_ALG[p]);
      p = findCorner(s,k);
    }
    // rotate U until above the target slot
    const above = ABOVE_POS[k];
    let guard=0;
    while (findCorner(s,k) !== above){ s=applyTok(s,'U'); moves.push('U'); if(++guard>4) break; }
    // repeat insertion until solved
    guard=0;
    while (!cornerSolved(s,k)){ s=applyMoves(s,SLOT_ALG[k]); moves.push(...SLOT_ALG[k]); if(++guard>6) break; }
  }
  return { moves, state: s };
}

/* ============================================================ *
 *  STAGE 4 — MIDDLE LAYER
 * ============================================================ */
const BASE_RIGHT = "U R U' R' U' F' U F".split(' ');
const BASE_LEFT  = "U' L' U L U F U' F'".split(' ');
const MID_EDGES = [FR,FL,BL,BR];

function edgeSolved(state, k){ return findEdge(state,k)===k && state.eo[k]===0; }

// insertion alg for a given front face (color index) + direction (right/left)
function insertAlg(front, tCol){
  const rot = rotForFront(front);
  const right = tCol === rightOf(front);
  return mapAlg(right ? BASE_RIGHT : BASE_LEFT, rot);
}
function rotForFront(front){
  // mapYFace('F', rot) should equal frontLetter
  const frontLetter = ({2:'F',1:'R',5:'B',4:'L'})[front];
  for (let r=0;r<4;r++){ if (mapYFace('F',r)===frontLetter) return r; }
  return 0;
}

// ejection alg for a middle slot position
function ejectAlg(slotPos){
  // slot faces: FR->F right, FL->F left, BL->B right, BR->B left
  const tbl = {
    [FR]: mapAlg(BASE_RIGHT,0),
    [FL]: mapAlg(BASE_LEFT,0),
    [BL]: mapAlg(BASE_RIGHT,2),
    [BR]: mapAlg(BASE_LEFT,2),
  };
  return tbl[slotPos];
}

function solveMiddle(state){
  const moves = [];
  let s = state;
  for (const k of MID_EDGES){
    let guard=0;
    while (!edgeSolved(s,k)){
      if (++guard>4) break;
      let p = findEdge(s,k);
      if (p >= 8){ // in a middle slot -> eject to U
        const ej = ejectAlg(p);
        s = applyMoves(s, ej); moves.push(...ej);
        p = findEdge(s,k);
      }
      if (p > 3 || p < 0) continue; // safety
      // read stickers
      const f = toFacelets(s);
      const sideFaceletIdx = (require_sideFacelet(p)); // edgeFacelet[p][1]
      const topFaceletIdx = (require_topFacelet(p));
      const sCol = f[sideFaceletIdx];   // color on the side face
      const tCol = f[topFaceletIdx];    // color on top
      if (sCol===0 || sCol===3){
        // a U/D color on the side — shouldn't happen for a middle edge; rotate U to try
        s = applyTok(s,'U'); moves.push('U'); continue;
      }
      // rotate U until side face matches sCol
      let g=0;
      while (sideFaceIdx(findEdge(s,k)) !== sCol){ s=applyTok(s,'U'); moves.push('U'); if(++g>4) break; }
      // insert toward tCol
      const alg = insertAlg(sCol, tCol);
      s = applyMoves(s, alg); moves.push(...alg);
    }
  }
  return { moves, state: s };
}
// helpers using model's edgeFacelet (exposed via toFacelets only). Re-derive facelet indices here:
const _edgeFacelet = [
  [5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14],
];
function require_sideFacelet(p){ return _edgeFacelet[p][1]; }
function require_topFacelet(p){ return _edgeFacelet[p][0]; }

/* ============================================================ *
 *  STAGES 5–8 — LAST LAYER (BFS over F2L-preserving algorithms)
 * ============================================================ */
const ALG_OLL_E   = "F R U R' U' F'".split(' ');
const ALG_SUNE    = "R U R' U R U2 R'".split(' ');
const ALG_SUNE_I = "R U2 R' U' R U' R'".split(' ');
const ALG_A_A    = "R' F R' B2 R F' R' B2 R2".split(' ');  // corner 3-cycle (0 2 3)
const ALG_A_B    = "R2 B2 R F R' B2 R F' R".split(' ');   // inverse corner 3-cycle
const ALG_UA     = "R U' R U R U R U' R' U' R2".split(' ');// edge 3-cycle (Ua)
const ALG_UB     = "R2 U R U R' U' R' U' R' U R'".split(' ');// edge 3-cycle (Ub)

// build a U^k · alg · U^-k macro action (keeps already-solved layers intact)
function conjMacro(alg, k, tag){
  const pre  = k===1?['U']:k===2?['U2']:k===3?["U'"]:[];
  const post = k===1?["U'"]:k===2?['U2']:k===3?['U']:[];
  const seq = [...pre, ...alg, ...post];
  return { name: tag+'@'+k, seq };
}
function buildMacros(algs, tags){
  const out=[];
  for (let i=0;i<algs.length;i++) for (let k=0;k<4;k++) out.push(conjMacro(algs[i], k, tags[i]));
  return out;
}
function macroToMoves(macroList, names){
  const moves=[];
  for (const n of names){ const m = macroList.find(m=>m.name===n); moves.push(...m.seq); }
  return moves;
}
function bfsMacros(start, macros, isGoal, maxDepth){
  const actions = macros.map(m => ({ name:m.name, apply: st=>applyMoves(st, m.seq) }));
  const res = bfsActions(start, actions, isGoal, maxDepth);
  if (!res) return null;
  return macroToMoves(macros, res);
}

function f2lIntact(s){
  for (const k of D_CORNERS) if (!(findCorner(s,k)===k && s.co[k]===0)) return false;
  for (const k of D_EDGES) if (!(findEdge(s,k)===k && s.eo[k]===0)) return false;
  for (const k of MID_EDGES) if (!(findEdge(s,k)===k && s.eo[k]===0)) return false;
  return true;
}
function uEdgesOriented(s){ return s.eo[0]===0 && s.eo[1]===0 && s.eo[2]===0 && s.eo[3]===0; }
function uCornersOriented(s){ return s.co[0]===0 && s.co[1]===0 && s.co[2]===0 && s.co[3]===0; }
function uCornersPermuted(s){ return s.cp[0]===0 && s.cp[1]===1 && s.cp[2]===2 && s.cp[3]===3; }
function uEdgesPermuted(s){ return s.ep[0]===0 && s.ep[1]===1 && s.ep[2]===2 && s.ep[3]===3; }

function solveOllEdges(state){
  const macros = buildMacros([ALG_OLL_E], ['E']);
  const moves = bfsMacros(state, macros, s => uEdgesOriented(s), 5);
  if (!moves) throw new Error('OLL edges failed');
  return { moves, state: applyMoves(state, moves) };
}
function solveOllCorners(state){
  const macros = buildMacros([ALG_SUNE, ALG_SUNE_I], ['S','Si']);
  const moves = bfsMacros(state, macros, s => uCornersOriented(s) && uEdgesOriented(s), 6);
  if (!moves) throw new Error('OLL corners failed');
  return { moves, state: applyMoves(state, moves) };
}
function solvePllCorners(state){
  // A-perm (pure corner 3-cycle, preserves edges & orientation) + U moves for parity/setup
  const macros = buildMacros([ALG_A_A, ALG_A_B], ['Aa','Ab']);
  const actions = [
    ...macros.map(m=>({name:m.name, apply:st=>applyMoves(st,m.seq)})),
    {name:'U', apply:st=>applyMove(st,0)},
    {name:'U2', apply:st=>applyMove2(st,0)},
    {name:"U'", apply:st=>applyMoveInv(st,0)},
  ];
  const res = bfsActions(state, actions, s => uCornersPermuted(s) && uCornersOriented(s) && uEdgesOriented(s), 7);
  if (!res) throw new Error('PLL corners failed');
  let moves=[];
  for (const n of res){ const m=macros.find(m=>m.name===n); if(m) moves.push(...m.seq); else moves.push(n); }
  return { moves, state: applyMoves(state, moves) };
}
function solvePllEdges(state){
  const macros = buildMacros([ALG_UA, ALG_UB], ['Ua','Ub']);
  const moves = bfsMacros(state, macros, s => uEdgesPermuted(s) && uEdgesOriented(s), 4);
  if (!moves) throw new Error('PLL edges failed');
  return { moves, state: applyMoves(state, moves) };
}

/* ============================================================ *
 *  Public: solve()
 * ============================================================ */
export function solve(s0){
  const stages = [];
  let s = s0;
  function run(key, title, desc, fn){
    const r = fn(s);
    s = r.state;
    stages.push({ key, title, desc, moves: r.moves });
  }
  run('daisy','1 · Daisy','Form white petals around the yellow centre on top.', solveDaisy);
  run('cross','2 · White Cross','Drop each petal to make the white cross on the bottom.', solveCross);
  run('corners','3 · White Corners','Insert the four white corners to finish the first layer.', solveCorners);
  run('middle','4 · Middle Layer','Insert the four middle-layer edges.', solveMiddle);
  run('oll-edges','5 · Yellow Cross','Orient the yellow edges to make a cross on top.', solveOllEdges);
  run('oll-corners','6 · Yellow Corners','Orient the yellow corners (yellow facing up).', solveOllCorners);
  run('pll-corners','7 · Position Corners','Move the yellow corners to their correct spots.', solvePllCorners);
  run('pll-edges','8 · Position Edges','Move the yellow edges to finish the cube.', solvePllEdges);
  return { stages, solved: isSolved(s), finalState: s };
}

export { applyTok, applyMoves, solvedState, isSolved, solveDaisy, solveCross, solveCorners, solveMiddle, solveOllEdges, solveOllCorners, solvePllCorners, solvePllEdges };
