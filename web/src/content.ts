import packs from './levels.json';
import tankTypes from './tanktypes.json';
import worldThemes from './worlds.json';

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type TankType = typeof tankTypes[number];
export const WORLD_SIZE = 5;
export const worlds = worldThemes;
export type Level = {
  name: string;
  world?: typeof worlds[number];
  background?: string;
  wallColor?: string;
  bounds: Rect;
  walls: Rect[];
  blocks?: Rect[];
  player: Point;
  enemies: { type: TankType; spawn: Point }[];
  allies?: { type: TankType; spawn: Point }[];
};

const typesById = new Map(tankTypes.map(type => [type.id, type]));

function rect([x, y, w, h]: number[]): Rect { return { x, y, w, h }; }
function point([x, y]: number[]): Point { return { x, y }; }

export const campaigns = packs.map((pack, packIndex) => {
  const start = packs.slice(0, packIndex).reduce((count, previous) => count + previous.levels.length, 0);
  return {
    ...pack,
    levels: pack.levels.map((level, index): Level => {
      const world = worlds[Math.floor((start + index) / WORLD_SIZE)];
      return {
        name: level.name,
        world,
        background: level.background ?? world.background,
        wallColor: level.wallColor ?? world.wallColor,
        bounds: rect(level.bounds),
        walls: level.walls.map(rect),
        blocks: level.blocks?.map(rect),
        player: point(level.player),
        allies: level.allies?.map(spawn => ({ type: typesById.get('support')!, spawn: point(spawn) })),
        enemies: level.enemies.map(([id, x, y]) => {
          const type = typesById.get(String(id));
          if (!type) throw new Error(`Unknown tank type ${id} in ${level.name}`);
          return { type, spawn: { x: Number(x), y: Number(y) } };
        }),
      };
    }),
  };
});
