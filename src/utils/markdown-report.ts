import type { GroupedEntries } from '../types/dashboard-types';

export type DayLogs = {
  dateStr: string;
  weekday: string;
  grouped: GroupedEntries;
};

// Escape characters that would break Markdown link text
function escapeLinkText(text: string): string {
  return text.replace(/([\\[\]])/g, '\\$1');
}

// Format a week of activity as Markdown, oldest day first, skipping empty days.
export function formatWeekAsMarkdown(days: DayLogs[]): string {
  const sections: string[] = [];
  const sortedDays = [...days].sort((a, b) => a.dateStr.localeCompare(b.dateStr));

  for (const { dateStr, weekday, grouped } of sortedDays) {
    const categories = Object.keys(grouped).sort();
    if (categories.length === 0) continue;

    const lines = [`## ${dateStr} (${weekday})`];
    for (const category of categories) {
      lines.push('', `### ${category}`);
      const entries = [...grouped[category]].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
      for (const entry of entries) {
        lines.push(`- [${escapeLinkText(entry.title || 'No Title')}](${entry.url})`);
      }
    }
    sections.push(lines.join('\n'));
  }

  return sections.length > 0 ? `${sections.join('\n\n')}\n` : '';
}
