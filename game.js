// 小偷別跑：場景與物件來自 Pascal（models.js），這裡負責畫面、物理與規則
(async () => {
'use strict';
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let THREE, GLTFLoader, merge;
try {
  THREE = await import('three');
  ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'));
  ({ mergeGeometries: merge } = await import('three/addons/utils/BufferGeometryUtils.js'));
} catch (e) { $('load').textContent = '3D 引擎載入失敗，請確認網路連線後重新整理。'; throw e; }

// ───────── 畫面基礎 ─────────
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, preserveDrawingBuffer: false }); }
catch (e) { $('load').textContent = '這個瀏覽器無法使用 3D（WebGL），請換 Chrome、Edge 或 Safari 試試。'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.08;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 90);
const hemi = new THREE.HemisphereLight('#dff1ff', '#a08c74', 1.5), sun = new THREE.DirectionalLight('#fff0d2', 3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025;
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 11, bottom: -11, near: 1, far: 45 });
scene.add(hemi, sun, sun.target);
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
{ // 白鐵反射用的簡單天空
  const env = canvasTex(256, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffffff'); g.addColorStop(.45, '#cfe6f2'); g.addColorStop(.5, '#8f8a80'); g.addColorStop(1, '#4e4a44'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(50, 14, 46, 30); });
  env.mapping = THREE.EquirectangularReflectionMapping; const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromEquirectangular(env).texture; scene.environmentIntensity = .55; p.dispose();
}

// ───────── 讀取 Pascal 模型 ─────────
const WALL_Z = .8, loader = new GLTFLoader(), kit = {};
await Promise.all(Object.entries(window.PASCAL.models).map(async ([key, m]) => {
  const bin = Uint8Array.from(atob(m.glb), c => c.charCodeAt(0)).buffer, { scene: g } = await loader.parseAsync(bin, '');
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(g); g.updateMatrixWorld(true);
  if (m.anchors.top) body.position.set(-m.anchors.top[0], -m.anchors.top[1], WALL_Z - m.anchors.top[2]);
  if (m.anchors.root) body.position.set(...m.anchors.root.map(v => -v));
  for (const id of m.parts) { // 每個 part 自帶關節軸心，包一層方便轉動
    const o = g.getObjectByName('part_' + id); if (!o) continue;
    const pv = new THREE.Group(); pv.name = 'pv_' + id; pv.position.copy(o.position); o.parent.add(pv); pv.add(o); o.position.set(0, 0, 0);
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  kit[key] = { root, meta: m };
}));
const make = key => kit[key].root.clone(true);
const fold = j => { for (const [w, d] of [[j.wing_l, 1], [j.wing_r, -1]]) { w.rotation.order = 'YXZ'; w.rotation.set(-.12 * d, 1.42 * d, 1.15 * d); w.scale.setScalar(.86); } }, spread = (j, a) => { j.wing_l.rotation.set(a, 0, 0); j.wing_r.rotation.set(-a, 0, 0); j.wing_l.scale.setScalar(1); j.wing_r.scale.setScalar(1); };
const joints = o => { const j = {}; o.traverse(n => { if (n.name.startsWith('pv_')) j[n.name.slice(3)] = n; }); return j; };
await Promise.race([Promise.all(['900 60px "Noto Sans TC"', '900 60px "Noto Serif TC"'].map(f => document.fonts.load(f, '國術館早餐店抓漏'))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});

// ───────── 招牌 ─────────
const SANS = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', SERIF = '"Noto Serif TC","PMingLiU",serif', signMats = [];
const signMat = (w, h, draw) => { const t = canvasTex(w, h, draw), m = new THREE.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .2, roughness: .5 }); signMats.push(m); return m; };
const wide = [['國術館', '跌打損傷', '#fff8e4', '#c4211d', SERIF], ['早餐店', '蛋餅・豆漿', '#ffd21f', '#b3130f', SANS], ['抓漏', '壁癌・防水', '#1a56a8', '#ffffff', SANS], ['水電行', '馬桶不通', '#fffdf4', '#164f9e', SANS], ['牙醫', '預約看診', '#12805f', '#ffffff', SANS], ['家庭理髮', '洗・剪・燙', '#f6b7c6', '#8a1538', SERIF], ['補習班', '數學・英文', '#e2571e', '#fff6d8', SANS], ['五金行', '什麼都有', '#fff8e4', '#1f1a17', SANS], ['彩券行', '下一個就是你', '#c4211d', '#ffe14a', SERIF], ['鎖匠', '廿四小時', '#ffe14a', '#1f1a17', SANS]]
  .map(([a, b, bg, fg, f]) => signMat(912, 240, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = 'center'; const long = a.length > 3; x.font = `900 ${long ? 138 : 168}px ${f}`; x.fillText(a, w * .36, h * .53, w * .64); x.fillRect(w * .7, h * .16, 6, h * .68); x.font = `700 52px ${SANS}`; const half = Math.ceil(b.length / 2), rows = b.includes('・') ? b.split('・') : b.length > 4 ? [b.slice(0, half), b.slice(half)] : [b.slice(0, 2), b.slice(2)]; rows.forEach((r, i) => x.fillText(r, w * .85, h * (rows.length === 3 ? .22 + i * .29 : .33 + i * .37), w * .26)); }));
const tall = [['中醫診所', '#fff8e4', '#c4211d', SERIF], ['機車修理', '#1a56a8', '#ffe14a', SANS], ['卡拉ＯＫ', '#8a1f63', '#ffe9f4', SANS], ['牛肉麵', '#c4211d', '#ffe14a', SERIF], ['房屋出租', '#ffd21f', '#1f1a17', SANS], ['鐘錶眼鏡', '#12805f', '#fff', SERIF]]
  .map(([a, bg, fg, f]) => signMat(222, 780, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; const n = a.length; x.font = `900 ${n > 3 ? 158 : 178}px ${f}`; [...a].forEach((c, i) => x.fillText(c, w / 2, h * (i + .53) / n)); }));
const faceOf = (o, key, w, h, mat) => { const a = kit[key].meta.anchors.face, m = new THREE.Mesh(faceOf[key] ??= new THREE.PlaneGeometry(w, h), mat); m.position.set(...a); m.position.z += .012; o.children[0].add(m); return m; };

// ───────── 公寓立面（牆、門窗、腰線都讀 Pascal 場景）─────────
const DECK = .97, FRAME = 2.25, ROPE = 4.5; // 竹棚走道左右偏移、棚架半寬、衣服繩長度
const GAP = 2.35, FLOOR = window.PASCAL.facade[0].height, PERIOD = FLOOR * window.PASCAL.facade.length;
const tileTex = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#d7d2c6'; x.fillRect(0, 0, w, h); const nx = 4, ny = 10, tw = w / nx, th = h / ny; for (let r = 0; r < ny; r++) for (let c = -1; c <= nx; c++) { const v = 236 + Math.floor(Math.random() * 20); x.fillStyle = `rgb(${v},${v - 2},${v - 6})`; const ox = r % 2 ? tw / 2 : 0; x.fillRect(c * tw + ox + 2.5, r * th + 2.5, tw - 5, th - 5); } });
tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
const plaster = canvasTex(256, 512, (x, w, h) => { x.fillStyle = '#efeeea'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const X = Math.random() * w, L = 60 + Math.random() * 280, Y = Math.random() * h, g = x.createLinearGradient(0, Y, 0, Y + L); g.addColorStop(0, 'rgba(70,66,56,.16)'); g.addColorStop(1, 'rgba(70,66,56,0)'); x.fillStyle = g; x.fillRect(X, Y, 2 + Math.random() * 10, L); } });
plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping; plaster.repeat.set(.4, 1 / FLOOR);
const stain = canvasTex(128, 256, (x, w, h) => { for (let i = 0; i < 26; i++) { const X = Math.random() * w, L = h * rand(.3, 1), g = x.createLinearGradient(0, 0, 0, L); g.addColorStop(0, 'rgba(54,48,38,.2)'); g.addColorStop(1, 'rgba(54,48,38,0)'); x.fillStyle = g; x.fillRect(X, 0, rand(3, 14), L); } });
const std = (color, roughness = .8, metalness = 0, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const litGlass = std('#43535c', .12, .1, { emissive: '#ffc874', emissiveIntensity: 0 }), coolGlass = std('#3d5560', .1, .1, { emissive: '#cfe9ff', emissiveIntensity: 0 });
const matOf = { glassA: std('#4b6672', .08, .15), glassB: litGlass, glassC: coolGlass, alu: std('#aeb6b8', .35, .6), sill: std('#cfc8b8', .9), cloth: std('#d9d3c2', .95), louver: std('#c9cfd0', .4, .4), bars: std('#cdd4d6', .3, .75), band: std('#c7bda6', .9), stain: new THREE.MeshBasicMaterial({ map: stain, transparent: true, depthWrite: false }), pipe: std('#b9bdb8', .7), cord: std('#33373a', .8), roof: std('#a8a297', .95), tin: std('#3f8f6d', .5, .3), door: std('#6d4a34', .8) };
const wallMat = (c, tex) => matOf['wall' + c + (tex === tileTex)] ??= std(c, tex === tileTex ? .55 : .95, 0, { map: tex });
class Batch { constructor() { this.m = new Map(); }
  add(key, geo, x = 0, y = 0, z = 0, ry = 0) { let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (ry) g.rotateY(ry); g.translate(x, y, z); (this.m.get(key) ?? this.m.set(key, []).get(key)).push(g); }
  box(key, w, h, d, x, y, z) { this.add(key, new THREE.BoxGeometry(w, h, d), x, y, z); }
  group() { const g = new THREE.Group(); for (const [k, a] of this.m) { const mesh = new THREE.Mesh(merge(a), matOf[k]); mesh.receiveShadow = k !== 'stain'; mesh.castShadow = k === 'band' || k === 'sill' || k === 'bars'; if (k === 'stain') mesh.renderOrder = 1; g.add(mesh); } return g; } }
const opening = (b, o, x, y, z, n) => { // 一扇窗或門：窗框、玻璃、窗台、鐵窗、雨痕
  const f = .055, glass = ['glassA', 'glassB', 'glassA', 'glassC', 'glassB'][n % 5];
  if (o.kind === 'louvered') { b.box('cord', o.w, o.h, .02, x, y, z - .1); for (let i = 0; i < 5; i++) b.box('louver', o.w, .03, .09, x, y - o.h / 2 + (i + .5) * o.h / 5, z - .02); }
  else { b.box(glass, o.w, o.h, .02, x, y, z - .1); if (n % 3 !== 1) { const s = n % 2 ? 1 : -1; b.box('cloth', o.w * .36, o.h * .94, .012, x + s * o.w * .3, y, z - .085); }
    for (const s of [-1, 1]) { b.box('alu', f, o.h, .09, x + s * (o.w - f) / 2, y, z - .04); b.box('alu', o.w, f, .09, x, y + s * (o.h - f) / 2, z - .04); }
    b.box('alu', f, o.h, .06, x, y, z - .05); if (o.kind === 'door') b.box('alu', o.w, f, .05, x, y - o.h * .12, z - .05); }
  b.box('sill', o.w + .24, .07, .2, x, y - o.h / 2 - .035, z + .06);
  if (o.kind !== 'door') { b.box('sill', o.w + .3, .05, .34, x, y + o.h / 2 + .09, z + .15); b.add('stain', new THREE.PlaneGeometry(o.w + .3, 1.5), x, y - o.h / 2 - .82, z + .006); }
  if (n % 4 === 2 && o.kind !== 'louvered') { const c = Math.round(o.w / .16); for (let i = 0; i <= c; i++) b.box('bars', .018, o.h, .018, x - o.w / 2 + i * o.w / c, y, z + .05); for (const s of [-.33, 0, .33]) b.box('bars', o.w, .022, .022, x, y + s * o.h, z + .05); }
};
const stacks = [0, 1, 2].map(which => { // 0 主棟、1 左鄰、2 右鄰
  const b = new Batch(); let n = which * 3 + 1;
  window.PASCAL.facade.forEach((lv, li) => { const y0 = li * FLOOR - PERIOD;
    lv.walls.forEach(w => { const [x1, z1] = w.start, [x2, z2] = w.end, L = Math.hypot(x2 - x1, z2 - z1), across = Math.abs(x2 - x1) > .01;
      const own = across ? (x2 <= -4.8 ? 1 : x1 >= 4.8 ? 2 : 0) : 0; if (own !== which) return;
      const tex = !across || which === 1 ? plaster : tileTex, key = 'wall' + w.color + (tex === tileTex); wallMat(w.color, tex);
      if (!across) { b.add(key, new THREE.PlaneGeometry(L, w.height), (x1 > 0 ? -1 : 1) * w.thickness / 2 + x1, y0 + w.height / 2, (z1 + z2) / 2, x1 > 0 ? -Math.PI / 2 : Math.PI / 2); b.add(key, new THREE.PlaneGeometry(w.thickness, w.height), x1, y0 + w.height / 2, Math.max(z1, z2)); return; }
      const s = new THREE.Shape([[0, 0], [L, 0], [L, w.height], [0, w.height]].map(p => new THREE.Vector2(...p)));
      for (const o of w.openings) { const h = new THREE.Path(), [a, c, d, e] = [o.x - o.w / 2, o.y - o.h / 2, o.x + o.w / 2, o.y + o.h / 2]; h.moveTo(a, c); h.lineTo(a, e); h.lineTo(d, e); h.lineTo(d, c); h.closePath(); s.holes.push(h); }
      const zf = z1 + w.thickness / 2; b.add(key, new THREE.ExtrudeGeometry(s, { depth: w.thickness, bevelEnabled: false }), x1, y0, z1 - w.thickness / 2);
      for (const o of w.openings) opening(b, o, x1 + o.x, y0 + o.y, zf, n++);
      b.box('band', L, .1, .1, (x1 + x2) / 2, y0 + .05, zf + .05); });
    if (which === 0) for (const p of lv.slabs) { const xs = p.polygon.map(q => q[0]), zs = p.polygon.map(q => q[1]); b.box('band', Math.max(...xs) - Math.min(...xs), p.thickness, Math.max(...zs) - Math.min(...zs), 0, y0 + p.elevation - p.thickness / 2, (Math.max(...zs) + Math.min(...zs)) / 2); } });
  const px = [[-4.42, 4.42], [-5.3], [8.7]][which], pz = [.24, -1.2, -.6][which];
  for (const x of px) { b.add('pipe', new THREE.CylinderGeometry(.07, .07, PERIOD, 10), x, -PERIOD / 2, pz); for (let i = 0; i < 10; i++) b.box('cord', .19, .04, .19, x, -i * 1.6 - .8, pz); }
  const one = b.group(), copies = [0, 1, 2, 3].map(i => i ? one.clone() : one); const top = [0, -2.2, 2.7][which];
  // 鄰棟掛一些真的 Pascal 物件
  if (which) copies.forEach((c, i) => { const cx = which === 1 ? -7.3 : 7, z = which === 1 ? -1.3 : -.7;
    [['ac_unit', cx - .9, -2.6], ['cage', cx + 1.05, -7.9], ...(which === 1 ? [['trellis', cx - 1, -10.9], ['pots', cx + .9, -13.6]] : [])].forEach(([k, x, y]) => { const o = make(k); o.position.set(x, y - (which === 2 ? 1.1 : 0), z); o.scale.setScalar(.92); c.add(o); });
    if (which === 2) for (let t = 0; t < 3; t++) { const o = make('bamboo'); o.position.set(7.05, -10.6 - t * GAP, z - .02); joints(o).deck.position.x += (t % 2 ? -1 : 1) * DECK; o.scale.set(.94, 1, .9); c.add(o); } else { const o = make('clothes_rope'); o.position.set(-8.95, -3.2, z); c.add(o); }
    const s = make('sign_vertical'); s.position.set(which === 1 ? -5.6 : 5.7, -7 - which, z + .75); faceOf(s, 'sign_vertical', .74, 2.6, tall[(i * 2 + which) % tall.length]); c.add(s); });
  copies.forEach(c => scene.add(c)); return { copies, top };
});
{ // 頂樓：女兒牆、鐵皮加蓋、水塔、小耳朵
  const b = new Batch(); b.box('roof', 9.8, .5, .3, 0, .25, 0); b.box('roof', 9.8, .1, .42, 0, .54, 0); b.box('roof', 9.8, .1, 4, 0, -.06, -2);
  b.box('tin', 3.5, .1, 2.6, 2.5, 2.55, -1.7); b.box('door', .8, 1.8, .06, 3.4, .9, -.72); const pk = 'wall#e8dfc8false'; wallMat('#e8dfc8', plaster); b.box(pk, 3.1, 2.5, 2, 2.5, 1.25, -1.75); b.box('glassA', .9, .7, .05, 1.9, 1.5, -.74); b.box('alu', 1, .05, .08, 1.9, 1.87, -.73); b.box('alu', 1, .05, .08, 1.9, 1.13, -.73);
  b.box('roof', 5.1, .4, .3, -7.35, -2, -1.4); b.box('roof', 4.5, .4, .3, 7.05, 2.9, -.8);
  const g = b.group(); g.children.forEach(m => m.castShadow = true); scene.add(g);
  const put = (k, x, y, z, s = 1, ry = 0) => { const o = make(k); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry; scene.add(o); return o; };
  put('water_tower', -2.7, 0, -1.5, .92); put('antenna', 3.3, 2.6, -1.7, .8, .5); put('water_tower', -7.6, -2.1, -3, .8); put('antenna', 6.6, 3, -1.2, .9, -.5);
}
const poles = [-1, 1].flatMap(s => [0, 1, 2, 3].map(i => { const o = make('utility_pole'); o.position.x = s * 10.7; o.position.z = 1.2; scene.add(o); return { o, i, s }; }));
{ // 遠景：山、公寓天際線（跟著鏡頭走，只露在兩側）
  var skyline = new THREE.Mesh(new THREE.PlaneGeometry(90, 26), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, map: canvasTex(2048, 592, (x, w, h) => {
    const hill = (c, y, a, f, p) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 8) x.lineTo(i, y - Math.sin(i * f + p) * a - Math.sin(i * f * 2.7 + p) * a * .35); x.lineTo(w, h); x.fill(); };
    hill('#8fb9b4', 210, 70, .0042, 1); hill('#6fa294', 280, 46, .006, 3);
    for (const [c, win, y, k] of [['#b9c4c4', '#96a6aa', 330, 90], ['#d0c6b4', '#a59d90', 400, 70]]) for (let i = 0; i < w;) { const W = 40 + Math.random() * 80, H = h - y + (Math.random() - .4) * k; x.fillStyle = c; x.fillRect(i, h - H, W, H); x.fillStyle = '#4d8f79'; if (Math.random() < .4) x.fillRect(i + 4, h - H - 12, W * .6, 12); x.fillStyle = '#dfe7e8'; if (Math.random() < .4) x.fillRect(i + W * .65, h - H - 22, 14, 20); x.fillStyle = win; for (let a = 8; a < W - 10; a += 16) for (let d = 12; d < H; d += 20) x.fillRect(i + a, h - H + d, 9, 10); i += W + Math.random() * 14; } }) }));
  skyline.position.z = -34; skyline.renderOrder = -1; scene.add(skyline);
}

// ───────── 平台種類 ─────────
const KINDS = {
  balcony: { hw: 1.46, w: 24, from: 0, name: '陽台', tip: '安全補一格' }, cage: { hw: 1.1, w: 19, from: 0, name: '白鐵窗', tip: '安全但窄' },
  ac_unit: { hw: 1, w: 16, from: 1, name: '室外機', tip: '會把你推走', push: 1.9 }, trellis: { hw: 1.36, w: 12, from: 1, name: '花棚', tip: '彈起來' },
  pots: { hw: 1.1, w: 10, from: 1, name: '盆栽架', tip: '補兩格體力' }, sign: { hw: 1.2, w: 13, from: 3, name: '招牌', tip: '踩久會掉' },
  bamboo: { hw: 1.15, w: 9, from: 3, name: '竹棚', tip: '竹竿會滑腳', grip: 11 },
  spikes: { hw: 1.06, w: 14, from: 2, name: '防盜刺', tip: '扣四格體力', bad: true } };
const HP = 10, HALF = 4.32, G = 23, LINE = .78; // LINE：吊籠底部離畫面上緣的距離
const RULE = { goal: [20, 48], back: [2.5, .6], v: 4.5, wait: 2, safe: 1.4, grab: 2, knock: 5, net: 2 }; // 兩人玩：小偷要逃的樓層、警察回吊籠的秒數（[橫式, 直式手機]，畫面越高越靠近後者）；警察的跑速、起跑等待；小偷掙脫後的安全秒數、每抓一把扣幾格、掙脫的衝力、掉進救生網扣幾格
const SOLO = { from: 10, to: 35, v: [3.7, 4.5], back: [4.5, 2.5], think: [.24, .12], rush: .5, net: 2 }; // 一人玩的電腦警察：隨樓層（from→to）變強的跑速、回吊籠秒數、反應間隔；rush：過 10 樓後多加的下降速度；net：掉進救生網扣幾格
// 贓物：隨機放在平台上，偷到一件補回 gain 格；體力滿的時候先存著（最多 keep 件），下次被警察抓到就拿它抵。rate：每個平台出現的機率 [一人玩, 兩人玩]
const LOOT = { rate: [.26, .2], gain: 2, keep: 3 }, GOODS = { loot_slippers: { name: '藍白拖', w: 20 }, loot_piggy: { name: '小豬撲滿', w: 20 }, loot_packet: { name: '紅包', w: 20 }, loot_cooker: { name: '電鍋', w: 18 }, loot_tv: { name: '電視', w: 12 }, loot_gold: { name: '金項鍊', w: 10 } };
let ropes = [], ropeHint = true, lootHint = true;
let plats = [], birds = [], drops = [], S = null, state = 'menu', nightT = 0;
const poopOn = (p, lx) => { if (p.poops.length > 1 || p.kind === 'spikes') return; const m = make('poop'); m.position.set(lx + p.off, p.kind === 'trellis' ? .03 : .004, WALL_Z); m.rotation.y = rand(0, 6); m.scale.setScalar(rand(1.15, 1.4)); p.o.add(m); p.poops.push({ x: lx, m, cool: 0 }); };
const glintTex = canvasTex(64, 64, (x, w) => { x.translate(w / 2, w / 2); x.fillStyle = '#fff6c8'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? 5 : 31; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); }), glintMat = new THREE.SpriteMaterial({ map: glintTex, toneMapped: false, depthWrite: false });
const goods = id => { const o = make(id); if (id === 'loot_packet') faceOf(o, id, .2, .2, fuMat); if (id === 'loot_tv') faceOf(o, id, .8, .455, newsMat); return o; };
const fuMat = signMat(128, 128, (x, w, h) => { x.fillStyle = '#a31512'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd34a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 112px ${SERIF}`; x.fillText('福', w / 2, h * .54); });
const newsMat = signMat(512, 292, (x, w, h) => { x.fillStyle = '#1a56a8'; x.fillRect(0, 0, w, h); x.fillStyle = '#c4211d'; x.fillRect(0, 0, w, 84); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 60px ${SANS}`; x.fillText('新聞快報', w / 2, 45); x.fillStyle = '#ffe14a'; x.font = `900 92px ${SANS}`; x.fillText('小偷在逃', w / 2, 192, w - 40); });
function putLoot(p, id) { // 避開大便和停著的鳥；彈人的花棚與防盜刺不放
  if (p.k.bad || p.kind === 'trellis' || p.loot) return; id ??= (() => { let n = Object.values(GOODS).reduce((a, g) => a + g.w, 0) * Math.random(); for (const [k, g] of Object.entries(GOODS)) if ((n -= g.w) <= 0) return k; return 'loot_slippers'; })();
  const lim = p.k.hw - .4; for (let i = 0; i < 12; i++) { const x = rand(-lim, lim); if (Math.abs(p.x + x) > 4 || p.poops.some(q => Math.abs(q.x - x) < .55) || birds.some(b => b.perch === p && Math.abs(b.x - p.x - x) < .5)) continue;
    const o = goods(id), glint = new THREE.Sprite(glintMat); glint.position.set(.24, .56, .3); o.add(glint); o.position.set(x + p.off, .02, WALL_Z); p.o.add(o); p.loot = { id, o, x, glint, t: rand(0, 6) }; return; } }
function addPlat(kind, x, y, extra = true, off = 0) { // off：走道相對棚架中心的偏移
  const k = KINDS[kind], o = make(kind); o.position.set(x - off, y, 0); scene.add(o);
  const p = { kind, k, x, y, o, off, j: joints(o), poops: [], used: false, dir: Math.random() < .5 ? -1 : 1, t: -1, sag: 0, on: true, perched: [] };
  if (kind === 'sign') faceOf(o, 'sign', 2.28, .6, pickOf(wide));
  if (kind === 'bamboo') { p.deckY = p.j.deck.position.y; p.j.deck.position.x += off; }
  if (extra && !k.bad && kind !== 'trellis') { const r = Math.random(); if (r < .24) poopOn(p, rand(-k.hw + .3, k.hw - .3)); if (r > .2 && r < .34) { const pig = Math.random() < .5; for (let i = 0; i < (pig ? 1 : 3); i++) { const b = addBird(pig ? 'pigeon' : 'sparrow', x + rand(-k.hw + .25, k.hw - .25), y, 0); b.perch = p; b.dir = Math.random() < .5 ? -1 : 1; } } }
  plats.push(p); return p;
}
// 衣服繩：掛在剛生成的平台正上方，穿過上面兩排的空隙
function addRope(p) {
  const top = p.y + ROPE + .85, bot = top - ROPE; for (let i = 0; i < 10; i++) { const x = p.x + rand(-p.k.hw + .2, p.k.hw - .2); if (Math.abs(x) > 4) continue;
    if (plats.some(q => q !== p && q.y > bot - .5 && q.y < top + 1.2 && Math.abs(x - (q.x - q.off)) < (q.kind === 'bamboo' ? FRAME : q.k.hw) + .42)) continue;
    const o = make('clothes_rope'); o.position.set(x, top, 0); scene.add(o); ropes.push({ o, x, top, bot, ang: 0, vel: 0 }); return true; } return false;
}
const lootRate = () => LOOT.rate[S.ps.length - 1];
function nextPlat() {
  if (S.scaf) { const c = S.scaf, y = plats[plats.length - 1].y - GAP; c.side *= -1; const t = addPlat('bamboo', c.x + c.side * DECK, y, true, c.side * DECK); if (Math.random() < lootRate()) putLoot(t); if (!c.n++) t.j.frame.scale.y = .57; /* 最上層做矮，免得卡到上一個平台 */ if (--c.left <= 0) S.scaf = null; return; } // 竹棚一次連好幾層，左右交錯
  const last = plats[plats.length - 1], depth = -last.y / FLOOR, pool = Object.entries(KINDS).filter(([id, k]) => depth >= k.from && !(id === 'bamboo' && S.ropeGap > 0 && S.ropeGap < 2) && !(k.bad && last.k.bad) && !(id === last.kind && id !== 'balcony'));
  let sum = pool.reduce((a, [id, k]) => a + k.w + (k.bad ? Math.min(12, depth * .25) : 0), 0) * Math.random(), kind = 'balcony';
  for (const [id, k] of pool) { sum -= k.w + (k.bad ? Math.min(12, depth * .25) : 0); if (sum <= 0) { kind = id; break; } }
  if (kind === 'bamboo') { S.scaf = { x: rand(-1.95, 1.95), side: Math.random() < .5 ? -1 : 1, n: 0, left: 3 + Math.floor(Math.random() * 3) }; return nextPlat(); }
  const lim = HALF - KINDS[kind].hw + .12; let x; for (let i = 0; i < 12; i++) { x = rand(-lim, lim); const d = Math.abs(x - last.x); if (d > 1.3 && d < 4.6) break; }
  const p = addPlat(kind, x, last.y - GAP - rand(-.12, .25), depth > 2.5); if (depth > 1 && Math.random() < lootRate()) putLoot(p);
  if (--S.ropeGap <= 0 && !p.k.bad && kind !== 'trellis' && kind !== 'sign' && addRope(p)) S.ropeGap = 2 + Math.floor(Math.random() * 4);
}

// ───────── 鳥 ─────────
function addBird(type, x, y, vx, vy = 0) { const o = make(type); o.scale.setScalar(type === 'pigeon' ? 1.05 : 1.15); const b = { type, o, j: joints(o), x, y, vx, vy, dir: Math.sign(vx) || 1, t: rand(0, 9), perch: null, poopAt: null, warned: false }; o.position.set(x, y, WALL_Z); scene.add(o); birds.push(b); return b; }
function spawnPigeon() { const s = Math.random() < .5 ? -1 : 1, b = addBird('pigeon', -s * (view.halfW + 1), S.cam + lerp(view.top - 1.6, 0, Math.random() * .8), s * rand(2.6, 3.6)); b.poopAt = clamp(pickOf(S.ps).x + rand(-1.6, 1.6), -4, 4); b.z = WALL_Z + .1; }
function spawnSparrows() { const s = Math.random() < .5 ? -1 : 1, y = S.cam + rand(-2.5, 2.5); for (let i = 0; i < 5; i++) addBird('sparrow', -s * (view.halfW + 1 + i * .5 + rand(0, .3)), y + rand(-.6, .6), s * rand(4.6, 5.6)).z = WALL_Z + rand(.3, 1.2); sfx.chirp(); }
const flee = (b, p = S.ps[0]) => { b.perch = null; b.vx = (b.x < p.x ? -1 : 1) * rand(2.4, 4); b.vy = rand(2.6, 4); b.dir = Math.sign(b.vx); b.z = rand(1, 2); };

// ───────── 角色 ─────────
const TAG = [['1P', '#ffc91f', '#1f1a17'], ['2P', '#2f8ae8', '#ffffff']].map(([t, bg, fg]) => canvasTex(128, 80, (x, w, h) => { x.fillStyle = '#1f1a17'; x.beginPath(); x.roundRect(4, 2, 120, 62, 14); x.fill(); x.beginPath(); x.moveTo(50, 60); x.lineTo(78, 60); x.lineTo(64, 78); x.fill(); x.fillStyle = bg; x.beginPath(); x.roundRect(9, 7, 110, 52, 10); x.fill(); x.fillStyle = fg; x.font = `900 44px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 64, 35); }));
const actor = key => { const root = new THREE.Group(), body = make(key), J = joints(body), mats = [], poop = make('poop'); root.add(body); scene.add(root);
  body.traverse(o => { if (o.isMesh) mats.push(o.material = o.material.clone()); }); poop.scale.setScalar(.95); poop.position.set(0, .4, -.02); poop.visible = false; J.head.add(poop);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, toneMapped: false, map: TAG[0] })); tag.scale.set(.5, .3125, 1); tag.position.y = 1.56; tag.renderOrder = 5; root.add(tag);
  return { root, body, J, mats, poop, tag }; };
const cast = { thief: actor('thief'), cop: actor('police') };
const extra = () => { const o = make('police'); return { o, j: joints(o) }; };
// 警察吊籠：取代天花板，三個警察探出身子抓人
const ceiling = make('gondola'), lamps = joints(ceiling), lampMats = ['lamp_r', 'lamp_b'].map(k => { const a = []; lamps[k].traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive.copy(o.material.color); a.push(o.material); } }); return a; }); scene.add(ceiling);
const gondolaMat = signMat(2048, 54, (x, w, h) => { x.fillStyle = '#f6f7f5'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f5fb8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 44px ${SANS}`; for (let i = 0; i < 6; i++) { const c = w * (i + .5) / 6; x.fillText('警　察', c, h * .54); for (let k = 0; k < 3; k++) { x.beginPath(); const q = c + w / 12 - 34 + k * 24; x.moveTo(q, h - 8); x.lineTo(q + 14, 8); x.lineTo(q + 26, 8); x.lineTo(q + 12, h - 8); x.fill(); } } }); faceOf(ceiling, 'gondola', 9.4, .25, gondolaMat);
const actors = () => S.ai ? [...S.ps, S.ai] : S.ps, grade = k => lerp(...SOLO[k], clamp((S.floor - SOLO.from) / (SOLO.to - SOLO.from), 0, 1));
const crew = [-3.05, 0, 3.05].map(x => { const c = extra(); c.x = c.home = x; c.o.position.set(x, -.14, WALL_Z + .2); c.j.leg_l.visible = c.j.leg_r.visible = false; ceiling.add(c.o); return c; });
// 救生網：小偷掉出畫面時，兩個警察拉著網子上來接
const net = make('rescue_net'), netMesh = joints(net).mesh; net.visible = false; scene.add(net);
for (const s of [-1, 1]) { const c = extra(); c.o.position.set(s * 1.36, -.8, WALL_Z); c.o.rotation.y = -s * 1.15; c.j.arm_l.rotation.x = c.j.arm_r.rotation.x = -1.5; net.add(c.o); }

// ───────── 粒子 ─────────
const PN = 140, pmesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .07), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PN), parts = Array.from({ length: PN }, () => ({ life: 0 })); pmesh.frustumCulled = false; scene.add(pmesh);
{ const c = new THREE.Color('#fff'); for (let i = 0; i < PN; i++) pmesh.setColorAt(i, c); } let pi = 0; const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), C = new THREE.Color();
const puff = (x, y, colors, n = 10, sp = 2.4, up = 2, sc = 1) => { for (let i = 0; i < n; i++) { const q = parts[pi = (pi + 1) % PN]; Object.assign(q, { x: x + rand(-.3, .3), y, z: WALL_Z + rand(-.2, .4), vx: rand(-sp, sp), vy: rand(.3, up), g: 6, life: rand(.4, .9), r: rand(0, 6), sc }); pmesh.setColorAt(pi, C.set(pickOf(colors))); } pmesh.instanceColor.needsUpdate = true; };

// ───────── 聲音（全部即時合成）─────────
let AC = null, muted = false; try { muted = localStorage.getItem('xpy-mute') === '1'; } catch { }
const tone = (f1, f2, d, type = 'sine', v = .16, at = 0) => { if (!AC || muted) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); };
const noise = (d, f, v = .2, q = 1) => { if (!AC || muted) return; const n = AC.sampleRate * d, b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = AC.createBufferSource(), w = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; w.type = 'bandpass'; w.frequency.value = f; w.Q.value = q; g.gain.value = v; s.connect(w).connect(g).connect(AC.destination); s.start(); };
const sfx = { steal: () => { tone(1180, 1180, .06, 'square', .04); tone(1570, 1570, .2, 'triangle', .14, .06); }, cloth: () => { noise(.22, 1100, .22, .7); tone(260, 190, .16, 'triangle', .07); }, bamboo: () => { tone(430, 330, .07, 'triangle', .24); tone(690, 610, .05, 'sine', .1, .02); tone(210, 175, .22, 'sawtooth', .022, .06); }, land: () => { tone(170, 90, .09, 'triangle', .2); noise(.05, 700, .12); }, metal: () => { tone(920, 780, .16, 'square', .035); tone(1510, 1400, .2, 'sine', .07); }, hum: () => { tone(120, 95, .25, 'sawtooth', .07); noise(.12, 300, .15); }, boing: () => tone(190, 620, .28, 'sine', .22), heal: () => { tone(660, 660, .1, 'sine', .12); tone(990, 990, .16, 'sine', .12, .09); }, hurt: () => { tone(520, 160, .26, 'sawtooth', .13); noise(.12, 1800, .16); }, creak: () => tone(320, 210, .34, 'sawtooth', .06), slip: () => tone(420, 1500, .34, 'sine', .15), splat: () => { noise(.12, 480, .4, .8); tone(240, 90, .1, 'sine', .15); }, coo: () => { tone(300, 380, .14, 'sine', .1); tone(380, 280, .24, 'sine', .1, .15); }, chirp: () => { for (let i = 0; i < 4; i++) tone(3000 + Math.random() * 700, 3900, .055, 'sine', .035, i * .085); }, siren: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 620 : 830, i % 2 ? 610 : 820, .2, 'triangle', .09, i * .21); }, whistle: () => { for (let i = 0; i < 5; i++) tone(2350 + (i % 2) * 260, 2350 + (i % 2) * 260, .05, 'square', .03, i * .05); }, bump: () => { tone(210, 120, .1, 'triangle', .22); noise(.06, 420, .2); }, win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 3 ? .4 : .13, 'triangle', .17, i * .12)); }, over: () => { [440, 392, 330, 220].forEach((f, i) => tone(f, f * .97, .26, 'triangle', .16, i * .2)); } };
const pop = (text, x, y, cls = '') => { const v = V.set(x, y, WALL_Z).project(camera), b = document.createElement('b'); b.textContent = text; b.className = cls; b.style.left = clamp((v.x + 1) * 50, 8, 92) + '%'; b.style.top = (1 - v.y) * 50 + '%'; $('pops').append(b); setTimeout(() => b.remove(), 950); };

// ───────── 鏡頭 ─────────
const view = { top: 5, bot: -5, halfW: 5 }; const TILT = 2.3;
let menuRel = 2; const ROOF = .59;
function layout() { const w = innerWidth, h = innerHeight, asp = w / h, tan = Math.tan(camera.fov * Math.PI / 360); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = asp; view.dist = Math.max(5.7 / tan, 4.95 / asp / tan); camera.updateProjectionMatrix(); aim(0);
  const at = ny => { V.set(0, ny, .5).unproject(camera).sub(camera.position); return camera.position.y + V.y * (WALL_Z - camera.position.z) / V.z; }; view.top = at(1 - 2 * 88 / h); view.bot = at(-1); view.halfW = view.dist * tan * asp; const n = document.querySelector('#menu .note').getBoundingClientRect(); if (n.height) menuRel = at(1 - 2 * (n.top - 14) / h); $('goal').textContent = Math.round(lerp(...RULE.goal, tallness())); if (state === 'menu' && S) S.cam = ROOF - menuRel; }
function aim(y, shake = 0) { camera.position.set(shake, y + TILT, WALL_Z + view.dist); camera.lookAt(shake * .4, y, WALL_Z); camera.updateMatrixWorld(); }
addEventListener('resize', layout);

const skies = [['#4fa9dc', '#d9eef2', '#fff0d2', 3, 1.5, 0], ['#5b6fb0', '#ffb27a', '#ffb070', 2.5, 1.15, .45], ['#12183a', '#4a4478', '#93a8e8', .95, .8, 1]].map(([a, b, c, i, h, n]) => ({ a: new THREE.Color(a), b: new THREE.Color(b), c: new THREE.Color(c), i, h, n })), sa = new THREE.Color(), sb = new THREE.Color();
let skyKey = -1; function setSky(depth) { const cyc = (depth % 90) / 30, i = Math.floor(cyc), f = clamp((cyc - i - .55) / .45, 0, 1), A = skies[i], B = skies[(i + 1) % 3], key = i + f; if (Math.abs(key - skyKey) < .004) return; skyKey = key;
  sun.color.lerpColors(A.c, B.c, f); sun.intensity = lerp(A.i, B.i, f); hemi.intensity = lerp(A.h, B.h, f); nightT = lerp(A.n, B.n, f); scene.environmentIntensity = lerp(.55, .2, nightT); signMats.forEach(m => m.emissiveIntensity = lerp(.18, .95, nightT)); litGlass.emissiveIntensity = nightT * 1.1; coolGlass.emissiveIntensity = nightT * .7; skyline.material.color.setScalar(lerp(1, .32, nightT));
  sa.lerpColors(A.a, B.a, f); sb.lerpColors(A.b, B.b, f); document.body.style.background = `linear-gradient(${sa.getStyle()},${sb.getStyle()})`; }

// ───────── 流程 ─────────
let best = 0; try { best = +localStorage.getItem('xpy-best') || 0; } catch { }
document.querySelectorAll('.bars').forEach(b => b.innerHTML = '<i></i>'.repeat(HP));
let mode = 1, wins = [0, 0], round = 0; const lifeEl = [$('life1'), $('life2')];
const player = (i, x, cop) => ({ i, cop, x, y: ROOF, vx: 0, vy: 0, z: .06, on: null, face: cop ? -1 : 1, slip: 0, slipDir: 1, hurt: 0, mess: 0, thru: 0, run: 0, air: 0, rope: null, let: 0, held: 0, d0: 0, stun: 0, safe: 0, wait: cop ? RULE.wait : 0, lift: false, hp: HP, out: null });
const wipe = () => { ropes.forEach(q => scene.remove(q.o)); ropes = []; plats.forEach(p => scene.remove(p.o)); birds.forEach(b => scene.remove(b.o)); drops.forEach(d => scene.remove(d.o)); plats = []; birds = []; drops = []; };
const tallness = () => clamp(((view.top - view.bot) / 10.4 - 1) / .8, 0, 1);
function reset(n = 1) { wipe(); const t = n > 1 ? round % 2 : 0, th = player(t, n > 1 ? -.9 : -.35, false), cop = player(1 - t, n > 1 ? .9 : .5, true); S = { cam: ROOF - menuRel, t: 0, drop: 3.2, floor: 0, win: null, net: null, goal: Math.round(lerp(...RULE.goal, tallness())), back: lerp(...RULE.back, tallness()), bag: [], stolen: 0, taken: 0, shake: 0, pigeon: 2.5, sparrow: 7, scaf: null, ropeGap: 4, th, cop: n > 1 ? cop : null, ai: n > 1 ? null : cop, ps: n > 1 ? [th, cop].sort((a, b) => a.i - b.i) : [th], get p() { return this.th; } };
  const a = addPlat('balcony', 0, -2.2, false); a.used = 3; while (plats[plats.length - 1].y > S.cam + view.bot - 5.6) nextPlat(); const eaves = { on: true, roof: true }, b = addBird('pigeon', -1.95, ROOF, 0); b.perch = eaves; for (const x of [1.75, 2.05, 2.5]) { const s = addBird('sparrow', x, ROOF, 0); s.perch = eaves; s.dir = -1; } hud(); }
function hud() { const two = S.ps.length > 1; $('floor').textContent = two ? Math.max(0, S.goal - S.floor) : S.floor; $('verb').textContent = two ? '還剩' : '已逃'; lifeEl[1].hidden = !two;
  S.ps.forEach((p, i) => { const el = lifeEl[i], q = c => el.querySelector(c), n = p.cop ? HP - S.th.hp : p.hp; q('.bars').classList.toggle('cop', p.cop); [...q('.bars').children].forEach((b, k) => b.classList.toggle('on', k < n)); q('.role').textContent = two ? p.cop ? '警察' : '小偷' : ''; q('.lab').textContent = p.cop ? '逮捕進度' : '體力'; q('.bag').innerHTML = p.cop ? '' : S.bag.map(id => `<img alt="${GOODS[id].name}" src="${GOODS[id].img}">`).join(''); q('.sub').textContent = two ? `${wins[i]} 勝` : best ? `最佳 ${best} 樓` : ''; }); }
function start(n = mode, next = false) { mode = n; round = next ? round + 1 : 0; if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { } AC?.resume?.(); reset(n); ptr.clear(); lifeEl.forEach(e => e.classList.remove('hit')); state = 'play'; S.th.vy = 5; S.th.air = .1; sfx.siren(); for (const i of ['menu', 'over', 'pause']) $(i).hidden = true; $('hud').hidden = false; document.body.classList.add('play'); document.body.classList.toggle('two', n > 1); $('view').focus({ preventScroll: true }); if (n > 1) { draw(0); for (const p of S.ps) pop(`${p.i + 1}P ${p.cop ? '警察' : '小偷'}`, p.x * 1.5, p.y + 1.7); } }
const again = () => start(mode, true);
function toMenu() { state = 'menu'; wins = [0, 0]; round = 0; reset(); for (const i of ['hud', 'over', 'pause']) $(i).hidden = true; $('menu').hidden = false; document.body.classList.remove('play', 'two'); layout(); $(mode > 1 ? 'start2' : 'start').focus(); }
function finish() { state = 'over'; const two = S.ps.length > 1, th = S.th, fell = th.out && th.y < S.cam + view.bot;
  S.net = null; if (fell) S.net = { t: 0, x: clamp(th.x, -2.7, 2.7), y: -1e3, hits: 0, dip: 0 }; if (th.out) sfx.siren();
  if (two) { const w = S.win = th.out ? S.cop : th; wins[w.i]++; sfx.win(); pop(w.cop ? '抓到了！' : '逃走了！', w.x, w.y + 1.9, 'good'); $('why').textContent = `${w.i + 1}P ${w.cop ? '抓到小偷了！' : '小偷逃走了！'}`; $('rec').textContent = w.cop ? `小偷${th.out}，只差 ${S.goal - S.floor} 樓` : `連逃 ${S.goal} 樓，警察下一場再加油`; $('win1').textContent = wins[0]; $('win2').textContent = wins[1]; }
  else { S.win = S.ai; sfx.over(); const rec = S.floor > best; if (rec) { best = S.floor; try { localStorage.setItem('xpy-best', best); } catch { } } $('why').textContent = th.out; $('score').textContent = S.floor; $('rec').textContent = rec && best ? '破紀錄了！里長決定加裝監視器。' : `最佳紀錄 ${best} 樓`; }
  $('haul').textContent = !S.stolen ? '一件都沒偷到' : `偷到 ${S.stolen} 件` + (S.taken ? `，被搶回 ${S.taken} 件` : '') + (th.out ? '，最後全數歸還失主' : '');
  $('solo').hidden = two; $('duel').hidden = !two; $('again').textContent = two ? `下一場換 ${S.cop.i + 1}P 當小偷` : '再逃一次'; hud(); const now = S; setTimeout(() => { if (state === 'over' && S === now) { $('over').hidden = false; $('again').focus(); document.body.classList.remove('play'); } }, 1500); }
function pause(on) { if (on && state === 'play') { state = 'pause'; $('pause').hidden = false; $('resume').focus(); } else if (!on && state === 'pause') { state = 'play'; $('pause').hidden = true; last = 0; $('view').focus({ preventScroll: true }); } }
function hurt(p, n, why) { p.hp = Math.max(0, p.hp - n); p.hurt = .7; S.shake = calm ? 0 : .25; sfx.hurt(); pop(`−${n}`, p.x, p.y + 1.5, 'bad'); const el = lifeEl[p.i]; el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); hud(); if (p.hp <= 0) p.out = why; }
const heal = (p, n) => { if (p.hp < HP) { p.hp = Math.min(HP, p.hp + n); hud(); } };
function slip(p, dir) { p.slip = .8; p.slipDir = dir; p.vx = dir * 6.6; sfx.slip(); pop('滑！', p.x, p.y + 1.5); puff(p.x, p.y + .05, ['#fff', '#e9ead9'], 8, 2, 1.6); }

const keys = {}; const ptr = new Map();
const held = (r, l) => (keys[r] ? 1 : 0) - (keys[l] ? 1 : 0);
const input = p => { if (p === S.ai) return p.dir || 0; const two = S.ps.length > 1; let d = two ? p.i ? held('ArrowRight', 'ArrowLeft') : held('KeyD', 'KeyA') : clamp(held('ArrowRight', 'ArrowLeft') + held('KeyD', 'KeyA'), -1, 1); if (!d) for (const q of ptr.values()) if (!two || q.i === p.i) d = q.d; return d; };
addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code) && state === 'play') e.preventDefault(); keys[e.code] = true; if (e.repeat) return; if (e.code === 'KeyP' || e.code === 'Escape') pause(state === 'play'); if (e.code === 'KeyM') mute(); if ((e.code === 'Enter' || e.code === 'Space') && document.activeElement?.tagName !== 'BUTTON') { if (state === 'menu' || (state === 'over' && !$('over').hidden)) { e.preventDefault(); state === 'over' ? again() : start(); } else if (state === 'pause') { e.preventDefault(); pause(false); } } });
addEventListener('keyup', e => { keys[e.code] = false; });
const touch = (e, i) => { const two = S.ps.length > 1, k = e.clientX / innerWidth; i ??= two && k >= .5 ? 1 : 0; return { i, d: k < (two ? .25 + i * .5 : .5) ? -1 : 1 }; }; // 按下時決定是誰的手指，滑動時不換人
$('view').addEventListener('pointerdown', e => { ptr.set(e.pointerId, touch(e)); try { $('view').setPointerCapture(e.pointerId); } catch { } }); $('view').addEventListener('pointermove', e => ptr.has(e.pointerId) && ptr.set(e.pointerId, touch(e, ptr.get(e.pointerId).i)));
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => ptr.delete(e.pointerId));
addEventListener('blur', () => { for (const k in keys) keys[k] = false; ptr.clear(); }); document.addEventListener('visibilitychange', () => document.hidden && pause(true)); addEventListener('contextmenu', e => e.preventDefault());
const mute = () => { muted = !muted; try { localStorage.setItem('xpy-mute', muted ? '1' : '0'); } catch { } paintMute(); }, paintMute = () => { $('wave').setAttribute('d', muted ? 'M17 9.5l5 5M22 9.5l-5 5' : 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12'); $('mute').setAttribute('aria-pressed', muted); };
$('start').onclick = () => start(1); $('start2').onclick = () => { wins = [0, 0]; start(2); }; $('again').onclick = again; $('back').onclick = $('quit').onclick = toMenu; $('resume').onclick = () => pause(false); $('hold').onclick = () => pause(state === 'play'); $('mute').onclick = mute; paintMute();

// ───────── 物理 ─────────
function landOn(p, pl) {
  p.rope = null;
  const first = !(pl.used & 1 << p.i); pl.used |= 1 << p.i; const hard = p.vy < -4; p.y = pl.y; pl.sag = 1;
  if (pl.kind === 'trellis') { p.vy = 8.4; p.on = null; p.air = .01; sfx.boing(); puff(p.x, pl.y, ['#d92c7c', '#f36aa8', '#7fb24a'], 14, 2.6, 4); if (first) heal(p, 1); return; }
  p.vy = 0; p.on = pl; if (pl.kind === 'spikes') { if (p.cop) { if (p.hurt <= 0) { p.hurt = .7; p.stun = 1; sfx.hurt(); pop('唉唷！', p.x, p.y + 1.5, 'bad'); puff(p.x, pl.y + .1, ['#ffd21f', '#fff'], 8); } } else if (first || p.hurt <= 0) { hurt(p, 4, '被防盜刺勾住，逃不掉了'); puff(p.x, pl.y + .1, ['#ffd21f', '#fff'], 8); } return; }
  if (pl.kind === 'cage' || pl.kind === 'spikes') sfx.metal(); else if (pl.kind === 'ac_unit') sfx.hum(); else if (pl.kind === 'bamboo') sfx.bamboo(); else sfx.land(); if (hard) puff(p.x, pl.y + .03, ['#e8e0cf', '#cfc6b2'], 5, 1.6, .9);
  if (pl.kind === 'sign' && pl.t < 0) { pl.t = 0; sfx.creak(); }
  if (first) { if (pl.kind === 'pots') { if (p.hp < HP) { pop('+2', p.x, p.y + 1.5, 'good'); sfx.heal(); } heal(p, 2); puff(p.x, pl.y, ['#86bb4c', '#3f8a42', '#e8452f'], 10); } else heal(p, 1); }
}
// 偷東西：缺體力就補回來，滿了就存進袋子，留著抵一次被抓
function steal() { const p = S.th; if (p.out) return; for (const pl of plats) { const q = pl.loot; if (!q || !pl.on || Math.abs(p.x - pl.x - q.x) > .45 || p.y < pl.y - .25 || p.y > pl.y + .7) continue;
  const { name } = GOODS[q.id]; pl.o.remove(q.o); pl.loot = null; S.stolen++; sfx.steal(); puff(pl.x + q.x, pl.y + .35, ['#ffd21f', '#fff3b0', '#f2a71b'], 12, 2.2, 3);
  if (p.hp < HP) { heal(p, LOOT.gain); pop(`${name} +${LOOT.gain}`, p.x, p.y + 1.6, 'good'); } else { if (S.bag.length < LOOT.keep) S.bag.push(q.id); pop(`${name}！`, p.x, p.y + 1.6, 'good'); if (lootHint) { lootHint = false; pop('存起來抵一次被抓', 0, p.y + 2.5, 'good'); } hud(); } } }
// 警察踩穩後碰到小偷：搶回一件贓物，再被吊籠拉回去。袋子裡有存貨就拿存貨抵，沒有才扣體力；小偷還有體力就掙脫往前衝
function grab() { const t = S.th, c = S.cop || S.ai; if (t.safe > 0 || !c.on || c.stun > 0 || c.wait > 0 || t.out || Math.abs(t.x - c.x) > .5 || Math.abs(t.y - c.y) > .9) return;
  const s = Math.sign(t.x - c.x) || (Math.random() < .5 ? -1 : 1); const item = S.bag.pop(); S.taken++; if (item) hud(); else hurt(t, RULE.grab, '被警察逮個正著'); sfx.bump(); puff((t.x + c.x) / 2, Math.max(t.y, c.y) + .6, ['#fff', '#ffd21f', '#2f8f63'], 9, 2.4, 2); S.grabs = (S.grabs || 0) + 1; t.rope = c.rope = null; t.slip = 0; if (t.out) { t.vx = c.vx = 0; return; }
  t.safe = RULE.safe; t.let = .45; t.vx = s * RULE.knock; if (!t.on) t.vy = Math.max(t.vy, 4); recall(c); pop(item ? `搶回${GOODS[item].name}！` : '搶回一件！', c.x, c.y + 2, item ? '' : 'good'); }
const recall = c => { c.wait = c === S.ai ? grade('back') : S.back; c.lift = true; c.on = c.rope = null; c.stun = c.slip = c.vx = c.vy = 0; };
// 電腦警察：同一層就衝過去，在上面就挑離小偷近的一邊跳下去，在空中往安全的平台靠
function think(p, dt) { if ((p.next = (p.next || 0) - dt) > 0) return; p.next = grade('think'); const t = S.th, go = x => Math.abs(x - p.x) > .12 ? Math.sign(x - p.x) : 0;
  if (p.lift) p.dir = go(t.x); else if (p.rope || p.wait > 0) p.dir = 0;
  else if (p.on) { const q = p.on, dy = p.y - t.y; if (Math.abs(dy) < .6) p.dir = go(t.x); else if (dy < 0) p.dir = go(clamp(t.x, q.x - q.k.hw + .3, q.x + q.k.hw - .3)); // 追過頭就在原地等
    else { const cost = e => (Math.abs(e) > 4.25 ? 99 : 0) + Math.abs(t.x - e) + Math.abs(p.x - e) * .5; p.dir = cost(q.x + q.k.hw + .3) < cost(q.x - q.k.hw - .3) ? 1 : -1; } }
  else { const q = plats.filter(q => { if (!q.on || q.k.bad || q.y > p.y - .05 || q.y < Math.max(t.y - .5, S.cam + view.bot - 1)) return false; const s = (p.vy + Math.sqrt(p.vy * p.vy + 2 * G * (p.y - q.y))) / G; return Math.abs(q.x - p.x) - q.k.hw < s * 3.6 + .1; }).sort((a, b) => b.y - a.y)[0]; p.dir = go(q ? clamp(t.x, q.x - q.k.hw * .8, q.x + q.k.hw * .8) : t.x); } }
function step(dt) {
  S.t += dt; S.drop = Math.max(0, S.drop - dt * 2.1); S.shake = Math.max(0, S.shake - dt);
  const speed = (1.15 + Math.min(1.75, S.floor * .021) + (S.ai ? SOLO.rush * clamp((S.floor - 9) / 3, 0, 1) : 0)) * clamp(S.t / 1.2, .15, 1) * clamp((view.top - view.bot) / 10.4, 1, 1.55); S.cam -= speed * dt;
  for (const q of ropes) { q.vel += (-15 * q.ang - 1.3 * q.vel) * dt; q.ang += q.vel * dt; }
  if (S.ai) think(S.ai, dt); for (const p of actors()) move(p, dt, speed); steal(); grab();
  if (S.th.out) { finish(); return; }
  const p = S.th, f = Math.max(S.floor, Math.floor((-2.2 - p.y) / FLOOR + .001)); // 樓層看小偷
  if (f !== S.floor) { S.floor = f; hud(); if (S.cop) { if (f >= S.goal) { finish(); return; } if (S.goal - f === 5) { pop('剩 5 樓！', p.x, p.y + 1.8, 'good'); sfx.heal(); } } else if (f === 10) { pop('加速！', p.x, p.y + 1.8, 'bad'); sfx.siren(); } else if (f % 25 === 0) { pop(`${f} 樓！`, p.x, p.y + 1.8, 'good'); sfx.heal(); } }
  if (S.net) { const n = S.net; n.t += dt; n.dip = Math.max(0, n.dip - dt * 4); n.y = S.cam + view.bot + .5 - Math.max(0, n.t - .35) * 7; if (n.t > 1) S.net = null; }
  // 平台更新
  for (const pl of plats) { pl.sag = Math.max(0, pl.sag - dt * 5); for (const q of pl.poops) q.cool -= dt; if (pl.t >= 0) { pl.t += dt; if (pl.on && pl.t > .62) { pl.on = false; sfx.metal(); for (const b of birds) if (b.perch === pl) flee(b); } } }
  ropes = ropes.filter(q => { const ok = q.bot < S.cam + view.top + 1; if (!ok) scene.remove(q.o); return ok; });
  while (plats.length && plats[0].y > S.cam + view.top + 3.4) scene.remove(plats.shift().o); while (plats[plats.length - 1].y > S.cam + view.bot - 5.6) nextPlat();
  if ((S.pigeon -= dt) < 0) { S.pigeon = rand(3.4, 6.4) - Math.min(1.6, S.floor * .02); spawnPigeon(); } if ((S.sparrow -= dt) < 0) { S.sparrow = rand(7, 13); spawnSparrows(); }
}
function move(p, dt, speed) {
  const roof = S.cam + view.top - LINE + S.drop;
  if (p.wait > 0) { p.wait -= dt; p.vx = 0; if (p.lift) { p.x = clamp(p.x + input(p) * 4 * dt, -HALF, HALF); const top = roof - 1.45; p.y = p.y < top ? Math.min(top, p.y + 16 * dt) : top; } // 警察回吊籠：拉上去吊著，可以左右選位置再跳
    if (p.wait <= 0) { sfx.whistle(); if (p.lift) { p.vy = -2; p.thru = .28; } else { p.vy = 5; pop('別跑！', p.x, p.y + 1.6); } p.lift = false; p.air = .1; } return; }
  for (const k of ['hurt', 'mess', 'slip', 'thru', 'let', 'stun', 'safe']) p[k] = Math.max(0, p[k] - dt);
  // 水平移動：打滑時不受控制
  if (!p.on) p.slip = Math.min(p.slip, .14); // 滑出平台後很快就能在空中自救
  const d = p.stun > 0 ? 0 : input(p); if (p.slip > 0) p.vx = lerp(p.vx, p.slipDir * 2.6, dt * 2.4); else { const want = d * (p === S.ai ? grade('v') : p.cop ? RULE.v : 4.5), a = p.on ? (p.mess > 0 ? 7 : p.on.k.grip ?? 38) : 24; p.vx += clamp(want - p.vx, -a * dt, a * dt); if (d) p.face = d; }
  // 衣服繩：空中碰到就抓住往下滑，重新按方向（或按久一點）就放手跳開
  if (p.rope) { const q = p.rope; p.held += dt; if (d !== p.d0) p.d0 = d === 0 ? 0 : 9; if ((d && p.d0 === 9) || (d && p.held > .5) || p.y + 1.1 < q.bot) { p.vx = d * 4.5; p.vy = d ? 3.4 : -2; p.air = .1; p.let = .45; q.vel -= d * 1.6; p.rope = null; } }
  else if (!p.on && p.let <= 0 && p.vy < 1.5 && p.thru <= 0) for (const q of ropes) { const hand = p.y + 1.1; if (actors().some(o => o !== p && o.rope === q && Math.abs(o.y - p.y) < 1.3)) continue; if (hand < q.top - .1 && hand > q.bot + .3 && Math.abs(q.x + Math.sin(q.ang) * (q.top - hand) - p.x) < .3) { p.rope = q; p.held = 0; p.d0 = d; q.vel += clamp(p.vx * .22, -1, 1); p.slip = 0; p.vx = 0; sfx.cloth(); if (ropeHint) { ropeHint = false; pop('按方向鍵放手', p.x, p.y + 1.7); } break; } }
  if (p.rope) { p.vx = 0; p.vy = -Math.max(3, speed + .9); p.x = clamp(p.rope.x + Math.sin(p.rope.ang) * (p.rope.top - p.y - 1.1), -HALF, HALF); }
  let carry = 0; if (p.on?.k.push && p.on.on) carry = p.on.dir * p.on.k.push; p.x += (p.vx + carry) * dt; if (Math.abs(p.x) > HALF) { p.x = Math.sign(p.x) * HALF; if (p.slip > .1) { p.slipDir *= -1; p.vx *= -.45; } else p.vx = 0; }
  // 垂直移動與站立
  const y0 = p.y; if (p.on) { const pl = p.on; if (!pl.on || Math.abs(p.x - pl.x) > pl.k.hw + .1) { p.on = null; p.vy = 0; } else p.y = pl.y; }
  if (!p.on) { if (!p.rope) { p.air += dt; p.vy = Math.max(-10.5, p.vy - G * dt); } p.y += p.vy * dt; if (p.vy <= 0 && p.thru <= 0) for (const pl of plats) if (pl.on && y0 >= pl.y - .001 && p.y <= pl.y && Math.abs(p.x - pl.x) <= pl.k.hw + .1) { landOn(p, pl); if (p.out) return; break; } } else p.air = 0;
  if (p.on) { p.run += Math.abs(p.vx) * dt; for (const q of p.on.poops) if (q.cool <= 0 && p.slip <= 0 && Math.abs(p.x - p.on.x - q.x) < .3) { q.cool = 1.6; q.m.scale.x *= 1.35; slip(p, Math.abs(p.vx) > .3 ? Math.sign(p.vx) : p.face); } }
  // 吊籠與掉出畫面
  if (p.y + 1.12 > roof - .02) { if (!p.cop && p.hurt <= 0) { hurt(p, 4, '被吊籠上的警察抓住了'); if (p.out) return; } p.thru = .28; p.on = p.rope = null; p.vy = Math.min(p.vy, -3.2); p.y = Math.min(p.y, roof - 1.14); }
  if (p.y < S.cam + view.bot - .9) { if (p.cop) recall(p);
    else { hurt(p, S.ai ? SOLO.net : RULE.net, '掉進救生網，當場被逮'); if (p.out) return; p.x = clamp(p.x, -3, 3); p.y = S.cam + view.bot + .5; p.vy = 15; p.vx = p.slip = 0; p.air = .1; p.safe = 1; p.let = .5; S.net = { t: 0, x: p.x, y: p.y, hits: 0, dip: 1 }; sfx.boing(); pop('彈回來！', p.x, p.y + 1.6); } } // 救生網會把小偷彈回去，體力扣光才算被逮
}
function stepBirds(dt) {
  for (const b of birds) { b.t += dt; if (b.perch) { if (!b.perch.on) flee(b); const p = state === 'play' && S.t > .4 && actors().find(p => Math.abs(b.y - p.y) < 1 && Math.abs(b.x - p.x) < 1.15); if (p) { flee(b, p); b.type === 'pigeon' ? sfx.coo() : sfx.chirp(); } continue; }
    b.x += b.vx * dt; b.y += (b.vy + (b.type === 'sparrow' ? Math.sin(b.t * 7) * 1.4 : Math.sin(b.t * 2.4) * .35)) * dt; b.vy *= 1 - dt * .4;
    if (b.poopAt !== null) { const togo = (b.poopAt - b.x) * b.dir; if (togo < 1.7 && !b.warned) { b.warned = true; sfx.coo(); pop('咕咕', b.x, b.y + .8); } if (togo < 0) { b.poopAt = null; const o = make('poop'); o.scale.set(.55, 1.9, .55); scene.add(o); drops.push({ o, x: b.x, y: b.y - .05, vy: -.6 }); } } }
  birds = birds.filter(b => { const ok = Math.abs(b.x) < view.halfW + 4.5 && b.y < S.cam + view.top + 4; if (!ok) scene.remove(b.o); return ok; });
  drops = drops.filter(q => { const y0 = q.y; q.vy = Math.max(-7.5, q.vy - 9 * dt); q.y += q.vy * dt; q.o.position.set(q.x, q.y, WALL_Z); let gone = q.y < S.cam + view.bot - 2;
    const p = !gone && state === 'play' && actors().find(p => Math.abs(q.x - p.x) < .34 && q.y < p.y + 1.2 && q.y > p.y + .3); if (p) { gone = true; sfx.splat(); p.mess = 2.6; pop('中獎！', p.x, p.y + 1.6, 'bad'); puff(p.x, p.y + 1.2, ['#fff', '#dcdccb'], 9, 1.8, 1.4); }
    if (!gone) for (const pl of plats) if (pl.on && y0 >= pl.y && q.y <= pl.y && Math.abs(q.x - pl.x) < pl.k.hw) { gone = true; sfx.splat(); poopOn(pl, clamp(q.x - pl.x, -pl.k.hw + .15, pl.k.hw - .15)); puff(q.x, pl.y + .03, ['#fff', '#e9ead9'], 6, 1.4, 1.2); break; }
    if (gone) scene.remove(q.o); return !gone; });
}

// ───────── 動畫與繪製 ─────────
let clock = 0;
function drawActor(p, K, dt) { // K：角色模型
  const run = p.on && Math.abs(p.vx) > .4 && p.slip <= 0, k = p.run * 4.3, sw = run ? Math.sin(k) : 0, onR = !!p.rope || p.lift, want = onR ? Math.PI - .5 : p.slip > 0 ? p.slipDir * .9 : Math.abs(p.vx) > .5 ? Math.sign(p.vx) * 1.15 : p.face * .28; K.body.rotation.y = lerp(K.body.rotation.y, want, 1 - Math.exp(-dt * 14)); K.root.position.set(p.x, p.y + (run ? Math.abs(Math.sin(k)) * .05 : 0), p.z = state === 'menu' || p.wait > 0 && !p.lift ? .06 : lerp(p.z, WALL_Z + (onR ? .2 : 0), 1 - Math.exp(-dt * (onR ? 16 : 7))));
  const tilt = p.slip > 0 ? p.slipDir * Math.min(1, (.8 - p.slip) * 9) * Math.min(1, p.slip * 5) * 1.05 : p.stun > 0 ? Math.sin(clock * 16) * .13 : 0; K.root.rotation.z = lerp(K.root.rotation.z, tilt, 1 - Math.exp(-dt * 20)); const fall = !p.on && !onR && p.air > .06 && state !== 'menu', sl = p.slip > 0;
  const set = (j, x, z = 0) => { K.J[j].rotation.x = lerp(K.J[j].rotation.x, x, 1 - Math.exp(-dt * 22)); K.J[j].rotation.z = lerp(K.J[j].rotation.z, z, 1 - Math.exp(-dt * 22)); };
  K.tag.visible = S.ps.length > 1 && state !== 'menu'; K.tag.material.map = TAG[p.i]; if (p.safe > 0 && state === 'play') K.body.visible = Math.sin(clock * 34) > -.35; else K.body.visible = true;
  const gr = Math.sin(clock * 11) * .22; if (state === 'over' && p.out) { const u = Math.sin(clock * 20) * .06; set('leg_l', 0, -.1); set('leg_r', 0, .1); set('arm_l', 0, -2.75 + u); set('arm_r', 0, 2.75 + u); } else if (S.win === p && !onR) { const u = Math.sin(clock * 13); set('leg_l', 0, -.12); set('leg_r', 0, .12); set('arm_l', 0, -2.6 + u * .25); set('arm_r', 0, 2.6 - u * .25); if (p.on) K.root.position.y += Math.abs(Math.sin(clock * 6.5)) * .22; } else if (onR) { set('leg_l', .35 + gr, .16); set('leg_r', .35 - gr, -.16); set('arm_l', -2.75 + gr, -.25); set('arm_r', -2.75 - gr, .25); } else { set('leg_l', sl ? -1.3 : fall ? .5 + Math.sin(clock * 17) * .4 : sw * .95); set('leg_r', sl ? -.8 : fall ? -.5 - Math.sin(clock * 17) * .4 : -sw * .95); set('arm_l', sl ? -2.4 : fall ? -.3 : -sw * .9, sl || fall ? -2.2 : 0); set('arm_r', sl ? -2.4 : fall ? -.3 : sw * .9, sl || fall ? 2.2 : 0); } K.J.head.rotation.z = state === 'menu' ? Math.sin(clock * 1.6) * .07 : 0; K.J.head.rotation.x = p.on || state === 'menu' ? .06 : .16; K.J.body.scale.y = p.on ? 1 + Math.sin(clock * 3.2) * .012 : 1;
  K.poop.visible = p.mess > 0; const fl = p.hurt > 0 && Math.sin(p.hurt * 42) > 0 ? .55 : 0; for (const m of K.mats) m.emissive.setRGB(fl, fl * .12, fl * .08);
}
function draw(dt) {
  clock += dt; const sh = S.shake > 0 ? Math.sin(clock * 70) * S.shake * .3 : 0; aim(S.cam, sh); setSky(Math.max(0, -S.cam / FLOOR));
  sun.position.set(-7, S.cam + 13, 15); sun.target.position.set(.5, S.cam - .5, 0); skyline.position.y = S.cam - 6 + Math.min(9, -S.cam * .03);
  for (const s of stacks) { const base = Math.max(0, Math.floor((s.top - (S.cam + view.top + 5)) / PERIOD)); s.copies.forEach((c, i) => c.position.y = s.top - (base + i) * PERIOD); }
  { const base = Math.max(0, Math.floor((-S.cam - view.top - 5) / 8)); for (const q of poles) q.o.position.y = 4.2 + (q.s > 0 ? 2 : 0) - (base + q.i + 1) * 8; }
  ceiling.position.y = S.cam + view.top - LINE + S.drop; ceiling.visible = state !== 'menu';
  crew.forEach((c, i) => { const w = Math.sin(clock * 6 + i * 2.1), near = Math.max(0, 1 - Math.abs(S.th.x - c.x) / 2.6) * (S.th.y > ceiling.position.y - 5 ? 1 : .4); c.x = lerp(c.x, c.home + clamp(S.th.x - c.home, -1.2, 1.2), 1 - Math.exp(-dt * 2.5)); c.o.position.x = c.x; c.o.rotation.set(.1 + near * .16, clamp((S.th.x - c.x) * .3, -.7, .7), 0); c.j.arm_l.rotation.x = -1 - near * .5 + w * .35; c.j.arm_r.rotation.x = -1 - near * .5 - w * .35; c.j.head.rotation.x = .3; });
  lampMats.forEach((a, i) => a.forEach(m => m.emissiveIntensity = calm ? .8 : Math.sin(clock * 7) * (i ? 1 : -1) > 0 ? 2.4 : .1));
  net.visible = !!S.net; if (S.net) { net.position.set(S.net.x, S.net.y, 0); netMesh.scale.set(1, 1 + S.net.dip * 5, 1); }
  for (const pl of plats) { const o = pl.o; let y = pl.y - Math.sin(pl.sag * Math.PI) * (pl.kind === 'trellis' ? .16 : .035), x = pl.x;
    if (pl.kind === 'ac_unit') { x += Math.sin(clock * 90) * .006; for (const f of ['fan_0', 'fan_1']) if (pl.j[f]) pl.j[f].rotation.z -= pl.dir * dt * 17; if (state !== 'pause' && Math.random() < dt * 9) { const q = parts[pi = (pi + 1) % PN]; Object.assign(q, { x: pl.x - pl.dir * rand(.2, .9), y: pl.y + rand(.05, .22), z: WALL_Z + .35, vx: pl.dir * 2.6, vy: 0, g: 0, life: .45, r: 0, sc: 1.5, flat: true }); pmesh.setColorAt(pi, C.set('#ffffff')); pmesh.instanceColor.needsUpdate = true; } }
    if (pl.kind === 'sign' && pl.t >= 0) { if (pl.on) o.rotation.z = Math.sin(pl.t * 40) * .025 * (1 + pl.t * 2); else { const t = pl.t - .62, a = 1.25 * (1 - Math.exp(-t * 4) * Math.cos(t * 9)); o.rotation.z = -pl.dir * a; x += pl.dir * (1 - Math.cos(a)) * -1.1; y -= Math.sin(Math.min(a, 1.5)) * 1.1; } }
    if (pl.kind === 'bamboo') { y = pl.y; x = pl.x - pl.off; pl.j.deck.position.y = pl.deckY - Math.sin(pl.sag * Math.PI) * .07 - (actors().some(p => p.on === pl) ? .025 : 0); }
    if (pl.loot) { const q = pl.loot, k = clock * 2.6 + q.t; q.o.position.y = .02 + (calm ? 0 : Math.abs(Math.sin(k)) * .09); q.o.rotation.y = calm ? 0 : Math.sin(k * .6) * .4; q.glint.scale.setScalar(.12 + .2 * Math.max(0, Math.sin(k * 1.3)) ** 3); }
    if (pl.kind === 'balcony' && pl.j.laundry) pl.j.laundry.rotation.x = Math.sin(clock * 1.7 + pl.x) * .03; o.position.set(x, y, 0); }
  for (const q of ropes) q.o.rotation.z = q.ang + (actors().some(p => p.rope === q) ? 0 : Math.sin(clock * 1.4 + q.x) * .018);
  for (const p of actors()) drawActor(p, p.cop ? cast.cop : cast.thief, dt);
  { const k = cast.thief.J.sack.scale; k.setScalar(lerp(k.x, 1 + S.bag.length * .13, 1 - Math.exp(-dt * 8))); }
  // 鳥
  for (const b of birds) { const o = b.o, sp = b.type === 'sparrow'; if (b.perch) { const hop = Math.max(0, Math.sin(b.t * 2.3)) ** 14 * .09; o.position.set(b.x, b.y + hop, b.perch.roof ? .04 : WALL_Z - .1); o.rotation.set(0, b.dir > 0 ? -.35 : Math.PI + .35, 0); b.j.head.rotation.z = Math.max(0, Math.sin(b.t * 3.1)) ** 6 * -.6; fold(b.j); continue; }
    o.position.set(b.x, b.y, b.z ?? WALL_Z); o.rotation.set(0, b.dir > 0 ? -.25 : Math.PI + .25, clamp(b.vy * .12, -.2, .5)); const glide = !sp && Math.sin(b.t * 1.4) > .55 ? .12 : 1, a = Math.sin(b.t * (sp ? 38 : 21)) * .95 * glide + .12; spread(b.j, a); b.j.head.rotation.z = 0; }
  // 粒子
  for (let i = 0; i < PN; i++) { const q = parts[i]; if (q.life > 0) { q.life -= dt; q.vy -= (q.g ?? 6) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += dt * 6; V.set(q.x, q.y, q.z); if (q.flat) { Q.identity(); V2.set(q.sc * 1.6, .3, 1); } else { Q.setFromEuler(E.set(q.r, q.r * .7, q.r)); V2.setScalar(q.sc * clamp(q.life * 4, 0, 1)); } M4.compose(V, Q, V2); if (q.life <= 0) q.flat = false; } else M4.makeScale(0, 0, 0); pmesh.setMatrixAt(i, M4); } pmesh.instanceMatrix.needsUpdate = true;
  renderer.render(scene, camera);
}
let last = 0, acc = 0; const H = 1 / 120;
// 結算畫面：掉下去的落進救生網彈幾下，其他人落到最近的平台
function after(dt) { const n = S.net; S.drop = Math.max(0, S.drop - dt);
  if (n) { n.t += dt; n.dip = Math.max(0, n.dip - dt * 5); n.y = S.cam + lerp(view.bot - 2, view.bot + 1.3, 1 - (1 - clamp(n.t / .4, 0, 1)) ** 3); }
  for (const p of actors()) { if (p.on || p.rope || p.lift || p.wait > 0 || (p === S.th && p.out && !n && p.y + 1.3 > S.cam + view.top - LINE)) continue; // 被吊籠抓住的就掛在那裡
    const y0 = p.y; p.vy = Math.max(-10.5, p.vy - G * dt); p.y += p.vy * dt;
    if (n && p === S.th) { p.x = lerp(p.x, n.x, 1 - Math.exp(-dt * 8)); if (n.t < .4) { p.y = n.y; p.vy = 8; } else if (p.y <= n.y) { p.y = n.y; if (n.hits < 3) { p.vy = 7 * .55 ** n.hits++; n.dip = 1; sfx.boing(); } else p.vy = 0; } continue; }
    const pl = p.vy < 0 && plats.find(q => q.on && y0 >= q.y && p.y <= q.y && Math.abs(p.x - q.x) <= q.k.hw + .1); if (pl) { p.on = pl; p.y = pl.y; p.vx = p.vy = p.slip = 0; } else if (p === S.th && p.out && p.y < S.cam + view.bot - .9) S.net = { t: 0, x: clamp(p.x, -2.7, 2.7), y: -1e3, hits: 0, dip: 0 }; } }
function advance(dt) { if (state === 'play') { acc += dt; while (acc >= H && state === 'play') { acc -= H; step(H); } } if (state === 'over') after(dt); if (state !== 'pause') stepBirds(dt); }
function frame(t) { requestAnimationFrame(frame); const dt = last ? Math.min(.05, (t - last) / 1000) : 1 / 60; last = t; advance(dt); draw(state === 'pause' ? 0 : dt); }

// ───────── 開場：先拍每種平台的縮圖 ─────────
layout(); setSky(0); reset();
{ const cam = new THREE.PerspectiveCamera(21, 2, .1, 50), sc = new THREE.Scene(), l = new THREE.DirectionalLight('#fff', 3.2); l.position.set(-3, 5, 6); sc.add(l, new THREE.HemisphereLight('#fff', '#b9a78f', 2)); sc.environment = scene.environment; renderer.setPixelRatio(1); renderer.setSize(300, 150, false); cam.position.set(1.3, 1.5, 8.2); renderer.shadowMap.enabled = false;
  $('types').innerHTML = Object.entries(KINDS).map(([id, k]) => { const o = make(id); if (id === 'sign') faceOf(o, 'sign', 2.28, .6, wide[0]); if (id === 'bamboo') { joints(o).frame.scale.y = .5; o.scale.setScalar(.74); o.position.set(0, -.78, .2); } sc.add(o); cam.lookAt(0, id === 'balcony' ? .12 : -.36, .7); cam.zoom = id === 'balcony' ? 1.12 : id === 'bamboo' ? 1.45 : 1.7; cam.updateProjectionMatrix(); renderer.render(sc, cam); const u = renderer.domElement.toDataURL('image/png'); sc.remove(o); return `<li><img alt="" src="${u}"><b>${k.name}</b>${k.tip}</li>`; }).join('');
  { const o = make('clothes_rope'); o.scale.setScalar(.8); o.position.set(0, 2.62, .2); o.rotation.y = .3; sc.add(o); cam.lookAt(0, -.36, .7); cam.zoom = 1.35; cam.updateProjectionMatrix(); renderer.render(sc, cam); $('types').innerHTML += `<li><img alt="" src="${renderer.domElement.toDataURL('image/png')}"><b>衣服繩</b>抓著往下滑</li>`; sc.remove(o); }
  const o = make('pigeon'); o.scale.setScalar(2.9); o.position.set(-.4, -1.1, .8); o.rotation.y = -.5; const j = joints(o); fold(j); const q = make('poop'); q.scale.setScalar(2); q.position.set(1.05, -1.0, 1); sc.add(o, q); cam.lookAt(.1, -.45, .7); cam.zoom = 1.3; cam.updateProjectionMatrix(); renderer.render(sc, cam); $('types').innerHTML += `<li><img alt="" src="${renderer.domElement.toDataURL('image/png')}"><b>鴿子大便</b>踩到會打滑</li>`; 
  sc.remove(o, q); const li = (list, zoom, name, tip) => { for (const m of list) sc.add(m); cam.lookAt(0, -.36, .7); cam.zoom = zoom; cam.updateProjectionMatrix(); renderer.render(sc, cam); $('types').innerHTML += `<li><img alt="" src="${renderer.domElement.toDataURL('image/png')}"><b>${name}</b>${tip}</li>`; for (const m of list) sc.remove(m); };
  li(['loot_tv', 'loot_cooker', 'loot_gold', 'loot_packet'].map((k, i) => { const m = goods(k); m.scale.setScalar(1.75); m.position.set([-.62, .7, -1.62, 1.5][i], -1.12, [.2, .9, .9, .5][i]); return m; }), 1.32, '贓物', '抵一次被抓');
  { const m = make('gondola'); faceOf(m, 'gondola', 9.4, .25, gondolaMat); const c = extra(); c.j.leg_l.visible = c.j.leg_r.visible = false; c.o.position.set(0, -.14, WALL_Z + .2); m.add(c.o); m.position.set(0, -.8, 0); li([m], 1.6, '警察吊籠', '扣四格體力'); }
  renderer.setSize(96, 96, false); cam.aspect = 1; cam.position.set(.7, 1.1, 5); cam.zoom = 2.1; cam.updateProjectionMatrix(); for (const id in GOODS) { const m = goods(id); sc.add(m); cam.lookAt(0, .29, 0); renderer.render(sc, cam); GOODS[id].img = renderer.domElement.toDataURL('image/png'); sc.remove(m); }
  renderer.shadowMap.enabled = true; layout(); }
window.__game = { get S() { return S; }, get state() { return state; }, get plats() { return plats; }, get birds() { return birds; }, get drops() { return drops; }, get ropes() { return ropes; }, view, KINDS, RULE, SOLO, LOOT, GOODS, putLoot, keys, cast, start, again, toMenu, pause, get wins() { return wins; }, advance, draw, addPlat, poopOn, addBird, spawnPigeon, spawnSparrows, renderer, scene };
$('load').remove(); $('menu').hidden = false; layout(); requestAnimationFrame(frame);
})();
