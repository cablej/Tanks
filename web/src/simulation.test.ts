import { describe, expect, it } from 'vitest';
import { campaigns, type Level } from './content';
import { newCheckpoint, resolveRound } from './progress';
import { createGame, fire, layMine, shotLimit, step } from './simulation';

const still = { x: 0, y: 0 };
const sentry = campaigns[0].levels[0].enemies[0].type;
const roster = campaigns.flatMap(pack => pack.levels).flatMap(level => level.enemies);
const tankType = (id: string) => roster.find(enemy => enemy.type.id === id)!.type;
const scout = tankType('gray');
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

  it('destroys breakable cover with a shot while keeping it intact in the level data', () => {
    const level = arena({ blocks: [{ x: 100, y: 48, w: 20, h: 24 }] });
    const game = createGame(level);
    expect(fire(game, game.player, { x: 160, y: 60 })).toBe(true);
    step(game, .4, still);
    expect(game.blocks).toHaveLength(0);
    expect(game.bullets).toHaveLength(0);
    expect(level.blocks).toHaveLength(1);
  });

  it('starts a mine fuse and destroys cover and nearby tanks when it expires', () => {
    const game = createGame(arena({
      blocks: [{ x: 32, y: 89, w: 13, h: 13 }],
      enemies: [{ spawn: { x: 76, y: 60 }, type: { ...sentry, rangeOfSight: 0 } }],
    }));
    expect(layMine(game, game.player)).toBe(true);
    expect(layMine(game, game.player)).toBe(false);
    step(game, 1.8, { x: -0.8, y: 1 });
    expect(game.mines).toHaveLength(1);
    step(game, .15, still);
    expect(game.mines).toHaveLength(0);
    expect(game.blocks).toHaveLength(0);
    expect(game.status).toBe('won');
  });

  it('charges a life for a mine trade with the last rival and clears the empty retry', () => {
    const level = arena({ enemies: [{ spawn: { x: 76, y: 60 }, type: { ...sentry, rangeOfSight: 0 } }] });
    const game = createGame(level);
    expect(layMine(game, game.player)).toBe(true);
    step(game, 2, still);
    expect(game.status).toBe('lost');
    const removed = game.enemies.filter(enemy => !enemy.alive).map(enemy => enemy.id);
    expect(removed).toEqual([1]);
    const { checkpoint } = resolveRound(newCheckpoint(), 'lost', 2, removed);
    expect(checkpoint.lives).toBe(2);
    const retry = createGame(level, undefined, checkpoint.removed);
    expect(retry.status).toBe('won');
    expect(retry.points).toBe(0);
  });

  it('lets mine-layer AI leave a mine while remaining mobile', () => {
    const yellow = campaigns.flatMap(pack => pack.levels).flatMap(level => level.enemies).find(enemy => enemy.type.id === 'yellow')!.type;
    const game = createGame(arena({ enemies: [{ spawn: { x: 140, y: 110 }, type: { ...yellow, rangeOfSight: 0 } }] }), undefined, [], () => .2);
    game.enemies[0].mineIn = 0;
    step(game, .4, still);
    expect(game.mines[0].owner).toBe(1);
    expect(game.mines[0].x).not.toBe(game.enemies[0].x);
  });

  it('gives marine tanks fast rockets with zero bounces and one active shot', () => {
    const game = createGame(arena({ enemies: [{ spawn: { x: 120, y: 60 }, type: tankType('marine') }] }), undefined, [], () => .5);
    const [marine] = game.enemies;
    expect(fire(game, marine, { x: 220, y: 60 })).toBe(true);
    expect(fire(game, marine, { x: 220, y: 60 })).toBe(false);
    expect(game.bullets[0]).toMatchObject({ rocket: true, ricochets: 0 });
    expect(game.bullets[0].vx).toBeGreaterThan(200);
    step(game, .5, still);
    expect(game.bullets).toHaveLength(0);
  });

  it('fires three quick pink shots before returning to the normal cooldown', () => {
    const game = createGame(arena({ enemies: [{ spawn: { x: 219, y: 60 }, type: { ...tankType('pink'), canMove: false } }] }), undefined, [], () => .5);
    game.enemies[0].fireIn = 0;
    step(game, .4, still);
    expect(game.bullets).toHaveLength(3);
    expect(game.enemies[0].fireIn).toBeGreaterThan(1);
    expect(game.bullets.every(bullet => bullet.ricochets === 1)).toBe(true);
  });

  it('banks a green rocket twice around an obstructed line of fire', () => {
    const game = createGame(arena({
      player: { x: 40, y: 90 },
      walls: [{ x: 105, y: 68, w: 22, h: 44 }],
      enemies: [{ spawn: { x: 195, y: 90 }, type: tankType('green') }],
    }), undefined, [], () => .5);
    game.enemies[0].fireIn = 0;
    step(game, .025, still);
    expect(game.bullets[0]).toMatchObject({ ricochets: 2, rocket: true });
    const ricochets = new Set<number>();
    for (let i = 0; i < 100 && game.status === 'active'; i++) {
      step(game, .02, still);
      if (game.bullets[0]) ricochets.add(game.bullets[0].ricochets);
    }
    expect(ricochets).toEqual(new Set([2, 1, 0]));
    expect(game.status).toBe('lost');
  });

  it('chooses a safe green bank shot instead of one that rebounds through the shooter', () => {
    const game = createGame(arena({
      player: { x: 120, y: 140 },
      enemies: [{ spawn: { x: 120, y: 55 }, type: tankType('green') }],
    }), undefined, [], () => .5);
    const [green] = game.enemies;
    green.fireIn = 0;
    step(game, .02, still);
    expect(game.bullets).toHaveLength(1);
    green.fireIn = 10;
    step(game, 2, still);
    expect(green.alive).toBe(true);
    expect(game.points).toBe(0);
    expect(game.status).toBe('lost');
  });

  it('limits mine inventories per tank and lets fast black tanks dodge aimed shots', () => {
    const game = createGame(arena({ enemies: [{ spawn: { x: 150, y: 60 }, type: tankType('black') }] }), undefined, [], () => .5);
    const [black] = game.enemies;
    black.fireIn = 10;
    fire(game, game.player, black);
    step(game, .18, still);
    expect(Math.abs(black.y - 60)).toBeGreaterThan(18);
    for (const [x, expected] of [[140, true], [169, true], [195, false]] as const) {
      expect(layMine(game, Object.assign(black, { x }))).toBe(expected);
    }
  });
});
