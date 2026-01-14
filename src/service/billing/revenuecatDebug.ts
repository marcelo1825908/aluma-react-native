import { CustomerInfo } from 'react-native-purchases';
import { ENTITLEMENT_ID, PRODUCT_MONTHLY, PRODUCT_YEARLY } from '../../constants/billing';

export function safeStringify(obj: unknown): string {
  const seen = new WeakSet<object>();
  try {
    const str = JSON.stringify(
      obj,
      (_key, value) => {
        if (typeof value === 'string') {
          return value.length > 200 ? `${value.slice(0, 200)}...` : value;
        }
        if (Array.isArray(value) && value.length > 60) {
          return `[Array(${value.length}) truncated for log]`;
        }

        if (typeof value === 'object' && value !== null) {
          if (seen.has(value as object)) {
            return '[Circular]';
          }
          seen.add(value as object);
        }

        return value;
      },
      2
    );

    if (!str) {
      return '';
    }

    return str.length > 3000 ? `${str.slice(0, 3000)}...` : str;
  } catch (error) {
    return `Unable to stringify customerInfo (${error instanceof Error ? error.message : String(error)})`;
  }
}

export function logRCUserState(
  tag: string,
  customerInfo: CustomerInfo | null | undefined,
  extra?: Record<string, any>
) {
  if (__DEV__) {
    console.log('[RC][LOGGER] called', tag);
  }

  if (!__DEV__) {
    return;
  }

  const logPrefix = `[RC][${tag}]`;

  if (!customerInfo) {
    console.log(`${logPrefix} customerInfo is null`, extra ?? {});
    return;
  }

  const identity = `appUserID=${customerInfo.appUserID ?? 'null'}` +
    ` originalAppUserId=${customerInfo.originalAppUserId ?? 'null'}`;

  const entitlements = customerInfo.entitlements?.active ?? {};
  const activeEntKeys = Object.keys(entitlements);
  const allEntKeys = Object.keys(customerInfo.entitlements?.all ?? {});

  const activeSubscriptions = customerInfo.activeSubscriptions ?? [];
  const allExpirationDates = customerInfo.allExpirationDates ?? {};
  const allPurchaseDates = customerInfo.allPurchaseDates ?? {};

  const plan =
    activeSubscriptions.includes(PRODUCT_YEARLY)
      ? 'yearly'
      : activeSubscriptions.includes(PRODUCT_MONTHLY)
        ? 'monthly'
        : 'unknown';

  const entitlementExpiration =
    entitlements[ENTITLEMENT_ID]?.expirationDate ?? null;
  const sku = activeSubscriptions.includes(PRODUCT_YEARLY)
    ? PRODUCT_YEARLY
    : activeSubscriptions.includes(PRODUCT_MONTHLY)
      ? PRODUCT_MONTHLY
      : null;
  const skuExpiration = sku ? allExpirationDates[sku] ?? null : null;
  const expiry = entitlementExpiration ?? skuExpiration ?? null;
  const isPremium = !!entitlements[ENTITLEMENT_ID];

  console.log(`\n========== ${logPrefix} ==========\n${logPrefix} Summary: isPremium=${isPremium} plan=${plan} expiry=${expiry ?? 'null'} activeSubs=${activeSubscriptions.length} appUserID=${customerInfo.appUserID ?? 'null'}`);
  console.log(`${logPrefix} Identity: ${identity}`);

  if (extra && Object.keys(extra).length > 0) {
    console.log(`${logPrefix} Extra metadata:`, extra);
  }

  if (activeEntKeys.length > 0) {
    console.log(`${logPrefix} Active entitlements (${activeEntKeys.length}):`);
    activeEntKeys.forEach(key => {
      const entry = entitlements[key];
      console.log(
        `${logPrefix}   - ${key}: productIdentifier=${entry.productIdentifier ?? 'n/a'} expirationDate=${entry.expirationDate ?? 'n/a'} purchaseDate=${entry.purchaseDate ?? 'n/a'} isSandbox=${entry.isSandbox ?? 'n/a'}`
      );
    });
  } else {
    console.log(`${logPrefix} No active entitlements.`);
  }

  console.log(`${logPrefix} All entitlement identifiers: ${allEntKeys.join(', ') || 'none'}`);
  console.log(`${logPrefix} Active subscriptions (${activeSubscriptions.length}):`, activeSubscriptions);
  console.log(`${logPrefix} Expirations:`, allExpirationDates);
  console.log(`${logPrefix} Purchase dates:`, allPurchaseDates);

  if (customerInfo.nonSubscriptionTransactions?.length) {
    console.log(
      `${logPrefix} Non-subscription transactions: count=${customerInfo.nonSubscriptionTransactions.length} first=`,
      customerInfo.nonSubscriptionTransactions[0]
    );
  } else {
    console.log(`${logPrefix} No non-subscription transactions.`);
  }

  console.log(`${logPrefix} Raw customerInfo: ${safeStringify(customerInfo)}`);
  console.log(`===============================\n`);
}
