/**
 * The RevenueCat-enabled path of PurchaseContext: how premium status is read
 * and kept current. PurchaseContext.test.tsx can't reach it (no key in the
 * test env, see its header), so this file swaps in a config with a key and
 * beta premium off.
 */
jest.mock('../constants/purchaseConfig', () => ({ REVENUECAT_IOS_KEY: 'test-key', BETA_PREMIUM: false }));
jest.mock('../utils/notifications', () => ({ cancelTrialReminder: jest.fn() }));
jest.mock('../utils/premiumSync', () => ({ syncServerPremium: jest.fn(() => Promise.resolve(true)) }));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn(),
    logOut: jest.fn(() => Promise.resolve()),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
    getCustomerInfo: jest.fn(),
    getOfferings: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
  },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn(() => ({ user: null })) }));
jest.unmock('../context/PurchaseContext');

import { AppState, Platform } from 'react-native';
import { renderHook, waitFor, act } from '@testing-library/react-native';
import Purchases from 'react-native-purchases';
import { useAuth } from '../context/AuthContext';
import { PurchaseProvider, usePurchase } from '../context/PurchaseContext';
import { syncServerPremium } from '../utils/premiumSync';

const rc = Purchases as unknown as Record<string, jest.Mock>;
const mockUseAuth = useAuth as jest.Mock;
const REAL_OS = Platform.OS;

const PREMIUM = { entitlements: { active: { premium: {} } } };
const FREE = { entitlements: { active: {} } };

const renderPurchase = () => renderHook(() => usePurchase(), { wrapper: PurchaseProvider });
const signIn = (id: number | null) => mockUseAuth.mockReturnValue({ user: id == null ? null : { id } });
// The listener the provider registered with the SDK
const sdkListener = () => rc.addCustomerInfoUpdateListener.mock.calls[0][0] as (info: any) => void;

describe('premium status with RevenueCat configured', () => {
  let appStateHandler: ((state: string) => void) | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'ios';
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_e: any, handler: any) => {
      appStateHandler = handler;
      return { remove: jest.fn() } as any;
    });
    rc.logIn.mockResolvedValue({ customerInfo: FREE });
    rc.getCustomerInfo.mockResolvedValue(FREE);
    rc.getOfferings.mockResolvedValue({ current: null, all: {} });
    (syncServerPremium as jest.Mock).mockResolvedValue(true);
    signIn(null);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => { (Platform as any).OS = REAL_OS; });

  it("reads premium from the sign-in's own answer, not a separate lookup that could race it", async () => {
    rc.logIn.mockResolvedValue({ customerInfo: PREMIUM });
    // A lookup racing the login would answer for the anonymous user
    rc.getCustomerInfo.mockResolvedValue(FREE);
    signIn(7);
    const { result } = renderPurchase();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rc.logIn).toHaveBeenCalledWith('7');
    expect(rc.logIn).toHaveBeenCalledTimes(1);
    expect(result.current.isPremium).toBe(true);
  });

  it('follows subscription changes the SDK reports, such as an expiry', async () => {
    rc.logIn.mockResolvedValue({ customerInfo: PREMIUM });
    signIn(7);
    const { result } = renderPurchase();
    await waitFor(() => expect(result.current.isPremium).toBe(true));

    act(() => sdkListener()(FREE));
    expect(result.current.isPremium).toBe(false);
    act(() => sdkListener()(PREMIUM));
    expect(result.current.isPremium).toBe(true);
  });

  it('ignores updates about the anonymous user before anyone is signed in', async () => {
    const { result } = renderPurchase();
    act(() => sdkListener()(PREMIUM));
    expect(result.current.isPremium).toBe(false);
  });

  it('rechecks when the app comes back to the foreground', async () => {
    signIn(7);
    const { result } = renderPurchase();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isPremium).toBe(false);

    // Bought on another device while this one was in the background
    rc.getCustomerInfo.mockResolvedValue(PREMIUM);
    await act(async () => { appStateHandler?.('active'); });
    await waitFor(() => expect(result.current.isPremium).toBe(true));
  });

  it("signs out of RevenueCat and drops premium on logout, so it can't carry to the next account", async () => {
    rc.logIn.mockResolvedValue({ customerInfo: PREMIUM });
    signIn(7);
    const { result, rerender } = renderPurchase();
    await waitFor(() => expect(result.current.isPremium).toBe(true));

    signIn(null);
    rerender({});
    await waitFor(() => expect(result.current.isPremium).toBe(false));
    expect(rc.logOut).toHaveBeenCalledTimes(1);

    // The next account's status check fails: still not premium
    rc.logIn.mockRejectedValue(new Error('offline'));
    signIn(8);
    rerender({});
    await waitFor(() => expect(rc.logIn).toHaveBeenCalledWith('8'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isPremium).toBe(false);
  });

  it('keeps the same value when only the profile changes, so Premium screens skip that render', async () => {
    signIn(7);
    const { result, rerender } = renderPurchase();
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = result.current;

    mockUseAuth.mockReturnValue({ user: { id: 7, bodyweight: 180 } });
    rerender({});
    expect(result.current).toBe(before);
  });

  describe('telling the server', () => {
    it('syncs once at sign-in, and again only when the answer changes', async () => {
      rc.logIn.mockResolvedValue({ customerInfo: FREE });
      signIn(7);
      const { result } = renderPurchase();
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(syncServerPremium).toHaveBeenCalledTimes(1);

      // Refreshes that say the same thing don't ask again
      act(() => sdkListener()(FREE));
      act(() => sdkListener()(FREE));
      expect(syncServerPremium).toHaveBeenCalledTimes(1);

      act(() => sdkListener()(PREMIUM));
      expect(syncServerPremium).toHaveBeenCalledTimes(2);
      act(() => sdkListener()(FREE));
      expect(syncServerPremium).toHaveBeenCalledTimes(3);
    });

    it('does not report a failed lookup as an answer', async () => {
      rc.logIn.mockRejectedValue(new Error('offline'));
      signIn(7);
      const { result } = renderPurchase();
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(syncServerPremium).not.toHaveBeenCalled();
    });

    it('tells it again on the next refresh when it did not hear', async () => {
      (syncServerPremium as jest.Mock).mockResolvedValueOnce(false);
      rc.logIn.mockResolvedValue({ customerInfo: PREMIUM });
      signIn(7);
      const { result } = renderPurchase();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => sdkListener()(PREMIUM));
      expect(syncServerPremium).toHaveBeenCalledTimes(2);
      await act(async () => {});
      act(() => sdkListener()(PREMIUM));
      expect(syncServerPremium).toHaveBeenCalledTimes(2);
    });

    it('signs in again on foreground after a failure, and a second failure revokes nothing', async () => {
      rc.logIn.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ customerInfo: PREMIUM });
      signIn(7);
      const { result } = renderPurchase();
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => { appStateHandler?.('active'); });
      expect(syncServerPremium).not.toHaveBeenCalled();
      await act(async () => { appStateHandler?.('active'); });
      expect(result.current.isPremium).toBe(true);
      expect(syncServerPremium).toHaveBeenCalledTimes(1);
      expect(rc.logIn).toHaveBeenCalledTimes(3);
    });

    it('does not let a slow sign-in answer for the account that replaced it', async () => {
      let finish: (v: any) => void = () => {};
      rc.logIn.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
      signIn(7);
      const { result, rerender } = renderPurchase();
      signIn(8);
      rerender({});
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => { finish({ customerInfo: PREMIUM }); });
      expect(result.current.isPremium).toBe(false);
      expect(syncServerPremium).toHaveBeenCalledTimes(1);
    });

    it('asks again for the next account after a sign-out', async () => {
      rc.logIn.mockResolvedValue({ customerInfo: FREE });
      signIn(7);
      const { result, rerender } = renderPurchase();
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(syncServerPremium).toHaveBeenCalledTimes(1);

      signIn(null);
      rerender({});
      await waitFor(() => expect(rc.logOut).toHaveBeenCalled());
      signIn(8);
      rerender({});
      await waitFor(() => expect(syncServerPremium).toHaveBeenCalledTimes(2));
    });
  });

  describe('after a purchase or restore, with the SDK listener silent', () => {
    const buy = (r: any) => r.current.purchasePackage({} as any);
    const restore = (r: any) => r.current.restorePurchases();

    beforeEach(() => {
      rc.purchasePackage.mockResolvedValue({ customerInfo: PREMIUM });
      rc.restorePurchases.mockResolvedValue(PREMIUM);
    });

    it.each([['purchase', buy, 'purchased'], ['restore', restore, 'restored']] as const)(
      'a %s tells the server, once even if the listener then fires', async (_name, run, outcome) => {
        signIn(7);
        const { result } = renderPurchase();
        await waitFor(() => expect(result.current.loading).toBe(false));
        (syncServerPremium as jest.Mock).mockClear();

        let got;
        await act(async () => { got = await run(result); });
        expect(got).toBe(outcome);
        expect(result.current.isPremium).toBe(true);
        expect(syncServerPremium).toHaveBeenCalledTimes(1);

        act(() => sdkListener()(PREMIUM));
        expect(syncServerPremium).toHaveBeenCalledTimes(1);
      });

    it.each([['purchase', buy, 'purchasePackage', 'network'], ['restore', restore, 'restorePurchases', 'failed']] as const)(
      'a %s never reaches the store while RevenueCat sign-in keeps failing', async (_name, run, sdkCall, outcome) => {
        rc.logIn.mockRejectedValue(new Error('offline'));
        signIn(7);
        const { result } = renderPurchase();
        await waitFor(() => expect(result.current.loading).toBe(false));

        let got;
        await act(async () => { got = await run(result); });
        expect(got).toBe(outcome);
        expect(rc.logIn).toHaveBeenCalledTimes(2);
        expect(rc[sdkCall]).not.toHaveBeenCalled();
        expect(result.current.isPremium).toBe(false);
      });

    it.each([['purchase', buy, 'purchased'], ['restore', restore, 'restored']] as const)(
      'a %s signs the same account in first when that had failed, then tells the server', async (_name, run, outcome) => {
        rc.logIn.mockRejectedValueOnce(new Error('offline'));
        signIn(7);
        const { result } = renderPurchase();
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(syncServerPremium).not.toHaveBeenCalled();

        let got;
        await act(async () => { got = await run(result); });
        expect(got).toBe(outcome);
        expect(rc.logIn).toHaveBeenLastCalledWith('7');
        expect(result.current.isPremium).toBe(true);
        // Once for the sign-in's "free", once for what was bought
        expect(syncServerPremium).toHaveBeenCalledTimes(2);
      });

    it('a purchase while sign-in is still out waits for it instead of starting another', async () => {
      let finish: (v: any) => void = () => {};
      rc.logIn.mockReturnValue(new Promise(resolve => { finish = resolve; }));
      signIn(7);
      const { result } = renderPurchase();

      let got: any;
      await act(async () => { buy(result).then((o: any) => { got = o; }); });
      expect(rc.purchasePackage).not.toHaveBeenCalled();
      await act(async () => { finish({ customerInfo: FREE }); });
      await waitFor(() => expect(got).toBe('purchased'));
      expect(rc.logIn).toHaveBeenCalledTimes(1);
    });

    it('a restore tells the server again even when the answer is one it was told before', async () => {
      rc.logIn.mockResolvedValue({ customerInfo: PREMIUM });
      signIn(7);
      const { result } = renderPurchase();
      await waitFor(() => expect(syncServerPremium).toHaveBeenCalledTimes(1));
      await act(async () => { await restore(result); });
      expect(syncServerPremium).toHaveBeenCalledTimes(2);
    });

    it('a cancelled purchase tells the server nothing', async () => {
      signIn(7);
      const { result } = renderPurchase();
      await waitFor(() => expect(result.current.loading).toBe(false));
      (syncServerPremium as jest.Mock).mockClear();
      rc.purchasePackage.mockRejectedValue({ userCancelled: true });

      await act(async () => { await buy(result); });
      expect(syncServerPremium).not.toHaveBeenCalled();
    });
  });

  it('describes the plan held, for Account Settings', async () => {
    rc.logIn.mockResolvedValue({
      customerInfo: {
        managementURL: 'https://apps.apple.com/account/subscriptions',
        entitlements: { active: { premium: {
          productIdentifier: 'com.aretefitness.app.sub.monthly', expirationDate: '2026-11-05T10:00:00Z', willRenew: true,
        } } },
      },
    });
    signIn(7);
    const { result } = renderPurchase();
    await waitFor(() => expect(result.current.isPremium).toBe(true));
    expect(result.current.subscription).toEqual({
      productId: 'com.aretefitness.app.sub.monthly',
      expiresAt: '2026-11-05T10:00:00Z',
      willRenew: true,
      managementURL: 'https://apps.apple.com/account/subscriptions',
    });
  });

  it('cancels the trial reminder once premium lapses', async () => {
    const { cancelTrialReminder } = require('../utils/notifications');
    rc.logIn.mockResolvedValue({ customerInfo: PREMIUM });
    signIn(7);
    const { result } = renderPurchase();
    await waitFor(() => expect(result.current.isPremium).toBe(true));
    expect(cancelTrialReminder).not.toHaveBeenCalled();
    act(() => sdkListener()(FREE));
    expect(cancelTrialReminder).toHaveBeenCalled();
  });

  it('reports plans that failed to load, and loads them on a retry', async () => {
    rc.getOfferings.mockRejectedValue(new Error('offline'));
    signIn(7);
    const { result } = renderPurchase();
    await waitFor(() => expect(result.current.offeringsState).toBe('failed'));

    const offerings = { current: { availablePackages: [] }, all: {} };
    rc.getOfferings.mockResolvedValue(offerings);
    await act(async () => { await result.current.reloadOfferings(); });
    expect(result.current.offeringsState).toBe('ready');
    expect(result.current.offerings).toBe(offerings);
  });
});
