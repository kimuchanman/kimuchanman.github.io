import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('../public/games/warp-racer.html', import.meta.url), 'utf8');
const simScript = html.match(/<script id="sim">([\s\S]*?)<\/script>/);
assert.ok(simScript, 'the game exposes a standalone simulation script');
const context = vm.createContext({});
vm.runInContext(simScript[1], context, { filename: 'warp-racer-sim.js' });
const WarpSim = context.WarpSim;

const rewards = new Set([
  'rocket', 'boost', 'orb', 'perfect', 'drift', 'overtake', 'nearMiss',
  'slipstream', 'ring', 'takedown', 'shatter',
]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function race(course, { auto = false, seed = 427, input, verify = false } = {}) {
  const state = WarpSim.create(course, seed);
  const counts = new Map();
  const pose = WarpSim.frame();
  let previousReward = 0;
  let longestGap = 0;
  let rankAtTenSeconds = 20;
  for (let tick = 0; tick < 145 / WarpSim.STEP && state.phase !== 'results'; tick++) {
    const events = WarpSim.step(state, auto ? WarpSim.autopilot(state) : input?.(tick));
    for (const event of events) {
      counts.set(event.type, (counts.get(event.type) ?? 0) + 1);
      if (rewards.has(event.type)) {
        longestGap = Math.max(longestGap, state.time - previousReward);
        previousReward = state.time;
      }
    }
    if (state.time <= 10) rankAtTenSeconds = state.rank;
    if (verify) {
      WarpSim.sample(state.track, state.s, pose);
      for (const value of [state.s, state.x, state.y, state.speed, ...pose.p, ...pose.forward, ...pose.up]) {
        assert.ok(Number.isFinite(value), `non-finite motion on ${state.track.name} at tick ${tick}`);
      }
      assert.ok(Math.abs(state.x) <= pose.width, `off course on ${state.track.name} at tick ${tick}`);
      for (const rival of state.rivals) {
        assert.ok(Number.isFinite(rival.s) && Number.isFinite(rival.speed));
        assert.ok(Number.isFinite(rival.y) && Math.abs(rival.x) <= 18);
      }
    }
  }
  longestGap = Math.max(longestGap, state.finishTime - previousReward);
  return { state, counts, longestGap, rankAtTenSeconds };
}

for (const track of WarpSim.tracks) {
  test(`${track.name} completes two laps with and without input`, () => {
    const { state, counts, longestGap, rankAtTenSeconds } = race(track.index, { auto: true, verify: true });
    assert.equal(state.phase, 'results');
    assert.ok(state.finishTime >= 55 && state.finishTime <= 100, `finish time ${state.finishTime}`);
    assert.ok(state.rank <= 5, `finish rank ${state.rank}`);
    assert.ok(rankAtTenSeconds <= 15, `rank at ten seconds ${rankAtTenSeconds}`);
    assert.ok(state.lapTimes.every(time => time > 0));
    assert.ok(Math.abs(state.lapTimes[0] + state.lapTimes[1] - state.finishTime) < 1e-7);
    const rewardCount = [...rewards].reduce((sum, type) => sum + (counts.get(type) ?? 0), 0);
    assert.ok(rewardCount >= state.finishTime / 2, `${rewardCount} rewards in ${state.finishTime}s`);
    assert.ok(longestGap <= 4, `longest period without a reward: ${longestGap}s`);
    assert.ok((counts.get('overdrive') ?? 0) >= 2, 'overdrive charges more than once');

    const unattended = race(track.index, { verify: true }).state;
    assert.equal(unattended.phase, 'results');
    assert.ok(unattended.s >= track.length * 2);
    assert.ok(unattended.rank >= 8, `coasting without input finishes ${unattended.rank}`);
    assert.ok(state.takedowns >= 20, `${state.takedowns} takedowns`);
  });

  test(`${track.name} has a continuous, unobstructed route`, () => {
    const a = WarpSim.sample(track, track.length - .001, WarpSim.frame());
    const b = WarpSim.sample(track, .001, WarpSim.frame());
    assert.ok(distance(a.p, b.p) < .004);
    assert.ok(dot(a.forward, b.forward) > .99999);
    assert.ok(dot(a.up, b.up) > .99999);
    assert.ok(Math.abs(a.width - b.width) < .001);
    const { samples, intervals, length } = track;
    for (let i = 0; i < intervals; i++) {
      assert.ok(dot(samples[i].up, samples[i + 1].up) > .94, `up vector jumps at ${i}`);
      assert.ok(dot(samples[i].forward, samples[i + 1].forward) > .94, `heading jumps at ${i}`);
      for (let j = i + 1; j < intervals; j++) {
        const along = samples[j].s - samples[i].s;
        if (Math.min(along, length - along) < 145) continue;
        const minimum = (samples[i].width + samples[j].width) * 1.45;
        assert.ok(distance(samples[i].p, samples[j].p) > minimum, `route intersects near samples ${i} and ${j}`);
      }
    }
  });
}

test('identical seeds and inputs yield the same timing, trace, and events', () => {
  const input = tick => ({
    steer: Math.sin(tick / 173) * .73,
    lift: Math.sin(tick / 181) * .44,
    drift: tick % 590 > 420,
    overdrive: tick % 167 < 5,
  });
  const first = race(2, { seed: 61, input });
  const second = race(2, { seed: 61, input });
  assert.equal(first.state.finishTime, second.state.finishTime);
  assert.equal(first.state.rank, second.state.rank);
  assert.equal(first.state.topSpeed, second.state.topSpeed);
  assert.deepEqual(first.state.trace, second.state.trace);
  assert.deepEqual(first.counts, second.counts);
});

test('chain keeps raising attainable speed below the 42 percent limit', () => {
  const speeds = [0, 8, 22, 35, 75].map(chain => {
    const state = WarpSim.create(0, 13, { demo: true });
    state.chain = chain;
    state.chainTime = WarpSim.CHAIN_TIME;
    state.s = 240;
    state.nextObject = state.track.objects.length * 2;
    for (let tick = 0; tick < 170; tick++) WarpSim.step(state);
    return state.speed;
  });
  for (let i = 0; i < 4; i++) assert.ok(speeds[i + 1] > speeds[i]);
  assert.ok(WarpSim.ceiling(1000) <= 170 * 1.42);
});

test('late drift starts the rocket and overdrive survives a takedown', () => {
  const state = WarpSim.create(0, 427, { quick: true });
  while (state.countdown > .25) WarpSim.step(state);
  let rocket = false;
  while (state.phase === 'countdown') {
    rocket ||= WarpSim.step(state, { drift: true }).some(event => event.type === 'rocket');
  }
  assert.ok(rocket);
  state.energy = 100;
  assert.ok(WarpSim.step(state, { overdrive: true }).some(event => event.type === 'charge'));
  assert.equal(state.overdrive, 0);
  while (state.freeze > 0) WarpSim.step(state);
  assert.equal(state.overdrive, 5);
  const rival = state.rivals[2];
  rival.s = state.s + 1;
  rival.phase = -rival.s / 142;
  assert.ok(WarpSim.step(state).some(event => event.type === 'takedown'));
  assert.ok(state.overdrive > 5.6);
  assert.ok(state.freeze > 0);
  assert.ok(rival.away > 0);
});
