function load(key: string, flag: boolean, os: string, override?: boolean): boolean {
  let result = false;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    jest.doMock('../constants/purchaseConfig', () => ({ REVENUECAT_IOS_KEY: key }));
    jest.doMock('../constants/featureFlags', () => ({ PAYWALL_PREVIEW: flag }));
    jest.doMock('../utils/devSettings', () => ({ devSettings: () => ({ paywallPreview: override }) }));
    result = require('../utils/paywallPreview').isPaywallPreview();
  });
  return result;
}

describe('isPaywallPreview', () => {
  it.each([
    ['a dev build with no key', '', true, 'ios', true],
    ['a dev build on Android, which has no store', 'key', true, 'android', true],
    ['a dev build with a key, buying in the sandbox', 'key', true, 'ios', false],
    ['a production build', 'key', false, 'ios', false],
    ['a production build missing its key', '', false, 'ios', false],
  ] as const)('%s', (_name, key, flag, os, expected) => {
    expect(load(key, flag, os)).toBe(expected);
  });

  it('the dev menu switch overrides the flag', () => {
    expect(load('', true, 'ios', false)).toBe(false);
    expect(load('', false, 'ios', true)).toBe(true);
  });

  it('the dev menu switch cannot open the preview where the store works', () => {
    expect(load('key', false, 'ios', true)).toBe(false);
  });
});
