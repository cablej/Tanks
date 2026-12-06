import './style.css';
import { art } from './assets';
import { campaigns, type Point } from './content';
import { buyUpgrade, loadProgress, MAX_UPGRADE, newCheckpoint, newProgress, resolveRound, saveProgress, type Checkpoint, type Upgrade, upgradeCost, upgradeNames } from './progress';
import { createRenderer, type Joystick } from './renderer';
import { aim, createGame, fire, type Game, HEIGHT, shotLimit, step, WIDTH } from './simulation';

const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = byId<HTMLCanvasElement>('arena');
const levelSelect = byId<HTMLSelectElement>('levels');
const overlay = byId('arena-overlay');
const action = byId<HTMLButtonElement>('match-next');
const pause = byId<HTMLButtonElement>('pause');
const render = createRenderer(canvas);
const screenIds = ['menu', 'play-screen', 'tutorial', 'shop'] as const;
type Screen = typeof screenIds[number];
let screen: Screen = 'menu';

let storage: Storage | undefined;
try { storage = window.localStorage; } catch { /* Play without a save when storage is blocked. */ }
const progress = storage ? loadProgress(storage) : newProgress();
const persist = () => { if (storage) saveProgress(storage, progress); };
const displayPoints = () => { byId('points').textContent = String(progress.points); };

let packIndex = 0;
let checkpoint: Checkpoint = newCheckpoint();
const campaign = () => campaigns[packIndex];
let game: Game | undefined;
let mode: 'ready' | 'running' | 'paused' | 'ended' = 'ready';
let mouseAim: Point | undefined;
let nextAction = () => {};
const keys = new Set<string>();
const touchPoints = new Map<number, { origin: Point; dragged: boolean }>();
let joystick: Joystick | undefined;
let joystickId: number | undefined;
let creditedPoints = 0;

function clearInputs(): void {
  keys.clear();
  touchPoints.clear();
  joystick = undefined;
  joystickId = undefined;
}

function showScreen(next: Screen): void {
  clearInputs();
  screen = next;
  for (const id of screenIds) byId(id).hidden = id !== next;
}

function showMenu(): void {
  game = undefined;
  mode = 'ready';
  showScreen('menu');
  const pack = campaign();
  byId('pack-count').textContent = `${packIndex + 1} / ${campaigns.length}`;
  byId('pack-name').textContent = pack.name;
  byId('pack-details').textContent = pack.subtitle;
  levelSelect.replaceChildren(...pack.levels.map((level, index) => new Option(`${index + 1}. ${level.name}`, String(index))));
  levelSelect.value = String(progress.checkpoints[pack.id]?.level ?? 0);
}

function showOverlay(kicker: string, title: string, details: string, button: string, callback: () => void): void {
  byId('match-kicker').textContent = kicker;
  byId('match-title').textContent = title;
  byId('match-details').textContent = details;
  action.textContent = button;
  nextAction = callback;
  overlay.hidden = false;
  pause.disabled = true;
  action.focus({ preventScroll: true });
}

function startRound(): void {
  const pack = campaign();
  const level = pack.levels[checkpoint.level];
  game = createGame(level, progress.upgrades, checkpoint.removed);
  mode = 'ready';
  mouseAim = undefined;
  creditedPoints = 0;
  showScreen('play-screen');
  byId('level-number').textContent = `LEVEL ${checkpoint.level + 1} / ${pack.levels.length}`;
  byId('level-name').textContent = level.name;
  byId('lives').textContent = String(checkpoint.lives);
  updateAmmo();
  showOverlay(pack.name, level.name, 'Destroy every rival tank. Watch for ricochets.', 'Begin battle', resume);
}

function updateAmmo(): void {
  if (!game) return;
  const capacity = shotLimit(game);
  const free = capacity - game.bullets.filter(shot => shot.owner === 0).length;
  byId('ammo').textContent = `${free} / ${capacity}`;
}

function resume(): void {
  if (!game) return;
  mode = 'running';
  action.blur();
  pause.disabled = false;
  overlay.hidden = true;
}

function pauseRound(): void {
  if (mode !== 'running' || screen !== 'play-screen') return;
  mode = 'paused';
  clearInputs();
  showOverlay('HOLD POSITION', 'Paused', 'Take a breather. Your tank will be right here.', 'Resume battle', resume);
}

function finish(outcome: 'won' | 'lost'): void {
  if (!game) return;
  mode = 'ended';
  clearInputs();
  const pack = campaign();
  const result = resolveRound(checkpoint, outcome, pack.levels.length, game.enemies.filter(enemy => !enemy.alive).map(enemy => enemy.id));
  checkpoint = result.checkpoint;
  progress.checkpoints[pack.id] = checkpoint;
  persist();
  byId('lives').textContent = String(result.complete && outcome === 'lost' ? 0 : checkpoint.lives);
  const heading = outcome === 'won' ? (result.complete ? 'Campaign cleared' : 'Level cleared') : (result.complete ? 'Game over' : 'Tank down');
  const detail = outcome === 'won'
    ? result.bonusLife ? 'Fifth win! You earned a bonus life.' : 'All rival tanks eliminated.'
    : result.complete ? 'You are out of lives. The campaign resets.' : `${checkpoint.lives} ${checkpoint.lives === 1 ? 'life' : 'lives'} left. Defeated rivals stay down.`;
  showOverlay(outcome === 'won' ? 'MISSION COMPLETE' : 'BATTLE REPORT', heading, detail,
    result.complete ? 'Campaign menu' : outcome === 'won' ? 'Next level' : 'Retry level', result.complete ? showMenu : startRound);
}

const lessons = [
  ['Move your tank', 'Use WASD or arrow keys. On touch screens, drag anywhere in the arena to use a floating joystick.'],
  ['Aim and fire', 'Aim with the pointer and click to fire. On touch screens, tap where you want to shoot. You can tap with a second finger while dragging.'],
  ['Bank a shot', 'Your shots bounce once off walls and the edge. Try going around a wall or banking a round off the border. Ricochets can also hit your own tank.'],
  ['Save your ammo', 'Only a limited number of rounds can be on the field. Shots can knock each other out to free up space.'],
  ['Make every life count', 'You start with three lives and earn one every fifth win. Upgrade tank speed, bullet speed or bullet count with points earned in battle.'],
];
let lessonIndex = 0;

function showLesson(): void {
  byId<HTMLImageElement>('tutorial-page').src = art.lessons[lessonIndex];
  byId('lesson-title').textContent = lessons[lessonIndex][0];
  byId('lesson-detail').textContent = lessons[lessonIndex][1];
  byId('tutorial-count').textContent = `${lessonIndex + 1} / ${lessons.length}`;
  byId<HTMLButtonElement>('tutorial-prev').disabled = lessonIndex === 0;
  byId<HTMLButtonElement>('tutorial-next').disabled = lessonIndex === lessons.length - 1;
}

function showShop(): void {
  showScreen('shop');
  const list = byId('upgrade-list');
  list.replaceChildren();
  for (const [index, name] of upgradeNames.entries()) {
    const level = progress.upgrades[index];
    const cost = upgradeCost(level);
    const row = document.createElement('div');
    row.className = 'upgrade';
    const label = document.createElement('div');
    const title = document.createElement('strong');
    const rank = document.createElement('span');
    const button = document.createElement('button');
    title.textContent = name;
    rank.textContent = `${'●'.repeat(level)}${'○'.repeat(MAX_UPGRADE - level)}`;
    rank.setAttribute('aria-label', `Rank ${level} of ${MAX_UPGRADE}`);
    button.textContent = level >= MAX_UPGRADE ? 'Maxed' : `Buy for ${cost} pts`;
    button.setAttribute('aria-label', `${button.textContent}: ${name}`);
    button.disabled = level >= MAX_UPGRADE || progress.points < cost;
    button.addEventListener('click', () => {
      if (buyUpgrade(progress, index as Upgrade)) {
        persist();
        displayPoints();
        showShop();
      }
    });
    label.append(title, rank);
    row.append(label, button);
    list.append(row);
  }
}

function click(id: string, callback: () => void): void { byId(id).addEventListener('click', callback); }
byId<HTMLImageElement>('play-icon').src = art.play;
byId<HTMLImageElement>('upgrade-icon').src = art.upgrade;
byId<HTMLImageElement>('tutorial-icon').src = art.tutorial;
const pauseImage = new Image();
pauseImage.src = art.pause;
pauseImage.alt = '';
pause.append(pauseImage);
click('prev-pack', () => { packIndex = (packIndex + campaigns.length - 1) % campaigns.length; showMenu(); });
click('next-pack', () => { packIndex = (packIndex + 1) % campaigns.length; showMenu(); });
click('play', () => {
  const saved = progress.checkpoints[campaign().id];
  const selected = Number(levelSelect.value);
  checkpoint = saved?.level === selected ? saved : newCheckpoint(selected);
  progress.checkpoints[campaign().id] = checkpoint;
  persist();
  startRound();
});
click('match-next', () => nextAction());
click('match-exit', showMenu);
click('pause', pauseRound);
byId('home').addEventListener('click', event => { event.preventDefault(); showMenu(); });
click('tutorial-button', () => {
  lessonIndex = 0;
  progress.tutorialSeen = true;
  persist();
  showScreen('tutorial');
  showLesson();
});
click('tutorial-prev', () => { lessonIndex--; showLesson(); });
click('tutorial-next', () => { lessonIndex++; showLesson(); });
click('shop-button', showShop);
document.querySelectorAll('.back').forEach(button => button.addEventListener('click', showMenu));

function world(event: PointerEvent): Point {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) / rect.width * WIDTH, y: (event.clientY - rect.top) / rect.height * HEIGHT };
}

canvas.addEventListener('pointerdown', event => {
  if (!game || mode !== 'running' || event.button !== 0) return;
  const point = world(event);
  if (event.pointerType === 'mouse') {
    mouseAim = point;
    fire(game, game.player, point);
  } else {
    mouseAim = undefined;
    canvas.setPointerCapture(event.pointerId);
    touchPoints.set(event.pointerId, { origin: point, dragged: false });
  }
});
canvas.addEventListener('pointermove', event => {
  if (!game || mode !== 'running') return;
  const point = world(event);
  if (event.pointerType === 'mouse') {
    mouseAim = point;
    return;
  }
  const touch = touchPoints.get(event.pointerId);
  if (!touch) return;
  const dx = point.x - touch.origin.x;
  const dy = point.y - touch.origin.y;
  const length = Math.hypot(dx, dy);
  if (!touch.dragged && length < 6) return;
  touch.dragged = true;
  if (joystickId !== undefined && joystickId !== event.pointerId) return;
  joystickId = event.pointerId;
  const divisor = Math.max(35, length);
  joystick = { origin: touch.origin, vector: { x: dx / divisor, y: dy / divisor } };
});

function releasePointer(event: PointerEvent): void {
  const touch = touchPoints.get(event.pointerId);
  if (event.type === 'pointerup' && touch && !touch.dragged && game && mode === 'running') fire(game, game.player, world(event));
  touchPoints.delete(event.pointerId);
  if (joystickId === event.pointerId) {
    joystick = undefined;
    joystickId = undefined;
  }
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);

const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
window.addEventListener('keydown', event => {
  if (screen !== 'play-screen' || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Escape') {
    if (mode === 'running') pauseRound();
    else if (mode === 'paused') resume();
    return;
  }
  if (!movementKeys.has(event.code)) return;
  event.preventDefault();
  if (mode === 'ready') resume();
  if (mode === 'running') keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRound(); });

const pressed = (...codes: string[]) => Number(codes.some(code => keys.has(code)));
let last = performance.now();
function frame(now: number): void {
  const elapsed = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game && screen === 'play-screen') {
    if (mode === 'running') {
      const movement = joystick?.vector ?? {
        x: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
        y: pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp'),
      };
      if (mouseAim) aim(game.player, mouseAim);
      step(game, elapsed, movement);
      if (game.points > creditedPoints) {
        progress.points += game.points - creditedPoints;
        creditedPoints = game.points;
        displayPoints();
        persist();
      }
      updateAmmo();
      if (game.status !== 'active') finish(game.status);
    }
    render(game, joystick);
  }
  requestAnimationFrame(frame);
}
displayPoints();
showMenu();
requestAnimationFrame(frame);
