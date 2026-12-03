import { Platform } from 'react-native';
import { REVENUECAT_IOS_KEY } from '../constants/purchaseConfig';
import { PAYWALL_PREVIEW } from '../constants/featureFlags';

/** Whether this build can reach the App Store through RevenueCat at all */
export const purchasesEnabled = () => !!REVENUECAT_IOS_KEY && Platform.OS === 'ios';

/** Dev only: no store, so the paywall shows sample plans and a pretend purchase */
export const isPaywallPreview = () => !purchasesEnabled() && PAYWALL_PREVIEW;
