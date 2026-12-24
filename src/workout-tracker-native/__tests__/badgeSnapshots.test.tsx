import React from 'react';
import { Image, PixelRatio } from 'react-native';
import { act, render } from '@testing-library/react-native';

// A file system in memory: paths that exist, and moves between them
const mockDisk = new Set<string>();
jest.mock('expo-file-system', () => {
  const join = (dir: { uri: string } | string, name?: string) => {
    const base = typeof dir === 'string' ? dir : dir.uri;
    return name ? `${base}/${name}` : base;
  };
  class File {
    uri: string;
    name: string;
    constructor(dir: { uri: string } | string, name?: string) {
      this.uri = join(dir, name);
      this.name = this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    get exists() { return mockDisk.has(this.uri); }
    delete() { mockDisk.delete(this.uri); }
    async move(dest: File) { mockDisk.delete(this.uri); mockDisk.add(dest.uri); this.uri = dest.uri; }
  }
  class Directory {
    uri: string;
    constructor(dir: { uri: string } | string, name?: string) { this.uri = join(dir, name); }
    get exists() { return [...mockDisk].some(p => p.startsWith(`${this.uri}/`)); }
    create() {}
    list() { return [...mockDisk].filter(p => p.startsWith(`${this.uri}/`)).map(p => new File(p)); }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' } } };
});

import {
  SMALL_PX, SNAPSHOT_VERSION, badge3dLook, drawBadgesAhead, finishSnapshot, holdSnapshots, nextSnapshotJob, onSnapshotWork,
  pruneSnapshots, requestSnapshot, resetSnapshotsForTest, snapshotName, snapshotUri, useHoldSnapshotsWhileScrolling,
} from '../components/achievements/badge3d/snapshots';
import { PAD } from '../components/achievements/badge3d/frame';
import LitBadge, { pictureFor } from '../components/achievements/LitBadge';
import AchievementShareCard from '../components/share/AchievementShareCard';

const DIR = 'file:///cache/badge3d';
const savedFiles = (name: string) => [
  `${DIR}/${name}.png`, `${DIR}/${name}.small.png`, `${DIR}/${name}.face.png`, `${DIR}/${name}.relief.png`,
];
const asPictures = ([large, small, face, relief]: string[]) => ({ large, small, face, relief });
const drawn = () => {
  const files = asPictures(['large', 'small', 'face', 'relief'].map(k => `file:///tmp/${k}.png`));
  Object.values(files).forEach(f => mockDisk.add(f));
  return files;
};

beforeEach(() => {
  mockDisk.clear();
  resetSnapshotsForTest();
});

describe('badge snapshot store', () => {
  it('names a picture by everything that changes the badge, never its size', () => {
    const base = { badgeKey: 'workouts_5', threshold: 50, weightUnit: 'lbs' };
    const name = snapshotName(base);
    expect(name.startsWith(`v${SNAPSHOT_VERSION}_`)).toBe(true);
    expect(snapshotName({ ...base, locked: true })).not.toBe(name);
    expect(snapshotName({ ...base, threshold: 100 })).not.toBe(name);
    expect(snapshotName({ ...base, badgeKey: 'workouts_8' })).not.toBe(name);
    expect(snapshotName({})).not.toBe(name);
    expect(name).toMatch(/^[A-Za-z0-9_.-]+$/);
  });

  it('names a badge asked for with props it does not use as the same picture', () => {
    // The track screen passes the weight unit to every badge; the profile's pins don't
    const base = { badgeKey: 'workouts_5', threshold: 50 };
    expect(snapshotName({ ...base, weightUnit: 'kg' })).toBe(snapshotName(base));
    expect(snapshotName({ ...base, locked: false })).toBe(snapshotName(base));
  });

  it('queues a badge once, however many times it is asked for', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    requestSnapshot(spec);
    requestSnapshot(spec);
    expect(nextSnapshotJob()?.name).toBe(snapshotName(spec));
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('moves an urgent badge to the front, whether or not it was already waiting', () => {
    requestSnapshot({ badgeKey: 'workouts_1', threshold: 10 });
    requestSnapshot({ badgeKey: 'workouts_2', threshold: 20 });
    requestSnapshot({ badgeKey: 'workouts_3', threshold: 30 });
    requestSnapshot({ badgeKey: 'workouts_3', threshold: 30 }, 'urgent');
    requestSnapshot({ badgeKey: 'workouts_4', threshold: 40 }, 'urgent');
    const order = [nextSnapshotJob(), nextSnapshotJob(), nextSnapshotJob(), nextSnapshotJob()].map(j => j?.spec.badgeKey);
    expect(order).toEqual(['workouts_4', 'workouts_3', 'workouts_1', 'workouts_2']);
  });

  it('draws badges on screen before ones drawn ahead, and moves one up when it comes on screen', () => {
    requestSnapshot({ badgeKey: 'workouts_1', threshold: 10 }, 'ahead');
    requestSnapshot({ badgeKey: 'workouts_2', threshold: 20 }, 'ahead');
    requestSnapshot({ badgeKey: 'workouts_3', threshold: 30 });
    requestSnapshot({ badgeKey: 'workouts_2', threshold: 20 });
    // Asked for ahead again: never moved back
    requestSnapshot({ badgeKey: 'workouts_3', threshold: 30 }, 'ahead');
    const order = [nextSnapshotJob(), nextSnapshotJob(), nextSnapshotJob()].map(j => [j?.spec.badgeKey, j?.priority]);
    expect(order).toEqual([['workouts_3', 'shown'], ['workouts_2', 'shown'], ['workouts_1', 'ahead']]);
  });

  it('draws ahead every badge the Trophy Hall can show, the way it shows them', () => {
    const state = { earned_at: null, workout_id: null, workout_name: null, workout_cardio: false, seen: true };
    const rung = (key: string, threshold: number, earned: boolean) => ({ ...state, key, rung: 1, title: key, threshold, earned });
    drawBadgesAhead({
      weight_unit: 'lbs', distance_unit: 'mi', earned_count: 1, total_count: 4, unseen: [], pinned: [], pins_saved: false,
      tracks: [
        { track: 'workouts', label: '', group: null, unit: 'any', value: 3, visible: true, earned_count: 1, total: 2,
          badges: [rung('workouts_1', 1, true), rung('workouts_2', 10, false)], next: null },
        { track: 'hours', label: '', group: null, unit: 'any', value: 0, visible: false, earned_count: 0, total: 1,
          badges: [rung('hours_1', 10, false)], next: null },
      ],
      feats: [{ ...state, key: 'feat_nostos', title: '', earned: false }],
      hidden: [{ ...state, key: 'hidden_pi', title: '', earned: true }],
      hidden_remaining: 2,
    });
    const jobs: string[] = [];
    for (let j = nextSnapshotJob(); j; j = nextSnapshotJob()) {
      expect(j.priority).toBe('ahead');
      jobs.push(j.name);
    }
    expect(jobs.sort()).toEqual([
      { badgeKey: 'workouts_1', threshold: 1 },
      { badgeKey: 'workouts_2', threshold: 10, locked: true },
      // A track not trained yet shows as its first badge, locked, in "Still to discover"
      { badgeKey: 'hours_1', locked: true },
      { badgeKey: 'hours_1', threshold: 10, locked: true },
      { badgeKey: 'feat_nostos', locked: true },
      { badgeKey: 'hidden_pi' },
      {},
    ].map(snapshotName).sort());
  });

  it('draws nothing while held, and wakes the renderer when the last hold lets go', () => {
    const renderer = jest.fn();
    onSnapshotWork(renderer);
    const scrolling = holdSnapshots();
    const sheet = holdSnapshots();
    requestSnapshot({ badgeKey: 'workouts_5' });
    expect(nextSnapshotJob()).toBeUndefined();
    renderer.mockClear();
    scrolling();
    scrolling();
    expect(nextSnapshotJob()).toBeUndefined();
    expect(renderer).not.toHaveBeenCalled();
    sheet();
    expect(renderer).toHaveBeenCalledTimes(1);
    expect(nextSnapshotJob()?.spec.badgeKey).toBe('workouts_5');
  });

  it('finds pictures saved on an earlier run without drawing them again', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    const files = savedFiles(snapshotName(spec));
    files.slice(0, 3).forEach(f => mockDisk.add(f));
    // Any file missing (here the front's relief map) and they're drawn again
    expect(snapshotUri(spec)).toBeNull();
    mockDisk.add(files[3]);
    expect(snapshotUri(spec)).toEqual(asPictures(files));
    requestSnapshot(spec);
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('wakes the renderer for work asked for before it was listening', () => {
    requestSnapshot({ badgeKey: 'workouts_5', threshold: 50 });
    const renderer = jest.fn();
    onSnapshotWork(renderer);
    expect(renderer).toHaveBeenCalledTimes(1);
    requestSnapshot({ badgeKey: 'workouts_6', threshold: 60 });
    expect(renderer).toHaveBeenCalledTimes(2);
  });

  it('keeps both drawn pictures, and the front art they were painted with, under the badge name', async () => {
    const spec = { badgeKey: 'workouts_5' };
    await finishSnapshot(snapshotName(spec), drawn());
    expect([...mockDisk].some(f => f.startsWith('file:///tmp/'))).toBe(false);
    expect(snapshotUri(spec)).toEqual(asPictures(savedFiles(snapshotName(spec))));
  });

  it('deletes pictures an older version drew', () => {
    const current = savedFiles(snapshotName({ badgeKey: 'workouts_5' }));
    mockDisk.add(`${DIR}/v1_workouts_5.png`);
    current.forEach(f => mockDisk.add(f));
    pruneSnapshots();
    expect([...mockDisk].sort()).toEqual([...current].sort());
  });

  it('draws an unfound badge in plain locked metal, and a first rung uncrowned', () => {
    expect(badge3dLook({}).metal).toBe('locked');
    expect(badge3dLook({ badgeKey: 'workouts_1' }).crown).toBe(false);
  });
});

describe('holding the renderer while a list scrolls', () => {
  type ScrollProps = ReturnType<typeof useHoldSnapshotsWhileScrolling>;
  function List({ onProps }: { onProps: (p: ScrollProps) => void }) {
    onProps(useHoldSnapshotsWhileScrolling());
    return null;
  }

  it('holds from the finger down until the list comes to rest', () => {
    let props!: ScrollProps;
    render(<List onProps={p => { props = p; }} />);
    requestSnapshot({ badgeKey: 'workouts_5' });
    props.onScrollBeginDrag();
    props.onScrollEndDrag();
    props.onMomentumScrollBegin();
    expect(nextSnapshotJob()).toBeUndefined();
    props.onMomentumScrollEnd();
    expect(nextSnapshotJob()?.spec.badgeKey).toBe('workouts_5');
  });

  it('lets go when the list is left mid-scroll', () => {
    let props!: ScrollProps;
    const screen = render(<List onProps={p => { props = p; }} />);
    requestSnapshot({ badgeKey: 'workouts_5' });
    props.onScrollBeginDrag();
    expect(nextSnapshotJob()).toBeUndefined();
    screen.unmount();
    expect(nextSnapshotJob()?.spec.badgeKey).toBe('workouts_5');
  });
});

describe('LitBadge', () => {
  it('stays flat while shown if its pictures were drawn after it appeared, and shows them next time', async () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    const screen = render(<LitBadge {...spec} size={72} accessibilityLabel="Fifty workouts" />);
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    expect(screen.getByLabelText('Fifty workouts')).toBeTruthy();

    const job = nextSnapshotJob()!;
    expect(job.spec).toEqual(expect.objectContaining(spec));
    await act(() => finishSnapshot(job.name, drawn()));
    // Never swapped in front of you
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    screen.unmount();

    const again = render(<LitBadge {...spec} size={72} accessibilityLabel="Fifty workouts" />);
    const image = again.UNSAFE_getByType(Image);
    expect(image.props.source.uri.startsWith(DIR)).toBe(true);
    // Drawn bigger than the badge by its room a side, and spilling over evenly
    const style = Object.assign({}, ...[image.props.style].flat(3).filter(Boolean));
    expect(style.width).toBeGreaterThan(72);
    expect(style.left).toBeCloseTo(-(style.width - 72) / 2);
    expect(again.getByLabelText('Fifty workouts')).toBeTruthy();
  });

  it('shows saved pictures straight away', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    savedFiles(snapshotName(spec)).forEach(f => mockDisk.add(f));
    const screen = render(<LitBadge {...spec} size={72} />);
    expect(screen.UNSAFE_getByType(Image)).toBeTruthy();
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('never draws the flat badge under a picture as it loads', () => {
    const spec = { badgeKey: 'workouts_7', threshold: 50 };
    savedFiles(snapshotName(spec)).forEach(f => mockDisk.add(f));
    // The svg mock renders a View: the flat badge is the one with a viewBox
    const svgCount = (r: ReturnType<typeof render>) => JSON.stringify(r.toJSON()).split('"viewBox"').length - 1;
    const first = render(<LitBadge {...spec} size={72} />);
    expect(svgCount(first)).toBe(0);
    expect(first.UNSAFE_getByType(Image)).toBeTruthy();
  });

  it('decides again when its spot is given another badge', () => {
    const shown = { badgeKey: 'workouts_7', threshold: 50 };
    savedFiles(snapshotName(shown)).forEach(f => mockDisk.add(f));
    const screen = render(<LitBadge badgeKey="workouts_1" threshold={1} size={72} />);
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    screen.rerender(<LitBadge {...shown} size={72} />);
    expect(screen.UNSAFE_getByType(Image)).toBeTruthy();
  });

  it('puts the saved 3D picture on the share card, and the flat badge until there is one', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 100, weightUnit: 'lbs' };
    const card = () => render(
      <AchievementShareCard {...spec} title="Hekaton" line="Your 100th workout" accentColor="#123456" />,
    );
    // The card's frame has images of its own: the badge's is the one from the picture folder
    const badgeImages = (r: ReturnType<typeof render>) => r.UNSAFE_queryAllByType(Image)
      .filter(i => String(i.props.source?.uri ?? '').startsWith(DIR));
    const before = card();
    expect(badgeImages(before)).toHaveLength(0);
    // Asked for first in line: someone may be about to share it
    expect(nextSnapshotJob()?.priority).toBe('urgent');
    before.unmount();
    resetSnapshotsForTest();
    savedFiles(snapshotName(spec)).forEach(f => mockDisk.add(f));
    const after = card();
    expect(badgeImages(after).map(i => i.props.source.uri)).toEqual([`${DIR}/${snapshotName(spec)}.png`]);
  });

  it('uses the small picture where it is near enough the size drawn, the large one for the detail card', () => {
    const pictures = { large: 'L', small: 'S', face: 'F', relief: 'R' };
    const px = (size: number) => size * (1 + 2 * PAD) * PixelRatio.get();
    for (const size of [48, 52, 72, 100, 300]) {
      expect(pictureFor(pictures, size)).toBe(px(size) <= SMALL_PX * 1.15 ? 'S' : 'L');
    }
    expect(pictureFor(pictures, 300)).toBe('L');
  });
});
