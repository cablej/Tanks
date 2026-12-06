import { expect, it } from 'vitest';
import { campaigns } from './content';
import { buyUpgrade, loadProgress, newCheckpoint, newProgress, recordCampaignRound, resolveRound, saveProgress, startCampaign } from './progress';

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

it('carries lives into the Gauntlet after leaving it without completing a round', () => {
  const progress = newProgress();
  expect(startCampaign(progress, 1)).toEqual(newCheckpoint());
  expect(progress.checkpoints[gauntlet.id]).toBeUndefined();

  const result = recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  expect(result.nextCheckpoint).toEqual({ level: 0, lives: 7, removed: [] });
  expect(progress.checkpoints[gauntlet.id]).toEqual(result.nextCheckpoint);
});

it('restores the carried lives after leaving before the first Gauntlet round ends', () => {
  const progress = newProgress();
  const collection = new Map<string, string>();
  const storage: Storage = {
    get length() { return collection.size; },
    clear: () => collection.clear(),
    getItem: (key: string) => collection.get(key) ?? null,
    key: (index: number) => [...collection.keys()][index] ?? null,
    removeItem: (key: string) => collection.delete(key),
    setItem: (key: string, value: string) => collection.set(key, value),
  };

  recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  saveProgress(storage, progress);

  const reopened = loadProgress(storage);
  expect(startCampaign(reopened, 1)).toEqual({ level: 0, lives: 7, removed: [] });
});

it('preserves three lives after a first-level Gauntlet loss with no defeated rivals', () => {
  const progress = newProgress();
  const { nextCheckpoint } = recordCampaignRound(progress, 0, { ...trainingFinal, lives: 3 }, 'won', []);
  expect(nextCheckpoint?.lives).toBe(4);
  recordCampaignRound(progress, 1, nextCheckpoint!, 'lost', []);
  expect(progress.checkpoints[gauntlet.id]).toEqual(newCheckpoint());

  const result = recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  expect(result.nextCheckpoint).toEqual(newCheckpoint());
  expect(progress.checkpoints[gauntlet.id]).toEqual(newCheckpoint());
});

it('resumes a legacy Gauntlet checkpoint without changing its format', () => {
  const legacy = newProgress();
  legacy.checkpoints[gauntlet.id] = newCheckpoint();
  const progress = loadProgress({ getItem: () => JSON.stringify(legacy) } as unknown as Storage);
  const result = recordCampaignRound(progress, 0, trainingFinal, 'won', []);
  expect(result.nextCheckpoint).toEqual(newCheckpoint());
});

it.each([undefined, 'different roster'])('keeps stage and lives but discards defeated slots with roster %s', roster => {
  const saved = newProgress();
  const checkpoint = { level: 4, lives: 5, removed: [1, 2], roster };
  saved.checkpoints[gauntlet.id] = checkpoint;
  const progress = loadProgress({ getItem: () => JSON.stringify(saved) } as unknown as Storage);

  expect(startCampaign(progress, 1)).toEqual({ level: 4, lives: 5, removed: [] });
});
