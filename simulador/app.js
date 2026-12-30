import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {SHAPES, PATTERNS, TEMPLATES, FONTS, paintArt, paintItem, panelAt, layerSize} from './arte.js';
import {BOXES, net, buildBox, facing, inside, trace} from './caixas.js';
import {MUGS, buildMug, handleTurn} from './canecas.js';
import {SCENES, paintBackdrop, tableTexture} from './cenarios.js';
import * as nuvem from './nuvem.js';
import {doPc, nomeLetra, chaveDe, registra, doComputador, faltam} from './fontes.js';
import {sheet, pdf, dxf, zip, pngWithDpi} from './arquivos.js';

const $ = id => document.getElementById(id);
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const say = t => { $('msg').textContent = t; };
const {MODELO, SITE} = nuvem; // MODELO: página que o cliente abre, só para ver

/* ---------- estado ---------- */
// Medidas da arte em centímetros; x e y partem do centro da área impressa.
const BASE = {kind: 'caneca', mug: 'porcelana', pw: 20, ph: 9, cBody: '#ffffff', cHandle: '#ffffff', cIn: '#ffffff', cRim: '#ffffff', gloss: .8,
  bg: {p: 'nenhum', c1: '#fde4ea', c2: '#e58aa5'}, layers: [], scene: 'madeira', sCol: '#f6d9de', sImg: null};
const BOX = {...structuredClone(BASE), kind: 'caixa', box: 'maleta', dims: [...BOXES.maleta.dims], faces: {}, cPaper: '#ffffff', cCord: '#c93a5e', scene: 'festa'};
const fresh = kind => { const s = structuredClone(kind === 'caixa' ? BOX : BASE); if (kind === 'caixa') sizeNet(s); return s; };
const sizeNet = s => { const n = net(s.box, s.dims); s.pw = n.w; s.ph = n.h; };
let S = structuredClone(BASE);
// Embalagem: S vira a caixa e guarda a caneca em S.dentro. Salvo é sempre a caneca, com a caixa em S.emb.
const isEmb = () => !!S.dentro, tipo = () => isEmb() ? 'caneca' : S.kind;
const plano = (s = S) => { if (!s.dentro) return s; const {dentro, ...e} = s, {emb, ...m} = dentro, c = {scene: e.scene, sCol: e.sCol, sImg: e.sImg}; return {...m, ...c, ...(e.usada ? {emb: e} : {})}; };
const isBox = () => S.kind === 'caixa', N = () => net(S.box, S.dims), center = p => [p.face.c[0] - S.pw / 2, p.face.c[1] - S.ph / 2];
const stash = {}; // a última caneca e a última caixa, para trocar de aba sem perder nada
let faceId = 'frente', bgFace = '', foldTo = 0;
let sel = null, currentId = null, grupoId = null, grupos = []; // grupo = a festa em que o modelo é guardado
const imgs = new Map(); // chave -> {el, blob, asset}

let hist = [], hi = -1, vendo = false; // vendo: só mudou de aba
function commit() {
  if (isEmb() && !vendo) S.usada = true;
  const j = JSON.stringify(S);
  if (hist[hi] === j) return;
  hist = hist.slice(Math.max(0, hi - 60), hi + 1); hist.push(j); hi = hist.length - 1;
  $('undo').disabled = hi < 1; $('redo').disabled = true; saveDraft(); drawLink();
}
function travel(d) {
  if (!hist[hi + d]) return;
  hi += d; stash[tipo()] = JSON.stringify(plano()); S = JSON.parse(hist[hi]);
  if (!S.layers.some(l => l.id === sel)) sel = null;
  $('undo').disabled = hi < 1; $('redo').disabled = hi >= hist.length - 1;
  refreshAll(); saveDraft(); drawLink();
}
$('undo').onclick = () => travel(-1);
$('redo').onclick = () => travel(1);

/* ---------- 3D ---------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.append(renderer.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 400);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .03).texture;
const key = new THREE.DirectionalLight('#fff6ee', 1.25); key.position.set(-14, 24, 18); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -.0006; key.shadow.normalBias = .04;
Object.assign(key.shadow.camera, {left: -16, right: 16, top: 18, bottom: -10, near: 5, far: 70});
scene.add(key, new THREE.HemisphereLight('#ffffff', '#f3dcd2', .75));
const table = new THREE.Mesh(new THREE.PlaneGeometry(130, 74), new THREE.MeshStandardMaterial({roughness: .75, envMapIntensity: .35}));
table.rotation.x = -Math.PI / 2; table.position.z = 14; table.receiveShadow = true;
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(130, 90), new THREE.ShadowMaterial({opacity: .2}));
catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true;
const blob = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, map: (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  r.addColorStop(0, 'rgba(40,18,14,.55)'); r.addColorStop(.45, 'rgba(40,18,14,.22)'); r.addColorStop(1, 'rgba(40,18,14,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c); })()}));
blob.rotation.x = -Math.PI / 2; blob.position.y = .02;
scene.add(table, catcher, blob);

const wrap = document.createElement('canvas'); let wrapTex = null, mug = null, dentro = null; // dentro: a caneca que vai na embalagem
const view = {yaw: 0, el: 13, dist: 42};
let dirty = true, artDirty = true, spinning = false, dragging = false, busy = false, goal = null;

function rebuildMug() {
  if (mug) { scene.remove(mug.group); mug.group.traverse(o => o.geometry?.dispose()); }
  dentro?.outer.map?.dispose(); dentro = null; mug = isBox() ? buildBox(S) : buildMug(S);
  if (isEmb()) { dentro = {...buildMug(S.dentro), tela: document.createElement('canvas'), suja: true}; mug.poe(dentro.group); }
  if (isBox()) mug.setFold(foldTo); scene.add(mug.group); artDirty = true; dirty = true;
}
function paintWrap() {
  if (isBox()) return paintNet();
  // A parede inteira da caneca é uma textura só: cor do corpo em volta e a arte no lado oposto à alça.
  setWrap(volta(wrap, mug, S, dragging ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize))); mug.outer.map = wrapTex; mug.outer.needsUpdate = true;
}
function volta(c, m, s, W) {
  const k = W / m.circ, H = Math.round(m.wall * k), resized = c.width !== W || c.height !== H; if (resized) { c.width = W; c.height = H; }
  const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.globalAlpha = m.alpha; g.fillStyle = s.cBody; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  g.save(); g.translate(W / 2 - s.pw * k / 2, H / 2 - s.ph * k / 2); paintArt(g, s, k, imgs); g.restore(); return resized;
}
function setWrap(resized) {
  if (!wrapTex || resized) { wrapTex?.dispose(); wrapTex = new THREE.CanvasTexture(wrap); wrapTex.colorSpace = THREE.SRGBColorSpace; wrapTex.anisotropy = 8; wrapTex.wrapS = isBox() ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; }
  wrapTex.needsUpdate = true; artDirty = false; dirty = true;
}
/** Pinta o molde da caixa e as peças coladas por cima. */
function paintNet() {
  if (dentro?.suja) { volta(dentro.tela, dentro, S.dentro, 2048); dentro.suja = false; const t = dentro.outer.map || new THREE.CanvasTexture(dentro.tela); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; dentro.outer.map = t; dentro.outer.needsUpdate = true; }
  const k = Math.min(dragging ? 60 : 110, 4096 / Math.max(S.pw, S.ph)), W = Math.round(S.pw * k), H = Math.round(S.ph * k), resized = wrap.width !== W || wrap.height !== H; if (resized) { wrap.width = W; wrap.height = H; }
  const g = wrap.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); paintArt(g, S, k, imgs); setWrap(resized);
  for (const o of Object.values(mug.parts)) for (const m of o.children) if (m.isMesh && m.material.side === THREE.FrontSide) { const fresh = !m.material.map; m.material.map = m.material.emissiveMap = wrapTex; if (fresh) m.material.needsUpdate = true; }
  mug.setUps(S.layers.filter(l => l.up).map(l => ({...upCanvas(l, k), x: S.pw / 2 + l.x, y: S.ph / 2 + l.y, r: l.r, panel: panelAt(N(), l, S)?.id})));
}
/** Tira a sobra transparente em volta, por igual dos dois lados, para o centro não mudar. */
function apara(c, k) {
  const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let x = 0, y = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3]) { x = Math.max(x, Math.abs(i + .5 - W / 2)); y = Math.max(y, Math.abs(j + .5 - H / 2)); }
  const l = Math.max(0, Math.floor(W / 2 - x - 1)), t = Math.max(0, Math.floor(H / 2 - y - 1)), o = document.createElement('canvas'); o.width = Math.max(1, W - 2 * l); o.height = Math.max(1, H - 2 * t); o.getContext('2d').drawImage(c, -l, -t); return {canvas: o, w: o.width / k, h: o.height / k};
}
/** Peça avulsa com contorno branco, como sai do recorte. */
function upCanvas(l, k) {
  let [w, h] = layerSize(l, imgs); const b = .16, c = document.createElement('canvas'); if (l.t === 'txt') { const f = h; w += f; h += f; } // letra enfeitada passa da caixa do texto
  c.width = Math.ceil((w + b * 2) * k); c.height = Math.ceil((h + b * 2) * k); const g = c.getContext('2d'), s = document.createElement('canvas'); s.width = c.width; s.height = c.height; const q = s.getContext('2d');
  q.translate(c.width / 2, c.height / 2); if (l.fx) q.scale(-1, 1); paintItem(q, l, k, imgs);
  for (let i = 0; i < 24; i++) g.drawImage(s, Math.cos(i * Math.PI / 12) * b * k, Math.sin(i * Math.PI / 12) * b * k); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; g.drawImage(s, 0, 0);
  return l.t === 'txt' ? apara(c, k) : {canvas: c, w: w + b * 2, h: h + b * 2};
}
let bgTex = null, bgKey = '';
function setBackdrop(w, h) {
  const sc = SCENES[S.scene], k = [S.scene, S.sCol, S.sImg, imgs.has(S.sImg), Math.round(w / h * 50)].join();
  if (k === bgKey) return; bgKey = k; bgTex?.dispose(); bgTex = null;
  table.visible = !!sc.table; catcher.visible = !sc.table && S.scene !== 'transparente'; blob.visible = S.scene !== 'transparente';
  if (sc.table) { table.material.map?.dispose(); table.material.map = tableTexture(sc.table); table.material.roughness = sc.rough ?? .7; table.material.needsUpdate = true; }
  if (S.scene === 'transparente') { scene.background = null; return; }
  const c = document.createElement('canvas'), m = 1400 / Math.max(w, h); c.width = Math.round(w * m); c.height = Math.round(h * m);
  paintBackdrop(c.getContext('2d'), c.width, c.height, S, imgs.get(S.sImg)?.el);
  bgTex = new THREE.CanvasTexture(c); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
}
function aim(aspect, v = view) {
  let cy = mug.height * .47, d = v.dist * Math.max(1, mug.height / 10.5) * (aspect < .95 ? .95 / aspect : 1); const e = v.el * Math.PI / 180;
  if (isBox()) { const f = mug.fold, tall = Math.max(mug.height / (.7 - f * .12), mug.width / ((.8 - f * .1) * aspect)); d = v.dist / 42 * (tall / (2 * Math.tan(13 * Math.PI / 180)) + f * mug.depth / 2); blob.material.opacity = f; cy = mug.height * (.5 - (1 - f) * .02); blob.scale.setScalar(Math.max(.3, f * mug.width / 9)); } else { blob.scale.setScalar(1); blob.material.opacity = 1; }
  cam.position.set(0, cy + Math.sin(e) * d, Math.cos(e) * d); cam.lookAt(0, cy, 0);
  cam.aspect = aspect; cam.updateProjectionMatrix(); mug.group.rotation.y = v.yaw;
}
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h, false); dirty = true;
}
function draw() {
  if (artDirty) paintWrap();
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  setBackdrop(w, h); aim(w / h); renderer.render(scene, cam); dirty = false;
}
/** Desenha a cena num canvas novo do tamanho pedido, para foto e vídeo. */
function shot(w, h, v = view, out = document.createElement('canvas'), at = null) {
  if (artDirty) paintWrap();
  const ss = Math.max(w, h) <= 1200 ? 2 : 1.5;
  renderer.setPixelRatio(1); renderer.setSize(Math.round(w * ss), Math.round(h * ss), false);
  setBackdrop(w, h); aim(w / h, v); renderer.render(scene, cam);
  if (!at) { out.width = w; out.height = h; }
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, at?.x ?? 0, at?.y ?? 0, w, h);
  return out;
}
const YAW = {f: Math.PI / 2, d: 0, e: Math.PI}, BYAW = {f: 0, d: -Math.PI / 2, e: Math.PI}; // na caixa: frente, lado e trás
view.yaw = .42;
let last = 0;
renderer.setAnimationLoop(t => {
  if (busy || !mug) return; const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (isBox() && mug.fold !== foldTo) { const s = dt / (mug.vazia ? 7 : 4.2); mug.setFold(foldTo > mug.fold ? Math.min(foldTo, mug.fold + s) : Math.max(foldTo, mug.fold - s * 1.8)); dirty = true; }
  if (goal !== null) { const d = Math.atan2(Math.sin(goal - view.yaw), Math.cos(goal - view.yaw)); view.yaw += d * Math.min(1, dt * 7); if (Math.abs(d) < .004) { view.yaw = goal; goal = null; } dirty = true; }
  else if (spinning) { view.yaw -= dt * .7; dirty = true; }
  if (dirty || artDirty) draw();
});
new ResizeObserver(fit).observe(stage);
document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { setSpin(false); goal = (isBox() ? BYAW : YAW)[b.dataset.v]; if (isBox() && !foldTo && b.dataset.v !== 'f') setFold(isEmb() ? mug.vazia : 1); });
function setFold(v) { foldTo = v; $('fold').textContent = isEmb() ? (v === 1 ? 'Tirar a caneca' : 'Colocar a caneca') : isBox() ? (v ? 'Abrir o molde' : 'Montar') : 'Ver na embalagem'; $('abre').textContent = MODELO ? 'Ver só a caneca' : v ? 'Ver molde aberto' : 'Montar vazia'; }
$('abre').onclick = () => { if (MODELO) return saiEmb(); setSpin(false); setFold(foldTo ? 0 : mug.vazia); goal = foldTo ? -.45 : 0; };
$('fold').onclick = () => { setSpin(false); if (!isBox()) return entraEmb(true); if (isEmb()) { setFold(foldTo === 1 ? mug.vazia : 1); goal = -.45; if (!S.usada && !MODELO) commit(); return; } setFold(foldTo ? 0 : 1); goal = foldTo ? -.55 : 0; };
// Gira a caneca até o item ficar de frente, para ver a mudança ao vivo.
const showItem = l => { if (!l || !mug) return; setSpin(false); if (isBox()) { const p = panelAt(N(), l, S); if (foldTo && p?.face) goal = facing(mug, p.id) ?? goal; return; } goal = l.w > S.pw * .7 ? null : Math.PI / 2 - l.x / MUGS[S.mug].r; };
const setSpin = v => { spinning = v; $('spin').setAttribute('aria-pressed', v); };
$('spin').onclick = () => { goal = null; setSpin(!spinning); };
$('cli').onclick = () => { const on = document.body.classList.toggle('cli'); $('cli').textContent = on ? 'Voltar a editar' : 'Só a caneca'; };
const pts = new Map(); let pinch = 0;
const cv = renderer.domElement;
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; goal = null; setSpin(false); };
cv.onpointermove = e => {
  const p = pts.get(e.pointerId); if (!p) return;
  if (pts.size === 1) { view.yaw += (e.clientX - p[0]) * .009; view.el = clamp(view.el + (e.clientY - p[1]) * .22, 3, 62); }
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.dist = clamp(view.dist * pinch / d, 24, 80); pinch = d; }
  dirty = true;
};
cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; };
cv.addEventListener('wheel', e => { e.preventDefault(); view.dist = clamp(view.dist * Math.exp(e.deltaY * .001), 24, 80); dirty = true; }, {passive: false});

/* ---------- editor da arte ---------- */
const ed = $('ed'), PAD = .55;
let ek = 1, guides = [];
const layer = () => S.layers.find(l => l.id === sel);
// Centros das três vistas: de frente e com a alça de cada lado.
const sides = () => { if (isBox()) return []; const q = MUGS[S.mug].r * Math.PI / 2; return q < S.pw / 2 - 1 ? [-q, 0, q] : [0]; };
// Molde muito comprido (tira): a metade da frente e a de trás aparecem lado a lado, as duas em pé.
const dupla = () => isBox() && S.ph > S.pw * 2.4;
function drawEd() {
  const two = dupla(), w = ed.clientWidth || 400, dpr = Math.min(2, devicePixelRatio), W = two ? S.pw * 2 + PAD * 3 : S.pw + PAD * 2, H = (two ? S.ph / 2 : S.ph) + PAD * 2; document.body.classList.toggle('alto', two);
  ek = w / W; ed.width = w * dpr; ed.height = Math.round(w * H / W * dpr); ed.style.aspectRatio = `${W}/${H}`;
  const g = ed.getContext('2d'), k = ek * dpr;
  if (!two) { g.translate(PAD * k, PAD * k); return drawArea(g, k, dpr); }
  const m = (PAD * 1.5 + S.pw) * k; for (const v of [0, 1]) { g.save(); g.beginPath(); g.rect(v ? m : 0, 0, v ? ed.width - m : m, (PAD + S.ph / 2) * k); g.clip(); g.translate((v ? PAD * 2 + S.pw : PAD) * k, PAD * k); if (v) { g.translate(S.pw * k, S.ph * k); g.rotate(Math.PI); } drawArea(g, k, dpr); g.restore(); }
}
function drawArea(g, k, dpr) {
  g.fillStyle = isBox() ? '#ffffff' : S.cBody; g.fillRect(0, 0, S.pw * k, S.ph * k);
  paintArt(g, S, k, imgs, true);
  if (isBox()) drawNetLines(g, k, dpr);
  g.translate(S.pw * k / 2, S.ph * k / 2); g.lineWidth = dpr; g.setLineDash([4 * dpr, 4 * dpr]);
  for (const x of sides()) { g.strokeStyle = guides.includes(x) ? '#a02c54' : 'rgba(120,80,76,.28)'; g.beginPath(); g.moveTo(x * k, -S.ph * k / 2); g.lineTo(x * k, S.ph * k / 2); g.stroke(); }
  if (isBox()) for (const [a, b] of guides) { g.strokeStyle = '#a02c54'; g.beginPath(); g.moveTo(a[0] * k, a[1] * k); g.lineTo(b[0] * k, b[1] * k); g.stroke(); }
  if (guides.includes('y')) { g.strokeStyle = '#a02c54'; g.beginPath(); g.moveTo(-S.pw * k / 2, 0); g.lineTo(S.pw * k / 2, 0); g.stroke(); }
  g.setLineDash([]);
  const l = layer(); if (!l) return;
  const [lw, lh] = layerSize(l, imgs); g.translate(l.x * k, l.y * k); g.rotate(l.r * Math.PI / 180);
  g.strokeStyle = '#a02c54'; g.lineWidth = 2 * dpr; g.strokeRect(-lw * k / 2, -lh * k / 2, lw * k, lh * k);
  const dot = (x, y, t) => { g.beginPath(); g.arc(x, y, 9 * dpr, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.fillStyle = '#a02c54'; g.font = `700 ${12 * dpr}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + dpr * .5); };
  dot(lw * k / 2, lh * k / 2, '⤡'); dot(0, rotY(l, lh) * k, '↻');
}
function drawNetLines(g, k, dpr) {
  const n = N(); g.save(); g.fillStyle = getComputedStyle(ed).backgroundColor; g.globalAlpha = .86; g.fill(net2path(n, k), 'evenodd'); g.globalAlpha = 1;
  const f = n.byId[faceId]; if (f) { g.fillStyle = 'rgba(160,44,84,.09)'; g.strokeStyle = '#a02c54'; g.lineWidth = 3 * dpr; g.beginPath(); trace(g, f.pts, k); if (!S.layers.length) g.fill(); g.stroke(); }
  g.strokeStyle = '#6b4a46'; g.lineWidth = 1.2 * dpr; for (const c of n.cuts) { g.beginPath(); c.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * k, y * k)); g.stroke(); }
  g.setLineDash([4 * dpr, 3 * dpr]); g.strokeStyle = 'rgba(107,74,70,.6)'; for (const [a, b] of n.folds) { g.beginPath(); g.moveTo(a[0] * k, a[1] * k); g.lineTo(b[0] * k, b[1] * k); g.stroke(); }
  g.setLineDash([]); g.fillStyle = '#7a5a56'; g.font = `600 ${11 * dpr}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of n.faces) if (!S.layers.some(l => panelAt(n, l, S) === p)) { const w = p.face.w * k * .95; g.save(); g.translate(p.face.c[0] * k, p.face.c[1] * k); g.rotate(p.face.r * Math.PI / 180); const t = p.face.n.split(' '); t.forEach((s, i) => g.fillText(s, 0, (i - (t.length - 1) / 2) * 13 * dpr, w)); g.restore(); }
  g.restore();
}
const net2path = (n, k) => { const p = new Path2D(); p.rect(-PAD * k, -PAD * k, (S.pw + PAD * 2) * k, (S.ph + PAD * 2) * k); for (const q of n.P) { q.pts.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x * k, y * k)); p.closePath(); } return p; };
// Alça de girar acima do item; quando não cabe, fica dentro dele.
const rotY = (l, lh) => -lh / 2 - (l.y - lh / 2 - 22 / ek < -S.ph / 2 - PAD ? -14 : 20) / ek;
function edPos(e) { const r = ed.getBoundingClientRect(); if (dupla() && (e.clientX - r.left) / ek > PAD * 1.5 + S.pw) return [S.pw / 2 - ((e.clientX - r.left) / ek - PAD * 2 - S.pw), S.ph / 2 - ((e.clientY - r.top) / ek - PAD)]; return [(e.clientX - r.left) / ek - PAD - S.pw / 2, (e.clientY - r.top) / ek - PAD - S.ph / 2]; }
const local = (l, x, y) => { const a = -l.r * Math.PI / 180, dx = x - l.x, dy = y - l.y; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
let act = null;
ed.onpointerdown = e => {
  const [x, y] = edPos(e), near = 16 / ek; let l = layer(); act = null;
  if (l) { const [lw, lh] = layerSize(l, imgs), [a, b] = local(l, x, y);
    if (Math.hypot(a - lw / 2, b - lh / 2) < near) act = {m: 'size', d: Math.hypot(x - l.x, y - l.y), w: l.w};
    else if (Math.hypot(a, b - rotY(l, lh)) < near) act = {m: 'rot', a: Math.atan2(y - l.y, x - l.x), r: l.r}; }
  if (!act) {
    l = [...S.layers].reverse().find(q => { const [w, h] = layerSize(q, imgs), [a, b] = local(q, x, y); return Math.abs(a) < Math.max(w / 2, near) && Math.abs(b) < Math.max(h / 2, near * .7); });
    select(l?.id ?? null); if (!l) { if (isBox()) { const p = N().faces.find(p => inside(p.pts, [S.pw / 2 + x, S.ph / 2 + y])); if (p) pickFace(p.id); } return; } showItem(l); act = {m: 'move', dx: x - l.x, dy: y - l.y};
  }
  ed.setPointerCapture(e.pointerId); dragging = true;
};
ed.onpointermove = e => {
  const l = layer(); if (!act || !l) return; const [x, y] = edPos(e); guides = [];
  if (act.m === 'move') {
    l.x = x - act.dx; l.y = y - act.dy;
    const s = sides().find(v => Math.abs(l.x - v) < 7 / ek); if (s !== undefined) { l.x = s; guides.push(s); }
    if (isBox()) { const p = panelAt(N(), l, S); if (p?.face) { faceId = p.id; const c = center(p), a = p.face.r * Math.PI / 180, dx = l.x - c[0], dy = l.y - c[1]; let u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a); const at = (m, q) => [c[0] + m * Math.cos(a) - q * Math.sin(a), c[1] + m * Math.sin(a) + q * Math.cos(a)];
      if (Math.abs(u) < 6 / ek) { u = 0; guides.push([at(0, -p.face.h / 2), at(0, p.face.h / 2)]); } if (Math.abs(v) < 6 / ek) { v = 0; guides.push([at(-p.face.w / 2, 0), at(p.face.w / 2, 0)]); } [l.x, l.y] = at(u, v); } }
    else if (Math.abs(l.y) < 7 / ek) { l.y = 0; guides.push('y'); }
    showItem(l);
  } else if (act.m === 'size') l.w = clamp(act.w * Math.hypot(x - l.x, y - l.y) / act.d, .3, 60);
  else { let r = act.r + (Math.atan2(y - l.y, x - l.x) - act.a) * 180 / Math.PI; const n = Math.round(r / 45) * 45; if (Math.abs(r - n) < 4) r = n; l.r = r; }
  touchArt();
};
ed.onpointerup = ed.onpointercancel = () => { if (!act) return; act = null; guides = []; dragging = false; touchArt(); syncProps(); if (isBox()) drawFaces(); commit(); };
ed.onkeydown = e => {
  const l = layer(); if (!l) return; const d = e.shiftKey ? .5 : .1, m = {ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d]}[e.key];
  if (m) { l.x += m[0]; l.y += m[1]; e.preventDefault(); touchArt(); commit(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(l.id); }
};
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
  if (k === 'z') { e.preventDefault(); travel(e.shiftKey ? 1 : -1); } if (k === 'y') { e.preventDefault(); travel(1); } if (k === 'd' && layer()) { e.preventDefault(); duplicate(); } });
new ResizeObserver(() => drawEd()).observe(ed.parentElement);

let queued = false;
function touchArt() { artDirty = true; if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; drawEd(); }); }
/** Põe o item no lado escolhido da caixa, na posição de leitura. */
function onFace(l, id = faceId, scale = true) { const p = N().byId[id]; if (!p?.face) return l; const c = center(p), n = {...l, x: c[0], y: c[1], r: p.face.r}; if (scale) { const [w, h] = layerSize(n, imgs); n.w *= Math.min(p.face.w * .86 / w, p.face.h * .86 / h, l.t === 'shp' ? .5 * p.face.w / w : 9); } return n; }
function add(l) { if (isBox() && l.x === undefined) l = onFace(l); const n = {id: uid(), x: 0, y: 0, r: 0, ...l}; S.layers.push(n); select(n.id); showItem(n); touchArt(); commit(); return n; }
function remove(id) { S.layers = S.layers.filter(l => l.id !== id); if (sel === id) sel = null; select(sel); touchArt(); commit(); }
function duplicate() { const l = layer(); if (l) add({...structuredClone(l), id: uid(), x: l.x + .8, y: l.y + .5}); }
function select(id) { sel = id; buildProps(); listLayers(); drawEd(); }

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const btn = (t, fn, cls = 'btn') => el('button', {type: 'button', textContent: t, className: cls, onclick: fn});
let syncers = [];
function field(label, type, prop, opt = {}) {
  const l = layer(), i = el(opt.tag || 'input', opt.tag ? {} : {type}); i.id = 'p-' + prop; Object.assign(i, opt.attrs || {});
  if (opt.options) i.append(...opt.options.map(o => new Option(nomeLetra(o), o)));
  const put = () => { const c = layer(); if (c) i.value = c[prop] ?? opt.def ?? ''; }; put(); syncers.push(put);
  if (prop === 'font') i.replaceChildren(...opcoesLetra(l.font)), i.value = l.font;
  i.oninput = async () => { if (prop === 'font' && doPc(i.value) && !imgs.has(i.value)) { const k = i.value; say('Abrindo a fonte…'); try { await usaFonte(l, nomeLetra(k), await arquivoDe(k)); } catch (e) { i.value = l.font; say(e.pt || 'Não consegui abrir essa fonte.'); } return; }
    l[prop] = type === 'range' ? +i.value : i.value; touchArt(); if (prop === 'font') loadFonts(); if (prop === 'text') listLayers(); if (prop === 'font' || prop === 'text') avisaLetra(l); };
  i.onchange = commit; return el('label', {textContent: label}, i);
}
// Fontes sempre à mão: as instaladas no computador (depois da 1ª permissão) e as já usadas neste navegador.
let doPcLista = [], guardadas = {};
const arquivoDe = k => guardadas[k] || doPcLista.find(f => chaveDe(f.nome) === k)?.blob();
function opcoesLetra(atual) {
  const fam = new Map(doPcLista.filter(f => !f.win).map(f => [chaveDe(f.nome), f])), ks = [...new Set([...(doPc(atual) ? [atual] : []), ...[...imgs.keys()].filter(doPc), ...Object.keys(guardadas), ...fam.keys()])];
  const op = (k, f) => { const o = new Option(nomeLetra(k), k); o.style.fontFamily = `"${f}"`; return o; }, minhas = ks.sort((a, b) => a.localeCompare(b, 'pt-BR')).map(k => op(k, imgs.has(k) ? k : (fam.get(k)?.familia || k).replace(/["\\]/g, ''))), g = (n, os) => { const x = el('optgroup', {label: n}); x.append(...os); return x; };
  return minhas.length ? [g('Do meu computador', minhas), g('Do simulador', FONTS.map(f => op(f, f)))] : FONTS.map(f => op(f, f));
}
const atualizaLetras = () => { const i = $('p-font'), l = layer(); if (i && l && document.activeElement !== i) { i.replaceChildren(...opcoesLetra(l.font)); i.value = l.font; } };
async function minhasFontes() {
  if (MODELO) return; guardadas = {...(await idbDo('rascunho', 'readonly', s => s.get('fontes'))), ...guardadas}; atualizaLetras();
  try { if ((await navigator.permissions.query({name: 'local-fonts'})).state === 'granted') { doPcLista = await doComputador(); atualizaLetras(); } } catch {}
}
function avisaLetra(l) { const p = $('p-falta'); if (!p) return; let t = ''; if (doPc(l.font)) { if (!imgs.has(l.font)) t = `A fonte ${nomeLetra(l.font)} não veio com este modelo. Escolha a fonte de novo.`; else { const f = faltam(l.font, l.text || ''); if (f.length) t = `Esta fonte não tem: ${f.join(' ')}. ${f.length > 1 ? 'Esses sinais saem' : 'Esse sinal sai'} com outra letra.`; } } p.textContent = t; p.hidden = !t; }
/** Guarda uma imagem ou uma fonte do modelo, pronta para desenhar. */
async function poeArq(k, blob, asset) { if (doPc(k)) { try { imgs.set(k, {blob: await registra(k, blob), asset}); } catch (e) { console.warn(e.message); } } else imgs.set(k, {el: await toImg(blob), blob, asset}); }
async function usaFonte(l, nome, blob) { const k = chaveDe(nome); if (!imgs.has(k)) imgs.set(k, {blob: await registra(k, blob)}); if (!guardadas[k]) { guardadas[k] = imgs.get(k).blob; idbDo('rascunho', 'readwrite', s => s.put(guardadas, 'fontes')); } const a = S.layers.find(x => x.id === l.id); if (!a) return; a.font = k; fontKey = ''; loadFonts(); buildProps(); touchArt(); commit(); say('Letra trocada para ' + nome + '.'); }
function abreFontes(l) {
  const busca = el('input', {type: 'search', placeholder: 'Procurar pelo nome'}), av = nota('Abrindo as fontes…'), ul = el('div', {className: 'fts'}), amostra = ((l.text || '').split('\n')[0].trim() || 'Amor em Topo').slice(0, 26); busca.setAttribute('aria-label', 'Procurar fonte pelo nome'); let fs = [];
  const escolhe = async (nome, b) => { try { await usaFonte(l, nome, await b()); dlg.close(); } catch (e) { av.textContent = e.pt || 'Não consegui abrir essa fonte.'; } };
  const mostra = () => { const q = busca.value.trim().toLowerCase(), v = fs.filter(f => f.nome.toLowerCase().includes(q)); ul.replaceChildren(...v.map(f => { const a = el('span', {className: 'am', textContent: amostra}); a.style.fontFamily = `"${f.familia.replace(/["\\]/g, '')}"`; a.style.fontWeight = /black|heavy/i.test(f.estilo) ? 900 : /bold/i.test(f.estilo) ? 700 : 400; a.style.fontStyle = /ital|obli/i.test(f.estilo) ? 'italic' : 'normal'; return el('button', {type: 'button', onclick: () => escolhe(f.nome, f.blob)}, el('span', {className: 'nm', textContent: f.nome + (f.nova ? ' · nova' : '')}), a); })); if (fs.length) av.textContent = v.length ? `${v.length} ${v.length === 1 ? 'fonte' : 'fontes'}. Instalou outra agora? Feche o navegador inteiro e abra de novo, ou envie o arquivo dela aqui embaixo.` : 'Nenhuma fonte com esse nome.'; };
  const le = async () => { try { fs = doPcLista = await doComputador(); atualizaLetras(); busca.hidden = false; mostra(); } catch (e) { busca.hidden = true; av.textContent = e.pt + ' ' + (!SITE ? 'Para ver a lista, abra o simulador pelo site, no Chrome ou no Edge. Aqui dá para enviar o arquivo da fonte.' : e.tipo === 'sem' ? 'Use o Chrome ou o Edge no computador, ou envie o arquivo da fonte.' : 'Clique no ícone ao lado do endereço do site, permita “Fontes” e abra esta janela de novo. Ou envie o arquivo da fonte.'); } };
  const arq = el('input', {type: 'file', accept: '.ttf,.otf,.woff,.woff2', className: 'vh', id: 'arqFonte', onchange: () => { const f = arq.files[0]; if (f) escolhe(f.name.replace(/\.[^.]+$/, ''), async () => f); }}), env = el('label', {className: 'btn', textContent: 'Enviar arquivo da fonte'}); env.htmlFor = 'arqFonte';
  busca.oninput = mostra; busca.hidden = true; abreDlg('Fontes do meu computador', busca, av, ul, el('div', {className: 'btns'}, arq, env, fecha())); le();
}
const syncProps = () => syncers.forEach(f => f());
function buildProps() {
  const l = layer(), box = $('props'); syncers = []; box.replaceChildren(); if (!l) return;
  const row = (...k) => el('div', {className: 'row'}, ...k);
  if (l.t === 'txt') box.append(field('Texto', '', 'text', {tag: 'textarea', attrs: {rows: 2}}),
    row(field('Letra', '', 'font', {tag: 'select'}), field('Cor da letra', 'color', 'c')),
    el('p', {className: 'note', id: 'p-falta', hidden: true}), btn('Usar fontes do meu computador', () => abreFontes(l)),
    row(field('Cor do contorno', 'color', 'sc', {def: '#ffffff'}), field('Contorno', 'range', 'sw', {def: 0, attrs: {min: 0, max: 1, step: .05}})),
    field('Curvar o texto', 'range', 'arc', {def: 0, attrs: {min: -180, max: 180, step: 5}}));
  if (l.t === 'shp') box.append(row(field('Cor', 'color', 'c'), field('Segunda cor', 'color', 'c2')));
  if (l.t === 'txt') avisaLetra(l);
  box.append(row(field('Tamanho', 'range', 'w', {attrs: {min: .5, max: 30, step: .1}}), field('Girar', 'range', 'r', {attrs: {min: -180, max: 180, step: 1}})));
  if (isBox()) { const c = (t, k) => { const i = el('input', {type: 'checkbox', checked: !!l[k], id: 'p-' + k, onchange: () => { l[k] = i.checked; if (k === 'up') buildProps(); touchArt(); commit(); }}); return el('label', {className: 'chk'}, i, t); };
    box.append(c('Aplique colado por cima (em relevo)', 'up')); if (!l.up) box.append(c('Aparecer só neste lado, sem passar da dobra', 'only')); }
  const b = el('div', {className: 'btns'}, btn('Centralizar', () => { if (isBox()) Object.assign(l, onFace(l, panelAt(N(), l, S)?.id, false)); else { l.x = 0; l.y = 0; } done(); }));
  if (isBox()) { const s = el('select', {id: 'p-face'}); s.setAttribute('aria-label', 'Mandar para outro lado'); s.append(new Option('Mandar para…', ''), ...N().faces.map(p => new Option(p.face.n, p.id))); s.onchange = () => { if (!s.value) return; Object.assign(l, onFace(l, s.value)); pickFace(s.value); s.value = ''; done(); }; b.append(s); }
  if (isBox()) b.append(btn(N().byId.lado1?.face ? 'Repetir nos 4 lados' : 'Repetir atrás', () => { const from = panelAt(N(), l, S), c = from?.face ? center(from) : [l.x, l.y], r0 = from?.face?.r || 0, a = -r0 * Math.PI / 180, dx = l.x - c[0], dy = l.y - c[1], u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a), copies = [];
    for (const id of ['frente', 'lado1', 'lado2', 'tras']) { const p = N().byId[id]; if (!p?.face || p === from) continue; const f = p.face, s = Math.min(1, f.w / (from?.face?.w || f.w)), q = f.r * Math.PI / 180, o = center(p); copies.push({...structuredClone(l), id: uid(), w: l.w * s, x: o[0] + (u * Math.cos(q) - v * Math.sin(q)) * s, y: o[1] + (u * Math.sin(q) + v * Math.cos(q)) * s, r: l.r - r0 + f.r}); }
    S.layers.push(...copies); listLayers(); touchArt(); commit(); }));
  if (sides().length > 1) b.append(btn('Repetir dos dois lados', () => { const q = sides()[2], left = l.x <= 0; l.x = left ? -q : q; add({...structuredClone(l), id: uid(), x: -l.x}); }));
  b.append(btn('Duplicar', duplicate), btn('Inverter', () => { l.fx = !l.fx; done(); }));
  if (l.t === 'img') b.append(btn(isBox() ? 'Cobrir o molde todo' : 'Preencher a área', () => { const [w, h] = layerSize(l, imgs); l.only = false; l.up = false; l.w *= Math.max(S.pw / w, S.ph / h); l.x = l.y = l.r = 0; done(); }), btn('Tirar fundo liso', () => cutout(l)));
  if (l.t === 'img' && isBox()) b.append(btn('Cobrir este lado', () => { const p = panelAt(N(), l, S) || N().byId[faceId], f = p.face || N().byId.frente.face; Object.assign(l, onFace(l, p.id, false)); const [w, h] = layerSize(l, imgs), xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]), bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys); l.w *= Math.max(bw / w, bh / h, f.w / w, f.h / h); l.x = (Math.min(...xs) + bw / 2) - S.pw / 2; l.y = (Math.min(...ys) + bh / 2) - S.ph / 2; l.only = true; buildProps(); done(); }));
  b.append(btn('Para a frente', () => order(l.id, 1)), btn('Para trás', () => order(l.id, -1)), btn('Apagar', () => remove(l.id)));
  box.append(b);
  function done() { touchArt(); syncProps(); commit(); }
}
function order(id, d) { const i = S.layers.findIndex(l => l.id === id), j = i + d; if (j < 0 || j >= S.layers.length) return; [S.layers[i], S.layers[j]] = [S.layers[j], S.layers[i]]; touchArt(); listLayers(); commit(); }
const label = l => l.t === 'txt' ? '“' + l.text.replace(/\n/g, ' ') + '”' : l.t === 'shp' ? SHAPES[l.s].n : (l.name || 'Imagem');
function listLayers() {
  const rows = [...S.layers].reverse().map(l => { const d = el('div', {className: 'li' + (l.id === sel ? ' on' : '')}, btn(label(l), () => { select(l.id); showItem(l); }, ''), btn('↑', () => order(l.id, 1), ''), btn('↓', () => order(l.id, -1), ''), btn('✕', () => remove(l.id), ''));
    [...d.children].slice(1).forEach((b, i) => b.setAttribute('aria-label', ['Para a frente', 'Para trás', 'Apagar'][i])); return d; });
  $('layers').replaceChildren(...(rows.length ? rows : [el('p', {className: 'note', textContent: 'Envie uma imagem, escreva um texto ou comece por um modelo pronto.'})]));
}

/* ---------- imagens ---------- */
const toImg = b => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('imagem')); i.src = URL.createObjectURL(b); });
const toBlob = (c, t = 'image/png', q) => new Promise(r => c.toBlob(r, t, q));
async function addImage(b, max = 3000) {
  let i = await toImg(b); const m = Math.max(i.naturalWidth, i.naturalHeight), w0 = i.naturalWidth;
  if (m > max || !/png|jpe?g|webp/.test(b.type) || !w0) { const s = Math.min(1, max / (m || 1000)), c = document.createElement('canvas'); c.width = (w0 || 1000) * s; c.height = (i.naturalHeight || 1000) * s; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); b = await toBlob(c, b.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .93); i = await toImg(b); }
  const k = uid(); imgs.set(k, {el: i, blob: b}); return [k, i];
}
async function importFiles(files) {
  if (MODELO) return;
  for (const f of files) { if (!f.type.startsWith('image/')) continue;
    try { const [k, i] = await addImage(f), a = i.naturalWidth / i.naturalHeight, w = Math.min(S.pw, S.ph * a) * (a > 1.9 ? 1 : .9);
      const it = add({t: 'img', img: k, w, name: f.name.slice(0, 40)});
      const dpi = Math.round(i.naturalWidth / (it.w / 2.54)); say(dpi < 130 ? `Esta imagem é pequena (${i.naturalWidth} px de largura) e pode sair sem nitidez na impressão. Se puder, exporte maior.` : '');
    } catch { say('Não consegui abrir essa imagem. Use PNG ou JPG.'); } }
}
$('file').onchange = e => { importFiles([...e.target.files]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); importFiles([...e.dataTransfer.files]); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) importFiles(f); });
$('sfile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { S.sImg = (await addImage(f, 2000))[0]; setScene('foto'); } catch { say('Não consegui abrir essa foto. Use PNG ou JPG.'); } };
/** Apaga o fundo liso a partir das bordas, sem mexer no miolo do desenho. */
async function cutout(l) {
  const src = imgs.get(l.img)?.el; if (!src) return; const w = src.naturalWidth, h = src.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(src, 0, 0); const d = g.getImageData(0, 0, w, h), p = d.data, n = w * h, seen = new Uint8Array(n), st = new Int32Array(n); let top = 0;
  const corner = [0, w - 1, n - w, n - 1].map(i => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3]]);
  if (corner.every(q => q[3] < 20)) return say('Essa imagem já está sem fundo.');
  const med = [0, 1, 2].map(j => corner.map(q => q[j]).sort((a, b) => a - b)[1]);
  const dist = i => Math.max(Math.abs(p[i * 4] - med[0]), Math.abs(p[i * 4 + 1] - med[1]), Math.abs(p[i * 4 + 2] - med[2]));
  const push = i => { if (!seen[i] && dist(i) < 34) { seen[i] = 1; st[top++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push(n - w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  let count = 0; while (top) { const i = st[--top], x = i % w; count++; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < n - w) push(i + w); }
  if (count < n * .02) return say('Não achei um fundo liso nessa imagem. Funciona melhor com fundo de uma cor só.');
  // Miolo fechado (dentro de letras) só sai quando a cor do fundo não é branca nem preta, para não furar olhos e brilhos.
  if (Math.max(...med) > 40 && Math.min(...med) < 235) for (let i = 0; i < n; i++) if (!seen[i] && dist(i) < 7) { push(i); while (top) { const j = st[--top], x = j % w; if (x) push(j - 1); if (x < w - 1) push(j + 1); if (j >= w) push(j - w); if (j < n - w) push(j + w); } }
  for (let i = 0; i < n; i++) if (seen[i]) p[i * 4 + 3] = Math.max(0, dist(i) - 14) / 20 * 255 * (dist(i) > 14 ? 1 : 0);
  g.putImageData(d, 0, 0); const b = await toBlob(c), k = uid(); imgs.set(k, {el: await toImg(b), blob: b}); l.img = k; touchArt(); commit(); say('Fundo retirado. Se não gostar, toque em desfazer.');
}

/* ---------- painéis ---------- */
const tabs = [...document.querySelectorAll('[role=tab]')];
const abaAtual = () => tabs.find(b => b.getAttribute('aria-selected') === 'true').dataset.t;
const abaPara = t => tabs.forEach(x => { const on = x.dataset.t === t; x.setAttribute('aria-selected', on); $('t-' + x.dataset.t).hidden = !on; });
tabs.forEach(b => b.onclick = () => { const t = b.dataset.t; abaPara(t); say(''); if (t === 'emb' && !isEmb()) entraEmb(); else if (isEmb() && (t === 'arte' || t === 'caneca')) saiEmb(); if (t === 'arte' || t === 'emb') drawEd(); });
const mini = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
$('addTxt').onclick = () => { add({t: 'txt', text: 'Escreva aqui', font: 'Dancing Script', c: '#a02c54', w: 7}); $('p-text').focus(); $('p-text').select(); };
$('clear').onclick = () => { S.layers = []; S.bg.p = 'nenhum'; S.faces = {}; sel = null; refreshAll(); commit(); say('Arte limpa. Para voltar, toque em desfazer.'); };
for (const [k, s] of Object.entries(SHAPES)) { const b = el('button', {type: 'button', title: s.n, onclick: () => add({t: 'shp', s: k, c: s.c, c2: s.c2, w: 2.6})}, mini(88, 88, g => { g.translate(44, 44); g.scale(.72, .72); s.d(g, s.c, s.c2); })); b.setAttribute('aria-label', s.n); $('shapes').append(b); }
const B = () => isBox() && bgFace ? (S.faces[bgFace] || S.bg) : S.bg;
const editBg = f => { if (isBox() && bgFace && !S.faces[bgFace]) S.faces[bgFace] = {...S.bg}; f(B()); };
$('bgWhere').onchange = e => { bgFace = e.target.value; drawPats(); colors.forEach(f => f()); };
function pickFace(id) { faceId = id; drawFaces(); drawEd(); if (foldTo) goal = facing(mug, id) ?? goal; }
function drawFaces() { if (!isBox()) return; const n = N(); if (!n.byId[faceId]?.face) faceId = 'frente'; if (bgFace && !n.byId[bgFace]) bgFace = '';
  $('faces').replaceChildren(...n.faces.map(p => { const b = btn(p.face.n, () => { sel = null; pickFace(p.id); buildProps(); listLayers(); }, ''); b.setAttribute('aria-pressed', p.id === faceId); return b; }));
  $('bgWhere').replaceChildren(new Option('Caixa toda', ''), ...n.faces.map(p => new Option(p.face.n, p.id))); $('bgWhere').value = bgFace; }
function drawPats() { $('pats').replaceChildren(...Object.entries(PATTERNS).map(([k, p]) => { const b = el('button', {type: 'button', title: p.n, onclick: () => { editBg(b => { b.p = k; }); if (!bgFace && isBox()) S.faces = {}; drawPats(); touchArt(); commit(); }}, mini(160, 80, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); p.d(g, 8, 4, 20, B().c1, B().c2); if (k === 'nenhum') { g.fillStyle = '#7a5a56'; g.font = '600 24px Inter,sans-serif'; g.textAlign = 'center'; g.fillText('Sem fundo', w / 2, 48); } })); b.setAttribute('aria-label', p.n); b.setAttribute('aria-pressed', B().p === k); return b; })); $('bgCols').hidden = B().p === 'nenhum'; }
const live = (id, get, set, after) => { const i = $(id); i.oninput = () => { set(i.value); after(); }; i.onchange = commit; return () => { i.value = get(); }; };
const colors = [live('bg1', () => B().c1, v => editBg(b => { b.c1 = v; }), () => { drawPats(); touchArt(); }), live('bg2', () => B().c2, v => editBg(b => { b.c2 = v; }), () => { drawPats(); touchArt(); }),
  ...['cPaper', 'cCord'].map(k => live(k, () => S[k] || '#ffffff', v => S[k] = v, () => { mug.recolor(S); dirty = true; })), ...['cBody', 'cHandle', 'cIn', 'cRim'].map(k => live(k, () => S[k], v => S[k] = v, () => { mug.recolor(S); touchArt(); })),
  live('gloss', () => S.gloss, v => S.gloss = +v, () => { mug.recolor(S); dirty = true; }), live('sCol', () => S.sCol, v => S.sCol = v, () => { dirty = true; })];
for (const [id, k, a, b] of [['pw', 'pw', 5, 30], ['ph', 'ph', 3, 20]]) $(id).onchange = e => { const max = k === 'pw' ? mug.circ : mug.wall; S[k] = clamp(parseFloat(e.target.value) || MUGS[S.mug][k], a, Math.floor(Math.min(b, max) * 10) / 10); e.target.value = S[k]; notes(); touchArt(); commit(); };

/** Ajusta os itens quando a área da arte muda, mantendo cada um no seu lado da caneca. */
function rescale(old, oldR) {
  const f = Math.min(S.ph / old.ph, 1.25), a = oldR * Math.PI / 2, b = MUGS[S.mug].r * Math.PI / 2;
  for (const l of S.layers) {
    if (l.w > old.pw * .85) { l.w *= S.pw / old.pw; l.x *= S.pw / old.pw; l.y *= f; continue; }
    const side = Math.abs(l.x) > a / 2 ? Math.sign(l.x) : 0; l.x = side * b + (l.x - side * a) * f; l.y *= f; l.w *= f;
  }
}
/** Troca de molde ou de medida: cada item continua no mesmo lado, no mesmo lugar. */
function refitBox(old) {
  const a = net(old.box, old.dims), b = N();
  for (const l of S.layers) { if (l.w > old.pw * .7) { const f = Math.min(S.pw / old.pw, S.ph / old.ph); l.w *= f; l.x *= S.pw / old.pw; l.y *= S.ph / old.ph; continue; }
    const p = panelAt(a, l, old), q = (p && b.byId[p.id]?.face && p) || a.byId.frente, f0 = q.face || a.byId.frente.face, f1 = (b.byId[q.id]?.face) || b.byId.frente.face, [lw, lh] = layerSize(l, imgs), fit = f => Math.min(f.w / lw, f.h / lh), s = fit(f1) / fit(f0), r0 = -f0.r * Math.PI / 180, r1 = f1.r * Math.PI / 180;
    let dx = p === q ? old.pw / 2 + l.x - f0.c[0] : 0, dy = p === q ? old.ph / 2 + l.y - f0.c[1] : 0; const u = (dx * Math.cos(r0) - dy * Math.sin(r0)) * s, v = (dx * Math.sin(r0) + dy * Math.cos(r0)) * s;
    l.x = f1.c[0] - S.pw / 2 + u * Math.cos(r1) - v * Math.sin(r1); l.y = f1.c[1] - S.ph / 2 + u * Math.sin(r1) + v * Math.cos(r1); l.w *= s; l.r += f1.r - f0.r; }
  for (const id of Object.keys(S.faces)) if (!b.byId[id]) delete S.faces[id];
}
/* ---------- embalagem da caneca ---------- */
const medeCaneca = m => { const q = MUGS[m.mug], y = v => q.rb + (q.rt - q.rb) * v / q.h; return {r: Math.max(q.rb, q.rt), rb: q.rb, rt: q.rt, h: q.h, lado: Math.max(...q.hd.map(([x, v]) => x + y(v))) + q.b, pe: Math.min(...q.hd.map(p => p[1])) - q.b}; };
const paraCaneca = (k, m) => BOXES[k].para(medeCaneca(m)).map(v => Math.round(v * 100) / 100);
/** Leva a arte da caneca para a frente e para trás da caixa. */
function arteDaCaneca() {
  const m = S.dentro, q = MUGS[m.mug].r * Math.PI / 2, d = m.layers.filter(l => l.w < m.pw * .7), lado = d.filter(l => l.x < -q / 2), L = lado.length ? lado.map(l => ({...l, side: -1, x: l.x + q})) : d.filter(l => Math.abs(l.x) <= q / 2);
  S.bg = {...m.bg}; S.faces = {}; S.layers = []; sel = null; if (L.length) boxTemplate({s: {bg: m.bg, layers: L}});
}
function entraEmb(tocar) {
  const m = plano(), {emb, ...can} = m; setSpin(false); sel = null; faceId = 'frente'; bgFace = ''; foldTo = 0; stash.emb ??= 'embsuporte';
  S = {...structuredClone(BOX), box: stash.emb, dims: paraCaneca(stash.emb, can), auto: true, ...structuredClone(emb || {}), scene: can.scene, sCol: can.sCol, sImg: can.sImg, dentro: structuredClone(can)};
  if (emb) { const d = paraCaneca(S.box, can), old = {...S}; S.dims = S.auto ? d : [...S.dims.slice(0, 3), ...d.slice(3)]; if (S.dims.join() !== old.dims.join()) { sizeNet(S); refitBox(old); } } else { sizeNet(S); arteDaCaneca(); }
  refreshAll(); if (!MODELO) { vendo = true; commit(); vendo = false; } setFold(mug.vazia); goal = -.45; if (tocar) { const eu = mug; setTimeout(() => { if (mug === eu && foldTo === eu.vazia) setFold(1); }, 5200); }
}
function saiEmb() { S = plano(); sel = null; setSpin(false); refreshAll(); if (!MODELO) { vendo = true; commit(); vendo = false; } }
$('embArte').onclick = () => { arteDaCaneca(); refreshAll(); commit(); say('Arte da caneca colocada na caixa. Para voltar, toque em desfazer.'); };
$('embCli').onchange = e => { S.mostra = e.target.checked; commit(); };
if (!MODELO) for (const [k, m] of Object.entries(BOXES)) if (m.caneca) { const b = el('button', {type: 'button', title: m.dica, onclick: () => { const f = foldTo || mug.vazia; stash.emb = k; S.auto = true; setBox(k, paraCaneca(k, S.dentro)); mug.setFold(0); setFold(f); }}, el('img', {src: k + '.webp', alt: '', width: 200, height: 200}), m.n); b.dataset.k = k; $('embs').append(b); }

function setBox(kind, dims) { const old = {...S}; S.box = kind; S.dims = dims; sizeNet(S); refitBox(old); refreshAll(); commit(); }
/** Modelo pronto na caixa: o desenho de um lado da caneca vai para a frente e para trás. */
function boxTemplate(t) {
  const m = structuredClone(t.s), q = Math.PI * 4.1 / 2, L = m.layers.filter(l => l.side === -1); S.bg = m.bg; S.faces = {}; S.layers = []; if (m.cor) S.cCord = m.cor;
  const box = L.map(l => { const [w, h] = layerSize({r: 0, ...l}, imgs); return [(l.x || 0) - w / 2, (l.y || 0) - h / 2, (l.x || 0) + w / 2, (l.y || 0) + h / 2]; }), x0 = Math.min(...box.map(b => b[0])), y0 = Math.min(...box.map(b => b[1])), x1 = Math.max(...box.map(b => b[2])), y1 = Math.max(...box.map(b => b[3]));
  for (const id of N().main) { const p = N().byId[id], f = p.face, c = center(p), a = f.r * Math.PI / 180, s = Math.min(f.w * .9 / (x1 - x0), f.h * .92 / (y1 - y0)); for (const l of L) { const u = ((l.x || 0) - (x0 + x1) / 2) * s, v = ((l.y || 0) - (y0 + y1) / 2) * s, {side, ...k} = l; S.layers.push({...k, id: uid(), w: l.w * s, x: c[0] + u * Math.cos(a) - v * Math.sin(a), y: c[1] + u * Math.sin(a) + v * Math.cos(a), r: (l.r || 0) + f.r}); } }
  const deco = L.find(l => l.t === 'shp' && l.s !== 'circulo'); if (deco) for (const id of ['lado1', 'lado2']) if (N().byId[id]?.face) S.layers.push({...onFace({t: 'shp', s: deco.s, c: deco.c, c2: deco.c2, w: 2}, id), id: uid()}); sel = null;
}
function applyTemplate(t) {
  if (isBox()) return boxTemplate(t);
  const m = structuredClone(t.s); const q = MUGS[S.mug].r * Math.PI / 2; S.layers = m.layers.map(l => ({id: uid(), x: 0, y: 0, r: 0, ...l, x: l.side ? l.side * q + (l.x || 0) : (l.x || 0)})); S.bg = m.bg; if (m.cor && S.mug !== 'esmaltada') S.cHandle = S.cIn = S.cRim = m.cor; if (S.ph !== 9) rescale({pw: 20, ph: 9}, MUGS[S.mug].r); sel = null; }
function drawTpls() { $('tpls').replaceChildren(...TEMPLATES.map(t => { const keep = S; S = isBox() ? {...structuredClone(keep), layers: [], faces: {}} : {...structuredClone(BASE)}; applyTemplate(t); const c = mini(400, isBox() ? 260 : 180, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); if (isBox()) { const f = N().byId.frente, k = Math.min(w / (f.face.w * 1.6), h / (f.face.h * 1.1)); g.translate(w / 2 - f.face.c[0] * k, h / 2 - f.face.c[1] * k); g.beginPath(); trace(g, f.pts, k); g.clip(); paintArt(g, S, k, imgs); } else paintArt(g, S, 20, imgs); }); S = keep; return el('button', {type: 'button', onclick: () => { applyTemplate(t); refreshAll(); commit(); say('Modelo colocado. Toque em um texto na arte para trocar o nome ou a frase.'); }}, c, t.n); })); }

function drawMugIcon(g, w, h, k) { const m = MUGS[k], s = h * .8 / 14.5, top = h * .9 - m.h * s, x = w * .42; g.lineWidth = 6; g.strokeStyle = '#a02c54'; g.lineJoin = 'round'; g.beginPath();
  handleTurn(m).forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * s, h * .9 - b * s)); g.stroke(); g.fillStyle = '#f9e1e6'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - m.rt * s, top); g.lineTo(x + m.rt * s, top); g.lineTo(x + m.rb * s, h * .9); g.lineTo(x - m.rb * s, h * .9); g.closePath(); g.fill(); g.stroke(); }
for (const [k, m] of Object.entries(MUGS)) { const b = el('button', {type: 'button', onclick: () => { S.mug = k; const old = {...S}; S.pw = m.pw; S.ph = m.ph; S.cRim = m.rim || S.cIn; rescale(old, MUGS[old.mug].r); refreshAll(); commit(); }}, mini(200, 170, (g, w, h) => drawMugIcon(g, w, h, k)), m.n); b.dataset.k = k; $('mugs').append(b); }
for (const [k, m] of Object.entries(BOXES)) { if (m.caneca) continue; const b = el('button', {type: 'button', onclick: () => setBox(k, [...m.dims])}, mini(200, 150, (g, w, h) => { const n = net(k, m.dims), s = Math.min(w * .92 / n.w, h * .92 / n.h); g.translate((w - n.w * s) / 2, (h - n.h * s) / 2); g.fillStyle = '#f9e1e6'; for (const p of n.P) { g.beginPath(); trace(g, p.pts, s); g.fill(); } g.strokeStyle = '#a02c54'; g.lineWidth = 2.5; for (const c of n.cuts) { g.beginPath(); c.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, y * s)); g.stroke(); } g.lineWidth = 1.5; g.setLineDash([5, 4]); for (const [a, b] of n.folds) { g.beginPath(); g.moveTo(a[0] * s, a[1] * s); g.lineTo(b[0] * s, b[1] * s); g.stroke(); } }), m.n); b.dataset.k = k; $('boxes').append(b); }
[0, 1, 2].forEach(i => { $('d' + i).onchange = e => { const d = [...S.dims], v = parseFloat(e.target.value); if (d[i] === null) return; d[i] = clamp(v || (isEmb() ? paraCaneca(S.box, S.dentro) : BOXES[S.box].dims)[i], 2, i === 2 ? 40 : 30); S.auto = false; setBox(S.box, d); }; });
document.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { if (b.dataset.kind === tipo()) return; stash[tipo()] = JSON.stringify(plano()); const s = stash[b.dataset.kind]; if (s) S = JSON.parse(s); else { S = fresh(b.dataset.kind); applyTemplate(TEMPLATES[isBox() ? 1 : 0]); } sel = null; currentId = null; $('nome').value = ''; refreshAll(); commit(); say(''); }; });
let shownKind = '';
/** Mostra só o que serve para caneca ou para caixa. */
function showKind() {
  const x = isBox(); document.body.classList.toggle('box', x); document.querySelectorAll('.sub.caixa').forEach(n => { n.hidden = !x; }); document.querySelectorAll('.sub.caneca').forEach(n => { n.hidden = x; }); $('where').hidden = $('bgW').hidden = !x; const e = isEmb(); document.body.classList.toggle('emb', e); $('fold').hidden = !x && !(MODELO && S.emb && S.emb.mostra !== false); $('abre').hidden = !e; $('tabEmb').hidden = tipo() !== 'caneca';
  if (!MODELO) { $(e ? 't-emb' : 't-arte').append($('arteCorpo')); $(e ? 'embMed' : 'cxMed').append($('medidas')); $('embCli').checked = S.mostra !== false; const a = abaAtual(); if (e && (a === 'arte' || a === 'caneca')) abaPara('emb'); if (!e && a === 'emb') abaPara('arte'); }
  if (e) { $('embNota').textContent = BOXES[S.box].dica; stash.emb = S.box; } $('tabObj').textContent = tipo() === 'caixa' ? 'Caixa' : 'Caneca';
  document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === tipo())); const v = document.querySelectorAll('[data-v]'); (x ? ['Trás', 'Frente', 'Lado'] : ['Alça à esquerda', 'Frente', 'Alça à direita']).forEach((t, i) => { v[i].textContent = t; }); $('cli').textContent = document.body.classList.contains('cli') ? 'Voltar a editar' : x ? 'Só a caixa' : 'Só a caneca';
  const vista = e ? 'emb' : S.kind; if (shownKind !== vista) { shownKind = vista; goal = null; setSpin(false); view.dist = 42; view.el = x ? 10 : 13; view.yaw = x ? 0 : .42; setFold(0); drawTpls(); }
  if (x) { S.dims.slice(0, 3).forEach((d, i) => { $('d' + i).value = d ?? ''; }); $('d1L').hidden = S.dims[1] === null; $('cordL').hidden = !N().cords.length; drawFaces(); }
}
for (const [n, c] of [['Branca', '#ffffff'], ['Rosa', '#f29ab5'], ['Vermelha', '#c8202f'], ['Amarela', '#f4c430'], ['Verde', '#3f8f5b'], ['Azul clara', '#7fc1e3'], ['Azul', '#1f4fa3'], ['Lilás', '#b79ad6'], ['Preta', '#1d1a1b']]) { const b = el('button', {type: 'button', title: n + ' na alça e no interior', onclick: () => { S.cHandle = S.cIn = S.mug === 'esmaltada' ? '#ffffff' : c; S.cRim = c; refreshAll(); commit(); }}); b.style.background = c; b.setAttribute('aria-label', n + ' na alça e no interior'); $('combos').append(b); }
for (const [k, s] of Object.entries(SCENES)) { if (k === 'foto') continue; const b = el('button', {type: 'button', onclick: () => setScene(k)}, mini(240, 130, (g, w, h) => { if (k === 'transparente') { for (let y = 0; y < h; y += 13) for (let x = 0; x < w; x += 13) { g.fillStyle = (x + y) / 13 % 2 ? '#fff' : '#e5d8d5'; g.fillRect(x, y, 13, 13); } return; } paintBackdrop(g, w, h, {...S, scene: k}); if (s.table) g.drawImage(tableTexture(s.table).image, 0, 0, 1024, 400, 0, h * .62, w, h * .38); }), s.n); b.dataset.k = k; $('scenes').append(b); }
function setScene(k) { S.scene = k; pressed(); dirty = true; commit(); }
function pressed() { $('mugs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === S.mug)); $('boxes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === S.box)); $('embs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === S.box)); $('scenes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === S.scene)); }
const cm = v => v.toLocaleString('pt-BR');
const paper = () => { const a = Math.max(S.pw, S.ph), b = Math.min(S.pw, S.ph), f = [['A4', 29.7, 21], ['A3', 42, 29.7]].find(q => a <= q[1] - .6 && b <= q[2] - .4); return f || ['sob medida', a + 2, b + 2]; };
function notes() { if (isBox()) { const p = paper(), t = `Molde aberto: ${cm(Math.round(S.pw * 10) / 10)} × ${cm(Math.round(S.ph * 10) / 10)} cm.`; $('edNote').textContent = 'Toque em um lado e envie a imagem, ou arraste a arte para onde quiser.';
    $('bPng').hidden = !!N().partes; if (N().partes) { const fs = folhas(true), g = fs.filter(f => f.w > FOLHA[0] + .05 || f.h > FOLHA[1] + .05), q = paraCaneca(S.box, S.dentro), ap = q.slice(0, 3).some((v, i) => S.dims[i] < v - .35);
      $('netNote').textContent = (ap ? 'Atenção: com essa medida a caneca fica apertada ou não cabe. ' : 'Medida feita para a sua caneca. ') + `Sai em ${fs.length} folhas A4, com abas para colar uma parte na outra.` + (g.length ? ` ${g.length === 1 ? 'Uma folha passa' : g.length + ' folhas passam'} da área de corte da A4 (18,4 × 25,4 cm): use papel maior.` : '');
      $('bxNote').textContent = 'A caixa sai dividida em folhas que cabem na A4. As abas compridas entre as partes são de colar.'; return; }
    $('netNote').textContent = t + (p[0] === 'A4' ? ' Cabe em uma folha A4.' : p[0] === 'A3' ? ' Não cabe na A4: diminua as medidas ou use folha A3.' : ' Maior que a A3: diminua as medidas.'); $('bxNote').textContent = `Só a caixa aberta mede ${medida().map(v => cm(Math.round(v * 10) / 10)).join(' × ')} cm. Com apliques a folha fica maior: a medida certa está no nome do arquivo. O PDF sai em folha ${p[0]}: imprima em “tamanho real” (100%).`; return; }
  const n = Math.min(3, Math.max(1, Math.floor(28.7 / S.ph))); [...$('nA4').options].forEach(o => o.disabled = +o.value > n); if (+$('nA4').value > n) $('nA4').value = n;
  $('edNote').textContent = `Área de ${cm(S.pw)} × ${cm(S.ph)} cm.` + (sides().length > 1 ? ' As linhas marcam o centro de cada lado da caneca.' : '');
  $('prNote').textContent = `A arte sai com ${cm(S.pw)} × ${cm(S.ph)} cm. Imprima o PDF em “tamanho real” (100%), sem ajustar à página.` + (S.pw > 20.4 ? ' Como passa da largura do A4, ela vai deitada na folha.' : ''); }
const verPontas = () => { const f = S.fade; $('pontas').hidden = isBox(); $('degrade').textContent = f ? 'Tirar o degradê das pontas' : 'Colocar degradê nas pontas'; $('degrade').setAttribute('aria-pressed', !!f); $('degMed').hidden = !f; $('degL').value = f?.l || 0; $('degV').value = f?.v || 0; };
$('degrade').onclick = () => { if (S.fade) delete S.fade; else { S.fade = {l: 2.5, v: 0}; setSpin(false); goal = YAW.f + Math.PI - .55; } verPontas(); touchArt(); commit(); };
for (const [id, k] of [['degL', 'l'], ['degV', 'v']]) { $(id).oninput = e => { S.fade[k] = +e.target.value; touchArt(); }; $(id).onchange = commit; }
function refreshAll() { showKind(); verPontas(); colors.forEach(f => f()); $('pw').value = S.pw; $('ph').value = S.ph; rebuildMug(); pressed(); drawPats(); notes(); buildProps(); listLayers(); drawEd(); loadFonts(); }
let fontKey = '';
async function loadFonts(all) { const f = all ? FONTS : [...new Set([...S.layers, ...(S.dentro?.layers || [])].filter(l => l.font).map(l => l.font))], k = f.join(); if (k === fontKey) return; fontKey = k;
  await Promise.all(f.map(n => document.fonts.load(`700 40px "${n}"`, 'Aãç').catch(() => {}))); if (dentro) dentro.suja = true; touchArt(); if (all) drawTpls(); }

/* ---------- baixar ---------- */
const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
const dlP = use('downloads');
const slug = () => ($('nome').value || tipo()).concat(isEmb() ? ' embalagem' : '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || tipo();
async function give(data, name) {
  const dl = await dlP;
  if (dl) { try { await dl.save({filename: name, data}); say('Pronto: ' + name); } catch (e) { if (name.endsWith('.dxf') && !['declined', 'rate_limited'].includes(e?.code)) return give(await zip(data, name), name.replace('.dxf', '-dxf.zip')); say(e?.code === 'declined' ? 'Download cancelado.' : e?.code === 'rate_limited' ? 'Já há um download esperando a sua confirmação.' : 'Não consegui baixar aqui. Abra o simulador no navegador do computador.'); } return; }
  if (window.claude?.use) return say('Baixar não está disponível nesta tela. Abra o simulador pelo claude.ai, com a sua conta.');
  const a = el('a', {href: URL.createObjectURL(data), download: name}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); say('Pronto: ' + name);
}
async function job(b, text, fn) { if (busy) return; busy = true; dragging = false; b.disabled = true; say(text); await new Promise(r => setTimeout(r, 30));
  try { await fn(); } catch (e) { console.error(e); say('Não deu certo desta vez. ' + (e.pt || 'Tente de novo.')); } finally { busy = false; b.disabled = false; bgKey = ''; fit(); } }
const size = () => $('fmt').value.split('x').map(Number);
$('dFoto').onclick = e => job(e.target, 'Preparando a foto…', async () => { const [w, h] = size(); await give(await toBlob(shot(w, h)), slug() + '.png'); });
$('dTres').onclick = e => job(e.target, 'Preparando a foto…', async () => { await give(await toBlob(three3()), slug() + '-3-lados.png'); });
/** Três canecas lado a lado na mesma cena. */
function three3() {
  const W = 1920, H = 1080, main = mug.group, extra = [], x3 = isBox(), f0 = mug.fold;
  if (artDirty) paintWrap(); if (x3) mug.setFold(1); const gap = x3 ? mug.width * 1.12 : 11.8, w0 = mug.width;
  for (const x of [-gap, gap]) { const c = main.clone(); c.position.x = x; const b = blob.clone(); b.position.x = x; if (blob.visible) scene.add(b); scene.add(c); extra.push(c, b); }
  key.shadow.camera.left = -28; key.shadow.camera.right = 28; key.shadow.camera.updateProjectionMatrix();
  extra[0].rotation.y = x3 ? Math.PI + .5 : YAW.e + .12; extra[2].rotation.y = x3 ? -Math.PI / 2 + .3 : YAW.d - .12;
  if (x3) mug.width = w0 * 3.1; const out = shot(W, H, {...view, yaw: x3 ? .5 : YAW.f, dist: x3 ? 42 : 52, el: x3 ? 14 : 10}); if (x3) mug.setFold(f0);
  scene.remove(...extra); key.shadow.camera.left = -16; key.shadow.camera.right = 16; key.shadow.camera.updateProjectionMatrix(); return out;
}
$('dVid').onclick = e => job(e.target, 'Gerando o vídeo…', async () => {
  if (!window.VideoEncoder) throw Object.assign(new Error('codec'), {pt: 'Este navegador não grava vídeo. Use o Chrome ou o Edge no computador.'});
  const {Muxer, ArrayBufferTarget} = await import('https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.mjs');
  const [w, h] = size().map(v => Math.round(v * 1080 / Math.min(...size()) / 2) * 2), fps = 30, x3 = isBox(), f0 = mug.fold, FN = x3 ? Math.round((window.quadros || 240) * (isEmb() ? .95 : .55)) : 0, N = (window.quadros || 240) + FN, v0 = x3 ? 0 : view.yaw; let cfg = null, err = null;
  for (const codec of ['avc1.640034', 'avc1.640028', 'avc1.4D0028', 'avc1.42E028']) { const c = {codec, width: w, height: h, bitrate: 12e6, framerate: fps}; if ((await VideoEncoder.isConfigSupported(c).catch(() => ({}))).supported) { cfg = c; break; } }
  if (!cfg) throw Object.assign(new Error('codec'), {pt: 'Este navegador não grava vídeo em MP4. Use o Chrome ou o Edge.'});
  const mux = new Muxer({target: new ArrayBufferTarget(), video: {codec: 'avc', width: w, height: h, frameRate: fps}, fastStart: 'in-memory'});
  const enc = new VideoEncoder({output: (c, m) => mux.addVideoChunk(c, m), error: x => { err = x; }}); enc.configure(cfg);
  const out = document.createElement('canvas'), keep = S.scene; if (keep === 'transparente') S.scene = 'estudio';
  try { for (let i = 0; i < N; i++) { if (x3) mug.setFold(Math.min(1, i / FN)); const p = x3 ? Math.min(1, i / FN) * -.55 - Math.max(0, i - FN) / (N - FN) * Math.PI * 2 : v0 - i / N * Math.PI * 2; shot(w, h, {...view, yaw: p}, out); const f = new VideoFrame(out, {timestamp: i * 1e6 / fps, duration: 1e6 / fps}); enc.encode(f, {keyFrame: i % 60 === 0}); f.close(); if (err) throw err;
    while (enc.encodeQueueSize > 5) await new Promise(r => setTimeout(r, 4)); if (i % 8 === 0) { say(`Gerando o vídeo… ${Math.round(i / N * 100)}%`); await new Promise(r => setTimeout(r)); } }
    await enc.flush(); mux.finalize(); } finally { S.scene = keep; if (x3) mug.setFold(f0); }
  await give(new Blob([mux.target.buffer], {type: 'video/mp4'}), slug() + '-girando.mp4');
});
function printCanvas(mirror, white) { const k = 300 / 2.54, c = document.createElement('canvas'); c.width = Math.round(S.pw * k); c.height = Math.round(S.ph * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); } paintArt(g, S, c.width / S.pw, imgs); return c; }
$('dPng').onclick = e => job(e.target, 'Preparando a arte…', async () => { await give(await pngWithDpi(await toBlob(printCanvas($('mir').checked)), 300), slug() + '-arte' + ($('mir').checked ? '-espelhada' : '') + '.png'); });
$('dPdf').onclick = e => job(e.target, 'Preparando a folha…', async () => { const c = printCanvas($('mir').checked, true), j = new Uint8Array(await (await toBlob(c, 'image/jpeg', .96)).arrayBuffer()); await give(sheet(j, c.width, c.height, S.pw, S.ph, +$('nA4').value), slug() + '-folha-a4' + ($('mir').checked ? '-espelhada' : '') + '.pdf'); });

/** Molde em 300 DPI, com a arte passando 2 mm da linha de corte. */
function netCanvas(lines, white) {
  const k = 300 / 2.54, n = N(), c = document.createElement('canvas'); c.width = Math.round(S.pw * k); c.height = Math.round(S.ph * k); const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineWidth = .4 * k;
  for (const p of n.P) { g.beginPath(); trace(g, p.pts, k); g.fill(); g.stroke(); }
  const a = document.createElement('canvas'); a.width = c.width; a.height = c.height; const q = a.getContext('2d'); q.imageSmoothingQuality = 'high'; q.fillStyle = '#fff'; q.fillRect(0, 0, a.width, a.height); paintArt(q, S, k, imgs); g.globalCompositeOperation = 'source-in'; g.drawImage(a, 0, 0); g.globalCompositeOperation = 'source-over';
  if (lines) { g.strokeStyle = '#8a8a8a'; g.lineWidth = 3; for (const l of n.cuts) { g.beginPath(); l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * k, y * k)); g.stroke(); } g.setLineDash([18, 14]); for (const [s, e] of n.folds) { g.beginPath(); g.moveTo(s[0] * k, s[1] * k); g.lineTo(e[0] * k, e[1] * k); g.stroke(); } g.setLineDash([]); }
  if (white) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } return c;
}
const jpg = async c => new Uint8Array(await (await toBlob(c, 'image/jpeg', .96)).arrayBuffer());
$('bPdf').onclick = e => job(e.target, 'Preparando o molde…', async () => {
  const pages = [];
  if (N().partes) for (const f of folhas(true)) { const W = Math.max(21, f.w + 1.2), H = Math.max(29.7, f.h + 1.2), c = document.createElement('canvas'); c.width = Math.round(W * K3); c.height = Math.round(H * K3); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); for (const q of f.itens) { const o = pedaco(q, false, $('lin').checked); g.drawImage(o.c, Math.round((o.x + (W - f.w) / 2) * K3), Math.round((o.y + (H - f.h) / 2) * K3)); } pages.push({w: W, h: H, items: [{jpg: await jpg(c), pxW: c.width, pxH: c.height, x: 0, y: 0, w: W, h: H}]}); }
  else { const [, a, b] = paper(), land = S.pw >= S.ph, W = land ? a : b, H = land ? b : a, c = netCanvas($('lin').checked, true); pages.push({w: W, h: H, items: [{jpg: await jpg(c), pxW: c.width, pxH: c.height, x: (W - S.pw) / 2, y: (H - S.ph) / 2, w: S.pw, h: S.ph}]}); }
  const ups = S.layers.filter(l => l.up);
  if (ups.length) { let pg, x = 1, y = 1, row = 0; for (const l of ups) { const u = upCanvas(l, 300 / 2.54), g = u.canvas.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, u.canvas.width, u.canvas.height); if (x + u.w > 20) { x = 1; y += row + .5; row = 0; } if (!pg || y + u.h > 28.7) { pg = {w: 21, h: 29.7, items: []}; pages.push(pg); x = y = 1; row = 0; } pg.items.push({jpg: await jpg(u.canvas), pxW: u.canvas.width, pxH: u.canvas.height, x, y, w: u.w, h: u.h}); x += u.w + .5; row = Math.max(row, u.h); } }
  await give(pdf(pages), slug() + '-molde.pdf'); });
// A base da Portrait tem uns 21 cm de largura: molde deitado sai em pé, igual no PNG e no DXF. A medida vai no nome do arquivo.
const emPe = () => S.pw > 20 && S.pw > S.ph, medida = () => (emPe() ? [S.ph, S.pw] : [S.pw, S.ph]), rotulo = () => '-' + medida().map(v => v.toFixed(2).replace('.', ',')).join('x') + 'cm';
function gira(c) { if (!emPe()) return c; const d = document.createElement('canvas'); d.width = c.height; d.height = c.width; const g = d.getContext('2d'); g.translate(d.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); return d; }
const netFinal = () => { const n = N(), v = ([x, y]) => [n.h - y, x]; return emPe() ? {w: n.h, h: n.w, cuts: n.cuts.map(l => l.map(v)), folds: n.folds.map(l => l.map(v))} : n; };
$('bPng').onclick = e => job(e.target, 'Preparando o molde…', async () => { await give(await pngWithDpi(await toBlob(gira(netCanvas($('lin').checked))), 300), slug() + '-molde' + rotulo() + '.png'); });
// Contorno de fora de cada aplique, em cm, tirado do desenho já com a borda branca.
function contorno(l) {
  const k = 60, u = upCanvas(l, k), W = u.canvas.width + 2, H = u.canvas.height + 2, d = u.canvas.getContext('2d').getImageData(0, 0, W - 2, H - 2).data, on = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && d[((y - 1) * (W - 2) + x - 1) * 4 + 3] > 127, next = new Map(), P = (x, y) => y * (W + 1) + x;
  const add = (a, b) => { const v = next.get(a); if (v) v.push(b); else next.set(a, [b]); };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (on(x, y)) { if (!on(x, y - 1)) add(P(x, y), P(x + 1, y)); if (!on(x + 1, y)) add(P(x + 1, y), P(x + 1, y + 1)); if (!on(x, y + 1)) add(P(x + 1, y + 1), P(x, y + 1)); if (!on(x - 1, y)) add(P(x, y + 1), P(x, y)); }
  const out = [];
  while (next.size) { const s0 = next.keys().next().value; let p = s0; const r = []; do { r.push([p % (W + 1), Math.floor(p / (W + 1))]); const v = next.get(p), q = v.pop(); if (!v.length) next.delete(p); p = q; } while (p !== s0 && next.has(p));
    let A = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; A += a[0] * b[1] - b[0] * a[1]; }); if (A / 2 < k * k * .04) continue; // buracos e farelos ficam de fora
    const n = r.length, m = r.map((_, i) => { let x = 0, y = 0; for (let t = -3; t <= 3; t++) { const q = r[(i + t + n) % n]; x += q[0]; y += q[1]; } return [x / 7, y / 7]; }), h = n >> 1;
    const rdp = l => { const a = l[0], b = l[l.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let mx = 0, mi = 0; for (let i = 1; i < l.length - 1; i++) { const e = Math.abs((b[0] - a[0]) * (l[i][1] - a[1]) - (b[1] - a[1]) * (l[i][0] - a[0])) / L; if (e > mx) { mx = e; mi = i; } } return mx > .4 ? rdp(l.slice(0, mi + 1)).slice(0, -1).concat(rdp(l.slice(mi))) : [a, b]; };
    out.push(rdp(m.slice(0, h + 1)).slice(0, -1).concat(rdp(m.slice(h).concat([m[0]]))).map(([x, y]) => [(x - 1) / k, (y - 1) / k])); }
  return out;
}
// Folhas para a Silhouette grátis, que não abre SVG: a caixa recortada bem na linha de corte e os apliques embaixo.
// Fora do corte fica transparente, e a Silhouette cria a linha de corte sozinha ao abrir o PNG.
const FOLHA = [18.4, 25.4], K3 = 300 / 2.54; // área que cabe entre as marcas de registro
function caixaExata() {
  const c = gira(netCanvas(false)), g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.setLineDash([]); const n = netFinal(), m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const q = m.getContext('2d');
  for (const l of n.cuts) { l.forEach(([x, y], i) => q[i ? 'lineTo' : 'moveTo'](x * K3, y * K3)); q.closePath(); } q.fill('evenodd');
  // Tracinho claro só nas pontas de cada dobra, para saber onde vincar sem riscar a arte.
  g.strokeStyle = '#8a8a8a'; g.lineWidth = 2; for (const [a, b] of n.folds) { const t = Math.hypot(b[0] - a[0], b[1] - a[1]), d = Math.min(.3, t / 4) / t, at = u => [(a[0] + (b[0] - a[0]) * u) * K3, (a[1] + (b[1] - a[1]) * u) * K3]; for (const [u, v] of [[0, d], [1 - d, 1]]) { g.beginPath(); g.moveTo(...at(u)); g.lineTo(...at(v)); g.stroke(); } }
  g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); return c;
}
/** Encaixa os pedaços da embalagem no menor número de folhas, girando quando ajuda. */
function encaixe(partes) {
  const fs = [], pecas = partes.map(p => ({p, a: p.w * p.h})).sort((a, b) => b.a - a.a), G = .3;
  for (const {p} of pecas) { let ok = null;
    for (const f of fs) { for (const gira of [false, true]) { const w = gira ? p.h : p.w, h = gira ? p.w : p.h, X = [0, ...f.q.map(q => q.x + q.w + G)], Y = [0, ...f.q.map(q => q.y + q.h + G)];
        for (const y of Y) for (const x of X) if (!ok && x + w <= FOLHA[0] + .05 && y + h <= FOLHA[1] + .05 && f.q.every(q => x >= q.x + q.w + G - 1e-6 || q.x >= x + w + G - 1e-6 || y >= q.y + q.h + G - 1e-6 || q.y >= y + h + G - 1e-6)) ok = {f, x, y, w, h, gira}; } if (ok) break; }
    if (!ok) { const f = {q: []}, gira = p.w > FOLHA[0] + .05 && p.h <= p.w; fs.push(f); ok = {f, x: 0, y: 0, w: gira ? p.h : p.w, h: gira ? p.w : p.h, gira}; }
    ok.f.q.push({...ok, p}); }
  return fs.map(f => { const F = {w: Math.max(...f.q.map(q => q.x + q.w)), h: Math.max(...f.q.map(q => q.y + q.h)), itens: [], cuts: [], folds: []};
    for (const q of f.q) { const {p} = q, v = ([x, y]) => q.gira ? [q.x + p.h - (y - p.y), q.y + x - p.x] : [q.x + x - p.x, q.y + y - p.y]; F.cuts.push(...p.cuts.map(l => l.map(v))); F.folds.push(...p.folds.map(l => l.map(v))); F.itens.push({...q, c: null}); } return F; });
}
/** Um pedaço em 300 DPI: exato na linha de corte, ou com 2 mm de sobra para o PDF. */
function pedaco(q, exato, linhas) {
  const {p} = q, k = K3, c = document.createElement('canvas'), b = exato ? 0 : .2; c.width = Math.round((p.w + b * 2) * k); c.height = Math.round((p.h + b * 2) * k); const g = c.getContext('2d'); g.translate((b - p.x) * k, (b - p.y) * k);
  const corte = new Path2D(); for (const l of p.cuts) { l.forEach(([x, y], i) => corte[i ? 'lineTo' : 'moveTo'](x * k, y * k)); corte.closePath(); }
  g.fill(corte, 'evenodd'); if (b) { g.lineJoin = 'round'; g.lineWidth = b * 2 * k; g.stroke(corte); }
  const a = document.createElement('canvas'); a.width = c.width; a.height = c.height; const h = a.getContext('2d'); h.fillStyle = '#fff'; h.fillRect(0, 0, a.width, a.height); h.translate((b - p.x) * k, (b - p.y) * k); h.imageSmoothingQuality = 'high'; paintArt(h, S, k, imgs);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(a, 0, 0); g.restore(); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = '#8a8a8a';
  if (linhas) { g.lineWidth = 3; g.stroke(corte); g.setLineDash([18, 14]); }
  g.lineWidth = linhas ? 3 : 2; for (const [s, e] of p.folds) { const t = Math.hypot(e[0] - s[0], e[1] - s[1]), d = linhas ? .5 : Math.min(.3, t / 4) / t, at = u => [(s[0] + (e[0] - s[0]) * u) * k, (s[1] + (e[1] - s[1]) * u) * k]; for (const [u, w] of [[0, d], [1 - d, 1]]) { g.beginPath(); g.moveTo(...at(u)); g.lineTo(...at(w)); g.stroke(); } }
  if (!q.gira) return {c, x: q.x - b, y: q.y - b}; const o = document.createElement('canvas'); o.width = c.height; o.height = c.width; const r = o.getContext('2d'); r.translate(o.width, 0); r.rotate(Math.PI / 2); r.drawImage(c, 0, 0); return {c: o, x: q.x - b, y: q.y - b};
}
function folhas(soCaixa) {
  const pt = N().partes, n = pt ? null : netFinal(), out = pt ? encaixe(pt) : [{w: n.w, h: n.h, itens: [{c: null, x: 0, y: 0}], cuts: [...n.cuts], folds: n.folds}], F0 = pt ? null : out[0], larg = Math.max(n?.w || 0, FOLHA[0]); let F = F0, x = 0, y = pt ? 99 : n.h + .5, row = 0; if (soCaixa) return out;
  for (const l of S.layers.filter(l => l.up)) { const u = upCanvas(l, K3); if (x && x + u.w > larg) { x = 0; y += row + .4; row = 0; } if (!F || (y + u.h > FOLHA[1] && (F === F0 || y))) { F = {w: 0, h: 0, itens: [], cuts: [], folds: []}; out.push(F); x = y = row = 0; }
    const dx = x, dy = y, cs = contorno(l), ug = u.canvas.getContext('2d');
    // Vãos pequenos entre as letras ficam brancos, senão a Silhouette cortaria furinhos.
    ug.setTransform(1, 0, 0, 1, 0, 0); ug.globalCompositeOperation = 'destination-over'; ug.fillStyle = '#fff'; for (const c of cs) { ug.beginPath(); c.forEach(([a, b], i) => ug[i ? 'lineTo' : 'moveTo'](a * K3, b * K3)); ug.fill(); }
    F.itens.push({c: u.canvas, x, y}); F.cuts.push(...cs.map(c => [...c, c[0]].map(([a, b]) => [a + dx, b + dy]))); F.w = Math.max(F.w, x + u.w); F.h = Math.max(F.h, y + u.h); x += u.w + .4; row = Math.max(row, u.h); }
  return out;
}
const nomeFolha = (fs, i, tipo) => slug() + (fs.length > 1 ? '-folha' + (i + 1) : '') + tipo + [fs[i].w, fs[i].h].map(v => v.toFixed(2).replace('.', ',')).join('x') + 'cm';
$('bSil').onclick = e => job(e.target, 'Preparando o arquivo…', async () => { const fs = folhas(); if (N().partes) for (const f of fs) f.itens = f.itens.map(q => q.p ? pedaco(q, true) : q); else fs[0].itens[0].c = caixaExata();
  for (const [i, p] of fs.entries()) { const c = document.createElement('canvas'); c.width = Math.round(p.w * K3); c.height = Math.round(p.h * K3); const g = c.getContext('2d'); for (const t of p.itens) g.drawImage(t.c, Math.round(t.x * K3), Math.round(t.y * K3)); await give(await pngWithDpi(await toBlob(c), 300), nomeFolha(fs, i, '-silhouette-') + '.png'); } });
$('bDxf').onclick = e => job(e.target, 'Preparando o corte…', async () => { const fs = folhas(); for (const [i, p] of fs.entries()) await give(dxf(p), nomeFolha(fs, i, '-corte-') + '.dxf'); });

/* ---------- rascunho neste navegador ---------- */
const idb = new Promise(r => { try { const q = indexedDB.open('canecas', 1); q.onupgradeneeded = () => { q.result.createObjectStore('rascunho'); q.result.createObjectStore('modelos'); }; q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
const idbDo = async (st, mode, fn) => { const d = await idb; if (!d) return null; return new Promise(r => { try { const q = fn(d.transaction(st, mode).objectStore(st)); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } }); };
const usedKeys = s0 => { const s = plano(s0); return [...new Set([...s.layers, ...(s.emb?.layers || [])].map(l => l.img || (doPc(l.font) ? l.font : '')).concat(s.sImg).filter(Boolean))]; };
let dt = 0;
function saveDraft() { clearTimeout(dt); dt = setTimeout(writeDraft, 500); }
function writeDraft() { if (MODELO) return; const files = {}, other = tipo() === 'caixa' ? 'caneca' : 'caixa'; [...usedKeys(S), ...(stash[other] ? usedKeys(JSON.parse(stash[other])) : [])].forEach(k => { const i = imgs.get(k); if (i) files[k] = {blob: i.blob, asset: i.asset}; }); return idbDo('rascunho', 'readwrite', s => s.put({state: JSON.stringify(plano()), other: stash[other], files, id: currentId, grupo: grupoId, nome: $('nome').value}, 'atual')); }
$('nome').oninput = saveDraft;
addEventListener('pagehide', () => { clearTimeout(dt); writeDraft(); });

/* ---------- meus modelos ---------- */
let db = null, assets = null, models = [], ready = false;
async function openStore() {
  if (SITE) { if (!nuvem.temSenha()) { ready = false; models = []; listModels(); return; }
    $('stNote').textContent = 'Abrindo seus modelos…'; try { [models, grupos] = await Promise.all([nuvem.lista(), nuvem.grupos()]); ready = true; grupoId = models.find(m => m.id === currentId)?.grupo || grupoId; listModels(); } catch (e) { if (e.status === 401) { nuvem.guarda(''); listModels(); } else $('stNote').textContent = 'Não consegui abrir seus modelos agora. ' + e.pt; } return; }
  [db, assets] = await Promise.all([use('db'), use('assets')]);
  if (db && assets) { $('stNote').textContent = 'Abrindo seus modelos…';
    db.collection('modelos').onSnapshot(s => { ready = true; models = s.docs.map(d => ({id: d.id, ...d.data()})); listModels(); }, () => { $('stNote').textContent = 'Não consegui abrir seus modelos agora. Recarregue a página.'; }); return; }
  db = null; ready = true; models = (await idbDo('modelos', 'readonly', s => s.getAll())) || []; listModels();
}
function listModels() {
  drawLink(); if (SITE && !nuvem.temSenha()) { $('stNote').textContent = 'Entre com a senha do ateliê para salvar modelos e gerar links.'; $('saved').replaceChildren(btn('Entrar', () => comSenha(() => {}))); return; }
  models.sort((a, b) => b.em - a.em);
  $('stNote').textContent = (models.length ? '' : 'Nenhum modelo salvo ainda. Monte uma caneca ou caixa e toque em Salvar. ') + (db || SITE ? 'Os modelos ficam guardados na sua conta.' : 'Os modelos ficam guardados só neste navegador.');
  const linha = m => { const del = btn('Apagar', async () => { if (del.textContent === 'Apagar') { del.textContent = 'Apagar mesmo?'; setTimeout(() => { del.textContent = 'Apagar'; }, 3500); return; }
      try { if (db) await db.doc('modelos/' + m.id).delete(); else { if (SITE) await nuvem.apagar(m.id); else  await idbDo('modelos', 'readwrite', s => s.delete(m.id)); models = models.filter(x => x !== m); listModels(); } if (currentId === m.id) { currentId = null; saveDraft(); } drawLink(); } catch { say('Não consegui apagar agora.'); } });
    const im = el('img', {alt: ''}); if (/^data:image\//.test(m.thumb || '')) im.src = m.thumb; return el('div', {className: 'sv'}, im, el('b', {textContent: m.nome}), btn('Abrir', () => openModel(m)), del); };
  if (!SITE) return $('saved').replaceChildren(...models.map(linha));
  drawGrupos(); const abertos = new Set([...$('saved').querySelectorAll('details[open]')].map(d => d.dataset.g)), ordem = m => m.criado || m.em;
  const caixa = (g, ms) => { const d = el('details', {className: 'gr', open: abertos.has(g?.id || '') || (g ? g.id === grupoId : true)}, el('summary', {}, el('b', {textContent: g ? g.nome : 'Sem festa'}), el('span', {textContent: ms.length === 1 ? '1 modelo' : ms.length + ' modelos'})), ...ms.sort((a, b) => ordem(a) - ordem(b)).map(linha)); d.dataset.g = g?.id || '';
    if (g) d.append(el('div', {className: 'btns'}, btn('Novo modelo aqui', () => novoEm(g)), ...(g.link ? [btn('Ver link', () => mostraLink(g, 'Link da festa'))] : []), btn('Renomear', () => pedeGrupo(g)), ...(ms.length ? [] : [btn('Apagar festa', async () => { try { await nuvem.apagarGrupo(g.id); grupos = grupos.filter(x => x !== g); if (grupoId === g.id) grupoId = null; listModels(); } catch (e) { say(e.pt); } })])));
    return d; };
  const soltos = models.filter(m => !grupos.some(g => g.id === m.grupo));
  $('saved').replaceChildren(...[...grupos].sort((a, b) => b.em - a.em).map(g => caixa(g, models.filter(m => m.grupo === g.id))), ...(soltos.length ? [caixa(null, soltos)] : []));
}
async function store(asNew) {
  if (SITE && !nuvem.temSenha()) return comSenha(() => store(asNew));
  if (!ready) return say('Seus modelos ainda estão abrindo. Tente em alguns segundos.');
  const b = asNew ? $('saveNew') : $('save'); if (SITE && !grupoAtual()) return pedeGrupo(null, () => store(asNew)); await job(b, 'Salvando…', () => gravar(asNew));
}
const tipoDe = s => s.kind + ':' + (s.kind === 'caixa' ? s.box : s.mug), nomeTipo = s => s.kind === 'caixa' ? BOXES[s.box].n : 'Caneca ' + MUGS[s.mug].n.toLowerCase();
async function gravar(asNew) {
    let antes = !asNew && models.find(m => m.id === currentId), nome = $('nome').value.trim();
    // Outro molde ou outra caneca vira um modelo novo, para nunca apagar o que já estava salvo.
    if (SITE && antes) { const tipo = antes.tipo || tipoDe(JSON.parse((await nuvem.modelo(antes.id)).state)); if (tipo !== tipoDe(plano())) { if (nome === antes.nome) nome = ''; antes = null; } }
    // Escolher outra festa guarda uma cópia nela; o modelo da primeira festa continua lá.
    if (SITE && antes?.grupo && antes.grupo !== grupoId && grupos.some(g => g.id === antes.grupo)) antes = null;
    if (SITE && asNew && nome && models.some(m => m.grupo === grupoId && m.nome === nome)) nome += ' 2';
    const id = antes ? antes.id : (!asNew && !SITE && currentId) || uid(), files = {}; nome ||= nomeTipo(plano());
    const f0 = mug.fold; if (isBox()) mug.setFold(1); const t = shot(240, 240, {...view, yaw: isBox() ? -.55 : view.yaw}), thumb = t.toDataURL('image/jpeg', .72); if (isBox()) mug.setFold(f0);
    for (const k of usedKeys(S)) { const i = imgs.get(k); if (!i) continue; if (SITE) files[k] = await nuvem.subir(i.blob); else if (db) { if (!i.asset) i.asset = (await assets.upload(i.blob)).id; files[k] = i.asset; } else files[k] = i.blob; }
    const state = JSON.stringify(plano()), doc = SITE ? await nuvem.salvar(id, {nome, state, files, thumb, grupo: grupoId, tipo: tipoDe(plano()), marca: nuvem.marca(state + nome)}) : {nome, state, files, thumb, em: Date.now()};
    if (SITE && antes?.link && !doc.link) grupos = await nuvem.grupos();
    if (db) await db.doc('modelos/' + id).set(doc); else { if (!SITE) await idbDo('modelos', 'readwrite', s => s.put({id, ...doc}, id)); models = [...models.filter(m => m.id !== id), {id, ...doc}]; }
    currentId = id; $('nome').value = nome; if (!db) listModels(); saveDraft(); drawLink(); say('Modelo salvo: ' + nome + (SITE ? ', em ' + grupoAtual().nome : ''));
}
$('save').onclick = () => store(false); $('saveNew').onclick = () => store(true);
// Lê a imagem guardada na conta; se a leitura direta falhar, passa por uma <img>.
async function cloudBlob(id) {
  try { const r = await fetch('/_blob/' + id); if (r.ok) return await r.blob(); } catch {}
  const i = await new Promise((ok, no) => { const q = new Image(); q.crossOrigin = 'anonymous'; q.onload = () => ok(q); q.onerror = no; q.src = '/_blob/' + id; });
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return toBlob(c);
}
async function carrega(files) { for (const [k, f] of Object.entries(files || {})) if (!imgs.has(k)) { const b = f instanceof Blob ? f : SITE ? await nuvem.baixar(f) : await cloudBlob(f); await poeArq(k, b, f instanceof Blob ? undefined : f); } }
async function openModel(m) {
  say('Abrindo ' + m.nome + '…');
  try { if (SITE && !m.state) m = {...m, ...await nuvem.modelo(m.id)};
    await carrega(m.files); }
  catch (e) { console.error(e); return say('Não consegui abrir as imagens desse modelo. Confira a internet e tente de novo.'); }
  const v = JSON.parse(m.state); stash[tipo()] = JSON.stringify(plano()); S = {...fresh(v.kind), ...v}; currentId = m.id; if (m.id) grupoId = m.grupo || null; $('nome').value = m.nome; sel = null; refreshAll(); commit(); if (SITE) listModels(); say('Modelo aberto: ' + m.nome);
}

/* ---------- link do cliente ---------- */
const dlg = $('dlg'), grupoAtual = () => SITE && grupos.find(g => g.id === grupoId), estado = () => nuvem.marca(JSON.stringify(plano()) + $('nome').value.trim());
const linkDe = m => location.origin + '/c/' + m.link;
const salvo = () => { const m = models.find(m => m.id === currentId); return !!m && m.grupo === grupoId && m.marca === estado(); };
const mudou = g => { const ms = models.filter(m => m.grupo === g.id), p = g.pub || {}; return !salvo() || g.linkNome !== g.nome || ms.length !== Object.keys(p).length || ms.some(m => p[m.id] !== m.em); };
function drawLink() { const g = grupoAtual(), b = $('lk'), novo = g?.link && mudou(g); b.textContent = !SITE ? 'Link do cliente' : g?.link ? 'Atualizar link' : 'Gerar link'; b.classList.toggle('novo', !!novo); b.title = novo ? 'Há mudanças que o cliente ainda não vê' : ''; $('lkVer').hidden = !g?.link; }
function drawGrupos() { $('grW').hidden = !SITE; const s = $('grupo'); s.replaceChildren(new Option('Escolha a festa', ''), ...[...grupos].sort((a, b) => b.em - a.em).map(g => new Option(g.nome, g.id)), new Option('+ Nova festa…', '+')); s.value = grupoAtual() ? grupoId : ''; }
$('grupo').onchange = e => { const v = e.target.value; if (v === '+') { drawGrupos(); pedeGrupo(); return; } grupoId = v || null; saveDraft(); listModels(); if (currentId && v) say('Toque em Salvar para guardar este modelo em ' + grupoAtual().nome + '.'); };
/** Cria ou renomeia uma festa; sem festa escolhida, também deixa escolher uma que já existe. */
function pedeGrupo(g, depois) {
  const i = el('input', {type: 'text', required: true, maxLength: 60, value: g?.nome || '', placeholder: 'Ex.: Festa da Cecília'}), av = nota(g ? '' : 'Os modelos salvos ficam juntos na festa, e o cliente vê todos no mesmo link.'), ok = el('button', {className: 'btn main', textContent: g ? 'Renomear' : 'Criar festa'});
  const f = el('form', {}, av, el('label', {}, g ? 'Nome da festa' : 'Nome da nova festa', i), el('div', {className: 'btns'}, ok, fecha()));
  f.onsubmit = async e => { e.preventDefault(); if (!i.value.trim()) return; ok.disabled = true; try { const n = await nuvem.grupo(g?.id || uid(), i.value.trim()); grupos = [...grupos.filter(x => x.id !== n.id), n]; if (!g) grupoId = n.id; saveDraft(); listModels(); dlg.close(); depois?.(); } catch (x) { av.textContent = x.pt; ok.disabled = false; } };
  const ja = !g && depois && grupos.length ? [nota('Ou guarde em uma festa que já existe:'), el('div', {className: 'btns'}, ...grupos.map(x => btn(x.nome, () => { grupoId = x.id; saveDraft(); listModels(); dlg.close(); depois(); })))] : [];
  abreDlg(g ? 'Renomear festa' : depois ? 'Em qual festa guardar?' : 'Nova festa', f, ...ja); i.focus();
}
/** Começa outro modelo na mesma festa, com a arte atual como ponto de partida. */
function novoEm(g) { if (grupoId === g.id && currentId && !salvo()) return say('Salve o modelo atual antes de começar outro.'); grupoId = g.id; currentId = null; $('nome').value = ''; saveDraft(); listModels(); document.querySelector('[data-t=caneca]').click(); say('Novo modelo em ' + g.nome + '. Escolha a caixa ou a caneca e ajuste a arte.'); }
function abreDlg(titulo, ...nos) { dlg.replaceChildren(el('h2', {textContent: titulo}), ...nos); if (!dlg.open) dlg.showModal(); }
const nota = t => el('p', {className: 'note', textContent: t}), fecha = () => btn('Fechar', () => dlg.close());
async function comSenha(depois) {
  let criada; try { criada = await nuvem.senhaCriada(); } catch (e) { return say(e.pt); }
  const i = el('input', {type: 'password', required: true, minLength: criada ? 1 : 8, autocomplete: criada ? 'current-password' : 'new-password'}), av = nota(criada ? 'É a senha que você criou no primeiro acesso.' : 'É o primeiro acesso. Escolha uma senha só sua, com 8 ou mais letras e números. Ela protege os seus modelos e links.'), ok = el('button', {className: 'btn main', textContent: criada ? 'Entrar' : 'Criar senha'});
  const l = el('label', {}, criada ? 'Senha do ateliê' : 'Nova senha', i), f = el('form', {}, av, l, el('div', {className: 'btns'}, ok, fecha()));
  f.onsubmit = async e => { e.preventDefault(); ok.disabled = true; try { await nuvem.entrar(i.value, !criada); dlg.close(); await openStore(); depois(); } catch (x) { av.textContent = x.pt; ok.disabled = false; } };
  abreDlg(criada ? 'Entrar' : 'Criar a senha do ateliê', f); i.focus();
}
function mostraLink(m, titulo) {
  const u = linkDe(m), c = el('button', {type: 'button', className: 'btn main', textContent: 'Copiar link'}); const i = el('input', {type: 'text', readOnly: true, value: u}); i.setAttribute('aria-label', 'Link do cliente');
  c.onclick = async () => { try { await navigator.clipboard.writeText(u); } catch { i.select(); document.execCommand('copy'); } c.textContent = 'Copiado'; setTimeout(() => { c.textContent = 'Copiar link'; }, 2000); };
  const d = btn('Desativar link', async () => { if (d.textContent === 'Desativar link') { d.textContent = 'O cliente deixa de ver. Desativar?'; return; } d.disabled = true; try { const r = await nuvem.desativar(m.id); grupos = [...grupos.filter(x => x.id !== m.id), r]; listModels(); dlg.close(); say('Link desativado.'); } catch (e) { say(e.pt); d.disabled = false; } });
  abreDlg(titulo, nota(`${m.nome}: ${Object.keys(m.pub || {}).map(k => models.find(x => x.id === k)?.nome).filter(Boolean).join(', ') || 'clique em Atualizar link'}.`), nota('O cliente troca de modelo pelas setas e gira em 3D, mas não edita nem baixa. Mudou algo? Clique em Atualizar link: o endereço é sempre o mesmo.'), i, el('div', {className: 'btns'}, c, el('a', {className: 'btn', href: u, target: '_blank', rel: 'noopener', textContent: 'Ver como o cliente'}), fecha()), d);
}
/** Imagens menores para o cliente: abrem rápido e não servem para imprimir. */
/** Para o link: o texto com fonte do computador vai como imagem, e o arquivo da fonte não sai do ateliê. */
function semFontes(s0) {
  const s = structuredClone(s0), ts = []; for (const l of [...s.layers, ...(s.emb?.layers || [])]) if (doPc(l.font)) { const [w, h] = layerSize(l, imgs), p = h * .5, t = {...l, r: 0, fx: false}, k = 'txt-' + l.id; ts.push({k, t, w: w + 2 * p, h: h + 2 * p}); Object.assign(l, {t: 'img', img: k, w: w + 2 * p}); delete l.font; delete l.text; }
  return {s, fotos: max => Object.fromEntries(ts.map(({k, t, w, h}) => { const c = document.createElement('canvas'), e = max / Math.max(w, h); c.width = Math.max(1, Math.round(w * e)); c.height = Math.max(1, Math.round(h * e)); const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); paintItem(g, t, e, imgs); let u = c.toDataURL('image/webp', .92); if (!u.startsWith('data:image/webp')) u = c.toDataURL('image/png'); return [k, u]; }))};
}
async function leves(max, s0 = S) { const o = {}; for (const k of usedKeys(s0)) { const im = imgs.get(k)?.el; if (!im) continue; const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); o[k] = c.toDataURL('image/webp', .88); if (!o[k].startsWith('data:image/webp')) o[k] = c.toDataURL('image/png'); } return o; }
async function enviar() {
  if (!nuvem.temSenha()) return comSenha(enviar); if (!ready) return say('Seus modelos ainda estão abrindo. Tente em alguns segundos.');
  if (!grupoAtual()) return pedeGrupo(null, enviar);
  let g = null; const tinha = !!grupoAtual().link; await job($('lk'), tinha ? 'Atualizando o link…' : 'Gerando o link…', async () => {
    if (!salvo()) await gravar(false); const pub = grupoAtual().pub || {}, falta = models.filter(m => m.grupo === grupoId && pub[m.id] !== m.em); let n = 0;
    for (const m of falta) { say(`Enviando ${m.nome} (${++n} de ${falta.length})…`); let s0 = plano(); if (m.id !== currentId) { const d = await nuvem.modelo(m.id); s0 = JSON.parse(d.state); await carrega(d.files); }
      const {s: s1, fotos} = semFontes(s0); let files; for (const px of [1600, 1200, 900, 600]) { files = {...await leves(px, s1), ...fotos(px)}; if (JSON.stringify(files).length < 3.4e6) break; } await nuvem.item(grupoId, {modelo: m.id, state: JSON.stringify(s1), files}); }
    const f0 = mug.fold; if (isBox()) mug.setFold(1); const capa = shot(1200, 630, {...view, yaw: isBox() ? -.55 : view.yaw}).toDataURL('image/jpeg', .8); if (isBox()) mug.setFold(f0);
    g = await nuvem.publicar(grupoId, {capa}); grupos = [...grupos.filter(x => x.id !== g.id), g]; listModels(); say(tinha ? 'Link atualizado. O cliente já vê esta versão.' : 'Link criado.');
  }); if (g) mostraLink(g, tinha ? 'Link atualizado' : 'Link pronto para enviar');
}
$('lk').onclick = () => SITE ? enviar() : abreDlg('Link do cliente', nota('Os links são gerados no simulador do site, que é igual a este. Para continuar de onde parou, baixe este modelo, abra o site e toque em “Abrir modelo do computador”, em Meus modelos.'), el('div', {className: 'btns'}, btn('1. Baixar este modelo', () => $('expo').click()), el('a', {className: 'btn main', href: nuvem.ENDERECO, target: '_blank', rel: 'noopener', textContent: '2. Abrir o site'}), fecha()));
$('lkVer').onclick = () => mostraLink(grupoAtual(), 'Link da festa');
$('nome').addEventListener('input', drawLink);
// Modelo inteiro em um arquivo, para levar deste simulador para o site.
$('expo').onclick = e => job(e.target, 'Preparando o modelo…', async () => { const files = {}; for (const k of usedKeys(S)) { const i = imgs.get(k); if (i) files[k] = await nuvem.paraUrl(i.blob); } await give(new Blob([JSON.stringify({simulador: 1, nome: $('nome').value, state: JSON.stringify(plano()), files})], {type: 'application/json'}), slug() + '-modelo.json'); });
$('impo').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const j = JSON.parse(await f.text()); if (!j.simulador) throw 0; const files = {}; for (const [k, u] of Object.entries(j.files)) files[k] = nuvem.deUrl(u); await openModel({id: null, nome: String(j.nome || ''), state: j.state, files}); drawLink(); } catch { say('Este arquivo não é um modelo do simulador.'); } };

async function abreCliente() {
  try { const r = await nuvem.doCliente(MODELO), itens = r.itens || [{id: '', nome: r.nome}], guardados = new Map(), chave = 'item-' + MODELO; let n = 0, vez = 0;
    try { n = Math.max(0, itens.findIndex(x => x.id === sessionStorage.getItem(chave))); } catch {}
    const pega = i => { const x = itens[i]; if (!guardados.has(i)) guardados.set(i, (async () => { const d = r.itens ? await nuvem.itemDoCliente(MODELO, x.id) : r; for (const [k, u] of Object.entries(d.files)) if (!imgs.has(k)) imgs.set(k, {el: await toImg(nuvem.deUrl(u))}); return JSON.parse(d.state); })().catch(e => { guardados.delete(i); throw e; })); return guardados.get(i); };
    const mostra = async i => { const esta = ++vez, v = await pega(i); if (esta !== vez) return; n = i; S = {...fresh(v.kind), ...structuredClone(v)}; sel = null; setSpin(false); foldTo = 0; view.yaw = isBox() ? 0 : .42; goal = null; refreshAll(); if (isBox()) mug.setFold(0); setFold(0); fit();
      $('itNome').textContent = itens[i].nome; $('itN').textContent = `${i + 1} de ${itens.length}`; try { sessionStorage.setItem(chave, itens[i].id); } catch {}
      if (isBox()) setTimeout(() => { if (esta === vez && !foldTo) $('fold').click(); }, 900); if (itens.length > 1) pega((i + 1) % itens.length).catch(() => {}); };
    $('titulo').textContent = r.nome || 'Seu modelo em 3D'; await mostra(n); $('load').remove();
    if (itens.length > 1) { $('itens').hidden = false; document.body.classList.add('varios'); const vai = async d => { const i = (n + d + itens.length) % itens.length; $('itNome').textContent = 'Abrindo…'; try { await mostra(i); } catch { $('itNome').textContent = 'Sem internet. Tente de novo.'; } }; $('ante').onclick = () => vai(-1); $('prox').onclick = () => vai(1); addEventListener('keydown', e => { if (e.key === 'ArrowLeft') vai(-1); if (e.key === 'ArrowRight') vai(1); }); }
    addEventListener('visibilitychange', async () => { if (document.hidden) return; try { if ((await nuvem.versao(MODELO)).em !== r.em) location.reload(); } catch {} });
  } catch (e) { console.error(e); $('load').textContent = e.status === 404 || e.status === 400 ? 'Este link não está mais ativo. Peça um novo para a Amor em Topo.' : 'Não consegui abrir o modelo. Confira a internet e recarregue a página.'; document.body.classList.add('erro'); }
}

/* ---------- início ---------- */
if (MODELO) await abreCliente(); else {
const d0 = await idbDo('rascunho', 'readonly', s => s.get('atual'));
if (d0?.state) { try { for (const [k, f] of Object.entries(d0.files)) await poeArq(k, f.blob, f.asset); const v = JSON.parse(d0.state); S = {...fresh(v.kind), ...v}; if (d0.other) stash[JSON.parse(d0.other).kind] = d0.other; currentId = d0.id; grupoId = d0.grupo || null; $('nome').value = d0.nome || ''; } catch { S = structuredClone(BASE); applyTemplate(TEMPLATES[0]); } }
else applyTemplate(TEMPLATES[0]);
refreshAll(); drawTpls(); fit(); hist = [JSON.stringify(S)]; hi = 0; $('undo').disabled = $('redo').disabled = true; $('load').remove();
loadFonts(true); openStore(); minhasFontes(); }
window.caneca = {fold(v) { foldTo = v; mug.setFold(v); dirty = true; }, get mug() { return mug; }, shot, three3, printCanvas, importFiles, view, YAW, get S() { return S; }, setScene, stop() { busy = true; }};

const desk = MODELO ? null : await use('desktop');
if (desk && !desk.app) { const b = $('btnApp'), offer = st => { if (st === 'opened' || st === 'cancelled') return; const open = st === 'installed' && desk.install.open; b.hidden = !(open || st === 'available'); b.textContent = open ? 'Abrir app' : 'Instalar no computador'; b.onclick = () => desk.install[open ? 'open' : 'request']().then(offer, () => {}); }; desk.install.state().then(offer, () => {}); }
