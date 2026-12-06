import type { Level, Point, Rect, TankType } from './content';
import type { Upgrades } from './progress';

export const WIDTH = 568;
export const HEIGHT = 320;
const TANK_RADIUS = 12.5;
const BULLET_RADIUS = 3.5;
const TAU = Math.PI * 2;

export type Tank = Point & { id: number; alive: boolean; angle: number; bodyAngle: number };
type Bot = Tank & { type: TankType; steer: number; decisionIn: number; fireIn: number; mineIn: number; visibleFor: number; burstShots: number };
export type Bullet = Point & { id: number; owner: number; vx: number; vy: number; ricochets: number; rocket?: boolean };
export type Mine = Point & { owner: number; fuse: number };
export type Game = {
  level: Level;
  player: Tank;
  enemies: Bot[];
  allies: Bot[];
  bullets: Bullet[];
  blocks: Rect[];
  mines: Mine[];
  blasts: (Point & { time: number })[];
  status: 'active' | 'won' | 'lost';
  upgrades: Upgrades;
  points: number;
  nextBullet: number;
  random: () => number;
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const direction = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);

export function createGame(level: Level, upgrades: Upgrades = [0, 0, 0], removed: readonly number[] = [], random = Math.random): Game {
  const bot = ({ type, spawn }: Level['enemies'][number], id: number): Bot => ({
    ...spawn, id, alive: !removed.includes(id), angle: Math.PI, bodyAngle: Math.PI, type,
    steer: Math.PI, decisionIn: 0, fireIn: 0.7 + random() * 0.8,
    mineIn: (type.mineInterval ?? Infinity) * (0.8 + random() * 0.4),
    visibleFor: 1.5, burstShots: 0,
  });
  const enemies = level.enemies.map((entry, index) => bot(entry, index + 1));
  return {
    level,
    player: { ...level.player, id: 0, alive: true, angle: Math.PI, bodyAngle: Math.PI },
    enemies,
    allies: (level.allies ?? []).map((entry, index) => bot(entry, -index - 1)),
    bullets: [],
    blocks: [...(level.blocks ?? [])],
    mines: [],
    blasts: [],
    status: enemies.some(enemy => enemy.alive) ? 'active' : 'won',
    upgrades: [...upgrades],
    points: 0,
    nextBullet: 0,
    random,
  };
}

function allTanks(game: Game): Tank[] { return [game.player, ...game.enemies, ...game.allies]; }
function barriers(game: Game): Rect[] { return [...game.level.walls, ...game.blocks]; }

function tankBox(tank: Tank): Rect {
  return { x: tank.x - TANK_RADIUS, y: tank.y - TANK_RADIUS, w: 2 * TANK_RADIUS, h: 2 * TANK_RADIUS };
}

function contains(rect: Rect, x: number, y: number, margin = 0): boolean {
  return x > rect.x - margin && x < rect.x + rect.w + margin && y > rect.y - margin && y < rect.y + rect.h + margin;
}

function canOccupy(game: Game, tank: Tank, x: number, y: number): boolean {
  return contains(game.level.bounds, x, y, -TANK_RADIUS) &&
    !barriers(game).some(wall => contains(wall, x, y, TANK_RADIUS)) &&
    !allTanks(game).some(other => other !== tank && other.alive && contains(tankBox(other), x, y, TANK_RADIUS));
}

function move(game: Game, tank: Tank, dx: number, dy: number): boolean {
  const { x, y } = tank;
  if (canOccupy(game, tank, x + dx, y)) tank.x += dx;
  if (canOccupy(game, tank, tank.x, y + dy)) tank.y += dy;
  if (tank.x === x && tank.y === y) return false;
  tank.bodyAngle = Math.atan2(tank.y - y, tank.x - x);
  return true;
}

type Hit = { time: number; x: boolean; y: boolean; block?: Rect };

function sweep(origin: Point, dx: number, dy: number, rect: Rect, margin = 0): Hit | undefined {
  let first = -Infinity;
  let last = Infinity;
  let hitX = false;
  for (const [p, d, min, max, isX] of [
    [origin.x, dx, rect.x - margin, rect.x + rect.w + margin, true],
    [origin.y, dy, rect.y - margin, rect.y + rect.h + margin, false],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < min || p > max) return;
      continue;
    }
    const start = (min - p) / d;
    const end = (max - p) / d;
    const enter = Math.min(start, end);
    if (enter > first) {
      first = enter;
      hitX = isX;
    }
    last = Math.min(last, Math.max(start, end));
  }
  if (last < 0 || first > 1 || first > last) return;
  return { time: Math.max(0, first), x: hitX, y: !hitX };
}

function blocked(game: Game, from: Point, to: Point, margin = 0): boolean {
  return barriers(game).some(rect => sweep(from, to.x - from.x, to.y - from.y, rect, margin));
}

export function shotLimit(game: Game, tank = game.player): number {
  return tank.id ? (tank as Bot).type.maxCurrentBullets : 5 + game.upgrades[2];
}

export function aim(tank: Tank, target: Point): void {
  if (distance(tank, target) > 0.01) tank.angle = direction(tank, target);
}

export function fire(game: Game, tank: Tank, target: Point): boolean {
  if (game.status !== 'active' || !tank.alive || distance(tank, target) <= 0.01) return false;
  aim(tank, target);
  if (game.bullets.filter(b => b.owner === tank.id).length >= shotLimit(game, tank)) return false;
  const type = tank.id ? (tank as Bot).type : undefined;
  const angle = tank.angle + (type ? (game.random() * 2 - 1) * type.bulletAccuracy : 0);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const muzzle = { x: tank.x + cos * 25, y: tank.y + sin * 25 };
  if (!contains(game.level.bounds, muzzle.x, muzzle.y, -BULLET_RADIUS) || blocked(game, tank, muzzle, BULLET_RADIUS)) return false;
  const speed = type?.bulletSpeed ?? 125 / (1 - game.upgrades[1] * 0.125);
  game.bullets.push({ ...muzzle, vx: cos * speed, vy: sin * speed, id: game.nextBullet++, owner: tank.id, ricochets: type?.numRicochets ?? 1, rocket: type?.rocket });
  if (type?.stealth) (tank as Bot).visibleFor = 0.65;
  return true;
}

function wallHit(game: Game, bullet: Bullet, dx: number, dy: number): Hit | undefined {
  const bounds = game.level.bounds;
  let hit: Hit | undefined;
  const tx = dx === 0 ? Infinity : ((dx > 0 ? bounds.x + bounds.w - BULLET_RADIUS : bounds.x + BULLET_RADIUS) - bullet.x) / dx;
  const ty = dy === 0 ? Infinity : ((dy > 0 ? bounds.y + bounds.h - BULLET_RADIUS : bounds.y + BULLET_RADIUS) - bullet.y) / dy;
  const first = Math.min(tx, ty);
  if (first >= 0 && first <= 1) hit = { time: first, x: Math.abs(tx - first) < 1e-8, y: Math.abs(ty - first) < 1e-8 };
  for (const wall of game.level.walls) {
    const candidate = sweep(bullet, dx, dy, wall, BULLET_RADIUS);
    if (candidate && (!hit || candidate.time < hit.time)) hit = candidate;
  }
  for (const block of game.blocks) {
    const candidate = sweep(bullet, dx, dy, block, BULLET_RADIUS);
    if (candidate && (!hit || candidate.time < hit.time)) hit = { ...candidate, block };
  }
  return hit;
}

function knockOut(game: Game, tank: Tank): void {
  if (!tank.alive) return;
  tank.alive = false;
  if (tank.id > 0) game.points += (tank as Bot).type.points;
  if (!game.player.alive) game.status = 'lost';
  else if (game.enemies.every(enemy => !enemy.alive)) game.status = 'won';
}

function updateBullet(game: Game, bullet: Bullet, dt: number, spent: Set<number>): void {
  let remaining = dt;
  while (remaining > 1e-7 && !spent.has(bullet.id)) {
    const dx = bullet.vx * remaining;
    const dy = bullet.vy * remaining;
    const wall = wallHit(game, bullet, dx, dy);
    let target: Tank | undefined;
    let shell: Bullet | undefined;
    let end = wall?.time ?? 1;
    for (const tank of allTanks(game)) {
      if (!tank.alive) continue;
      const hit = sweep(bullet, dx, dy, tankBox(tank), BULLET_RADIUS);
      if (hit && hit.time <= end) {
        end = hit.time;
        target = tank;
      }
    }
    for (const other of game.bullets) {
      if (other.id === bullet.id || spent.has(other.id)) continue;
      const hit = sweep(bullet, dx, dy, { x: other.x - BULLET_RADIUS, y: other.y - BULLET_RADIUS, w: 2 * BULLET_RADIUS, h: 2 * BULLET_RADIUS }, BULLET_RADIUS);
      if (hit && hit.time < end) {
        end = hit.time;
        shell = other;
      }
    }
    bullet.x += dx * end;
    bullet.y += dy * end;
    if (shell) {
      spent.add(bullet.id);
      spent.add(shell.id);
    } else if (target) {
      spent.add(bullet.id);
      knockOut(game, target);
    } else if (wall) {
      if (wall.block) {
        game.blocks = game.blocks.filter(block => block !== wall.block);
        spent.add(bullet.id);
      } else if (bullet.ricochets <= 0) {
        spent.add(bullet.id);
      } else {
        bullet.ricochets--;
        if (wall.x) bullet.vx *= -1;
        if (wall.y) bullet.vy *= -1;
        bullet.x += Math.sign(bullet.vx) * 1e-4;
        bullet.y += Math.sign(bullet.vy) * 1e-4;
        remaining *= 1 - end;
      }
    } else {
      return;
    }
  }
}

function bankTarget(game: Game, shooter: Bot, target: Tank): Point | undefined {
  const { x, y, w, h } = game.level.bounds;
  const edges = [
    ['y', y + BULLET_RADIUS], ['y', y + h - BULLET_RADIUS],
    ['x', x + BULLET_RADIUS], ['x', x + w - BULLET_RADIUS],
  ] as const;
  type Edge = typeof edges[number];
  const shooterBox = tankBox(shooter);
  const avoidsShooter = (from: Point, to: Point) => !sweep(from, to.x - from.x, to.y - from.y, shooterBox, BULLET_RADIUS);
  const clearFinalLeg = (from: Point) => avoidsShooter(from, target) && !blocked(game, from, target, BULLET_RADIUS);
  const reflect = (point: Point, [axis, edge]: Edge): Point => ({ ...point, [axis]: 2 * edge - point[axis] });
  const hitEdge = (from: Point, to: Point, [axis, edge]: Edge): Point | undefined => {
    const fraction = (edge - from[axis]) / (to[axis] - from[axis]);
    if (!(fraction > 0 && fraction < 1)) return;
    const hit = { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
    const inSpan = axis === 'x' ? hit.y > y + BULLET_RADIUS && hit.y < y + h - BULLET_RADIUS
      : hit.x > x + BULLET_RADIUS && hit.x < x + w - BULLET_RADIUS;
    if (inSpan && !blocked(game, from, hit, BULLET_RADIUS)) return hit;
  };
  if (shooter.type.numRicochets > 1) {
    for (const first of edges) for (const second of edges) {
      if (first === second) continue;
      const mirror = reflect(target, second);
      const a = hitEdge(shooter, reflect(mirror, first), first);
      if (!a) continue;
      const b = hitEdge(a, mirror, second);
      if (b && avoidsShooter(a, b) && clearFinalLeg(b)) return a;
    }
  }
  for (const edge of edges) {
    const bounce = hitEdge(shooter, reflect(target, edge), edge);
    if (bounce && clearFinalLeg(bounce)) return bounce;
  }
}

const BLAST_RADIUS = 49;

export function layMine(game: Game, tank: Tank): boolean {
  const limit = tank.id ? (tank as Bot).type.mineLimit ?? 0 : 2;
  const ownMines = game.mines.filter(mine => mine.owner === tank.id);
  if (!tank.alive || game.status !== 'active' || ownMines.length >= limit ||
      ownMines.some(mine => distance(mine, tank) < 12)) return false;
  game.mines.push({ x: tank.x, y: tank.y, owner: tank.id, fuse: tank.id ? 3.6 : 1.9 });
  return true;
}

function updateMines(game: Game, elapsed: number): void {
  game.blasts = game.blasts.filter(blast => (blast.time -= elapsed) > 0);
  game.mines = game.mines.filter(mine => {
    mine.fuse -= elapsed;
    if (mine.fuse > 0) return true;
    game.blasts.push({ x: mine.x, y: mine.y, time: 0.25 });
    game.blocks = game.blocks.filter(block => distance(mine, { x: block.x + block.w / 2, y: block.y + block.h / 2 }) >= BLAST_RADIUS);
    for (const tank of allTanks(game)) {
      if (distance(mine, tank) < BLAST_RADIUS && !blocked(game, mine, tank)) knockOut(game, tank);
    }
    return false;
  });
}

function updateBot(game: Game, enemy: Bot, targets: Tank[], dt: number): void {
  const { random } = game;
  const { type } = enemy;
  const player = targets.filter(target => target.alive).sort((a, b) => {
    const rank = (target: Tank) => distance(enemy, target) + (blocked(game, enemy, target) ? 1000 : 0);
    return rank(a) - rank(b);
  })[0];
  if (!player) return;
  enemy.visibleFor = Math.max(0, enemy.visibleFor - dt);
  const range = distance(enemy, player);
  const visible = range <= type.rangeOfSight && !blocked(game, enemy, player);
  const incoming = game.bullets.find(b => {
    if (b.owner === enemy.id || distance(b, enemy) >= type.bulletSensingDistance) return false;
    const dx = enemy.x - b.x;
    const dy = enemy.y - b.y;
    return dx * b.vx + dy * b.vy > 0 &&
      Math.abs(dx * b.vy - dy * b.vx) < 21 * Math.hypot(b.vx, b.vy) && !blocked(game, b, enemy);
  });

  if (visible) aim(enemy, player);
  if (type.canMove) {
    enemy.mineIn -= dt;
    if (type.mineInterval && enemy.mineIn <= 0) {
      layMine(game, enemy);
      enemy.mineIn = type.mineInterval;
    }
    const mine = game.mines.find(mine => distance(mine, enemy) < BLAST_RADIUS + 12);
    enemy.decisionIn -= dt;
    if (mine && (mine.owner !== enemy.id || mine.fuse < 1.15 || type.id === 'yellow')) {
      if (distance(mine, enemy) > 0.01) enemy.steer = direction(mine, enemy);
    } else if (incoming) {
      const perpendicular = Math.atan2(incoming.vy, incoming.vx) + Math.PI / 2;
      enemy.steer = perpendicular + ((enemy.x - incoming.x) * Math.cos(perpendicular) + (enemy.y - incoming.y) * Math.sin(perpendicular) < 0 ? Math.PI : 0);
    } else if (enemy.decisionIn <= 0) {
      enemy.steer = visible && range > type.maximumDistance
        ? direction(enemy, player)
        : visible
          ? direction(enemy, player) + (random() < 0.5 ? 1 : -1) * Math.PI / 2
          : random() * TAU;
      enemy.decisionIn = type.trackingCooldown * (0.5 + random());
    }
    const step = type.tankSpeed * dt;
    if (!move(game, enemy, Math.cos(enemy.steer) * step, Math.sin(enemy.steer) * step)) {
      enemy.decisionIn = 0;
      if (mine) move(game, enemy, Math.sin(enemy.steer) * step, -Math.cos(enemy.steer) * step);
    }
  }

  enemy.fireIn -= dt;
  if (enemy.fireIn <= 0) {
    enemy.fireIn = type.bulletFrequency / 10 * (0.55 + random() * 0.9);
    const bounce = type.bankShots && range <= type.rangeOfSight ? bankTarget(game, enemy, player) : undefined;
    let fired = false;
    if (incoming && type.bulletShootingDownFrequency > 0 &&
        random() < 1 / type.bulletShootingDownFrequency && !blocked(game, enemy, incoming)) fired = fire(game, enemy, incoming);
    else if (bounce) fired = fire(game, enemy, bounce);
    if (!fired && visible) fired = fire(game, enemy, player);
    if (type.burstSize) {
      enemy.burstShots = fired ? (enemy.burstShots + 1) % type.burstSize : 0;
      if (enemy.burstShots) enemy.fireIn = 0.18;
    }
  }
}

export function step(game: Game, elapsed: number, movement: Point): void {
  const magnitude = Math.max(1, Math.hypot(movement.x, movement.y));
  const speed = 72 * (1 + game.upgrades[0] * 0.25);
  let remaining = elapsed;
  while (remaining > 1e-8 && game.status === 'active') {
    const dt = Math.min(remaining, 1 / 120);
    remaining -= dt;
    updateMines(game, dt);
    if (game.status !== 'active') break;
    move(game, game.player, movement.x / magnitude * speed * dt, movement.y / magnitude * speed * dt);
    for (const enemy of game.enemies) if (enemy.alive) updateBot(game, enemy, [game.player, ...game.allies], dt);
    for (const ally of game.allies) if (ally.alive) updateBot(game, ally, game.enemies, dt);
    const spent = new Set<number>();
    for (const bullet of game.bullets) {
      if (!spent.has(bullet.id)) updateBullet(game, bullet, dt, spent);
      if (game.status !== 'active') break;
    }
    if (spent.size) game.bullets = game.bullets.filter(bullet => !spent.has(bullet.id));
  }
}
