import { campaigns } from './content';

export const upgradeNames = ['Tank speed', 'Bullet speed', 'Bullet count'] as const;
export const MAX_UPGRADE = 4;
export const START_LIVES = 3;
export type Upgrade = 0 | 1 | 2;
export type Upgrades = [number, number, number];
export type Checkpoint = { level: number; lives: number; removed: number[] };
export type Progress = {
  points: number;
  upgrades: Upgrades;
  tutorialSeen: boolean;
  checkpoints: Record<string, Checkpoint>;
};

export function newProgress(): Progress {
  return { points: 0, upgrades: [0, 0, 0], tutorialSeen: false, checkpoints: {} };
}

export function newCheckpoint(level = 0): Checkpoint { return { level, lives: START_LIVES, removed: [] }; }

const storageKey = 'simply-tanks:v1';

export function loadProgress(storage: Storage): Progress {
  try {
    const value = JSON.parse(storage.getItem(storageKey) ?? 'null') as Partial<Progress> | null;
    if (!value || !Number.isInteger(value.points) || value.points! < 0 ||
        !Array.isArray(value.upgrades) || value.upgrades.length !== 3 ||
        !value.upgrades.every(n => Number.isInteger(n) && n >= 0 && n <= MAX_UPGRADE)) return newProgress();
    const checkpoints: Progress['checkpoints'] = {};
    for (const { id, levels } of campaigns) {
      const saved = value.checkpoints?.[id];
      if (saved && Number.isInteger(saved.level) && saved.level >= 0 && saved.level < levels.length &&
          Number.isInteger(saved.lives) && saved.lives > 0 &&
          Array.isArray(saved.removed) && saved.removed.every(n => Number.isInteger(n) && n > 0 && n <= levels[saved.level].enemies.length)) {
        checkpoints[id] = saved;
      }
    }
    return { points: value.points!, upgrades: value.upgrades, tutorialSeen: value.tutorialSeen === true, checkpoints };
  } catch {
    return newProgress();
  }
}

export function saveProgress(storage: Storage, progress: Progress): void {
  try {
    storage.setItem(storageKey, JSON.stringify(progress));
  } catch {
    // A blocked or full storage does not interrupt the run.
  }
}

export function upgradeCost(level: number): number {
  return (level + 1) * 75;
}

export function buyUpgrade(progress: Progress, upgrade: Upgrade): boolean {
  const current = progress.upgrades[upgrade];
  const cost = upgradeCost(current);
  if (current >= MAX_UPGRADE || progress.points < cost) return false;
  progress.points -= cost;
  progress.upgrades[upgrade]++;
  return true;
}

export function resolveRound(checkpoint: Checkpoint, outcome: 'won' | 'lost', stageCount: number, removed: number[]): {
  checkpoint: Checkpoint;
  complete: boolean;
  bonusLife: boolean;
} {
  if (outcome === 'won') {
    const level = checkpoint.level + 1;
    const bonusLife = level % 5 === 0;
    const complete = level === stageCount;
    return {
      checkpoint: complete ? newCheckpoint() : { level, lives: checkpoint.lives + Number(bonusLife), removed: [] },
      complete,
      bonusLife,
    };
  }

  const lives = checkpoint.lives - 1;
  return {
    checkpoint: lives ? { level: checkpoint.level, lives, removed: [...removed] } : newCheckpoint(),
    complete: lives === 0,
    bonusLife: false,
  };
}

export function recordCampaignRound(progress: Progress, pack: number, checkpoint: Checkpoint, outcome: 'won' | 'lost', removed: number[]) {
  const { id, levels } = campaigns[pack];
  const result = resolveRound(checkpoint, outcome, levels.length, removed);
  const next = campaigns[pack + 1];
  let nextCheckpoint: Checkpoint | undefined;
  if (result.complete) {
    delete progress.checkpoints[id];
    if (outcome === 'won' && next) {
      const saved = progress.checkpoints[next.id];
      nextCheckpoint = saved && (saved.level > 0 || saved.lives !== START_LIVES || saved.removed.length > 0)
        ? saved
        : { ...newCheckpoint(), lives: checkpoint.lives + Number(result.bonusLife) };
      progress.checkpoints[next.id] = nextCheckpoint;
    }
  } else {
    progress.checkpoints[id] = result.checkpoint;
  }
  return { ...result, nextCheckpoint };
}
