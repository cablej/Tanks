import { describe, expect, it } from 'vitest';
import { campaigns, type Level } from './content';
import { createGame, fire, shotLimit, step } from './simulation';

const still = { x: 0, y: 0 };
const sentry = campaigns[0].levels[0].enemies[0].type;
const scout = campaigns[0].levels[2].enemies[0].type;
function arena(overrides: Partial<Level> = {}): Level {
  return {
    name: 'Arena',
    bounds: { x: 0, y: 0, w: 240, h: 200 },
    walls: [],
    player: { x: 40, y: 60 },
    enemies: [{ spawn: { x: 195, y: 150 }, type: { ...sentry, rangeOfSight: 0 } }],
    ...overrides,
  };
}

describe('tank simulation', () => {
  it('moves at a fixed speed and cannot enter walls', () => {
    const level = arena({ walls: [{ x: 100, y: 20, w: 10, h: 100 }] });
    const game = createGame(level);
    step(game, 0.25, { x: 1, y: 0 });
    expect(game.player.x).toBeCloseTo(58);
    step(game, 2, { x: 1, y: 0 });
    expect(game.player.x).toBeLessThanOrEqual(87.5);
    expect(game.player.x).toBeGreaterThan(86.8);
  });

  it('reflects off a wall and consumes its single ricochet', () => {
    const game = createGame(arena({ walls: [{ x: 112, y: 80, w: 10, h: 73 }] }));
    expect(fire(game, game.player, { x: 160, y: 130 })).toBe(true);
    step(game, 0.55, still);
    expect(game.bullets[0].vx).toBeLessThan(0);
    expect(game.bullets[0].ricochets).toBe(0);
    step(game, 1.5, still);
    expect(game.bullets).toHaveLength(0);
  });

  it('awards points for a hit and wins when the last rival falls', () => {
    const game = createGame(arena({ enemies: [{ spawn: { x: 100, y: 60 }, type: sentry }] }));
    fire(game, game.player, game.enemies[0]);
    step(game, 0.4, still);
    expect(game.enemies[0].alive).toBe(false);
    expect(game.status).toBe('won');
    expect(game.points).toBe(sentry.points);
  });

  it('allows an enemy shot to defeat the player and caps active ammo', () => {
    const game = createGame(arena({ enemies: [{ spawn: { x: 90, y: 60 }, type: { ...sentry, bulletAccuracy: 0 } }] }), [0, 0, 2]);
    expect(shotLimit(game)).toBe(7);
    fire(game, game.enemies[0], game.player);
    step(game, 0.2, still);
    expect(game.status).toBe('lost');
  });

  it('retains defeated rivals on a retry and moves only mobile AI', () => {
    const game = createGame(arena({ enemies: [
      { spawn: { x: 190, y: 100 }, type: sentry },
      { spawn: { x: 160, y: 150 }, type: scout },
      { spawn: { x: 180, y: 40 }, type: sentry },
    ] }), [0, 0, 0], [1], () => 0.5);
    step(game, 0.25, still);
    expect(game.enemies[0].alive).toBe(false);
    expect(game.enemies[1].x).not.toBe(160);
    expect(game.enemies[2].x).toBe(180);
  });

  it('recreates the two screenshot layouts at half their PNG dimensions', () => {
    const [first, second] = campaigns[0].levels;
    expect(first.walls).toEqual([{ x: 259, y: 85, w: 50, h: 150 }]);
    expect(first.player).toEqual({ x: 50, y: 160 });
    expect(second.walls.map(wall => wall.y)).toEqual([71, 219]);
    expect(second.allies?.map(ally => ally.spawn)).toEqual([{ x: 68, y: 30 }, { x: 70, y: 276 }]);
  });
});
