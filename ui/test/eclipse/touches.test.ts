// Which controls are touched, and when what they show next changes
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createTouches, FADE_MS, HOLD_MS } from '../../src/eclipse/touches.ts';

test('a control hovered and turned stays touched until the pointer leaves too', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0;
  const touches = createTouches(() => now);
  let changes = 0;
  touches.onChange(() => changes++);

  touches.set('roomSize', 'pointer', true);
  touches.turned('roomSize');
  assert.equal(changes, 1);

  now = 5000;
  mock.timers.tick(5000);
  assert.equal(touches.touched('roomSize'), true, 'the turn is over, the pointer still on it');
  assert.equal(touches.level('roomSize', now, false), 1);
  assert.equal(changes, 1);

  touches.set('roomSize', 'pointer', false);
  assert.equal(touches.touched('roomSize'), false);
  assert.equal(changes, 2);
  assert.equal(touches.level('roomSize', now + HOLD_MS + FADE_MS / 2, false), 0.5);
});

test('a turn alone touches a control until a while after the last of it', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['setTimeout'] });
  const touches = createTouches(() => 0);

  touches.turned('width');
  mock.timers.tick(600);
  touches.turned('width');
  mock.timers.tick(600);
  assert.equal(touches.touched('width'), true);
  mock.timers.tick(200);
  assert.equal(touches.touched('width'), false);
});

test("once let go, a control's level next changes when its hold ends, then in every frame until it's gone", () => {
  let now = 1000;
  const touches = createTouches(() => now);
  const ids = ['width', 'duck'];

  assert.equal(touches.nextChange(ids, now, false), Infinity);
  touches.set('width', 'pointer', true);
  assert.equal(touches.nextChange(ids, now, false), Infinity, 'nothing changes while it is touched');

  now = 2000;
  touches.set('width', 'pointer', false);
  assert.equal(touches.nextChange(ids, 2000, false), 2000 + HOLD_MS);
  assert.equal(touches.nextChange(ids, 2100, false), 2000 + HOLD_MS);
  assert.equal(touches.nextChange(ids, 2000 + HOLD_MS + 10, false), 2000 + HOLD_MS + 10);
  assert.equal(touches.nextChange(ids, 2000 + HOLD_MS + FADE_MS, false), Infinity);

  assert.equal(touches.nextChange(ids, 2100, true), 2000 + HOLD_MS + FADE_MS / 2, 'a still UI changes once');
});

test("a control that shows nothing changes nothing when it's let go", () => {
  const touches = createTouches(() => 0);
  touches.set('drive', 'pointer', true);
  touches.set('drive', 'pointer', false);
  assert.equal(touches.nextChange(['width', 'duck'], 100, false), Infinity);
});
