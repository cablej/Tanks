import { expect, it } from 'vitest';
import { campaigns, type Level, type Point, WORLD_SIZE, worlds } from './content';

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

it('keeps enemy spawns below the HUD strip and outside the resting joystick', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  const hudBottom = 45;
  const joystick = { x: 50, y: 270, radius: 35 };
  for (const [index, level] of levels.entries()) {
    for (const { type, spawn } of level.enemies) {
      const [length, width] = type.turret ?? [17.68, 5];
      const radius = Math.max(Math.hypot(12.5, 12.5), Math.hypot(length, width / 2));
      const context = `level ${index + 1}: ${type.id} at ${spawn.x},${spawn.y}`;
      expect(spawn.y - radius, context).toBeGreaterThanOrEqual(hudBottom);
      expect(Math.hypot(spawn.x - joystick.x, spawn.y - joystick.y) - radius, context).toBeGreaterThanOrEqual(joystick.radius);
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

it('does not reuse large cover arrangements across arenas or across entire halves', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  const regions = [
    { name: 'whole arena', col: 0, row: 0, width: 22, height: 12, minimum: 16, limit: .5 },
    { name: 'left half', col: 0, row: 0, width: 11, height: 12, minimum: 12, limit: .56 },
    { name: 'right half', col: 11, row: 0, width: 11, height: 12, minimum: 12, limit: .56 },
    { name: 'top half', col: 0, row: 0, width: 22, height: 6, minimum: 12, limit: .56 },
    { name: 'bottom half', col: 0, row: 6, width: 22, height: 6, minimum: 12, limit: .56 },
  ];
  for (const { name, col, row, width, height, minimum, limit } of regions) {
    const signatures = levels.map(level => {
      const cover = [...level.walls, ...(level.blocks ?? [])];
      const tiles = new Set<number>();
      for (let r = row; r < row + height; r++) {
        for (let c = col; c < col + width; c++) {
          const x = 21.5 + c * 25;
          const y = 22.5 + r * 25;
          if (cover.some(w => x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h)) tiles.add(r * 22 + c);
        }
      }
      return tiles;
    });
    for (const [i, first] of signatures.entries()) {
      for (let j = i + 1; j < signatures.length; j++) {
        const second = signatures[j];
        const shared = [...first].filter(tile => second.has(tile)).length;
        if (shared < minimum) continue;
        const label = `levels ${i + 1} and ${j + 1}: ${name}`;
        expect(shared / (first.size + second.size - shared), label).toBeLessThan(limit);
      }
    }
  }
});

it('varies starting positions across all sides and the middle of the arena', () => {
  const starts = campaigns.flatMap(pack => pack.levels).map(level => level.player);
  expect(new Set(starts.map(({ x, y }) => `${x},${y}`)).size).toBe(starts.length);
  const sides = starts.map(({ x, y }) => x < 130 ? 'left' : x > 438 ? 'right' : y < 85 ? 'top' : y > 235 ? 'bottom' : 'middle');
  expect(new Set(sides)).toEqual(new Set(['left', 'right', 'top', 'bottom', 'middle']));
});

it('fields six to eight enemies in every arena from level 40 onwards', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  for (const level of levels.slice(39)) {
    expect(level.enemies.length, level.name).toBeGreaterThanOrEqual(6);
    expect(level.enemies.length, level.name).toBeLessThanOrEqual(8);
  }
});

it('groups the campaign into five-stage worlds with distinct themes and a showcase', () => {
  const levels = campaigns.flatMap(pack => pack.levels);
  expect(WORLD_SIZE).toBe(5);
  expect(worlds).toHaveLength(10);
  expect(levels.length).toBe(WORLD_SIZE * worlds.length);
  for (const field of ['name', 'motif', 'background'] as const) {
    expect(new Set(worlds.map(world => world[field])).size).toBe(worlds.length);
  }
  for (const [i, world] of worlds.entries()) {
    const start = i * WORLD_SIZE;
    const stages = levels.slice(start, start + WORLD_SIZE);
    for (const [offset, stage] of stages.entries()) {
      expect(stage.world, stage.name).toBe(world);
      if (start + offset < 2) continue;
      expect(stage.background, stage.name).toBe(world.background);
      expect(stage.wallColor, stage.name).toBe(world.wallColor);
    }
    const featured = stages.map(stage => stage.enemies.filter(enemy => enemy.type.id === world.featuredEnemy).length);
    if (i > 0 && i < worlds.length - 1) {
      expect(featured.slice(1, -1).every(count => count > 0), world.name).toBe(true);
    }
    expect(featured.at(-1), world.name).toBeGreaterThan(0);
    expect(featured.at(-1), world.name).toBeGreaterThanOrEqual(Math.max(...featured.slice(0, -1)));
  }
});
