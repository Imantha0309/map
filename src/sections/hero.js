import * as THREE from 'three';
import gsap from 'gsap';
import { $, reduced, onVisible } from '../ui/dom.js';
import { sim } from '../core/sim.js';
import { CORRIDOR_RECTS, CAMERAS } from '../data/building.js';
import { nodeId } from '../core/graph.js';

export function initHero() {
  const host = $('.hero-canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
  catch { host.innerHTML = '<p class="muted center">3D view needs WebGL. The interactive 2D maps below work without it.</p>'; return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(33, 1, 1, 400), world = new THREE.Group();
  scene.add(world);
  const v = (x, y, h = 0) => new THREE.Vector3((x - 500) / 10, h, (y - 320) / 10);
  const LEVEL_H = 13;
  const lineMat = (color, opacity = 1) => new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  const fillMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
  const rect = (x, y, w, h, z) => [v(x, y, z), v(x + w, y, z), v(x + w, y + h, z), v(x, y + h, z)];
  const outlines = [], walls = [], corridors = [], paths = [], cams = [];

  [1, 2, 3].forEach((level, li) => {
    const z = li * LEVEL_H - LEVEL_H, dim = li === 0 ? 1 : .42;
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(92, 56), fillMat(0x16223f, li ? .16 : .55));
    slab.rotation.x = -Math.PI / 2; slab.position.set(0, z - .05, 0); world.add(slab);
    const shell = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rect(40, 40, 920, 560, z)), lineMat(0x8fa6d6, .9 * dim));
    world.add(shell); outlines.push(shell);
    for (const r of sim.state.rooms.filter(r => r.level === level)) {
      const g = new THREE.Group(); g.position.y = z;
      const box = new THREE.BoxGeometry(r.w / 10 - .5, 2.6, r.h / 10 - .5);
      const color = r.category === 'stairs' ? 0x9b87f5 : r.category === 'elevator' ? 0xf5d547 : 0x4c7df0;
      const mesh = new THREE.Mesh(box, fillMat(color, .13 * dim)), edge = new THREE.LineSegments(new THREE.EdgesGeometry(box), lineMat(0xb8c8ee, .55 * dim));
      mesh.position.copy(v(r.x + r.w / 2, r.y + r.h / 2, 1.3)); edge.position.copy(mesh.position);
      g.add(mesh, edge); world.add(g); walls.push(g);
    }
    for (const c of CORRIDOR_RECTS) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(c.w / 10, c.h / 10), fillMat(0x35d6f5, .09 * dim));
      m.rotation.x = -Math.PI / 2; m.position.copy(v(c.x + c.w / 2, c.y + c.h / 2, z)); world.add(m); corridors.push(m);
    }
  });

  const tube = (points, color, radius) => {
    const curve = new THREE.CurvePath();
    for (let i = 1; i < points.length; i++) curve.add(new THREE.LineCurve3(points[i - 1], points[i]));
    const geo = new THREE.TubeGeometry(curve, points.length * 40, radius, 6, false);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    world.add(mesh); paths.push(mesh);
    return curve;
  };
  const route = sim.route(sim.state.start, 'L3-e1', { blocked: new Set(), accessible: true }) ?? sim.route();
  const curve = tube(route.points.map(p => v(p.x, p.y, (p.level - 2) * LEVEL_H + .6)), 0x45e0a0, .38);

  for (const c of CAMERAS) {
    const z = (c.level - 2) * LEVEL_H, g = new THREE.Group();
    const apex = v(...c.pos, z + 6), q = c.quad.map(p => v(...p, z + .2));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([apex, q[0], apex, q[1], apex, q[2], apex, q[3], q[0], q[1], q[1], q[2], q[2], q[3], q[3], q[0]]), lineMat(0x9b87f5, .7)));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.8, 12, 12), new THREE.MeshBasicMaterial({ color: 0x9b87f5 }));
    dot.position.copy(apex); g.add(dot); world.add(g); cams.push(g);
  }
  const visitor = new THREE.Group();
  visitor.add(new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffffff })),
    new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 20), fillMat(0x35d6f5, .25)));
  world.add(visitor);

  const intro = { walk: 0 };
  if (!reduced) {
    const tl = gsap.timeline({ delay: .2 });
    outlines.forEach((o, i) => { o.geometry.setDrawRange(0, 0); tl.to({ n: 0 }, { n: 5, duration: .5, onUpdate() { o.geometry.setDrawRange(0, Math.ceil(this.targets()[0].n)); } }, i * .15); });
    tl.from(corridors.map(c => c.material), { opacity: 0, duration: .6, stagger: .02 }, .5)
      .from(walls.map(w => w.scale), { y: .001, duration: .9, stagger: .012, ease: 'power3.out' }, .8);
    paths.forEach(p => { const n = p.geometry.index.count; p.geometry.setDrawRange(0, 0); tl.to({ k: 0 }, { k: 1, duration: 1.6, ease: 'power1.inOut', onUpdate() { p.geometry.setDrawRange(0, Math.floor(this.targets()[0].k * n / 36) * 36); } }, 1.8); });
    tl.from(cams.map(c => c.scale), { x: 0, y: 0, z: 0, duration: .5, stagger: .15 }, 2.8).from(visitor.scale, { x: 0, y: 0, z: 0, duration: .4 }, 3.3);
    tl.from('.hero-copy > *', { opacity: 0, y: 14, duration: .8, stagger: .12 }, .6);
  }

  let px = 0, py = 0, visible = true;
  addEventListener('pointermove', e => { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; }, { passive: true });
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host; if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h;
    const dist = 178 * Math.max(1, 1.35 / camera.aspect);
    camera.position.set(0, dist * .62, dist * .78); camera.lookAt(0, -2, 0); camera.updateProjectionMatrix();
    if (reduced) render(0);
  };
  const render = t => {
    world.rotation.y = -.5 + (reduced ? 0 : Math.sin(t / 9000) * .14 + px * .18);
    world.rotation.x = reduced ? 0 : py * .05;
    intro.walk = reduced ? .2 : (t / 16000) % 1;
    visitor.position.copy(curve.getPointAt(intro.walk));
    renderer.render(scene, camera);
  };
  new ResizeObserver(resize).observe(host);
  onVisible(host, x => visible = x);
  resize();
  if (!reduced) renderer.setAnimationLoop(t => visible && render(t));
}
