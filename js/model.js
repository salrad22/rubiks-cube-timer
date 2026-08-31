/* ------------------------------------------------------------------ *
 *  Rubik's cube cubie model (Kociemba convention) — pure JS, no deps.
 *  Used by the beginner-method solver. Tested in Node.
 * ------------------------------------------------------------------ */

// Corner positions/cubies
export const URF=0, UFL=1, ULB=2, UBR=3, DFR=4, DLF=5, DBL=6, DRB=7;
// Edge positions/cubies
export const UR=0, UF=1, UL=2, UB=3, DR=4, DF=5, DL=6, DB=7, FR=8, FL=9, BL=10, BR=11;

// Which faces a corner/edge cubie involves (for slot determination)
const cornerFaces = [
  ['U','R','F'], ['U','F','L'], ['U','L','B'], ['U','B','R'],
  ['D','F','R'], ['D','L','F'], ['D','B','L'], ['D','R','B'],
];
const edgeFaces = [
  ['U','R'], ['U','F'], ['U','L'], ['U','B'],
  ['D','R'], ['D','F'], ['D','L'], ['D','B'],
  ['F','R'], ['F','L'], ['B','L'], ['B','R'],
];

// Base move tables (Kociemba). moveCube[m] = how applying face m changes state.
// cp[i] = cubie that moves INTO position i ; co[i] = orientation added to that cubie
const moveCube = [
  // U
  { cp:[UBR,URF,UFL,ULB,DFR,DLF,DBL,DRB], co:[0,0,0,0,0,0,0,0],
    ep:[UB,UR,UF,UL,DR,DF,DL,DB,FR,FL,BL,BR], eo:[0,0,0,0,0,0,0,0,0,0,0,0] },
  // R
  { cp:[DFR,UFL,ULB,URF,DRB,DLF,DBL,UBR], co:[2,0,0,1,1,0,0,2],
    ep:[FR,UF,UL,UB,BR,DF,DL,DB,DR,FL,BL,UR], eo:[0,0,0,0,0,0,0,0,0,0,0,0] },
  // F
  { cp:[UFL,DLF,ULB,UBR,URF,DFR,DBL,DRB], co:[1,2,0,0,2,1,0,0],
    ep:[UR,FL,UL,UB,DR,FR,DL,DB,UF,DF,BL,BR], eo:[0,1,0,0,0,1,0,0,1,1,0,0] },
  // D
  { cp:[URF,UFL,ULB,UBR,DLF,DBL,DRB,DFR], co:[0,0,0,0,0,0,0,0],
    ep:[UR,UF,UL,UB,DF,DL,DB,DR,FR,FL,BL,BR], eo:[0,0,0,0,0,0,0,0,0,0,0,0] },
  // L
  { cp:[URF,ULB,DBL,UBR,DFR,UFL,DLF,DRB], co:[0,1,2,0,0,2,1,0],
    ep:[UR,UF,BL,UB,DR,DF,FL,DB,FR,UL,DL,BR], eo:[0,0,0,0,0,0,0,0,0,0,0,0] },
  // B
  { cp:[URF,UFL,UBR,DRB,DFR,DLF,ULB,DBL], co:[0,0,1,2,0,0,2,1],
    ep:[UR,UF,UL,BR,DR,DF,DL,BL,FR,FL,UB,DB], eo:[0,0,0,1,0,0,0,1,0,0,1,1] },
];

const FACE_INDEX = { U:0, R:1, F:2, D:3, L:4, B:5 };

export function solvedState(){
  return {
    cp:[URF,UFL,ULB,UBR,DFR,DLF,DBL,DRB],
    co:[0,0,0,0,0,0,0,0],
    ep:[UR,UF,UL,UB,DR,DF,DL,DB,FR,FL,BL,BR],
    eo:[0,0,0,0,0,0,0,0,0,0,0,0],
  };
}

function mulCorners(a, b){
  const cp=new Array(8), co=new Array(8);
  for (let i=0;i<8;i++){
    cp[i]=a.cp[b.cp[i]];
    co[i]=(a.co[b.cp[i]]+b.co[i])%3;
  }
  return {cp,co};
}
function mulEdges(a, b){
  const ep=new Array(12), eo=new Array(12);
  for (let i=0;i<12;i++){
    ep[i]=a.ep[b.ep[i]];
    eo[i]=(a.eo[b.ep[i]]+b.eo[i])%2;
  }
  return {ep,eo};
}
// apply move m to state (state * moveCube[m])
export function applyMove(state, m){
  const c = mulCorners(state, moveCube[m]);
  const e = mulEdges(state, moveCube[m]);
  return { cp:c.cp, co:c.co, ep:e.ep, eo:e.eo };
}
// apply inverse (m' ) = apply three times
export function applyMoveInv(state, m){
  let s = applyMove(state, m);
  s = applyMove(s, m);
  s = applyMove(s, m);
  return s;
}
// apply move m twice (m2)
export function applyMove2(state, m){
  let s = applyMove(state, m);
  return applyMove(s, m);
}

// Parse a move token "R" / "R'" / "R2" into (faceIndex, amount 1|2|3)
export function parseMove(tok){
  const f = FACE_INDEX[tok[0]];
  if (tok.length === 1) return [f,1];
  if (tok[1] === "'") return [f,3];
  if (tok[1] === '2') return [f,2];
  return [f,1];
}

export function applyMoves(state, moves){
  let s = state;
  for (const mv of moves){
    const [f,amt] = parseMove(mv);
    if (amt===1) s = applyMove(s, f);
    else if (amt===2) s = applyMove2(s, f);
    else s = applyMoveInv(s, f);
  }
  return s;
}

export function isSolved(state){
  for (let i=0;i<8;i++) if (state.cp[i]!==i || state.co[i]!==0) return false;
  for (let i=0;i<12;i++) if (state.ep[i]!==i || state.eo[i]!==0) return false;
  return true;
}

// find position (index) where cubie `cubie` currently sits (corners)
export function findCorner(state, cubie){
  for (let i=0;i<8;i++) if (state.cp[i]===cubie) return i;
  return -1;
}
export function findEdge(state, cubie){
  for (let i=0;i<12;i++) if (state.ep[i]===cubie) return i;
  return -1;
}

// Facelet layout (Kociemba). 54 stickers. Face order U,R,F,D,L,B = 9 each.
// U:0-8 R:9-17 F:18-26 D:27-35 L:36-44 B:45-53
export const FACE_OF = (() => {
  const a = new Array(54);
  for (let i=0;i<9;i++) a[i]=0;       // U
  for (let i=9;i<18;i++) a[i]=1;      // R
  for (let i=18;i<27;i++) a[i]=2;     // F
  for (let i=27;i<36;i++) a[i]=3;     // D
  for (let i=36;i<45;i++) a[i]=4;     // L
  for (let i=45;i<54;i++) a[i]=5;     // B
  return a;
})();

// cornerFacelet[i] = 3 facelet indices at corner position i (order: U/D face first)
const cornerFacelet = [
  [8,9,20],[6,18,38],[0,36,47],[2,45,11],
  [29,26,15],[27,44,24],[33,53,42],[35,17,51],
];
// cornerColor[k] = 3 colors of corner cubie k (matching facelet order above)
const cornerColor = [
  [0,1,2],[0,2,4],[0,4,5],[0,5,1],
  [3,2,1],[3,4,2],[3,5,4],[3,1,5],
];
const edgeFacelet = [
  [5,10],[7,19],[3,37],[1,46],
  [32,16],[28,25],[30,43],[34,52],
  [23,12],[21,41],[50,39],[48,14],
];
const edgeColor = [
  [0,1],[0,2],[0,4],[0,5],
  [3,1],[3,2],[3,4],[3,5],
  [2,1],[2,4],[5,4],[5,1],
];

// Convert cubie state -> 54-color facelet array (color = face index 0..5)
export function toFacelets(state){
  const f = new Array(54);
  // centers
  f[4]=0; f[13]=1; f[22]=2; f[31]=3; f[40]=4; f[49]=5;
  for (let i=0;i<8;i++){
    const cubie = state.cp[i], ori = state.co[i];
    for (let k=0;k<3;k++){
      f[cornerFacelet[i][k]] = cornerColor[cubie][(((k - ori)%3)+3)%3];
    }
  }
  for (let i=0;i<12;i++){
    const cubie = state.ep[i], ori = state.eo[i];
    for (let k=0;k<2;k++){
      f[edgeFacelet[i][k]] = edgeColor[cubie][(k+ori)%2];
    }
  }
  return f;
}

// Helper: read the color on a given face at row r, col c (0..2). face 0..5 (U,R,F,D,L,B)
export function faceColorAt(facelets, face, r, c){
  return facelets[face*9 + r*3 + c];
}
// Is a face fully one color?
export function faceIsColor(facelets, face, color){
  for (let i=0;i<9;i++) if (facelets[face*9+i] !== color) return false;
  return true;
}

export { cornerFaces, edgeFaces, FACE_INDEX, moveCube };
