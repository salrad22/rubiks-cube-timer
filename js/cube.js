import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { solvedState, applyMove, applyMove2, applyMoveInv, applyMoves, isSolved as modelIsSolved } from './model.js';

/* ------------------------------------------------------------------ *
 *  Realistic 3x3 Rubik's Cube
 *  - rounded plastic cubelets with raised sticker tiles
 *  - physically-animated face turns (pivot group -> bake)
 *  - drag to orbit, wheel to zoom, idle drift
 * ------------------------------------------------------------------ */

const STICKER = {
  w: 0xf7f7f7, // white  (+Y)
  y: 0xffd500, // yellow (-Y)
  g: 0x009e45, // green  (+Z)
  b: 0x0046ad, // blue   (-Z)
  r: 0xc3262e, // red    (+X)
  o: 0xff7315, // orange (-X)
};

// face -> { axis, layer, colorKey, cw }
// cw = sign so that the no-prime (dir=+1) turn = standard clockwise move:
//   U,R,F (outward +axis) -> -1 ;  D,L,B (outward -axis) -> +1
const FACES = {
  U: { axis:'y', layer: 1, color:'w', cw: -1 },
  D: { axis:'y', layer:-1, color:'y', cw:  1 },
  R: { axis:'x', layer: 1, color:'r', cw: -1 },
  L: { axis:'x', layer:-1, color:'o', cw:  1 },
  F: { axis:'z', layer: 1, color:'g', cw: -1 },
  B: { axis:'z', layer:-1, color:'b', cw:  1 },
};
const FACE_IDX = { U:0, R:1, F:2, D:3, L:4, B:5 };

const SPACING = 1.06;            // gap between cubelets (looks like a real cube)
const CUBIE = 1.0;                // cubie size before spacing
const STICKER_SIZE = 0.86;        // sticker tile size
const TURN_MS = 220;              // animation speed per quarter turn

let scene, camera, renderer, root;
let cubelets = [];
let isAnimating = false;
let onSolveCb = null;
let pendingSolve = false;
let cubeModelState = solvedState();   // parallel solver state, kept in sync with the 3D cube

function init(container){
  const canvas = document.getElementById('cube-canvas');
  const w = container.clientWidth, h = container.clientHeight;

  scene = new THREE.Scene();
  scene.background = null;

  camera = new THREE.PerspectiveCamera(42, w/h, 0.1, 100);
  camera.position.set(5.2, 4.6, 6.4);
  camera.lookAt(0,0,0);

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
  } catch (e){
    renderer = null;
  }
  if (renderer){
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
  }

  // lights — soft studio look
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(6, 9, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048,2048);
  key.shadow.camera.near = 1; key.shadow.camera.far = 40;
  key.shadow.camera.left=-9; key.shadow.camera.right=9;
  key.shadow.camera.top=9; key.shadow.camera.bottom=-9;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x88aaff, 0.5);
  rim.position.set(-7, 3, -6);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffcc99, 0.35);
  fill.position.set(4, -5, 5);
  scene.add(fill);

  // soft ground shadow
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(7, 64),
    new THREE.ShadowMaterial({ opacity: 0.32 })
  );
  ground.rotation.x = -Math.PI/2;
  ground.position.y = -2.3;
  ground.receiveShadow = true;
  scene.add(ground);

  root = new THREE.Group();
  scene.add(root);
  buildCube();

  setupInteraction(container, canvas);
  window.addEventListener('resize', onResize);
  animate();
}

function buildCube(){
  // remove old
  cubelets.forEach(c => root.remove(c));
  cubelets = [];

  const bodyGeo = new RoundedBoxGeometry(CUBIE, CUBIE, CUBIE, 4, 0.08);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0c0c0e, roughness: 0.55, metalness: 0.05,
  });

  const axes = [
    { vec:new THREE.Vector3( 1,0,0), color:STICKER.r, key:'r' }, // +X right  (R)
    { vec:new THREE.Vector3(-1,0,0), color:STICKER.o, key:'o' }, // -X left   (L)
    { vec:new THREE.Vector3(0, 1,0), color:STICKER.y, key:'y' }, // +Y up    (U = yellow)
    { vec:new THREE.Vector3(0,-1,0), color:STICKER.w, key:'w' }, // -Y down  (D = white)
    { vec:new THREE.Vector3(0,0, 1), color:STICKER.g, key:'g' }, // +Z front (F)
    { vec:new THREE.Vector3(0,0,-1), color:STICKER.b, key:'b' }, // -Z back  (B)
  ];

  for (let x=-1; x<=1; x++){
    for (let y=-1; y<=1; y++){
      for (let z=-1; z<=1; z++){
        if (x===0 && y===0 && z===0) continue; // core not visible
        const cubie = new THREE.Mesh(bodyGeo, bodyMat);
        cubie.castShadow = true;
        cubie.receiveShadow = true;
        cubie.position.set(x*SPACING, y*SPACING, z*SPACING);
        cubie.userData.pos = new THREE.Vector3(x,y,z);
        cubie.userData.quat = new THREE.Quaternion();

        // add sticker tiles on outward faces
        for (const ax of axes){
          const onFace =
            (ax.vec.x!==0 && x===ax.vec.x) ||
            (ax.vec.y!==0 && y===ax.vec.y) ||
            (ax.vec.z!==0 && z===ax.vec.z);
          if (!onFace) continue;
          const tile = makeSticker(ax.color);
          // orient tile to face outward
          tile.position.copy(ax.vec).multiplyScalar(CUBIE/2 + 0.012);
          tile.lookAt(ax.vec.clone().multiplyScalar(2));
          cubie.add(tile);
        }
        root.add(cubie);
        cubelets.push(cubie);
      }
    }
  }
}

function makeSticker(color){
  // rounded tile, slightly raised, glossy plastic
  const g = new RoundedBoxGeometry(STICKER_SIZE, STICKER_SIZE, 0.03, 3, 0.07);
  const m = new THREE.MeshStandardMaterial({
    color, roughness: 0.28, metalness: 0.0,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  return mesh;
}

/* ---------------- Face rotation ---------------- */
// dir: 1 = no-prime (standard clockwise), -1 = prime, 2 = double
function rotateFace(face, dir, duration){
  return new Promise(resolve => {
    if (isAnimating){ resolve(); return; }
    isAnimating = true;
    const fdef = FACES[face];
    const { axis, layer, cw } = fdef;
    const axisVec = new THREE.Vector3(
      axis==='x'?1:0, axis==='y'?1:0, axis==='z'?1:0
    );
    const angle = dir * cw * Math.PI/2;
    const q = new THREE.Quaternion().setFromAxisAngle(axisVec, angle);

    // select affected cubelets by logical position
    const affected = cubelets.filter(c => Math.round(c.userData.pos[axis]) === layer);

    const pivot = new THREE.Group();
    root.add(pivot);
    affected.forEach(c => pivot.attach(c));

    // no rendering context (e.g. headless) -> apply instantly, no rAF
    if (!renderer){
      finishTurn(pivot, affected, q, axisVec, axis, face, dir, resolve);
      return;
    }

    const t0 = performance.now();
    const dur = duration ?? TURN_MS;
    function step(){
      const t = Math.min((performance.now()-t0)/dur, 1);
      const e = easeInOutCubic(t);
      pivot.quaternion.setFromAxisAngle(axisVec, angle * e);
      if (t < 1){ requestAnimationFrame(step); }
      else { finishTurn(pivot, affected, q, axisVec, axis, face, dir, resolve); }
    }
    step();
  });
}

function finishTurn(pivot, affected, q, axisVec, axis, face, dir, resolve){
  // bake rotation into each cubelet
  affected.forEach(c => {
    root.attach(c);                       // preserve world transform
    const p = c.userData.pos.clone().applyQuaternion(q);
    c.userData.pos.set(Math.round(p.x), Math.round(p.y), Math.round(p.z));
    c.position.copy(c.userData.pos).multiplyScalar(SPACING);
    c.userData.quat.premultiply(q);
    c.quaternion.copy(c.userData.quat);
  });
  root.remove(pivot);
  isAnimating = false;
  // keep the parallel solver state in sync
  cubeModelState = applyModelMove(cubeModelState, face, dir);
  resolve();
}

// apply a token move to the solver state model
function applyModelMove(state, face, dir){
  const f = FACE_IDX[face];
  if (dir === 1) return applyMove(state, f);
  if (dir === 2) return applyMove2(state, f);
  return applyMoveInv(state, f);
}
// parse "U" / "U'" / "U2" -> [face, dir]
function parseToken(tok){
  if (tok.length === 1) return [tok[0], 1];
  if (tok[1] === "'") return [tok[0], -1];
  if (tok[1] === '2') return [tok[0], 2];
  return [tok[0], 1];
}

/* ---------------- Scramble / reset / state ---------------- */
async function runScramble(moves){
  for (const m of moves){
    const [face, dir] = parseToken(m);
    await rotateFace(face, dir, 95);
  }
  if (pendingSolve){ pendingSolve = false; if (onSolveCb) onSolveCb(); }
}

function reset(){
  buildCube();
  cubeModelState = solvedState();
}

// animate one move token and update the solver state
async function turn(token, duration){
  const [face, dir] = parseToken(token);
  return rotateFace(face, dir, duration);
}

// animate a sequence of tokens one-by-one; onMove(i,token) called before each
async function playSequence(tokens, { onMove, onDone, speed } = {}){
  for (let i=0; i<tokens.length; i++){
    if (onMove) onMove(i, tokens[i]);
    await turn(tokens[i], speed);
  }
  if (onDone) onDone();
}

function getState(){ return cubeModelState; }
function isSolved(){ return modelIsSolved(cubeModelState); }

/* ---------------- Interaction (orbit + zoom) ---------------- */
function setupInteraction(container, canvas){
  let dragging = false, lastX=0, lastY=0;
  let velY = 0, velX = 0;
  let targetRotY = -0.6, targetRotX = -0.42;
  let rotY = targetRotY, rotX = targetRotX;
  let autoSpin = true;
  let lastInteract = 0;

  root.rotation.order = 'YXZ';

  function applyRot(){
    root.rotation.y = rotY;
    root.rotation.x = rotX;
  }

  canvas.addEventListener('pointerdown', e => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    autoSpin = false; lastInteract = performance.now();
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    velY = dx * 0.01; velX = dy * 0.01;
    targetRotY += velY;
    targetRotX += velX;
    targetRotX = Math.max(-1.3, Math.min(1.3, targetRotX));
  });
  function endDrag(e){
    if (!dragging) return;
    dragging = false; lastInteract = performance.now();
    if (e && e.pointerId !== undefined) try { canvas.releasePointerCapture(e.pointerId); } catch(_){}
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', endDrag);

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const d = e.deltaY > 0 ? 1.08 : 0.92;
    camera.position.multiplyScalar(d);
    const dist = camera.position.length();
    const min = 6, max = 16;
    if (dist < min) camera.position.setLength(min);
    if (dist > max) camera.position.setLength(max);
    autoSpin = false; lastInteract = performance.now();
  }, { passive:false });

  // store for animation loop
  setupInteraction._update = () => {
    rotY += (targetRotY - rotY) * 0.12;
    rotX += (targetRotX - rotX) * 0.12;
    applyRot();
    // gentle idle drift after 4s of inactivity
    if (!autoSpin && performance.now() - lastInteract > 4000) autoSpin = true;
    if (autoSpin && !dragging){ targetRotY += 0.0025; }
  };
}

function onResize(){
  if (!renderer) return;
  const c = renderer.domElement.parentElement;
  const w = c.clientWidth, h = c.clientHeight;
  camera.aspect = w/h; camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

function easeInOutCubic(t){
  return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2;
}

let rafId;
function animate(){
  rafId = requestAnimationFrame(animate);
  if (setupInteraction._update) setupInteraction._update();
  if (renderer) renderer.render(scene, camera);
}

/* ---------------- Public API ---------------- */
export const cube = {
  init,
  rotateFace,
  turn,
  playSequence,
  runScramble,
  reset,
  isAnimating: () => isAnimating,
  isSolved,
  getState,
  onSolved: (fn) => { onSolveCb = fn; },
  flagSolvedPending: () => { pendingSolve = true; },
};
