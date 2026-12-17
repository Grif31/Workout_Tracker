import {
  prWorkoutScreen,
  fmtPrValue, fmtPrDelta, fmtPrContext, fmtMinSec, nearPrHint, exercisePrSummary,
  fmtRelativeDate, fmtChartDate, formatChartYLabel, computeChartYAxisRange, computeChartXFit, showChartXLabel, CHART_X_LABEL_WIDTH, prTypeIcon, stalledUrgency,
  stalledCategoryToPrType, pickDefaultPrSeries,
  PR_METRIC_OPTIONS, PR_TYPE_LABELS, PR_TYPE_ORDER,
  type PREventItem,
} from '../utils/prFormat';

const base: Omit<PREventItem, 'pr_type' | 'value' | 'improved_by'> = {
  id: 1,
  exercise_template_id: 1,
  workout_id: 1,
  weight_context: null,
  previous_value: null,
  achieved_at: '2026-08-01T00:00:00',
};

const ev = (pr_type: PREventItem['pr_type'], value: number, improved_by: number | null = null, weight_context: number | null = null): PREventItem =>
  ({ ...base, pr_type, value, improved_by, weight_context });

describe('fmtMinSec', () => {
  it('formats minutes as m:ss', () => {
    expect(fmtMinSec(24.5)).toBe('24:30');
    expect(fmtMinSec(5)).toBe('5:00');
  });

  it('carries 60 rounded seconds into the minute', () => {
    expect(fmtMinSec(24.995)).toBe('25:00');
    expect(fmtMinSec(4.9999)).toBe('5:00');
    expect(fmtMinSec(0.999)).toBe('1:00');
  });
});

describe('fmtPrValue', () => {
  it('formats max_weight with unit', () => {
    expect(fmtPrValue(ev('max_weight', 245), 'lbs', 'mi')).toBe('245 lbs');
  });

  it('formats estimated_1rm with one decimal', () => {
    expect(fmtPrValue(ev('estimated_1rm', 262.5), 'lbs', 'mi')).toBe('262.5 lbs');
  });

  it('formats max_reps as reps', () => {
    expect(fmtPrValue(ev('max_reps', 10), 'lbs', 'mi')).toBe('10 reps');
  });

  it('formats best_time as m:ss', () => {
    expect(fmtPrValue(ev('best_time', 27.5), 'lbs', 'mi')).toBe('27:30');
  });

  it('converts best_distance km to the display unit', () => {
    expect(fmtPrValue(ev('best_distance', 5), 'lbs', 'km')).toBe('5.00 km');
    expect(fmtPrValue(ev('best_distance', 5), 'lbs', 'mi')).toBe('3.11 mi');
  });

  it('writes a longest ride like a distance and climbing in feet beside miles', () => {
    expect(fmtPrValue(ev('longest_distance', 80.4672), 'lbs', 'mi')).toBe('50.00 mi');
    expect(fmtPrValue(ev('max_elevation', 420), 'lbs', 'mi')).toBe('1378 ft');
    expect(fmtPrValue(ev('max_elevation', 420), 'kg', 'km')).toBe('420 m');
  });
});

describe('fmtPrContext', () => {
  it('shows the rep-record weight context', () => {
    expect(fmtPrContext(ev('max_reps', 10, null, 185), 'lbs')).toBe('@ 185 lbs');
  });

  it('labels weight 0 as bodyweight', () => {
    expect(fmtPrContext(ev('max_reps', 10, null, 0), 'lbs')).toBe('Bodyweight');
  });

  it('returns null for types whose label carries the context', () => {
    expect(fmtPrContext(ev('max_weight', 245), 'lbs')).toBeNull();
    expect(fmtPrContext(ev('best_time', 27.5, null, 5), 'lbs')).toBeNull();
  });
});

describe('fmtPrDelta', () => {
  it('returns null on a first-ever PR', () => {
    expect(fmtPrDelta(ev('max_weight', 245, null), 'lbs', 'mi')).toBeNull();
  });

  it('formats weight improvements', () => {
    expect(fmtPrDelta(ev('max_weight', 245, 20), 'lbs', 'mi')).toBe('+20 lbs');
  });

  it('formats rep improvements with singular/plural', () => {
    expect(fmtPrDelta(ev('max_reps', 10, 1), 'lbs', 'mi')).toBe('+1 rep');
    expect(fmtPrDelta(ev('max_reps', 12, 2), 'lbs', 'mi')).toBe('+2 reps');
  });

  it('formats sub-minute time improvements in seconds', () => {
    // improved_by is already sign-normalized positive by the backend
    expect(fmtPrDelta(ev('best_time', 27.5, 0.5), 'lbs', 'mi')).toBe('30s faster');
  });

  it('formats minute-plus time improvements as m:ss', () => {
    expect(fmtPrDelta(ev('best_time', 24, 2.5), 'lbs', 'mi')).toBe('2:30 faster');
  });

  it('converts distance improvements to the display unit', () => {
    expect(fmtPrDelta(ev('best_distance', 6, 0.5), 'lbs', 'km')).toBe('+0.50 km');
  });

  it('formats ride-record improvements', () => {
    expect(fmtPrDelta(ev('longest_distance', 60, 10), 'lbs', 'km')).toBe('+10.00 km');
    expect(fmtPrDelta(ev('max_elevation', 500, 100), 'lbs', 'mi')).toBe('+328 ft');
  });
});

describe('nearPrHint', () => {
  it('returns null with no PR on record', () => {
    expect(nearPrHint('245', null, 'lbs')).toBeNull();
    expect(nearPrHint('245', undefined, 'lbs')).toBeNull();
  });

  it('returns null for empty or zero weight', () => {
    expect(nearPrHint('', 250, 'lbs')).toBeNull();
    expect(nearPrHint('0', 250, 'lbs')).toBeNull();
  });

  it('returns null when more than 5% below the PR', () => {
    expect(nearPrHint('200', 250, 'lbs')).toBeNull();
  });

  it('hints within 5% below the PR', () => {
    expect(nearPrHint('245', 250, 'lbs')).toBe('5 lbs from your 250 lbs PR');
    expect(nearPrHint('247.5', 250, 'lbs')).toBe('2.5 lbs from your 250 lbs PR');
  });

  it('recognizes a tie', () => {
    expect(nearPrHint('250', 250, 'lbs')).toBe('Ties your 250 lbs PR');
  });

  it('recognizes beating the PR', () => {
    expect(nearPrHint('255', 250, 'lbs')).toBe('Beats your 250 lbs PR');
  });
});

describe('fmtRelativeDate', () => {
  const RealDate = Date;
  function mockNow(iso: string) {
    // @ts-expect-error partial Date mock
    global.Date = class extends RealDate {
      constructor(...args: any[]) {
        super();
        // @ts-expect-error spread into Date constructor
        return args.length ? new RealDate(...args) : new RealDate(iso);
      }
    };
  }
  afterEach(() => { global.Date = RealDate; });

  it('labels today and yesterday', () => {
    mockNow('2026-08-10T18:00:00');
    expect(fmtRelativeDate('2026-08-10T09:00:00')).toBe('Today');
    expect(fmtRelativeDate('2026-08-09T09:00:00')).toBe('Yesterday');
  });

  it('falls back to a short date further back', () => {
    mockNow('2026-08-10T18:00:00');
    expect(fmtRelativeDate('2026-08-01T09:00:00')).toBe('Aug 1');
  });
});

describe('fmtChartDate', () => {
  it('formats as M/D with no leading zeros or year', () => {
    expect(fmtChartDate('2026-08-01T00:00:00')).toBe('8/1');
    expect(fmtChartDate('2026-01-10T00:00:00')).toBe('1/10');
    expect(fmtChartDate('2026-12-25T00:00:00')).toBe('12/25');
  });
});

describe('formatChartYLabel', () => {
  it('rounds fractional labels to the nearest whole number', () => {
    expect(formatChartYLabel('245.3')).toBe('245');
    expect(formatChartYLabel('245.5')).toBe('246');
    expect(formatChartYLabel('245.7')).toBe('246');
  });

  it('leaves whole numbers unchanged', () => {
    expect(formatChartYLabel('245')).toBe('245');
    expect(formatChartYLabel('0')).toBe('0');
  });

  it('rounds negative labels correctly', () => {
    expect(formatChartYLabel('-2.6')).toBe('-3');
  });
});

describe('computeChartYAxisRange', () => {
  // Mirrors how gifted-charts derives each section's tick value from
  // maxValue/yAxisOffset/noOfSections, then rounds it for display.
  function tickLabels(maxValue: number, yAxisOffset: number, sections: number): number[] {
    return Array.from({ length: sections + 1 }, (_, i) => Math.round(yAxisOffset + (maxValue / sections) * i));
  }

  it('produces no duplicate rounded tick labels for a narrow range (e.g. a 1-rep Rep Record spread)', () => {
    // This is the exact shape of the reported bug: a Rep Record series
    // spanning just 1 rep used to produce ticks like 7, 7.75, 8.5, 9.25, 10
    // — which round to 7, 8, 9, 9, 10, showing "9" twice.
    const { maxValue, yAxisOffset } = computeChartYAxisRange([7, 8], 4);
    const labels = tickLabels(maxValue, yAxisOffset, 4);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('produces no duplicate rounded tick labels for a flat (single-value) series', () => {
    const { maxValue, yAxisOffset } = computeChartYAxisRange([10, 10, 10], 4);
    const labels = tickLabels(maxValue, yAxisOffset, 4);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('keeps every data point within the computed axis range', () => {
    const values = [6, 9, 7, 8];
    const { maxValue, yAxisOffset } = computeChartYAxisRange(values, 4);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(yAxisOffset);
      expect(v).toBeLessThanOrEqual(yAxisOffset + maxValue);
    }
  });

  it('keeps the peak under the top when flooring the offset would lower it', () => {
    // 135-185 over 3 sections used to give 110-176, drawing the line off the chart
    for (const values of [[135, 185], [235, 245, 285], [288, 309], [180, 256]]) {
      const { maxValue, yAxisOffset } = computeChartYAxisRange(values, 3);
      expect(yAxisOffset + maxValue).toBeGreaterThanOrEqual(Math.max(...values));
      expect(yAxisOffset).toBeLessThanOrEqual(Math.min(...values));
    }
  });

  it('returns a whole-number offset and a span evenly divisible by the section count', () => {
    const { maxValue, yAxisOffset } = computeChartYAxisRange([7, 8], 4);
    expect(Number.isInteger(maxValue)).toBe(true);
    expect(Number.isInteger(yAxisOffset)).toBe(true);
    expect(maxValue % 4).toBe(0);
  });

  it('never offsets below zero', () => {
    const { yAxisOffset } = computeChartYAxisRange([0, 1], 4);
    expect(yAxisOffset).toBeGreaterThanOrEqual(0);
  });

  it('handles an empty series without dividing by zero', () => {
    expect(computeChartYAxisRange([], 4)).toEqual({ maxValue: 4, yAxisOffset: 0 });
  });
});

describe('PR_TYPE_LABELS', () => {
  // Three screens each kept their own copy of this map and one of them was
  // missing max_duration, so a Longest Hold PR shared a card labelled with the
  // raw 'max_duration' enum. Assert coverage against PR_METRIC_OPTIONS rather
  // than a hand-listed set, so a pr_type added later fails here too.
  it('labels every pr_type except estimated_1rm', () => {
    for (const { key, label } of PR_METRIC_OPTIONS) {
      if (key === 'estimated_1rm') continue;
      expect(PR_TYPE_LABELS[key]).toBe(label);
    }
    expect(PR_TYPE_LABELS.max_duration).toBe('Longest Hold');
  });

  it('omits estimated_1rm so it can never be surfaced as a PR label', () => {
    expect(PR_TYPE_LABELS.estimated_1rm).toBeUndefined();
  });

  it('ranks every labelled type, most notable first', () => {
    for (const key of Object.keys(PR_TYPE_LABELS)) {
      expect(PR_TYPE_ORDER[key]).toBeDefined();
    }
    expect(PR_TYPE_ORDER.max_weight).toBeLessThan(PR_TYPE_ORDER.best_time);
  });
});

describe('prTypeIcon', () => {
  it('maps every pr_type to an icon name', () => {
    expect(prTypeIcon('max_weight')).toBe('barbell-outline');
    expect(prTypeIcon('estimated_1rm')).toBe('barbell-outline');
    expect(prTypeIcon('max_reps')).toBe('repeat-outline');
    expect(prTypeIcon('best_time')).toBe('stopwatch-outline');
    expect(prTypeIcon('best_distance')).toBe('navigate-outline');
    expect(prTypeIcon('max_duration')).toBe('hourglass-outline');
  });
});

describe('stalledUrgency', () => {
  it('classifies by days since last PR', () => {
    expect(stalledUrgency(0)).toBe('ok');
    expect(stalledUrgency(13)).toBe('ok');
    expect(stalledUrgency(14)).toBe('watch');
    expect(stalledUrgency(29)).toBe('watch');
    expect(stalledUrgency(30)).toBe('stale');
    expect(stalledUrgency(90)).toBe('stale');
  });
});

describe('stalledCategoryToPrType', () => {
  it('maps unambiguous categories to their single pr_type', () => {
    expect(stalledCategoryToPrType('weight')).toBe('max_weight');
    expect(stalledCategoryToPrType('reps')).toBe('max_reps');
    expect(stalledCategoryToPrType('distance')).toBe('best_distance');
  });

  it('returns undefined for the ambiguous "time" category (best_time + max_duration)', () => {
    expect(stalledCategoryToPrType('time')).toBeUndefined();
  });

  it('returns undefined for "All" (null)', () => {
    expect(stalledCategoryToPrType(null)).toBeUndefined();
  });
});

describe('pickDefaultPrSeries', () => {
  it('returns empty for no events', () => {
    expect(pickDefaultPrSeries([])).toEqual([]);
  });

  it('prefers max_weight over other types', () => {
    const events = [
      ev('max_reps', 10, null, 185),
      ev('max_weight', 225),
      ev('estimated_1rm', 250),
    ];
    expect(pickDefaultPrSeries(events)).toEqual([events[1]]);
  });

  it('falls back down the priority list when max_weight is absent', () => {
    const events = [ev('max_reps', 10, null, 185)];
    expect(pickDefaultPrSeries(events)).toEqual(events);
  });

  it('picks the most recently PRd weight context for max_reps', () => {
    const older = { ...ev('max_reps', 8, null, 185), achieved_at: '2026-07-01T00:00:00' };
    const newer = { ...ev('max_reps', 5, null, 205), achieved_at: '2026-08-01T00:00:00' };
    // events are chronological (oldest first), as the history endpoint returns them
    expect(pickDefaultPrSeries([older, newer])).toEqual([newer]);
  });
});

describe('computeChartXFit', () => {
  // A 343px card: 32px y-axis, 24px either side of the points
  const fit = (points: number) => computeChartXFit(points, 343, 32, 24);

  it('gives the plot the card width minus the y-axis', () => {
    expect(fit(10).plotWidth).toBe(311);
  });

  it('spreads the points so the content exactly fills the plot, never more', () => {
    for (const points of [2, 7, 30, 90, 365]) {
      const { plotWidth, spacing } = fit(points);
      expect(24 + spacing * (points - 1) + 24).toBeCloseTo(plotWidth, 6);
    }
  });

  it('shows every label on a short series', () => {
    expect(fit(2).labelEvery).toBe(1);
    expect(fit(6).labelEvery).toBe(1);
  });

  it('keeps shown labels at least a label width apart on a dense series', () => {
    for (const points of [30, 90, 365]) {
      const { spacing, labelEvery } = fit(points);
      expect(spacing * labelEvery).toBeGreaterThanOrEqual(CHART_X_LABEL_WIDTH);
    }
  });
});

describe('showChartXLabel', () => {
  it('always labels the last point', () => {
    expect(showChartXLabel(9, 10, 4)).toBe(true);
  });

  it('labels every Nth point', () => {
    expect([0, 1, 2, 3, 4].map(i => showChartXLabel(i, 10, 4))).toEqual([true, false, false, false, true]);
  });

  it('drops a regular label that would crowd the last one', () => {
    // 10 points every 4: 0, 4, 8 and 9. 8 sits one step from 9, so it goes.
    expect(showChartXLabel(8, 10, 4)).toBe(false);
    const shown = Array.from({ length: 10 }, (_, i) => i).filter(i => showChartXLabel(i, 10, 4));
    expect(shown).toEqual([0, 4, 9]);
  });
});

describe('prWorkoutScreen', () => {
  it('opens cardio PRs in Cardio Details', () => {
    expect(prWorkoutScreen('best_time')).toBe('CardioDetails');
    expect(prWorkoutScreen('best_distance')).toBe('CardioDetails');
    expect(prWorkoutScreen('longest_distance')).toBe('CardioDetails');
    expect(prWorkoutScreen('max_elevation')).toBe('CardioDetails');
  });

  it('keeps lifts and timed holds in Workout Details', () => {
    for (const t of ['max_weight', 'max_reps', 'estimated_1rm', 'max_duration'] as const) {
      expect(prWorkoutScreen(t)).toBe('WorkoutDetails');
    }
  });
});

describe('exercisePrSummary', () => {
  const rows = [
    { pr_type: 'max_weight', exercise_template_id: 7, value: 320, weight_context: null },
    { pr_type: 'estimated_1rm', exercise_template_id: 7, value: 330, weight_context: null },
    { pr_type: 'max_reps', exercise_template_id: 7, value: 8, weight_context: 225 },
    { pr_type: 'max_reps', exercise_template_id: 7, value: 3, weight_context: 300 },
    { pr_type: 'max_weight', exercise_template_id: 9, value: 100, weight_context: null },
    { pr_type: 'max_duration', exercise_template_id: 12, value: 2.5, weight_context: null },
  ];

  it("gives one exercise's PRs in the per-exercise route's shape, heaviest reps first", () => {
    expect(exercisePrSummary(rows, 7)).toEqual({
      max_weight: 320,
      estimated_1rm: 330,
      max_duration: null,
      per_weight_reps: [{ weight: 300, max_reps: 3 }, { weight: 225, max_reps: 8 }],
    });
  });

  it('reads a hold and leaves weight records empty', () => {
    expect(exercisePrSummary(rows, 12)).toEqual({ max_weight: null, estimated_1rm: null, max_duration: 2.5, per_weight_reps: [] });
  });

  it('gives nothing for an exercise with no records', () => {
    expect(exercisePrSummary(rows, 99)).toEqual({ max_weight: null, estimated_1rm: null, max_duration: null, per_weight_reps: [] });
  });
});
