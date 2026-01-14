// src/bootstrap/BootstrapRevenueCat.tsx
import React, { useEffect } from 'react';
import { useAppSelector, useAppDispatch, RootState } from '../redux/store';
import { useStore } from 'react-redux';
import {
  initRevenueCat,
  identifyRevenueCat,
  getCustomerInfoSafe,
  extractRcSubscriptionState,
  getProductsFromAppStore,
  getRevenueCatStatus,
} from '../service/billing/revenuecat';
import { setFromRC, setLoading } from '../redux/slice/subscriptionSlice';
import { RC_ENABLED } from '../utils/env';
import { logPaywall } from '../utils/paywallLogger';

const BootstrapRevenueCat: React.FC = () => {
  const userId = useAppSelector(s => s.user?._id);
  const dispatch = useAppDispatch();
  const reduxStore = useStore<RootState>();

  useEffect(() => {
    (async () => {
      logPaywall('BootstrapRevenueCat', 'start', {
        rcStatus: getRevenueCatStatus(),
        userId: userId ?? null,
      });
      dispatch(setLoading(true));
      await initRevenueCat(userId);
      await identifyRevenueCat(userId);

      // Try to fetch products directly using RevenueCat product API
      if (RC_ENABLED) {
        console.log('[BootstrapRC] ========================================');
        console.log('[BootstrapRC] 🔍 FETCHING PRODUCTS FROM APP STORE');
        console.log('[BootstrapRC] Method: RevenueCat Purchases.getProducts (direct)');
        console.log('[BootstrapRC] ========================================');
        await getProductsFromAppStore();
        console.log('[BootstrapRC] ✅ Product fetch complete');
      }

      if (!RC_ENABLED) {
        logPaywall('BootstrapRevenueCat', 'rc_disabled_skip', {
          rcStatus: getRevenueCatStatus(),
          userId: userId ?? null,
        });
        return;
      }
      const info = await getCustomerInfoSafe();
      logPaywall('BootstrapRevenueCat', 'customerInfo', {
        rcStatus: getRevenueCatStatus(),
        userId: userId ?? null,
        appUserID: info?.appUserID ?? null,
        originalAppUserId: info?.originalAppUserId ?? null,
        activeEntitlementKeys: Object.keys(info?.entitlements?.active ?? {}),
        allEntitlementKeys: Object.keys(info?.entitlements?.all ?? {}),
        activeSubscriptions: info?.activeSubscriptions ?? [],
        latestExpirationDate: info?.latestExpirationDate ?? null,
      });

      if (!info) {
        logPaywall('BootstrapRevenueCat', 'customerInfo_missing_skip', {
          rcStatus: getRevenueCatStatus(),
          userId: userId ?? null,
        });
        return;
      }

      const rcState = extractRcSubscriptionState(info);
      logPaywall('BootstrapRevenueCat', 'rcState', {
        rcStatus: getRevenueCatStatus(),
        rcState,
      });

      const action = setFromRC({
        isPremium: rcState.isPremium,
        plan: rcState.plan,
        expiry: rcState.expiry,
      });
      logPaywall('BootstrapRevenueCat', 'dispatch_setFromRC', {
        rcStatus: getRevenueCatStatus(),
        action: { type: action.type, payload: action.payload },
      });
      dispatch(action);
      dispatch(setLoading(false));
      setTimeout(() => {
        logPaywall('BootstrapRevenueCat', 'store_subscription_after', {
          rcStatus: getRevenueCatStatus(),
          subscription: reduxStore.getState().subscription,
          user: reduxStore.getState().user,
        });
      }, 0);
    })();
  }, [userId, dispatch, reduxStore]);

  return null;
};

export default BootstrapRevenueCat;
