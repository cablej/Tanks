import './style.css';
import { campaigns, type Point } from './content';
import { buyUpgrade, loadProgress, MAX_UPGRADE, newCheckpoint, newProgress, resolveRound, saveProgress, type Checkpoint, type Upgrade, upgradeCost } from './progress';
import { centers, createRenderer, type BattleMode, type Joystick, type ShopAlert, upgradeButtons } from './renderer';
import { aim, createGame, fire, type Game, HEIGHT, layMine, step, WIDTH } from './simulation';

const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;
const renderer = createRenderer(canvas);
type Screen = 'home' | 'tutorial' | 'shop' | 'battle';

let storage: Storage | undefined;
try { storage = window.localStorage; } catch { /* Play without a save when storage is blocked. */ }
const progress = storage ? loadProgress(storage) : newProgress();
const persist = () => { if (storage) saveProgress(storage, progress); };

let screen: Screen = progress.tutorialSeen ? 'home' : 'tutorial';
let lesson = 0;
let alert: ShopAlert | undefined;
let pack = 0;
let selected = progress.checkpoints[campaigns[0].id]?.level ?? 0;
let checkpoint = newCheckpoint();
let game: Game | undefined;
let playedLevel = 1;
let roundLives = 3;
let mode: BattleMode = 'ready';
let message = '';
let afterRound = 0;
let advanceRound = () => {};
let credited = 0;
let scroll = 0;
let settle: { from: number; started: number } | undefined;
const restingJoystick = { origin: { x: 50, y: HEIGHT - 50 }, vector: { x: 0, y: 0 } };
let joystick: Joystick = restingJoystick;
let joystickId: number | undefined;
let mouseAim: Point | undefined;
const pointers = new Map<number, { origin: Point; dragged: boolean; started: number }>();
const keys = new Set<string>();

function clearInput(): void {
  keys.clear();
  pointers.clear();
  joystick = { origin: joystick.origin, vector: restingJoystick.vector };
  joystickId = undefined;
  mouseAim = undefined;
}

function setScreen(next: Screen): void {
  clearInput();
  screen = next;
  canvas.setAttribute('aria-label', `Simply Tanks: ${next}`);
}

function home(): void {
  const campaign = campaigns[pack];
  selected = progress.checkpoints[campaign.id]?.level ?? 0;
  scroll = 0;
  settle = undefined;
  setScreen('home');
}

function turnPage(direction: number): void {
  const next = Math.min(campaigns.length - 1, Math.max(0, pack + direction));
  scroll += (next - pack) * WIDTH * .75;
  if (next !== pack) {
    pack = next;
    selected = progress.checkpoints[campaigns[pack].id]?.level ?? 0;
  }
  settle = { from: scroll, started: performance.now() };
}

function startRound(): void {
  const campaign = campaigns[pack];
  game = createGame(campaign.levels[checkpoint.level], progress.upgrades, checkpoint.removed);
  playedLevel = campaigns.slice(0, pack).reduce((total, item) => total + item.levels.length, 0) + checkpoint.level + 1;
  roundLives = checkpoint.lives;
  credited = 0;
  mode = 'ready';
  setScreen('battle');
  joystick = restingJoystick;
}

function play(): void {
  const id = campaigns[pack].id;
  const saved = progress.checkpoints[id];
  checkpoint = saved?.level === selected ? saved : newCheckpoint(selected);
  progress.checkpoints[id] = checkpoint;
  persist();
  startRound();
}

function finish(outcome: 'won' | 'lost'): void {
  if (!game) return;
  clearInput();
  mode = 'ended';
  const campaign = campaigns[pack];
  const result = resolveRound(checkpoint, outcome, campaign.levels.length, game.enemies.filter(enemy => !enemy.alive).map(enemy => enemy.id));
  message = outcome === 'won' ? (result.bonusLife ? 'You won! You earned a life!' : 'You won!') : 'You lost!';
  const carry = checkpoint.lives + Number(result.bonusLife);
  checkpoint = result.checkpoint;
  progress.checkpoints[campaign.id] = checkpoint;
  if (result.complete && outcome === 'won' && pack + 1 < campaigns.length) {
    const next = campaigns[pack + 1];
    progress.checkpoints[next.id] ??= { ...newCheckpoint(), lives: carry };
    advanceRound = () => {
      pack++;
      checkpoint = progress.checkpoints[next.id];
      startRound();
    };
  } else {
    advanceRound = result.complete ? home : startRound;
  }
  persist();
  afterRound = .5;
}

function tutorial(): void {
  lesson = 0;
  setScreen('tutorial');
}

function advanceLesson(): void {
  if (++lesson === 5) {
    progress.tutorialSeen = true;
    persist();
    home();
  }
}

function askUpgrade(index: Upgrade): void {
  alert = { upgrade: index, available: progress.upgrades[index] < MAX_UPGRADE && progress.points >= upgradeCost(progress.upgrades[index]) };
}

function openShop(): void {
  alert = undefined;
  setScreen('shop');
}

function closeUpgrade(confirm: boolean): void {
  if (confirm && alert?.available && buyUpgrade(progress, alert.upgrade)) persist();
  alert = undefined;
}

function inBox(p: Point, center: Point, width: number, height = width): boolean {
  return Math.abs(p.x - center.x) < width / 2 && Math.abs(p.y - center.y) < height / 2;
}

function at(e: PointerEvent): Point {
  const box = canvas.getBoundingClientRect();
  return { x: (e.clientX - box.left) * WIDTH / box.width, y: (e.clientY - box.top) * HEIGHT / box.height };
}

function homeTap(point: Point): void {
  if (inBox(point, centers.upgrade, 64)) {
    openShop();
  } else if (inBox(point, centers.tutorial, 64)) {
    tutorial();
  } else if (inBox(point, centers.gameCenter, 64)) {
    return;
  } else if (inBox(point, centers.play, 64) ||
      inBox(point, centers.preview, WIDTH * .7, HEIGHT * .7)) {
    play();
  }
}

function shopTap(point: Point): void {
  if (alert) {
    if (inBox(point, { x: WIDTH / 2, y: HEIGHT / 2 + 37 }, 270, 44)) {
      closeUpgrade(point.x > WIDTH / 2);
    }
  } else if (inBox(point, centers.back, 64)) {
    home();
  } else {
    const row = upgradeButtons.findIndex(button => inBox(point, button, 40));
    if (row >= 0) askUpgrade(row as Upgrade);
  }
}

function pause(): void {
  mode = 'paused';
  clearInput();
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const point = at(event);
  canvas.focus({ preventScroll: true });
  if (screen === 'tutorial') {
    advanceLesson();
    return;
  }
  if (screen === 'shop') {
    shopTap(point);
    return;
  }
  if (screen === 'battle' && game) {
    if (mode === 'ready') { mode = 'running'; return; }
    if (mode === 'paused') {
      if (inBox(point, centers.exit, 60)) home();
      else mode = 'running';
      return;
    }
    if (mode !== 'running') return;
    if (inBox(point, centers.pause, 40)) { pause(); return; }
    if (event.pointerType === 'mouse') {
      mouseAim = point;
      fire(game, game.player, point);
      return;
    }
    mouseAim = undefined;
  }
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { origin: point, dragged: false, started: event.timeStamp });
});

canvas.addEventListener('pointermove', event => {
  const point = at(event);
  const track = pointers.get(event.pointerId);
  if (screen === 'home' && track) {
    const dx = point.x - track.origin.x;
    if (Math.abs(dx) > 5) {
      track.dragged = true;
      settle = undefined;
      scroll = dx;
    }
    return;
  }
  if (screen !== 'battle' || mode !== 'running' || !game) return;
  if (event.pointerType === 'mouse') {
    mouseAim = point;
    return;
  }
  if (!track) return;
  const dx = point.x - track.origin.x;
  const dy = point.y - track.origin.y;
  const length = Math.hypot(dx, dy);
  if (!track.dragged && length < 6) return;
  track.dragged = true;
  if (joystickId !== undefined && joystickId !== event.pointerId) return;
  joystickId = event.pointerId;
  const divisor = Math.max(35, length);
  joystick = { origin: track.origin, vector: { x: dx / divisor, y: dy / divisor } };
});

function release(event: PointerEvent): void {
  const track = pointers.get(event.pointerId);
  if (!track) return;
  pointers.delete(event.pointerId);
  const point = at(event);
  if (screen === 'home') {
    if (event.type !== 'pointerup') turnPage(0);
    else if (track.dragged) {
      const delta = point.x - track.origin.x;
      turnPage(delta < -100 ? 1 : delta > 100 ? -1 : 0);
    } else homeTap(point);
  } else if (screen === 'battle' && game && mode === 'running') {
    if (event.type === 'pointerup' && !track.dragged) {
      if (event.timeStamp - track.started >= 450) layMine(game, game.player);
      else fire(game, game.player, point);
    }
    if (joystickId === event.pointerId) {
      joystick = { origin: joystick.origin, vector: restingJoystick.vector };
      joystickId = undefined;
    }
  }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);

const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
const upgradeKeys = ['Digit1', 'Digit2', 'Digit3'];
window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const { code } = event;
  if (![...movement, 'Enter', 'Space', 'Escape', 'KeyM'].includes(code) &&
      !(screen === 'home' && code === 'KeyU') &&
      !(screen === 'shop' && upgradeKeys.includes(code))) return;
  event.preventDefault();
  if (screen === 'tutorial' && !event.repeat) {
    if (code === 'Enter' || code === 'Space') advanceLesson();
    else if (code === 'Escape') { progress.tutorialSeen = true; persist(); home(); }
  } else if (screen === 'home' && !event.repeat) {
    if (code === 'ArrowRight' || code === 'ArrowLeft') turnPage(code === 'ArrowRight' ? 1 : -1);
    else if (code === 'ArrowUp' || code === 'ArrowDown') {
      const count = campaigns[pack].levels.length;
      selected = (selected + count + (code === 'ArrowUp' ? 1 : -1)) % count;
    } else if (code === 'Enter' || code === 'Space') play();
    else if (code === 'KeyU') openShop();
  } else if (screen === 'shop' && !event.repeat) {
    if (alert) {
      if (code === 'Enter' || code === 'Space') closeUpgrade(true);
      else if (code === 'Escape') closeUpgrade(false);
    } else if (code === 'Escape') home();
    else {
      const row = upgradeKeys.indexOf(code);
      if (row >= 0) askUpgrade(row as Upgrade);
    }
  } else if (screen === 'battle' && game) {
    if (code === 'Escape' && !event.repeat) {
      if (mode === 'running') pause();
      else if (mode === 'paused') mode = 'running';
    } else if (mode === 'ready' && (movement.includes(code) || code === 'Enter' || code === 'Space')) {
      mode = 'running';
    }
    if (mode !== 'running') return;
    if (movement.includes(code)) keys.add(code);
    else if (code === 'KeyM' && !event.repeat) layMine(game, game.player);
  }
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'running' && screen === 'battle') pause();
});

const pressed = (...codes: string[]) => Number(codes.some(code => keys.has(code)));
let previous = performance.now();
function frame(now: number): void {
  const elapsed = Math.min(.05, (now - previous) / 1000);
  previous = now;
  if (screen === 'home') {
    if (settle) {
      const fraction = Math.min(1, (now - settle.started) / 500);
      scroll = settle.from * (1 - fraction * fraction);
      if (fraction === 1) settle = undefined;
    }
    renderer.home(pack, campaigns[pack].name, scroll);
  } else if (screen === 'tutorial') renderer.tutorial(lesson);
  else if (screen === 'shop') renderer.shop(progress, alert);
  else if (game) {
    if (mode === 'running') {
      if (mouseAim) aim(game.player, mouseAim);
      const move = joystickId === undefined ? {
        x: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
        y: pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp'),
      } : joystick.vector;
      step(game, elapsed, move);
      if (game.points !== credited) {
        progress.points += game.points - credited;
        credited = game.points;
        persist();
      }
      if (game.status !== 'active') finish(game.status);
    } else if (mode === 'ended' && (afterRound -= elapsed) <= 0) advanceRound();
    if (screen === 'battle' && game) {
      renderer.battle(game, mode, playedLevel, roundLives, joystick, message);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
