import {Platform} from 'react-native';
import {navigationRef} from '../navigation/AppNavigator';

type PaywallPayload = Record<string, unknown>;

const safeStringify = (value: unknown) => {
  try {
    return JSON.stringify(value);
  } catch (_err) {
    return '"[unserializable]"';
  }
};

export const logPaywall = (
  scope: string,
  message: string,
  payload?: PaywallPayload,
) => {
  const route = navigationRef.isReady()
    ? navigationRef.getCurrentRoute()?.name ?? 'unknown'
    : 'nav_not_ready';
  const base = {
    platform: Platform.OS,
    route,
  };
  const serialized = safeStringify({
    ...base,
    ...(payload ?? {}),
  });

  // Single-line log for easy filtering.
  console.log(`[PAYWALL][${scope}] ${message} ${serialized}`);
};
