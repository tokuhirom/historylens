import { describe, expect, test } from 'vitest';
import { RecordingSuppressor } from './suppress';

describe('RecordingSuppressor', () => {
  test('suppresses a URL once within the duration', () => {
    let now = 0;
    const suppressor = new RecordingSuppressor(5000, () => now);
    suppressor.suppress('https://example.com/a');
    now = 1000;
    expect(suppressor.isSuppressed('https://example.com/a')).toBe(true);
    // Consumed: a later reload is recorded again
    expect(suppressor.isSuppressed('https://example.com/a')).toBe(false);
  });

  test('does not suppress after the duration', () => {
    let now = 0;
    const suppressor = new RecordingSuppressor(5000, () => now);
    suppressor.suppress('https://example.com/a');
    now = 6000;
    expect(suppressor.isSuppressed('https://example.com/a')).toBe(false);
  });

  test('prunes expired entries', () => {
    let now = 0;
    const suppressor = new RecordingSuppressor(5000, () => now);
    suppressor.suppress('https://example.com/a');
    suppressor.suppress('https://example.com/b');
    now = 10000;
    suppressor.suppress('https://example.com/c');
    expect(suppressor.size).toBe(1);
  });
});
