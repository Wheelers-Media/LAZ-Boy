import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ROOM, ROOM_SIZES, ROOM_LIMITS, clampRoomFeet, savedRoomSize } from '../src/floorplan.js';

test('a new room opens at the average living room size, wider than deep for landscape iPad', () => {
  assert.equal(DEFAULT_ROOM.key, 'average');
  assert.deepEqual(savedRoomSize({}), { width: 18, depth: 14 });
  for (const size of ROOM_SIZES) assert.ok(size.width >= size.depth, `${size.label} should be drawn wide`);
});

test('rooms saved before sizes existed grow to the default only when nothing could end up outside', () => {
  assert.deepEqual(savedRoomSize({ roomWidth: 12, roomDepth: 12 }), { width: 18, depth: 14 });
  assert.deepEqual(savedRoomSize({ roomWidth: 20, roomDepth: 14 }), { width: 20, depth: 14 });
  assert.deepEqual(savedRoomSize({ roomWidth: 12, roomDepth: 12, roomVersion: 2 }), { width: 12, depth: 12 });
});

test('room feet stay whole and inside the limits', () => {
  assert.equal(clampRoomFeet(3), ROOM_LIMITS.min);
  assert.equal(clampRoomFeet(99), ROOM_LIMITS.max);
  assert.equal(clampRoomFeet('16.4'), 16);
  assert.equal(clampRoomFeet('', 18), 18);
});
