import { describe, expect, test } from 'vitest';
import { formatWeekAsMarkdown } from './markdown-report';

describe('formatWeekAsMarkdown', () => {
  test('formats days oldest first and skips empty days', () => {
    const markdown = formatWeekAsMarkdown([
      {
        dateStr: '2026-12-16',
        weekday: 'Wed',
        grouped: {
          '🔍 Reviewed PR': [
            {
              url: 'https://github.com/o/r/pull/2',
              title: 'Second [WIP]',
              category: '🔍 Reviewed PR',
              updatedAt: '2026-12-16T10:00:00.000Z'
            },
            {
              url: 'https://github.com/o/r/pull/1',
              title: 'First',
              category: '🔍 Reviewed PR',
              updatedAt: '2026-12-16T09:00:00.000Z'
            }
          ]
        }
      },
      { dateStr: '2026-12-15', weekday: 'Tue', grouped: {} },
      {
        dateStr: '2026-12-14',
        weekday: 'Mon',
        grouped: {
          '📝 Read Article': [
            {
              url: 'https://zenn.dev/a/articles/b',
              title: '',
              category: '📝 Read Article',
              updatedAt: '2026-12-14T09:00:00.000Z'
            }
          ]
        }
      }
    ]);

    expect(markdown).toBe(
      [
        '## 2026-12-14 (Mon)',
        '',
        '### 📝 Read Article',
        '- [No Title](https://zenn.dev/a/articles/b)',
        '',
        '## 2026-12-16 (Wed)',
        '',
        '### 🔍 Reviewed PR',
        '- [First](https://github.com/o/r/pull/1)',
        '- [Second \\[WIP\\]](https://github.com/o/r/pull/2)',
        ''
      ].join('\n')
    );
  });

  test('returns an empty string when there is no activity', () => {
    expect(formatWeekAsMarkdown([{ dateStr: '2026-12-14', weekday: 'Mon', grouped: {} }])).toBe('');
  });
});
