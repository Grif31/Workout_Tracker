import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-constants', () => ({ expoConfig: { hostUri: '192.168.1.20:8081' } }));
jest.mock('../utils/api', () => ({ setApiBase: jest.fn() }));

const RealDate = Date;
const DAY_MS = 24 * 60 * 60 * 1000;

async function load(stored: object) {
  await AsyncStorage.setItem('dev_settings', JSON.stringify(stored));
  let mod!: typeof import('../utils/devSettings');
  let api!: { setApiBase: jest.Mock };
  jest.isolateModules(() => {
    mod = require('../utils/devSettings');
    api = require('../utils/api');
  });
  await mod.loadDevSettings();
  return { mod, api };
}

describe('dev settings', () => {
  afterEach(async () => {
    global.Date = RealDate;
    await AsyncStorage.clear();
  });

  it('points the API at the computer running Metro', async () => {
    const { api } = await load({ api: 'local' });
    expect(api.setApiBase).toHaveBeenCalledWith('http://192.168.1.20:5000');
  });

  it('leaves the API alone on production', async () => {
    const { api } = await load({ api: 'prod' });
    expect(api.setApiBase).not.toHaveBeenCalled();
  });

  it('moves "now" by the day offset and nothing else', async () => {
    await load({ dayOffset: 3 });
    const shift = Date.now() - RealDate.now();
    expect(Math.round(shift / DAY_MS)).toBe(3);
    expect(Math.round((new Date().getTime() - RealDate.now()) / DAY_MS)).toBe(3);
    // A date built from a value is that value, not shifted again.
    expect(new Date(0).getTime()).toBe(0);
    expect(new Date(2026, 0, 5).getDate()).toBe(5);
    expect(new Date()).toBeInstanceOf(RealDate);
    expect(new RealDate()).toBeInstanceOf(Date);
    expect(typeof Date()).toBe('string');
    expect(Date.UTC(2026, 0, 1)).toBe(RealDate.UTC(2026, 0, 1));
  });

  it('keeps the real clock with no offset', async () => {
    await load({ dayOffset: 0 });
    expect(Date).toBe(RealDate);
  });

  it('keeps the defaults for switches never set', async () => {
    const { mod } = await load({ api: 'local' });
    expect(mod.devSettings()).toEqual({ api: 'local', dayOffset: 0 });
  });
});
