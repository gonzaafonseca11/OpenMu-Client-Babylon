import { describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openCommunity } from './community';

const DAY = 86_400_000;
const open = () => openCommunity(join(mkdtempSync(join(tmpdir(), 'community-')), 'site.sqlite'));
const report = { kind: 'bug', target: '', body: 'algo', link: '' };

describe('resolved reports', () => {
  test('are deleted a week after they were resolved, and no sooner', () => {
    const c = open();
    const done = c.postReport('a1', 'uno', report, 0);
    const open1 = c.postReport('a1', 'uno', report, 0);
    c.answerReport(done, 'done', 'listo', 10 * DAY);
    c.answerReport(open1, 'seen', 'mirando', 10 * DAY);

    c.pruneReports(17 * DAY - 1);
    expect(c.allReports().map(r => r.id).sort()).toEqual([done, open1].sort());

    c.pruneReports(17 * DAY + 1);
    expect(c.allReports().map(r => r.id)).toEqual([open1]);
  });

  test('count the week from the first time they were resolved, and start over if reopened', () => {
    const c = open();
    const id = c.postReport('a1', 'uno', report, 0);
    c.answerReport(id, 'done', 'listo', 1 * DAY);
    c.answerReport(id, 'done', 'listo, con nota', 5 * DAY);
    c.pruneReports(8 * DAY + 1);
    expect(c.allReports()).toEqual([]);

    const again = c.postReport('a1', 'uno', report, 0);
    c.answerReport(again, 'done', 'listo', 1 * DAY);
    c.answerReport(again, 'open', 'no, sigue', 2 * DAY);
    c.pruneReports(30 * DAY);
    expect(c.allReports().map(r => r.id)).toEqual([again]);
  });
});
