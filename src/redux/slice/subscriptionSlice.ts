// src/redux/slice/subscriptionSlice.ts
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export type SubscriptionState = {
  isPremium: boolean;
  plan: 'free' | 'monthly' | 'yearly';
  expiry: string | null;
  loading: boolean;
  error: string | null;
};

const initialState: SubscriptionState = {
  isPremium: false,
  plan: 'free',
  expiry: null,
  loading: false,
  error: null,
};

export const subscriptionSlice = createSlice({
  name: 'subscription',
  initialState,
  reducers: {
    setLoading: (s, a: PayloadAction<boolean>) => {
      s.loading = a.payload;
    },
    setError: (s, a: PayloadAction<string | null>) => {
      s.error = a.payload ?? null;
    },
    setFromRC: (
      s,
      a: PayloadAction<{ isPremium: boolean; plan: 'free' | 'monthly' | 'yearly'; expiry: string | null }>
    ) => {
      const prev = {
        isPremium: s.isPremium,
        plan: s.plan,
        expiry: s.expiry,
        loading: s.loading,
        error: s.error,
      };
      s.isPremium = a.payload.isPremium;
      s.plan = a.payload.plan;
      s.expiry = a.payload.expiry;
      if (__DEV__) {
        const next = {
          isPremium: s.isPremium,
          plan: s.plan,
          expiry: s.expiry,
          loading: s.loading,
          error: s.error,
        };
        console.log('[subscriptionSlice] setFromRC', { prev, payload: a.payload, next });
      }
    },
    resetSubscription: () => initialState,
  },
});

export const { setLoading, setError, setFromRC, resetSubscription } =
  subscriptionSlice.actions;
export default subscriptionSlice.reducer;
