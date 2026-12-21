import fs from 'fs';
import path from 'path';
import React from 'react';
import { PixelRatio } from 'react-native';
import { render } from '@testing-library/react-native';
import {
  BACK_INK, LADDER_ART, ONE_OFF_ART, RELIEF_BACK, RELIEF_CUT, RELIEF_ENGRAVED, RELIEF_FACE, RELIEF_RAISED, badgeAccessibilityLabel, badgeLook, metalFor, stampFor,
} from '../constants/achievements';
import { BADGE_ART } from '../constants/badgeArt';
import AchievementBadge from '../components/achievements/AchievementBadge';
import BadgeBack, { BACK_MIRROR, backLines, backRowsFor, fitBack, underLines } from '../components/achievements/BadgeBack';
import { amountText, earnedLine, goalText } from '../utils/achievements';
import FlipBadge from '../components/achievements/FlipBadge';
import { estimateWidth, layoutBack } from '../utils/badgeBackLayout';
import { setReduceMotionForTests } from '../utils/motion';

// The server's catalogue (src/utils/achievements.py) is the source of keys;
// every badge it can award needs art here, with the same number of rungs
jest.mock('react-native-gesture-handler', () => require('./testUtils').gestureHandlerStub());

const SERVER = fs.readFileSync(path.join(__dirname, '..', '..', 'utils', 'achievements.py'), 'utf8');

function serverLadders(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of SERVER.matchAll(/Ladder\('(\w+)',[\s\S]*?\{'(?:any|lbs|mi)': \[([^\]]*)\]/g)) {
    out[m[1]] = m[2].split(',').filter(s => s.trim()).length;
  }
  for (const m of SERVER.matchAll(/_plates\('[^']+', '(\w+)'\)/g)) out[`plates_${m[1].toLowerCase()}`] = 4;
  return out;
}
const serverOneOffs = () => [...SERVER.matchAll(/^ {4}'((?:feat|hidden)_\w+)': +[({']/gm)].map(m => m[1]);

describe('catalogue mirror', () => {
  it('has art for every ladder the server awards, with the same rung count', () => {
    const ladders = serverLadders();
    expect(Object.keys(ladders).length).toBe(12);
    for (const [track, rungs] of Object.entries(ladders)) {
      expect(LADDER_ART[track]).toBeDefined();
      expect(LADDER_ART[track].rungs).toBe(rungs);
    }
  });

  it('has art for every feat and hidden badge the server awards', () => {
    const keys = serverOneOffs();
    expect(keys.length).toBeGreaterThanOrEqual(14);
    for (const key of keys) {
      expect(ONE_OFF_ART[key]).toBeDefined();
      expect(BADGE_ART[ONE_OFF_ART[key].art]).toBeDefined();
    }
  });
});

describe('badgeLook', () => {
  it('runs bronze, silver, gold, then marble on top', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(r => metalFor(r, 8)))
      .toEqual(['bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'gold', 'marble']);
    expect([1, 2, 3, 4].map(r => metalFor(r, 4))).toEqual(['bronze', 'silver', 'gold', 'marble']);
    expect(metalFor(6, 6)).toBe('marble');
  });

  it('stamps the threshold short', () => {
    expect(stampFor(1)).toBe('1');
    expect(stampFor(26.2)).toBe('26.2');
    expect(stampFor(1000)).toBe('1K');
    expect(stampFor(2500)).toBe('2.5K');
    expect(stampFor(5_000_000)).toBe('5M');
  });

  it('crowns only the top rung', () => {
    expect(badgeLook('workouts_8', { threshold: 1000 })).toMatchObject({ art: 'work', metal: 'marble', stamp: '1K', top: true });
    expect(badgeLook('workouts_7', { threshold: 500 }).top).toBe(false);
  });

  it('draws plates with the lift and the plate count, and mountains with no stamp', () => {
    expect(badgeLook('plates_deadlift_3', { threshold: 140 })).toMatchObject({ art: 'plate', label: 'DEADLIFT', plates: 3, stamp: '140' });
    expect(badgeLook('elevation_4', { threshold: 2917 }).stamp).toBe('');
  });

  it('stamps the club in the user’s unit', () => {
    expect(badgeLook('feat_1000_club').stamp).toBe('1000');
    expect(badgeLook('feat_1000_club', { weightUnit: 'kg' }).stamp).toBe('450');
  });

  it('keeps shape and stamp when locked, in the locked greys', () => {
    expect(badgeLook('workouts_6', { threshold: 250, locked: true })).toMatchObject({ art: 'work', metal: 'locked', stamp: '250' });
  });

  it('draws an unknown key as the plain shard, never guessing', () => {
    expect(badgeLook('workouts_99').art).toBe('hidden');
    expect(badgeLook('nonsense').art).toBe('hidden');
  });
});

describe('badgeAccessibilityLabel', () => {
  it('says when it was earned, on the workout’s own day', () => {
    expect(badgeAccessibilityLabel('Hekaton', { earnedAt: '2026-09-28T00:00:00' })).toBe('Hekaton, earned September 28');
  });
  it('says how far along a locked badge is', () => {
    expect(badgeAccessibilityLabel('Phalanx', { value: 137, threshold: 250 })).toBe('Phalanx, locked, 137 of 250');
  });
  it('gives nothing away for an unfound hidden badge', () => {
    expect(badgeAccessibilityLabel('Pi', { hiddenUnfound: true })).toBe('Hidden badge, not found yet');
  });
});

describe('AchievementBadge', () => {
  const paths = (tree: ReturnType<typeof render>) =>
    tree.UNSAFE_root.findAll(n => typeof n.props.d === 'string').map(n => n.props.d as string);

  it('wears the olive crown only on a marble top rung', () => {
    const top = render(<AchievementBadge badgeKey="workouts_8" threshold={1000} size={64} />);
    const lower = render(<AchievementBadge badgeKey="workouts_7" threshold={500} size={64} />);
    const lockedTop = render(<AchievementBadge badgeKey="workouts_8" threshold={1000} size={64} locked />);
    const crown = (t: ReturnType<typeof render>) => t.UNSAFE_root.findAll(n => n.props.fill === 'url(#olive)').length > 0;
    expect(crown(top)).toBe(true);
    expect(crown(lower)).toBe(false);
    expect(crown(lockedTop)).toBe(false);
  });

  it('never draws a hidden badge’s own shape before it is found', () => {
    const unfound = paths(render(<AchievementBadge size={64} />));
    expect(unfound).toContain(BADGE_ART.hidden.shape);
    for (const key of Object.keys(ONE_OFF_ART).filter(k => k.startsWith('hidden_'))) {
      expect(unfound).not.toContain(BADGE_ART[ONE_OFF_ART[key].art].shape);
    }
  });

  it('carries its accessibility label', () => {
    const { getByLabelText } = render(<AchievementBadge badgeKey="workouts_5" threshold={100} size={64} accessibilityLabel="Hekaton, earned September 28" />);
    expect(getByLabelText('Hekaton, earned September 28')).toBeTruthy();
  });
});

describe('badge back layout', () => {
  const earned = { date: 'Sep 28, 2026', workoutName: 'Push Day', countLine: 'your 100th workout' };

  it('fits every line inside the outline at its own height', () => {
    const fitted = fitBack('work', backLines({ badgeKey: 'workouts_5', title: 'Hekaton', earned }));
    expect(fitted.under).toEqual([]);
    for (const l of fitted.layout.lines) {
      const width = estimateWidth(l.text, l.size, l.weight, l.spacing);
      for (let y = Math.floor(l.y - l.size * 0.74); y <= Math.ceil(l.y); y++) {
        const [cx, half] = BADGE_ART.work.backRows[y];
        expect(l.x - width / 2).toBeGreaterThanOrEqual(cx - half - 1e-6);
        expect(l.x + width / 2).toBeLessThanOrEqual(cx + half + 1e-6);
      }
    }
  });

  it('cuts a long workout name with an ellipsis rather than overflowing', () => {
    const fitted = fitBack('work', backLines({
      badgeKey: 'workouts_5', title: 'Hekaton',
      earned: { ...earned, workoutName: 'Saturday Morning Long Run Along The River And Back Again' },
    }));
    const line = fitted.layout.lines.find(l => l.text.startsWith('Saturday'));
    expect(line?.text.endsWith('…')).toBe(true);
  });

  it('wraps a long name onto two lines', () => {
    const fitted = fitBack('work', backLines({ badgeKey: 'hidden_three_hundred', title: 'The Three Hundred', earned: { ...earned, countLine: 'your 300th workout' } }));
    const texts = fitted.layout.lines.map(l => l.text);
    expect(texts).toContain('THE THREE');
    expect(texts).toContain('HUNDRED');
  });

  // Each badge's own lines, as the badge card builds them. A feat's line is a
  // sentence ("Deadlifted twice your bodyweight"); before it could wrap, the
  // back of every feat, most hidden badges and Dodekatheon came out blank
  it("shows every line of every badge's back, on the back or under the badge, and the date on the back", () => {
    const ladders: { track: string; unit: string; thresholds: number[] }[] = [];
    for (const m of SERVER.matchAll(/Ladder\('(\w+)',[^{]*\{([^}]*)\}/g)) {
      for (const u of m[2].matchAll(/'(\w+)': \[([^\]]*)\]/g)) {
        ladders.push({ track: m[1], unit: u[1], thresholds: u[2].split(',').filter(s => s.trim()).map(s => Number(s.replace(/_/g, ''))) });
      }
    }
    for (const lift of ['bench', 'squat', 'deadlift']) {
      ladders.push({ track: `plates_${lift}`, unit: 'lbs', thresholds: [135, 225, 315, 405] }, { track: `plates_${lift}`, unit: 'kg', thresholds: [60, 100, 140, 180] });
    }
    expect(ladders.length).toBeGreaterThan(15);
    const badges = [
      ...ladders.flatMap(l => l.thresholds.map((t, i) => ({ key: `${l.track}_${i + 1}`, track: l.track as string | null, threshold: t as number | undefined, unit: l.unit }))),
      ...Object.keys(ONE_OFF_ART).map(key => ({ key, track: null, threshold: undefined, unit: 'any' })),
    ];
    const shown = (fitted: ReturnType<typeof fitBack>) => fitted.layout.lines.map(l => l.text).join(' ');
    // Outlines with no room for even the date: their backs are left plain
    const plain = new Set(['h_neo', 'h_tri']);
    for (const b of badges) {
      const du = b.unit === 'km' || b.unit === 'kg' ? 'km' : 'mi';
      const unit = b.unit === 'any' ? du : b.unit;
      const what = earnedLine(b.key, b.threshold, unit, du);
      // The longest single-word title in the catalogue, which can only shrink
      const title = 'Dodekatheon';
      const earnedSpecs = backLines({ badgeKey: b.key, title, earned: { date: 'Sep 28, 2026', workoutName: 'Push Day', countLine: what || null } });
      const progress = b.track && b.threshold != null
        ? { goal: goalText(b.track, b.threshold, unit, du), soFar: `${amountText(b.track, b.threshold * 0.55, unit, du)} so far`, toGo: `${amountText(b.track, b.threshold * 0.45, unit, du)} to go` }
        : { goal: what };
      const lockedSpecs = backLines({ badgeKey: b.key, title, progress });
      for (const [state, specs] of [['earned', earnedSpecs], ['locked', lockedSpecs]] as const) {
        const art = badgeLook(b.key, { threshold: b.threshold, locked: state === 'locked' }).art;
        const fitted = fitBack(art, specs);
        const words = shown(fitted).replace(/…/g, '').split(/\s+/);
        for (const spec of specs.filter(s => !s.ellipsize && !fitted.under.includes(s))) {
          for (const word of spec.text.split(' ')) expect([b.key, state, words.includes(word)]).toEqual([b.key, state, true]);
        }
        if (!plain.has(art)) {
          const key = state === 'earned' ? 'Sep' : 'NOT';
          expect([b.key, b.unit, state, words.includes(key)]).toEqual([b.key, b.unit, state, true]);
        }
      }
    }
  });

  // A badge turned over is the same object: Herculean's octagon only holds its
  // back without the meaning, which it gives up rather than its outline
  it("keeps the badge's own outline on the back, giving up the meaning before the outline", () => {
    const specs = backLines({ badgeKey: 'volume_8', title: 'Herculean', earned: { date: 'Sep 28, 2026', workoutName: 'Push Day', countLine: earnedLine('volume_8', 5000000, 'lbs', 'mi') } });
    expect(specs.some(sp => sp.meaning)).toBe(true);
    expect(layoutBack(backRowsFor('vol'), specs)).toBeNull();
    const fitted = fitBack('vol', specs);
    expect(fitted.under.map(u => u.text)).toEqual([specs.find(x => x.meaning)!.text]);
    const shown = fitted.layout.lines.map(l => l.text);
    for (const sp of specs.filter(x => !x.meaning)) expect(shown.join(' ')).toContain(sp.text.split(' ')[0]);
  });

  it('lays the back out on the outline as seen from behind', () => {
    expect(backRowsFor('vol')).toEqual(BADGE_ART.vol.backRows.map(([c, h]) => [64 - c, h]));
  });

  it("draws the back's outline mirrored, with its fittings", () => {
    const tree = render(
      <BadgeBack badgeKey="hours_1" title="Hōra" threshold={10} size={200} earned={{ date: 'Sep 28, 2026' }} />,
    );
    const mirrored = tree.UNSAFE_root.findAll(n => n.props.transform === BACK_MIRROR && typeof n.type !== 'string');
    const drawn = mirrored.flatMap(g => g.findAll(n => typeof n.props.d === 'string').map(n => n.props.d));
    expect(drawn).toContain(BADGE_ART.hours.shape);
    expect(drawn).toContain(BADGE_ART.hours.extra);
  });

  // A narrow outline keeps the date on the back, broken after the day, and
  // the name and the rest go under the badge
  it('keeps the date on a narrow back and moves the rest under the badge', () => {
    const specs = backLines({ badgeKey: 'feat_marathon', title: 'Marathon', earned: { date: 'Sep 28, 2026', workoutName: 'Race Day', countLine: 'A marathon in one run' } });
    const fitted = fitBack(badgeLook('feat_marathon').art, specs);
    expect(fitted.layout.lines.map(l => l.text)).toEqual(['EARNED', 'Sep 28,', '2026']);
    expect(underLines(fitted.under, 'Marathon').map(u => u.text)).toEqual(
      ['Marathon', 'Race Day', 'A marathon in one run', specs.find(x => x.meaning)!.text],
    );
  });

  it('leaves a back with no room plain, everything under the badge, the label run into its line', () => {
    const goal = earnedLine('hidden_triad', undefined, 'lbs', 'mi');
    const specs = backLines({ badgeKey: 'hidden_triad', title: 'Triad', progress: { goal } });
    const fitted = fitBack(badgeLook('hidden_triad', { locked: true }).art, specs);
    expect(fitted.layout.lines).toEqual([]);
    expect(underLines(fitted.under, 'Triad').slice(0, 2)).toEqual([
      { text: 'Triad', kind: 'name' }, { text: `Not yet: ${goal}`, kind: 'line' },
    ]);
    // Read, never rewritten: the same lines lay out the back next time
    expect(specs[1].text).toBe('NOT YET');
  });

  it('moves a line the back cannot hold under the badge, keeping the date', () => {
    const countLine = 'An absurdly long line that could never possibly fit on any badge back at all, however small';
    const specs = backLines({ badgeKey: 'workouts_5', title: 'Hekaton', earned: { date: 'Sep 28, 2026', workoutName: 'Push Day', countLine } });
    const fitted = fitBack('work', specs);
    expect(fitted.layout.lines.map(l => l.text)).toContain('Sep 28, 2026');
    expect(fitted.under.map(u => u.text)).toContain(countLine);
  });

  it('gives up (null) when nothing can fit, so the caller can fall back', () => {
    expect(layoutBack(BADGE_ART.work.backRows.map(() => [32, 0] as [number, number]), [{ text: 'X', size: 4, weight: '800', tone: 'strong' }])).toBeNull();
  });

  it('never hints at an unfound hidden badge’s trigger', () => {
    const lines = backLines({ title: 'Pi' }).map(l => l.text);
    expect(lines).toEqual(['HIDDEN', 'Keep training. This one finds you.']);
  });

  it('renders a locked back with no earned date', () => {
    const tree = render(
      <BadgeBack badgeKey="workouts_6" title="Phalanx" threshold={250} size={200} progress={{ goal: '250 workouts', soFar: '137 so far', toGo: '113 to go' }} />,
    );
    const texts = tree.UNSAFE_root.findAll(n => typeof n.props.children === 'string').map(n => n.props.children);
    expect(texts).toContain('NOT YET');
    expect(texts).not.toContain('EARNED');
  });
});

describe('FlipBadge', () => {
  const flipProps = { shape: 'work', metal: 'gold', onDragStart: jest.fn(), onDragEnd: jest.fn() } as const;
  afterEach(() => setReduceMotionForTests(false));

  it('hides the face that is turned away from screen readers', () => {
    const { UNSAFE_root, rerender } = render(<FlipBadge {...flipProps} size={64} flipped={false} front={<></>} back={<></>} />);
    const faces = () => UNSAFE_root.findAll(n => n.props.accessibilityElementsHidden !== undefined && typeof n.type === 'string');
    expect(faces().map(f => f.props.accessibilityElementsHidden)).toEqual([false, true]);
    rerender(<FlipBadge {...flipProps} size={64} flipped front={<></>} back={<></>} />);
    expect(faces().map(f => f.props.accessibilityElementsHidden)).toEqual([true, false]);
  });

  it('gives the edge its fittings and enough slices to look solid', () => {
    const { UNSAFE_root } = render(<FlipBadge {...flipProps} shape="hours" size={300} flipped={false} front={<></>} back={<></>} />);
    const hangers = UNSAFE_root.findAll(n => n.props.d === BADGE_ART.hours.extra && typeof n.type !== 'string');
    // 300 * 0.045 = 13.5 pt thick: a slice at least every 2 screen pixels
    expect(hangers.length).toBeGreaterThanOrEqual(Math.ceil((13.5 * PixelRatio.get()) / 2));
  });

  // The glint follows the phone; with Reduce Motion the sensor isn't even started
  it('reads the phone tilt for the glint, but not with Reduce Motion on', () => {
    const { useAnimatedSensor } = jest.requireMock('react-native-reanimated');
    useAnimatedSensor.mockClear();
    render(<FlipBadge {...flipProps} size={64} flipped={false} front={<></>} back={<></>} />);
    expect(useAnimatedSensor).toHaveBeenCalled();
    useAnimatedSensor.mockClear();
    setReduceMotionForTests(true);
    render(<FlipBadge {...flipProps} size={64} flipped={false} front={<></>} back={<></>} />);
    expect(useAnimatedSensor).not.toHaveBeenCalled();
  });

  it('crossfades instead of turning with Reduce Motion on', () => {
    setReduceMotionForTests(true);
    const { UNSAFE_root } = render(<FlipBadge {...flipProps} size={64} flipped={false} front={<></>} back={<></>} />);
    const styles = UNSAFE_root.findAll(n => n.props.accessibilityElementsHidden !== undefined && typeof n.type === 'string')
      .map(n => JSON.stringify(n.props.style));
    expect(styles.every(s => !s.includes('rotateY'))).toBe(true);
  });
});

describe('relief maps for the 3D badge', () => {
  // Every colour a drawing paints with: fills, strokes and gradient stops
  const paints = (t: ReturnType<typeof render>) => new Set(t.UNSAFE_root.findAll(() => true).flatMap(n =>
    [n.props.fill, n.props.stroke, n.props.stopColor].filter((v): v is string => typeof v === 'string' && !v.startsWith('url('))));

  it('draws the face in relief codes only, with no painted light, shade or crown', () => {
    const relief = render(<AchievementBadge badgeKey="workouts_8" threshold={1000} size={64} relief />);
    const used = [...paints(relief)].filter(c => c !== 'none' && c !== '#000');
    expect(used.length).toBeGreaterThan(0);
    expect(used.every(c => [RELIEF_RAISED, RELIEF_FACE, RELIEF_CUT].includes(c))).toBe(true);
    expect(relief.UNSAFE_root.findAll(n => n.props.fill === 'url(#olive)')).toHaveLength(0);
    // The stamp still raised where the badge has it
    expect(relief.UNSAFE_root.findAll(n => n.props.children === '1K' || n.props.children === '1000').length).toBeGreaterThan(0);
  });

  it('cuts the back\'s lettering in, and paints nothing else', () => {
    const relief = render(
      <BadgeBack badgeKey="workouts_8" threshold={1000} size={64} title="Hekaton" earned={{ date: 'Jun 3, 2026' }} relief />,
    );
    const used = [...paints(relief)].filter(c => c !== 'none' && c !== '#000');
    expect(used.every(c => [RELIEF_RAISED, RELIEF_BACK, RELIEF_ENGRAVED].includes(c))).toBe(true);
    // The field is bare metal, for the grain: not the front's enamel
    expect(used).toContain(RELIEF_BACK);
    expect(used).not.toContain(RELIEF_FACE);
    const name = relief.UNSAFE_root.findAll(n => n.props.children === 'HEKATON' && typeof n.props.fill === 'string');
    expect(name.map(n => n.props.fill)).toEqual(expect.arrayContaining([RELIEF_ENGRAVED]));
  });

  it('paints the 3D back as bare metal with the lettering in shadow, not bright ink', () => {
    const props = { badgeKey: 'workouts_8', threshold: 1000, size: 64, title: 'Hekaton', earned: { date: 'Jun 3, 2026' } };
    const ink = BACK_INK[badgeLook('workouts_8', { threshold: 1000 }).metal];
    const name = (t: ReturnType<typeof render>) =>
      t.UNSAFE_root.findAll(n => n.props.children === 'HEKATON' && typeof n.props.fill === 'string').map(n => n.props.fill);
    const engraved = render(<BadgeBack {...props} engraved />);
    expect(paints(engraved).has(ink.faceTop)).toBe(false);
    expect(name(engraved)).not.toContain(ink.strong);
    expect(name(engraved)).toContain('#fff');
    // The flat back keeps its dark field and bright lettering
    const flat = render(<BadgeBack {...props} />);
    expect(paints(flat).has(ink.faceTop)).toBe(true);
    expect(name(flat)).toContain(ink.faceEnd);
  });

  it('leaves the badges as they were without it', () => {
    const plain = paints(render(<AchievementBadge badgeKey="workouts_8" threshold={1000} size={64} />));
    expect([RELIEF_RAISED, RELIEF_FACE, RELIEF_CUT].some(c => plain.has(c))).toBe(false);
  });
});
