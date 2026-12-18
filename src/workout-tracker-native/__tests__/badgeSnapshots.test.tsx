import React from 'react';
import { Image } from 'react-native';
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
  badge3dLook, finishSnapshot, nextSnapshotJob, onSnapshotWork, pruneSnapshots, requestSnapshot,
  resetSnapshotsForTest, snapshotName, snapshotUri, SNAPSHOT_VERSION,
} from '../components/achievements/badge3d/snapshots';
import LitBadge from '../components/achievements/LitBadge';

const DIR = 'file:///cache/badge3d';

beforeEach(() => {
  mockDisk.clear();
  resetSnapshotsForTest();
});

describe('badge snapshot store', () => {
  it('names a picture by everything that changes the badge, never its size', () => {
    const base = { badgeKey: 'workouts_5', threshold: 50, weightUnit: 'lbs' };
    const name = snapshotName(base);
    expect(name.startsWith(`v${SNAPSHOT_VERSION}_`)).toBe(true);
    expect(name.endsWith('.png')).toBe(true);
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

  it('finds a picture saved on an earlier run without drawing it again', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    mockDisk.add(`${DIR}/${snapshotName(spec)}`);
    expect(snapshotUri(spec)).toBe(`${DIR}/${snapshotName(spec)}`);
    requestSnapshot(spec);
    expect(nextSnapshotJob()).toBeUndefined();
  });

  it('wakes the host for work asked for before it was listening', () => {
    requestSnapshot({ badgeKey: 'workouts_5' });
    const host = jest.fn();
    onSnapshotWork(host);
    expect(host).toHaveBeenCalledTimes(1);
    requestSnapshot({ badgeKey: 'workouts_6' });
    expect(host).toHaveBeenCalledTimes(2);
  });

  it('keeps a drawn picture under its name', async () => {
    const spec = { badgeKey: 'workouts_5' };
    mockDisk.add('file:///tmp/drawn.png');
    await finishSnapshot(snapshotName(spec), 'file:///tmp/drawn.png');
    expect(mockDisk.has('file:///tmp/drawn.png')).toBe(false);
    expect(snapshotUri(spec)).toBe(`${DIR}/${snapshotName(spec)}`);
  });

  it('deletes pictures an older version drew', () => {
    mockDisk.add(`${DIR}/v0_workouts_5.png`);
    mockDisk.add(`${DIR}/${snapshotName({ badgeKey: 'workouts_5' })}`);
    pruneSnapshots();
    expect([...mockDisk]).toEqual([`${DIR}/${snapshotName({ badgeKey: 'workouts_5' })}`]);
  });

  it('draws an unfound badge in plain locked metal, and a first rung uncrowned', () => {
    expect(badge3dLook({}).metal).toBe('locked');
    expect(badge3dLook({ badgeKey: 'workouts_1' }).crown).toBe(false);
  });
});

describe('LitBadge', () => {
  it('stays flat until its picture is drawn, then shows the picture', async () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    const screen = render(<LitBadge {...spec} size={72} accessibilityLabel="Fifty workouts" />);
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    expect(screen.getByLabelText('Fifty workouts')).toBeTruthy();

    const job = nextSnapshotJob()!;
    expect(job.spec).toEqual(expect.objectContaining(spec));
    mockDisk.add('file:///tmp/drawn.png');
    await act(() => finishSnapshot(job.name, 'file:///tmp/drawn.png'));

    const image = screen.UNSAFE_getByType(Image);
    expect(image.props.source).toEqual({ uri: `${DIR}/${job.name}` });
    // Drawn bigger than the badge by its room a side, and spilling over evenly
    const style = Object.assign({}, ...[image.props.style].flat(3).filter(Boolean));
    expect(style.width).toBeGreaterThan(72);
    expect(style.left).toBeCloseTo(-(style.width - 72) / 2);
    expect(screen.getByLabelText('Fifty workouts')).toBeTruthy();
  });

  it('shows a saved picture straight away', () => {
    const spec = { badgeKey: 'workouts_5', threshold: 50 };
    mockDisk.add(`${DIR}/${snapshotName(spec)}`);
    const screen = render(<LitBadge {...spec} size={72} />);
    expect(screen.UNSAFE_getByType(Image)).toBeTruthy();
    expect(nextSnapshotJob()).toBeUndefined();
  });
});
