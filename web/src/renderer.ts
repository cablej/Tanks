import { art } from './assets';
import type { Point, TankType } from './content';
import { MAX_UPGRADE, type Progress, type Upgrade, upgradeCost } from './progress';
import { HEIGHT, type Game, type Tank, shotLimit, WIDTH } from './simulation';

export type Joystick = { origin: Point; vector: Point };
export type BattleMode = 'ready' | 'running' | 'paused' | 'ended';
export type ShopAlert = { upgrade: Upgrade; available: boolean };
export const centers = {
  play: { x: WIDTH / 2, y: HEIGHT - 37 },
  upgrade: { x: 37, y: HEIGHT - 37 },
  tutorial: { x: WIDTH - 37, y: HEIGHT - 37 },
  gameCenter: { x: WIDTH - 111, y: HEIGHT - 37 },
  back: { x: 37, y: 37 },
  pause: { x: 25, y: 25 },
  exit: { x: WIDTH / 2, y: HEIGHT / 2 + 75 },
  preview: { x: WIDTH / 2, y: HEIGHT / 2 - 25 },
};
export const upgradeButtons = [0, 1, 2].map(row => ({ x: WIDTH / 6 - 30, y: HEIGHT / 3 + 50 * row }));
const shopNames = ['Tank Speed', 'Bullet Speed', 'Bullet Count'];
const palette = ['#556270', '#4ecdc4', '#c7f464', '#ff6b6b', '#c44d58'];
const labels = 'Helvetica Neue, Helvetica, Arial, sans-serif';

export function createRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');
  const ctx = context;

  const fit = () => {
    const { width, height } = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
  };
  new ResizeObserver(fit).observe(canvas);
  fit();

  const clear = (color: string) => {
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  };

  const sprite = (image: HTMLImageElement, { x, y }: Point, w: number, h = w) => {
    if (image.complete && image.naturalWidth) ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
  };

  const label = (text: string, x: number, y: number, size: number, color = '#fff', align: CanvasTextAlign = 'center', weight = '') => {
    ctx.font = `${weight ? weight + ' ' : ''}${size}px ${labels}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  const tank = (entity: Tank, color: string, type?: TankType) => {
    if (!entity.alive) return;
    ctx.save();
    ctx.translate(entity.x, entity.y);
    if (type?.tread) {
      ctx.fillStyle = type.tread;
      ctx.fillRect(-12.5, -12.5, 25, 25);
    }
    ctx.fillStyle = color;
    if (type?.tread) {
      ctx.fillRect(-9.5, -11.5, 19, 23);
      ctx.fillStyle = type.cap;
      ctx.fillRect(-5, -5, 10, 10);
    } else {
      ctx.fillRect(-12.5, -12.5, 25, 25);
    }
    ctx.rotate(entity.angle);
    const [length, width] = type?.turret ?? [17.68, 5];
    ctx.fillStyle = type?.tread ?? '#000';
    ctx.fillRect(0, type?.turret ? -width / 2 : 0, length, width);
    if (type?.cap) {
      ctx.fillStyle = type.cap;
      ctx.fillRect(length - 3, -width / 2, 3, width);
    }
    ctx.restore();
  };

  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  };

  return {
    home(pack: number, title: string, offset: number) {
      clear('#fff');
      for (const [index, image] of art.previews.entries()) {
        sprite(image, { x: centers.preview.x + (index - pack) * WIDTH * .75 + offset, y: centers.preview.y }, WIDTH * .7, HEIGHT * .7);
      }
      sprite(art.check, { x: 15, y: 15 }, 10);
      label(title, WIDTH / 2, 18, 15, '#000');
      sprite(art.play, centers.play, 64);
      sprite(art.upgrade, centers.upgrade, 64);
      sprite(art.tutorial, centers.tutorial, 64);
      sprite(art.gameCenter, centers.gameCenter, 64);
    },

    tutorial(page: number) {
      clear('#fff');
      sprite(art.lessons[page], { x: WIDTH / 2, y: HEIGHT / 2 }, WIDTH, HEIGHT);
    },

    shop(progress: Progress, alert?: ShopAlert) {
      clear('#4ecdc4');
      sprite(art.back, centers.back, 64);
      label('Upgrade your tank!', WIDTH / 2, 43, 36);
      label(`${progress.points} Points`, WIDTH - 25, HEIGHT - 5, 36, '#fff', 'right');
      shopNames.forEach((name, row) => {
        const button = upgradeButtons[row];
        const level = progress.upgrades[row];
        sprite(art.add, button, 40);
        label(`${name}:`, WIDTH / 6, button.y, 28, '#fff', 'left');
        label(`${upgradeCost(level)} points`, WIDTH / 6 + 50, button.y + 20, 18, '#fff', 'left');
        for (let rank = 0; rank < MAX_UPGRADE; rank++) {
          sprite(rank < level ? art.filled : art.empty, { x: WIDTH / 6 + 186 + 42 * rank, y: button.y - 8 }, 32);
        }
      });

      if (!alert) return;
      ctx.fillStyle = '#0006';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      const left = WIDTH / 2 - 135;
      const right = WIDTH / 2 + 135;
      const top = HEIGHT / 2 - 59;
      const bottom = HEIGHT / 2 + 59;
      const radius = 12;
      ctx.beginPath();
      ctx.moveTo(left + radius, top);
      ctx.arcTo(right, top, right, bottom, radius);
      ctx.arcTo(right, bottom, left, bottom, radius);
      ctx.arcTo(left, bottom, left, top, radius);
      ctx.arcTo(left, top, right, top, radius);
      ctx.closePath();
      ctx.fillStyle = '#eeeef1';
      ctx.fill();
      if (alert.available) {
        label(`Are you sure that you want to upgrade`, WIDTH / 2, HEIGHT / 2 - 18, 14, '#000');
        label(`${shopNames[alert.upgrade]} for ${upgradeCost(progress.upgrades[alert.upgrade])} points?`, WIDTH / 2, HEIGHT / 2 + 2, 14, '#000');
        label('Cancel', WIDTH / 2 - 67.5, HEIGHT / 2 + 41, 17, '#007aff');
        label('Yes, Purchase', WIDTH / 2 + 67.5, HEIGHT / 2 + 41, 17, '#007aff', 'center', '600');
      } else {
        label('You are unable to buy this item.', WIDTH / 2, HEIGHT / 2 - 3, 14, '#000');
        label('Done', WIDTH / 2, HEIGHT / 2 + 41, 17, '#007aff', 'center', '600');
      }
      ctx.fillStyle = '#aaaab0';
      ctx.fillRect(WIDTH / 2 - 135, HEIGHT / 2 + 15, 270, .5);
      if (alert.available) ctx.fillRect(WIDTH / 2, HEIGHT / 2 + 15, .5, 44);
    },

    battle(game: Game, mode: BattleMode, level: number, lives: number, joystick: Joystick, message: string) {
      clear('#fff');
      const { bounds, walls, background, wallColor } = game.level;
      const ground = background ?? '#556270';
      const cover = wallColor ?? '#4ecdc4';
      ctx.fillStyle = ground;
      ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
      ctx.fillStyle = cover;
      for (const wall of walls) ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
      for (const block of game.blocks) {
        ctx.fillStyle = '#d9a678';
        ctx.fillRect(block.x, block.y, block.w, block.h);
        ctx.fillStyle = '#875d47';
        ctx.fillRect(block.x, block.y + block.h / 2, block.w, 1);
        ctx.fillRect(block.x + block.w / 2, block.y, 1, block.h / 2);
      }

      for (const entity of [...game.enemies, ...game.allies]) {
        if (entity.type.stealth && entity.visibleFor <= 0) {
          if (!entity.alive) continue;
          ctx.save();
          ctx.globalAlpha = .22;
          ctx.translate(entity.x, entity.y);
          ctx.rotate(entity.bodyAngle);
          ctx.fillStyle = '#25242a';
          ctx.fillRect(-12, -11, 6, 2);
          ctx.fillRect(-12, 9, 6, 2);
          ctx.restore();
        } else tank(entity, entity.type.color, entity.type);
      }
      tank(game.player, '#0433ff');

      for (const mine of game.mines) {
        circle(mine.x, mine.y, 6, '#292521');
        circle(mine.x, mine.y, 2.8, Math.floor(mine.fuse * 12) % 2 ? '#ff6b6b' : '#f1cc35');
      }
      for (const blast of game.blasts) {
        ctx.save();
        ctx.globalAlpha = blast.time * 2.6;
        circle(blast.x, blast.y, 49 * (1 - blast.time * 2), '#ffb45e');
        ctx.restore();
      }

      for (const shot of game.bullets) {
        ctx.save();
        ctx.translate(shot.x, shot.y);
        ctx.rotate(Math.atan2(shot.vy, shot.vx));
        if (shot.rocket) {
          ctx.fillStyle = '#f7a044';
          ctx.fillRect(-9, -1, 5, 2);
          ctx.fillStyle = '#272830';
          ctx.fillRect(-4, -2, 8, 4);
          ctx.fillStyle = '#fff';
          ctx.fillRect(2, -1, 4, 2);
        } else sprite(art.shell, { x: 0, y: 0 }, 8, 5);
        ctx.restore();
      }

      label(`Level : ${level}`, WIDTH / 2, HEIGHT - 25, 32);
      label(`Lives : ${lives}`, WIDTH, 25, 25, '#fff', 'right');
      const capacity = shotLimit(game);
      const used = game.bullets.filter(shot => shot.owner === 0).length;
      for (let i = 0; i < capacity; i++) {
        const x = WIDTH / 2 - 5 + i * 15 - 10 * Math.floor(capacity / 2);
        sprite(capacity - i <= used ? art.empty : art.filled, { x, y: 10 }, 10);
      }
      sprite(mode === 'paused' ? art.resume : art.pause, centers.pause, 40);

      const colors = palette.filter(color => color !== ground);
      const { origin, vector } = joystick;
      circle(origin.x, origin.y, 35, colors[0]);
      circle(origin.x + vector.x * 35, origin.y + vector.y * 35, 20, colors[1]);

      if (mode === 'paused') {
        sprite(art.exit, centers.exit, 60);
        label('Tap the screen to resume.', WIDTH / 2, HEIGHT / 2, 35);
      } else if (mode === 'ready') {
        if (level > 2 && game.level.world) {
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
          ctx.shadowBlur = 3;
          label(game.level.world.name, WIDTH / 2, HEIGHT / 2 - 17, 36);
          label('Tap the screen to begin.', WIDTH / 2, HEIGHT / 2 + 17, 25);
          ctx.restore();
        } else {
          label('Tap the screen to begin.', WIDTH / 2, HEIGHT / 2, 40);
        }
      } else if (mode === 'ended') {
        label(message, WIDTH / 2, HEIGHT / 2, message.length > 20 ? 35 : 45);
      }
    },
  };
}
