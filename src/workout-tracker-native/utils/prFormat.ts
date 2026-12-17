import { elevationLabel, toDisplayDistance, toDisplayElevation } from './units';
import { fmtHold } from '../components/workout/types';

export type PREventItem = {
  id: number;
  exercise_template_id: number;
  workout_id: number;
  pr_type: 'max_weight' | 'max_reps' | 'estimated_1rm' | 'best_time' | 'best_distance' | 'max_duration' | 'longest_distance' | 'max_elevation';
  value: number;
  weight_context: number | null;
  previous_value: number | null;
  /** Sign-normalized by the backend: positive = better, even for best_time (which improves downward). */
  improved_by: number | null;
  achieved_at: string;
  exercise_name?: string;
  pr_label?: string;
  workout_name?: string;
  workout_date?: string;
};

// Display order + labels for PR metric chips (PRProgressionScreen) and
// default-series selection (pinned progression cards on the dashboard).
// estimated_1rm is a trend metric here, never labeled a PR (project rule).
/**
 * Which screen opens the workout a PR came from. The cardio types (milestones,
 * and a ride's longest distance and climbing) open Cardio Details. A timed hold
 * (max_duration) stays a strength workout.
 */
export function prWorkoutScreen(prType: PREventItem['pr_type']): 'CardioDetails' | 'WorkoutDetails' {
  return prType === 'best_time' || prType === 'best_distance' || prType === 'longest_distance' || prType === 'max_elevation'
    ? 'CardioDetails' : 'WorkoutDetails';
}

export const PR_METRIC_OPTIONS: { key: PREventItem['pr_type']; label: string }[] = [
  { key: 'max_weight',    label: 'Max Weight'    },
  { key: 'estimated_1rm', label: 'Est. 1RM'      },
  { key: 'max_reps',      label: 'Rep Record'    },
  { key: 'best_time',     label: 'Best Time'     },
  { key: 'best_distance', label: 'Best Distance' },
  { key: 'max_duration',  label: 'Longest Hold'  },
  { key: 'longest_distance', label: 'Longest Ride'   },
  { key: 'max_elevation',    label: 'Most Elevation' },
];

/**
 * User-facing labels for PR types, keyed by pr_type. Derived from
 * PR_METRIC_OPTIONS so the label strings have exactly one source, minus
 * estimated_1rm: it is a trend metric that must never be labeled a PR to
 * users (project rule), so it deliberately has no entry and callers fall back
 * to their own generic wording if one ever reaches them.
 */
export const PR_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  PR_METRIC_OPTIONS.filter(o => o.key !== 'estimated_1rm').map(o => [o.key, o.label]),
);

/**
 * Display priority for PR summary lists — most notable types first, so a
 * capped list keeps the best ones and a single-PR headline picks the most
 * impressive. Separate from PR_METRIC_OPTIONS' order, which drives chart
 * metric selection rather than summary ranking.
 */
export const PR_TYPE_ORDER: Record<string, number> = {
  max_weight: 0, max_reps: 1, max_duration: 2, longest_distance: 3, max_elevation: 4, best_distance: 5, best_time: 6,
};

/**
 * Picks a sensible default series to chart for an exercise's full event
 * history: the highest-priority metric type that has any events, and — for
 * types with multiple weight/milestone contexts (rep records, cardio bests)
 * — the context of the most recently achieved event, so the chart reflects
 * current progression rather than a possibly-abandoned old weight.
 */
export function pickDefaultPrSeries(events: PREventItem[]): PREventItem[] {
  for (const { key } of PR_METRIC_OPTIONS) {
    const matches = events.filter(e => e.pr_type === key);
    if (matches.length === 0) continue;
    if (key !== 'max_reps' && key !== 'best_time' && key !== 'best_distance') {
      return matches; // single series — weight_context is the -1 sentinel
    }
    const latestContext = matches[matches.length - 1].weight_context;
    return matches.filter(e => e.weight_context === latestContext);
  }
  return [];
}

export function prTypeIcon(prType: PREventItem['pr_type']): string {
  switch (prType) {
    case 'max_weight':
    case 'estimated_1rm': return 'barbell-outline';
    case 'max_reps':      return 'repeat-outline';
    case 'best_time':     return 'stopwatch-outline';
    case 'best_distance': return 'navigate-outline';
    case 'max_duration':  return 'hourglass-outline';
    case 'longest_distance': return 'bicycle-outline';
    case 'max_elevation':    return 'trending-up-outline';
  }
}

/** "Today" / "Yesterday" / "Aug 10" — used in feed cards where recency reads better than a full date. */
export function fmtRelativeDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

/** Compact "M/D" x-axis label for PR progression charts. */
export function fmtChartDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * A PR's value as plotted on its progression chart, in the same unit its
 * headline and table show: distances in the user's mi/km (the raw value is
 * km), times and holds in seconds (raw minutes would round "23:40" to 24 on a
 * whole-number axis).
 */
export function prChartValue(e: PREventItem, distanceUnit: 'km' | 'mi'): number {
  switch (e.pr_type) {
    case 'best_distance':
    case 'longest_distance': return toDisplayDistance(e.value, distanceUnit);
    case 'max_elevation': return Math.round(toDisplayElevation(e.value, distanceUnit));
    case 'best_time':
    case 'max_duration':  return Math.round(e.value * 60);
    default:              return e.value;
  }
}

/** Y-axis tick label for a PR chart plotted with prChartValue. */
export function prChartYLabel(prType: PREventItem['pr_type'] | null | undefined): (label: string) => string {
  if (prType === 'best_time') return label => fmtMinSec(Math.round(Number(label)) / 60);
  if (prType === 'max_duration') return label => fmtHold(Math.round(Number(label)) / 60);
  return formatChartYLabel;
}

/** 1st, 2nd, 3rd, 11th, 72nd */
export function fmtOrdinal(n: number): string {
  const r = Math.round(n);
  const tens = r % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[r % 10] ?? 'th';
  return `${r.toLocaleString('en-US')}${suffix}`;
}

/**
 * Forces whole-number y-axis tick labels on PR progression charts —
 * `roundToDigits={0}` alone can still leave a fractional label on the axis
 * (e.g. the offset-derived bottom tick), so this is the guaranteed backstop.
 */
export function formatChartYLabel(label: string): string {
  return String(Math.round(Number(label)));
}

/**
 * Snaps a value range to whole-number, evenly-divisible y-axis steps for a
 * gifted-charts LineChart (`maxValue`/`yAxisOffset`), rather than padding the
 * raw min/max by a percentage and letting each tick's *label* round
 * independently. That independent rounding is what let two adjacent ticks
 * display the same number — e.g. a Rep Record series spanning only 1-2 reps
 * could produce ticks like 7, 7.75, 8.5, 9.25, 10, which round to 7, 8, 9, 9,
 * 10 — and it also let the labels and the data points' plotted positions
 * drift out of sync with each other. Snapping the whole range up front (the
 * same technique `StrengthScoreScreen`'s score-history chart already uses)
 * keeps both derived from the exact same numbers.
 */
export function computeChartYAxisRange(values: number[], sections: number): { maxValue: number; yAxisOffset: number } {
  if (values.length === 0) return { maxValue: sections, yAxisOffset: 0 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * 0.15, 1);
  const rawMin = Math.max(0, min - pad);
  const rawMax = max + pad;
  let step = Math.max(1, Math.ceil((rawMax - rawMin) / sections));
  // Flooring the offset to a step lowers the top too, which could leave the
  // peak above the axis (135-185 gave 110-176); widen the step until it fits
  while (Math.floor(rawMin / step) * step + step * sections < rawMax) step++;
  const yAxisOffset = Math.floor(rawMin / step) * step;
  return { maxValue: step * sections, yAxisOffset };
}

/**
 * Top of a bar chart's y-axis, chosen so it splits into `sections` round,
 * whole-number steps (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × a power of ten). A raw `peak * 1.2`
 * top gives ticks like 11.1 and 22.2. Bars grow from 0, so unlike
 * computeChartYAxisRange there's no offset to compute.
 */
export function computeBarChartMax(peak: number, sections: number): number {
  const raw = Math.max(peak, 1) / sections;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map(m => m * pow)
    .find(s => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw);
  return step * sections;
}

/** Width an "M/D" x-axis date needs on one line at the charts' 10px axis font. */
export const CHART_X_LABEL_WIDTH = 36;

/** Gutter the score-history charts reserve for y-axis labels. */
export const CHART_Y_AXIS_WIDTH = 32;
/** Inset at both ends of a score-history plot, so the first and last points aren't flush to the edge. */
export const CHART_EDGE_SPACING = 24;

/**
 * Horizontal sizing that keeps a gifted-charts LineChart inside its card with
 * no scrolling, however many points it has. The chart draws
 * `width + yAxisLabelWidth` in total and scrolls once
 * `initialSpacing + spacing * (points - 1) + endSpacing` exceeds `width`, so
 * the plot gets what's left after the y-axis and the points share it evenly.
 *
 * The library sizes each x-axis label box to `spacing`, which gets narrower
 * than a date as points crowd together. So labels are thinned until neighbours
 * sit at least a label's width apart (and to about 5 on long series), and
 * callers draw each shown label CHART_X_LABEL_WIDTH wide, centered on its point.
 */
export function computeChartXFit(
  pointCount: number,
  containerWidth: number,
  yAxisLabelWidth: number,
  edgeSpacing: number,
): { plotWidth: number; spacing: number; labelEvery: number } {
  const plotWidth = containerWidth - yAxisLabelWidth;
  const spacing = (plotWidth - edgeSpacing * 2) / Math.max(pointCount - 1, 1);
  const labelEvery = Math.max(
    pointCount <= 6 ? 1 : Math.ceil(pointCount / 5),
    Math.ceil(CHART_X_LABEL_WIDTH / spacing),
  );
  return { plotWidth, spacing, labelEvery };
}

/** Whether point `index` gets an x-axis label. The last point always does, so
 *  the chart ends on today; a regular label too close before it is dropped so
 *  the two can't overlap. */
export function showChartXLabel(index: number, pointCount: number, labelEvery: number): boolean {
  const last = pointCount - 1;
  return index === last || (index % labelEvery === 0 && last - index >= labelEvery);
}

export type StalledCategory = 'weight' | 'reps' | 'time' | 'distance';

/**
 * Maps a stalled-section filter category to the one pr_type it unambiguously
 * represents, for pre-selecting the right metric when navigating to
 * Progression. 'time' folds two pr_types (best_time, max_duration) so it has
 * no single answer — returns undefined and lets Progression fall back to its
 * own auto-pick.
 */
export function stalledCategoryToPrType(category: StalledCategory | null): PREventItem['pr_type'] | undefined {
  switch (category) {
    case 'weight':   return 'max_weight';
    case 'reps':     return 'max_reps';
    case 'distance': return 'best_distance';
    default:         return undefined;
  }
}

/** Flags a stalled lift for the dashboard's urgency icon/color. */
export function stalledUrgency(daysSinceLastPr: number): 'ok' | 'watch' | 'stale' {
  if (daysSinceLastPr >= 30) return 'stale';
  if (daysSinceLastPr >= 14) return 'watch';
  return 'ok';
}

// Rounds the total, not the seconds part: 24.995 min must read 25:00, not 24:60.
export function fmtMinSec(mins: number): string {
  const total = Math.round(mins * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function fmtPrValue(e: PREventItem, unit: string, distanceUnit: 'km' | 'mi'): string {
  switch (e.pr_type) {
    case 'max_weight':    return `${e.value} ${unit}`;
    case 'estimated_1rm': return `${e.value.toFixed(1)} ${unit}`;
    case 'max_reps':      return `${e.value} reps`;
    case 'best_time':     return fmtMinSec(e.value);
    case 'best_distance':
    case 'longest_distance': return `${toDisplayDistance(e.value, distanceUnit).toFixed(2)} ${distanceUnit}`;
    case 'max_duration':  return fmtHold(e.value);
    case 'max_elevation': return `${Math.round(toDisplayElevation(e.value, distanceUnit))} ${elevationLabel(distanceUnit)}`;
  }
}

/** Secondary context line for a PR event, or null when the pr_label already says it all. */
export function fmtPrContext(e: PREventItem, unit: string): string | null {
  if (e.pr_type === 'max_reps' && e.weight_context != null) {
    return e.weight_context === 0 ? 'Bodyweight' : `@ ${e.weight_context} ${unit}`;
  }
  return null;
}

export function fmtPrDelta(e: PREventItem, unit: string, distanceUnit: 'km' | 'mi'): string | null {
  const d = e.improved_by;
  if (d == null || d <= 0) return null;
  switch (e.pr_type) {
    case 'max_weight':    return `+${round1(d)} ${unit}`;
    case 'estimated_1rm': return `+${round1(d)} ${unit}`;
    case 'max_reps':      return `+${d} ${d === 1 ? 'rep' : 'reps'}`;
    case 'best_time':     return d < 1 ? `${Math.round(d * 60)}s faster` : `${fmtMinSec(d)} faster`;
    case 'best_distance':
    case 'longest_distance': return `+${toDisplayDistance(d, distanceUnit).toFixed(2)} ${distanceUnit}`;
    case 'max_duration':  return `+${fmtHold(d)}`;
    case 'max_elevation': return `+${Math.round(toDisplayElevation(d, distanceUnit))} ${elevationLabel(distanceUnit)}`;
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Inline hint for the workout log while a set is focused: fires when the
 * entered weight is within 5% below the exercise's current max-weight PR,
 * ties it, or beats it. Returns null when no hint applies.
 */
export function nearPrHint(
  weightStr: string | undefined,
  maxWeightPr: number | null | undefined,
  unit: string,
): string | null {
  if (!maxWeightPr || maxWeightPr <= 0) return null;
  const w = parseFloat(weightStr ?? '');
  if (!isFinite(w) || w <= 0) return null;
  if (w > maxWeightPr) return `Beats your ${maxWeightPr} ${unit} PR`;
  if (w === maxWeightPr) return `Ties your ${maxWeightPr} ${unit} PR`;
  const diff = maxWeightPr - w;
  if (diff / maxWeightPr > 0.05) return null;
  return `${round1(diff)} ${unit} from your ${maxWeightPr} ${unit} PR`;
}

/** A row of GET /api/personal-records */
export type PrRow = { pr_type: string; exercise_template_id?: number; value: number; weight_context?: number | null };

/**
 * One exercise's PRs, in the shape GET /api/personal-records/<id> returns,
 * picked out of the full list WorkoutLog already holds: a template of six
 * exercises costs one request instead of seven.
 */
export function exercisePrSummary(rows: PrRow[], templateId: number) {
  const mine = rows.filter(r => r.exercise_template_id === templateId);
  const one = (type: string) => mine.find(r => r.pr_type === type)?.value ?? null;
  return {
    max_weight: one('max_weight'),
    estimated_1rm: one('estimated_1rm'),
    max_duration: one('max_duration'),
    per_weight_reps: mine
      .filter(r => r.pr_type === 'max_reps' && r.weight_context != null && r.weight_context >= 0)
      .map(r => ({ weight: r.weight_context as number, max_reps: r.value }))
      .sort((a, b) => b.weight - a.weight),
  };
}
