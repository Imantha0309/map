import test from 'node:test';
import assert from 'node:assert/strict';
import { sim } from '../src/core/sim.js';
import { ask } from '../src/core/assistant.js';

const uses = (r, seg) => r.edges.some(e => e.segment === seg);
const fresh = () => sim.reset();

test('shortest route uses Corridor B', () => {
  fresh(); const r = sim.route();
  assert.ok(uses(r, 'L1-B2')); assert.equal(Math.round(r.distance), 86);
});
test('confirmed obstruction reroutes through Corridor C', () => {
  fresh(); sim.placeObstacle();
  assert.ok(uses(sim.route(), 'L1-B2'), 'no change while verifying');
  for (let i = 0; i < 60; i++) sim.tick(0.1);
  const r = sim.route();
  assert.ok(!uses(r, 'L1-B2')); assert.ok(uses(r, 'L1-C2'));
  sim.removeObstacle(); assert.ok(uses(sim.route(), 'L1-B2'));
});
test('step-free routing avoids steps and stairs', () => {
  fresh(); sim.state.accessible = true; sim.confirmObstacle();
  const r = sim.route();
  assert.ok(r.edges.every(e => e.accessible)); assert.ok(uses(r, 'L1-A2'));
  const up = sim.route(sim.state.start, 'L3-e1');
  assert.ok(up.edges.every(e => e.vertical !== 'stairs'));
});
test('blocking every approach yields no route', () => {
  fresh(); ['L1-E1', 'L1-E2'].forEach(s => sim.toggleSegment(s, true));
  assert.equal(sim.route(), null);
});
test('assistant only answers from the database', () => {
  fresh();
  assert.equal(ask('Where can I buy shoes?').top.room.name, 'Stride Footwear');
  assert.equal(ask('How can I reach the cinema?').top.room.name, 'Cineplex');
  assert.equal(ask('Find the nearest restaurant.').top.room.category, 'restaurant');
  assert.equal(ask('Where can I buy a submarine?').top, undefined);
});

import { homography, project } from '../src/core/homography.js';
test('camera homography round-trips image and map points', () => {
  const img = [[210, 110], [430, 110], [620, 350], [20, 350]], map = [[805, 303], [805, 347], [545, 347], [545, 303]];
  const H = homography(img, map), back = homography(map, img);
  img.forEach((p, i) => project(H, p).forEach((v, k) => assert.ok(Math.abs(v - map[i][k]) < 1e-6)));
  project(back, project(H, [300, 250])).forEach((v, k) => assert.ok(Math.abs(v - [300, 250][k]) < 1e-6));
});
