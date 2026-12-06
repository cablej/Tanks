import { expect, it } from 'vitest';
import { campaigns, type Level, type Point } from './content';

function isClear(level: Level, x: number, y: number, radius: number): boolean {
  const { bounds, walls, blocks = [] } = level;
  return x - radius >= bounds.x && x + radius <= bounds.x + bounds.w &&
    y - radius >= bounds.y && y + radius <= bounds.y + bounds.h &&
    ![...walls, ...blocks].some(w => x + radius > w.x && x - radius < w.x + w.w &&
      y + radius > w.y && y - radius < w.y + w.h);
}

function reachable(level: Level): Set<string> {
  const size = 4;
  const grid = (value: number) => Math.round(value / size) * size;
  const first = { x: grid(level.player.x), y: grid(level.player.y) };
  const queue: Point[] = [first];
  const key = (x: number, y: number) => `${x},${y}`;
  const seen = new Set([key(first.x, first.y)]);
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i];
    for (const [dx, dy] of [[size, 0], [-size, 0], [0, size], [0, -size]]) {
      const next = key(x + dx, y + dy);
      if (!seen.has(next) && isClear(level, x + dx, y + dy, 12.5)) {
        seen.add(next);
        queue.push({ x: x + dx, y: y + dy });
      }
    }
  }
  return seen;
}

it('contains 50 arenas with non-overlapping spawns connected around cover', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  expect(levels).toHaveLength(50);
  expect(new Set(levels.map(level => level.name)).size).toBe(50);
  for (const [index, level] of levels.entries()) {
    const stage = `level ${index + 1}: ${level.name}`;
    const spawns = [level.player, ...level.enemies.map(enemy => enemy.spawn), ...(level.allies ?? []).map(ally => ally.spawn)];
    expect(level.enemies.length, stage).toBeGreaterThan(0);
    const connected = reachable(level);
    for (const [i, { x, y }] of spawns.entries()) {
      expect(isClear(level, x, y, 12.5), `${stage}: spawn ${i} is obstructed`).toBe(true);
      expect(connected.has(`${Math.round(x / 4) * 4},${Math.round(y / 4) * 4}`), `${stage}: spawn ${i} is unreachable`).toBe(true);
      for (const other of spawns.slice(0, i)) {
        expect(Math.abs(x - other.x) >= 25 || Math.abs(y - other.y) >= 25, `${stage}: two tanks overlap`).toBe(true);
      }
    }
  }
});

it('introduces the Wii-inspired roster in order and increases encounter density', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  const intro = Object.fromEntries(['brown', 'gray', 'marine', 'yellow', 'pink', 'green', 'violet', 'white', 'black'].map(id => [
    id, 1 + levels.findIndex(level => level.enemies.some(enemy => enemy.type.id === id)),
  ]));
  expect(intro).toEqual({ brown: 3, gray: 3, marine: 5, yellow: 8, pink: 10, green: 12, violet: 15, white: 20, black: 50 });
  expect(levels.slice(20, 33).every(level => level.enemies.length >= 4)).toBe(true);
  expect(levels.slice(33).every(level => level.enemies.length >= 5)).toBe(true);
});

it('uses non-overlapping grid cover and ramps up the amount of cover across the campaign', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  const measure = (start: number, end: number) => {
    const band = levels.slice(start - 1, end);
    let totalTiles = 0;
    let totalCork = 0;
    for (const level of band) {
      const occupied = new Set<string>();
      for (const rect of [...level.walls, ...(level.blocks ?? [])]) {
        expect([(rect.x - 9) % 25, (rect.y - 10) % 25, rect.w % 25, rect.h % 25], level.name).toEqual([0, 0, 0, 0]);
        for (let y = rect.y; y < rect.y + rect.h; y += 25) {
          for (let x = rect.x; x < rect.x + rect.w; x += 25) {
            const key = `${x},${y}`;
            expect(occupied.has(key), level.name).toBe(false);
            occupied.add(key);
          }
        }
      }
      totalTiles += occupied.size;
      totalCork += level.blocks?.length ?? 0;
    }
    return { tiles: totalTiles / band.length, cork: totalCork / band.length };
  };
  const bands = [measure(3, 8), measure(9, 17), measure(18, 33), measure(34, 50)];
  for (let i = 1; i < bands.length; i++) {
    expect(bands[i].tiles).toBeGreaterThan(bands[i - 1].tiles);
    expect(bands[i].cork).toBeGreaterThan(bands[i - 1].cork);
  }
});
