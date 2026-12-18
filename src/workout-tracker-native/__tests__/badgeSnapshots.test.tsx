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
  SMALL_PX, SNAPSHOT_VERSION, badge3dLook, finishSnapshot, holdSnapshots, nextSnapshotJob, onSnapshotWork,
  pruneSnapshots, requestSnapshot, resetSnapshotsForTest, snapshotName, snapshotUri, useHoldSnapshotsWhileScrolling,
} from '../components/achievements/badge3d/snapshots';
import { PAD } from '../components/achievements/badge3d/frame';
import LitBadge, { pictureFor } from '../components/achievements/LitBadge';

const DIR = 'file:///cache/badge3d';
const savedFiles = (name: string) => [`${DIR}/${name}.png`, `${DIR}/${name}.small.png`];
const drawn = () => {
  mockDisk.add('file:///tmp/large.png');
  mockDisk.add('file:///tmp/small.png');
  return { large: 'file:///tmp/large.png', small: 'file:///tmp/small.png' };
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
    expect(snapshotName({ ...base, weightUnit: 'kg' })).not.toBe(name);
    expect(snapshotName({ ...base, threshold: 100 })).not.toBe(name);
    expect(snapshotName({ ...base, badgeKey: 'workouts_6' })).not.toBe(name);
    expect(snapshotName({})).toMatch(/unfound/);
    expect(name).toMatch(/^[A-Za-z0-9_.-]+$/);
  });

  it('queues a badge once, however many times it is asked for', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    requestSnapshot(spec);
    requestSnapshot(spec);
    expect(nextSnapshotJob()?.name).toBe(snapshotName(spec));
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('moves an urgent badge to the front, whether or not it was already waiting', () => {
    requestSnapshot({ badgeKey: 'workouts_1' });
    requestSnapshot({ badgeKey: 'workouts_2' });
    requestSnapshot({ badgeKey: 'workouts_3' });
    requestSnapshot({ badgeKey: 'workouts_3' }, true);
    requestSnapshot({ badgeKey: 'workouts_4' }, true);
    const order = [nextSnapshotJob(), nextSnapshotJob(), nextSnapshotJob(), nextSnapshotJob()].map(j => j?.spec.badgeKey);
    expect(order).toEqual(['workouts_4', 'workouts_3', 'workouts_1', 'workouts_2']);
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
    const [large, small] = savedFiles(snapshotName(spec));
    mockDisk.add(large);
    // Half a pair is drawn again
    expect(snapshotUri(spec)).toBeNull();
    mockDisk.add(small);
    expect(snapshotUri(spec)).toEqual({ large, small });
    requestSnapshot(spec);
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('wakes the renderer for work asked for before it was listening', () => {
    requestSnapshot({ badgeKey: 'workouts_5' });
    const renderer = jest.fn();
    onSnapshotWork(renderer);
    expect(renderer).toHaveBeenCalledTimes(1);
    requestSnapshot({ badgeKey: 'workouts_6' });
    expect(renderer).toHaveBeenCalledTimes(2);
  });

  it('keeps both drawn pictures under the badge name', async () => {
    const spec = { badgeKey: 'workouts_5' };
    await finishSnapshot(snapshotName(spec), drawn());
    expect(mockDisk.has('file:///tmp/large.png')).toBe(false);
    const [large, small] = savedFiles(snapshotName(spec));
    expect(snapshotUri(spec)).toEqual({ large, small });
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
  it('stays flat until its pictures are drawn, then shows one', async () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    const screen = render(<LitBadge {...spec} size={72} accessibilityLabel="Fifty workouts" />);
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    expect(screen.getByLabelText('Fifty workouts')).toBeTruthy();

    const job = nextSnapshotJob()!;
    expect(job.spec).toEqual(expect.objectContaining(spec));
    await act(() => finishSnapshot(job.name, drawn()));

    const image = screen.UNSAFE_getByType(Image);
    expect(image.props.source.uri.startsWith(DIR)).toBe(true);
    // Drawn bigger than the badge by its room a side, and spilling over evenly
    const style = Object.assign({}, ...[image.props.style].flat(3).filter(Boolean));
    expect(style.width).toBeGreaterThan(72);
    expect(style.left).toBeCloseTo(-(style.width - 72) / 2);
    expect(screen.getByLabelText('Fifty workouts')).toBeTruthy();
  });

  it('shows saved pictures straight away', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    savedFiles(snapshotName(spec)).forEach(f => mockDisk.add(f));
    const screen = render(<LitBadge {...spec} size={72} />);
    expect(screen.UNSAFE_getByType(Image)).toBeTruthy();
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('draws the flat badge under a picture only until it has loaded once', () => {
    const spec = { badgeKey: 'workouts_7', threshold: 50 };
    savedFiles(snapshotName(spec)).forEach(f => mockDisk.add(f));
    // The svg mock renders a View: the flat badge is the one with a viewBox
    const svgCount = (r: ReturnType<typeof render>) => JSON.stringify(r.toJSON()).split('"viewBox"').length - 1;
    const first = render(<LitBadge {...spec} size={72} />);
    expect(svgCount(first)).toBe(1);
    act(() => first.UNSAFE_getByType(Image).props.onLoad());
    expect(svgCount(first)).toBe(0);
    first.unmount();
    const again = render(<LitBadge {...spec} size={72} />);
    expect(svgCount(again)).toBe(0);
  });

  it('uses the small picture where it is near enough the size drawn, the large one for the detail card', () => {
    const pictures = { large: 'L', small: 'S' };
    const px = (size: number) => size * (1 + 2 * PAD) * PixelRatio.get();
    for (const size of [48, 52, 72, 100, 300]) {
      expect(pictureFor(pictures, size)).toBe(px(size) <= SMALL_PX * 1.15 ? 'S' : 'L');
    }
    expect(pictureFor(pictures, 300)).toBe('L');
  });
});
