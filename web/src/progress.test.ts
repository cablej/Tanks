import { expect, it } from 'vitest';
import { buyUpgrade, loadProgress, newCheckpoint, newProgress, resolveRound, saveProgress } from './progress';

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
