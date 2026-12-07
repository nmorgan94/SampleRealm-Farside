import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { drawnTogether, paced } from '../src/pacing.ts';

const INTERVAL = 1000 / 30;

function counted() {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  let count = 0;
  const pacing = paced(() => count++, INTERVAL, Date.now, (callback) => callback());
  return { pacing, count: () => count };
}

test('the first request draws at once', (t) => {
  t.after(() => mock.timers.reset());
  const { pacing, count } = counted();

  pacing.request();
  assert.equal(count(), 1);
});

test('requests between drawings make one more drawing, when the next is due', (t) => {
  t.after(() => mock.timers.reset());
  const { pacing, count } = counted();

  pacing.request();
  for (let i = 0; i < 5; i++) {
    mock.timers.tick(5);
    pacing.request();
  }
  assert.equal(count(), 1);

  mock.timers.tick(INTERVAL);
  assert.equal(count(), 2);

  mock.timers.tick(10 * INTERVAL);
  assert.equal(count(), 2);
});

test('requests twice as often as the interval are drawn half the time', (t) => {
  t.after(() => mock.timers.reset());
  const { pacing, count } = counted();

  for (let i = 0; i < 60; i++) {
    pacing.request();
    mock.timers.tick(INTERVAL / 2);
  }
  assert.ok(Math.abs(count() - 30) <= 1, `${count()} drawings`);
});

test('requests that never stop are drawn no more often than the interval', (t) => {
  t.after(() => mock.timers.reset());
  const { pacing, count } = counted();

  for (let i = 0; i < 600; i++) {
    pacing.request();
    mock.timers.tick(5);
  }
  assert.ok(count() <= 91, `${count()} drawings in 3 seconds`);
});

test('a stopped pacing draws nothing more', (t) => {
  t.after(() => mock.timers.reset());
  const { pacing, count } = counted();

  pacing.request();
  pacing.request();
  pacing.stop();
  mock.timers.tick(INTERVAL);
  assert.equal(count(), 1);
});

test('requests before the frame are drawn in it', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const frames: (() => void)[] = [];
  let count = 0;
  const pacing = paced(() => count++, INTERVAL, Date.now, (callback) => frames.push(callback));

  pacing.request();
  pacing.request();
  assert.equal(count, 0);

  frames.splice(0).forEach((frame) => frame());
  assert.equal(count, 1);
});

function together() {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const frames: (() => void)[] = [];
  const drawn: string[] = [];
  const drawings = drawnTogether(INTERVAL, Date.now, (callback) => frames.push(callback));
  const nextFrame = () => frames.splice(0).forEach((frame) => frame());
  return { drawings, drawn, nextFrame };
}

test('drawings asked for apart are drawn in one frame, once each', (t) => {
  t.after(() => mock.timers.reset());
  const { drawings, drawn, nextFrame } = together();
  const spectrum = () => drawn.push('spectrum');
  const meter = () => drawn.push('meter');

  drawings.request(spectrum);
  drawings.request(meter);
  drawings.request(spectrum);
  nextFrame();
  assert.deepEqual(drawn, ['spectrum', 'meter']);

  mock.timers.tick(INTERVAL / 2);
  drawings.request(meter);
  mock.timers.tick(INTERVAL / 4);
  drawings.request(spectrum);
  nextFrame();
  assert.equal(drawn.length, 2);

  mock.timers.tick(INTERVAL / 4);
  nextFrame();
  assert.deepEqual(drawn.slice(2), ['meter', 'spectrum']);
});

test('drawings that never stop are drawn no more often than the interval, and half as often at twice it', (t) => {
  t.after(() => mock.timers.reset());
  const { drawings, nextFrame } = together();
  let frameCount = 0;
  const spectrum = () => {};
  const meter = () => frameCount++;

  const run = () => {
    frameCount = 0;
    for (let i = 0; i < 600; i++) {
      drawings.request(spectrum);
      mock.timers.tick(2.5);
      drawings.request(meter);
      mock.timers.tick(2.5);
      nextFrame();
    }
    return frameCount;
  };

  assert.ok(run() <= 91, 'at the interval');
  drawings.start(2 * INTERVAL);
  assert.ok(Math.abs(run() - 45) <= 1, 'at twice the interval');
});

test('drawn now, in a frame something else draws, a drawing is not drawn again in its own', (t) => {
  t.after(() => mock.timers.reset());
  const { drawings, drawn, nextFrame } = together();
  const spectrum = () => drawn.push('spectrum');
  const meter = () => drawn.push('meter');

  drawings.request(spectrum);
  nextFrame();
  mock.timers.tick(INTERVAL / 2);
  drawings.request(meter);
  drawings.drawNow();
  assert.deepEqual(drawn, ['spectrum', 'meter']);

  mock.timers.tick(INTERVAL);
  nextFrame();
  assert.deepEqual(drawn, ['spectrum', 'meter']);
});

test('a forgotten drawing is not drawn', (t) => {
  t.after(() => mock.timers.reset());
  const { drawings, drawn, nextFrame } = together();
  const meter = () => drawn.push('meter');

  drawings.request(meter);
  drawings.forget(meter);
  nextFrame();
  assert.deepEqual(drawn, []);
});

test('while following another drawing, requests ask for its frame and make none of their own, until it stops', (t) => {
  t.after(() => mock.timers.reset());
  const { drawings, drawn, nextFrame } = together();
  const meter = () => drawn.push('meter');
  let asked = 0;

  drawings.request(meter);
  const unfollow = drawings.follow(() => asked++);
  assert.equal(asked, 1, 'what was waiting');
  nextFrame();
  mock.timers.tick(10 * INTERVAL);
  nextFrame();
  assert.deepEqual(drawn, []);

  drawings.request(meter);
  assert.equal(asked, 2);
  drawings.drawNow();
  assert.deepEqual(drawn, ['meter']);

  drawings.request(meter);
  unfollow();
  mock.timers.tick(INTERVAL);
  nextFrame();
  assert.deepEqual(drawn, ['meter', 'meter']);
});

test('a drawing that asks for itself again in a frame it follows is asked for once that frame is over', async (t) => {
  t.after(() => mock.timers.reset());
  const { drawings, drawn } = together();
  // As ShaderCanvas, which drops what's asked for while it draws
  let drawing = false;
  let asked = 0;
  drawings.follow(() => drawing || asked++);
  const label = () => {
    drawn.push('label');
    if (drawn.length < 2) drawings.request(label);
  };

  drawings.request(label);
  assert.equal(asked, 1);

  drawing = true;
  drawings.drawNow();
  drawing = false;
  assert.deepEqual(drawn, ['label']);
  await Promise.resolve();
  assert.equal(asked, 2, 'for the frame the label asked for');

  drawing = true;
  drawings.drawNow();
  drawing = false;
  await Promise.resolve();
  assert.deepEqual(drawn, ['label', 'label']);
  assert.equal(asked, 2, 'nothing more is due');
});
