import { expect, it } from 'vitest';
import { campaigns } from './content';
import { buyUpgrade, loadProgress, newCheckpoint, newProgress, recordCampaignRound, resolveRound, saveProgress } from './progress';

it('subtracts a life while retaining defeated rivals, and resets when lives are gone', () => {
  const first = resolveRound(newCheckpoint(2), 'lost', 8, [1, 3]);
  expect(first.checkpoint).toEqual({ level: 2, lives: 2, removed: [1, 3] });
  expect(resolveRound({ ...first.checkpoint, lives: 1 }, 'lost', 8, [1, 3])).toEqual({
    checkpoint: newCheckpoint(), complete: true, bonusLife: false,
  });
});

it('moves to the next level, giving a bonus life every fifth win', () => {
  expect(resolveRound(newCheckpoint(4), 'won', 8, [1])).toEqual({
    checkpoint: { level: 5, lives: 4, removed: [] }, complete: false, bonusLife: true,
  });
  expect(resolveRound(newCheckpoint(7), 'won', 8, []).complete).toBe(true);
});

it('charges progressive upgrade costs and round-trips saves', () => {
  const collection = new Map<string, string>();
  const storage = {
    getItem: (key: string) => collection.get(key) ?? null,
    setItem: (key: string, value: string) => { collection.set(key, value); },
  } as Storage;
  const progress = newProgress();
  progress.points = 230;
  progress.checkpoints['training-grounds'] = { level: 1, lives: 2, removed: [2] };

  expect(buyUpgrade(progress, 0)).toBe(true);
  expect(buyUpgrade(progress, 0)).toBe(true);
  expect(buyUpgrade(progress, 2)).toBe(false);
  expect(progress.points).toBe(5);
  saveProgress(storage, progress);
  expect(loadProgress(storage)).toEqual(progress);
});

const [training, gauntlet] = campaigns;
const trainingFinal = { ...newCheckpoint(training.levels.length - 1), lives: 6 };

it('resumes an in-progress Gauntlet, even on its first level after a loss', () => {
  const progress = newProgress();
  const saved = { level: 0, lives: 2, removed: [1] };
  progress.checkpoints[gauntlet.id] = saved;
  const result = recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  expect(result.nextCheckpoint).toEqual(saved);
  expect(progress.checkpoints[gauntlet.id]).toEqual(saved);
});

it('carries lives and the bonus into a fresh Gauntlet after completing it', () => {
  const progress = newProgress();
  const gauntletFinal = newCheckpoint(gauntlet.levels.length - 1);
  progress.checkpoints[gauntlet.id] = gauntletFinal;
  recordCampaignRound(progress, 1, gauntletFinal, 'won', []);
  expect(progress.checkpoints[gauntlet.id]).toBeUndefined();
  const result = recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  expect(result.nextCheckpoint).toEqual({ level: 0, lives: 7, removed: [] });
  expect(progress.checkpoints[gauntlet.id]).toEqual(result.nextCheckpoint);
});

it('does not resume a default Gauntlet checkpoint left by an older version', () => {
  const progress = newProgress();
  progress.checkpoints[gauntlet.id] = newCheckpoint();
  const result = recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  expect(result.nextCheckpoint?.lives).toBe(7);
});
