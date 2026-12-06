import { art } from './assets';
import type { Point } from './content';
import { HEIGHT, type Game, type Tank, WIDTH } from './simulation';

export type Joystick = { origin: Point; vector: Point };

const shell = new Image();
shell.src = art.shell;

export function createRenderer(canvas: HTMLCanvasElement): (game: Game, joystick?: Joystick) => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');

  const fit = () => {
    const { width, height } = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
  };
  new ResizeObserver(fit).observe(canvas);

  const drawTank = (tank: Tank, color: string) => {
    if (!tank.alive) return;
    ctx.save();
    ctx.translate(tank.x, tank.y);
    ctx.fillStyle = color;
    ctx.fillRect(-12.5, -12.5, 25, 25);
    ctx.rotate(tank.angle);
    ctx.fillStyle = '#101417';
    ctx.fillRect(0, 0, 17.5, 5);
    ctx.restore();
  };

  return (game, joystick) => {
    const { bounds, walls, background, wallColor } = game.level;
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.fillStyle = '#2c4149';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = background ?? '#556270';
    ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    ctx.fillStyle = wallColor ?? '#4ecdc4';
    for (const wall of walls) ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    for (const enemy of game.enemies) drawTank(enemy, enemy.type.color);
    for (const ally of game.allies) drawTank(ally, ally.type.color);
    drawTank(game.player, '#0433ff');

    for (const shot of game.bullets) {
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      if (shell.complete && shell.naturalWidth) ctx.drawImage(shell, -4, -2.5, 8, 5);
      else {
        ctx.fillStyle = '#fbf0ca';
        ctx.fillRect(-4, -2.5, 8, 5);
      }
      ctx.restore();
    }

    if (joystick) {
      const { origin, vector } = joystick;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 35, 0, 2 * Math.PI);
      ctx.fillStyle = '#182d37a0';
      ctx.fill();
      ctx.strokeStyle = '#ffffff9c';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(origin.x + vector.x * 27, origin.y + vector.y * 27, 15, 0, 2 * Math.PI);
      ctx.fillStyle = '#f6fff5c4';
      ctx.fill();
    }
  };
}
