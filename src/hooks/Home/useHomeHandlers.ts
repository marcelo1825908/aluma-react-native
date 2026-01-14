import {useRef} from 'react';
import routes from '../../constants/routes';
import {navigate} from '../../navigation/AppNavigator';
import {setMoodWheelItemCurrentIndex} from '../../redux/slice/frequencyQueueSlice';
import {FREQUENCY} from '../../redux/slice/moodSlice';
import {toggleNightAndLoad} from '../../redux/slice/nightModeSlice';
import {useAppSelector} from '../../redux/store';
import {convertToSeconds} from '../../utils/functions';
import {startSleepBackgroundTimer} from '../SleepCountdown/backgroundTimerService.ts';
import {purchasePlan, getCustomerInfoSafe, extractRcSubscriptionState} from '../../service/billing/revenuecat';
import {setFromRC} from '../../redux/slice/subscriptionSlice';
import {RC_ENABLED} from '../../utils/env';
import showToast from '../../components/UI/CustomToast/CustomToast.tsx';
import {setUser} from '../../redux/slice/userSlice';
import {updateUser} from '../../service/auth/updateUser';
import {logPaywall} from '../../utils/paywallLogger';
import {getRevenueCatStatus} from '../../service/billing/revenuecat';

const useHomeHandlers = ({
  setExercise,
  setFrequencyInfo,
  setIsSubscription,
  play,
  pauseMusic,
  resume,
  dispatch,
  setSelectedTime,
  stopQuadrant,
  selectedPlan,
  setSubscriptionDismissed,
  setManualSubscriptionRequested,
  setPaywallOpenSource,
  paywallOpenSource,
}: {
  setExercise: (val: any) => void;
  setFrequencyInfo: (val: any) => void;
  setIsSubscription: (val: boolean) => void;
  play: () => void;
  pauseMusic: () => void;
  resume: () => void;
  dispatch: any;
  setSelectedTime: (val: string) => void;
  stopQuadrant: () => void;
  selectedPlan: 'monthly' | 'yearly';
  setSubscriptionDismissed: (val: boolean) => void;
  setManualSubscriptionRequested: (val: boolean) => void;
  setPaywallOpenSource: (val: 'manual' | 'auto_trial' | null) => void;
  paywallOpenSource: 'manual' | 'auto_trial' | null;
}) => {
  const user = useAppSelector(state => state.user);
  const subscriptionIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const safeSetManualSubscriptionRequested =
    typeof setManualSubscriptionRequested === 'function'
      ? setManualSubscriptionRequested
      : (val: boolean) => {
          if (__DEV__) {
            console.warn('[useHomeHandlers] setManualSubscriptionRequested missing', { val });
          }
        };

  const handleSubscriptionContinue = async () => {
    try {
      if (!RC_ENABLED) {
        showToast('Billing disabled (missing keys). Demo mode.', {type: 'warning'});
        logPaywall('useHomeHandlers.handleSubscriptionContinue', 'rc_disabled_close_paywall', {
          userId: user?._id ?? null,
          rcStatus: getRevenueCatStatus(),
        });
        setIsSubscription(false);
        return;
      }

      const plan: 'monthly' | 'yearly' =
        user?.subscription?.plan === 'annual' ? 'yearly' : selectedPlan;

      showToast(`Starting purchase (${plan})...`, {type: 'normal'});

      await purchasePlan(plan);
      const info = await getCustomerInfoSafe();

      const rcState = extractRcSubscriptionState(info);
      const premium = rcState.isPremium;
      if (premium) {
        const normalizedPlan: 'monthly' | 'annual' =
          plan === 'yearly' ? 'annual' : 'monthly';

        dispatch(
          setFromRC({
            isPremium: rcState.isPremium,
            plan: rcState.plan,
            expiry: rcState.expiry,
          }),
        );

        if (user?._id) {
          const updatedSubscription = {
            plan: normalizedPlan,
            expiry: rcState.expiry ?? user.subscription?.expiry ?? new Date().toISOString(),
          };

          dispatch(
            setUser({
              ...user,
              subscription: updatedSubscription,
            }),
          );

          try {
            await updateUser(user._id, {subscription: updatedSubscription});
          } catch (updateErr) {
            console.warn('[billing] failed to persist subscription update', updateErr);
          }
        }

        showToast('Subscription activated! 🎉', {type: 'success'});
        setSubscriptionDismissed(false);
        safeSetManualSubscriptionRequested(false);
        logPaywall('useHomeHandlers.handleSubscriptionContinue', 'set_isSubscription_false_premium', {
          userId: user?._id ?? null,
          rcState,
          rcStatus: getRevenueCatStatus(),
        });
        setIsSubscription(false);
        setPaywallOpenSource(null);
      } else {
        showToast('Purchase did not confirm premium. Try restoring.', {type: 'warning'});
        logPaywall('useHomeHandlers.handleSubscriptionContinue', 'set_isSubscription_true_not_premium', {
          userId: user?._id ?? null,
          rcState,
          rcStatus: getRevenueCatStatus(),
        });
        setIsSubscription(true);
        safeSetManualSubscriptionRequested(false);
      }
    } catch (e: any) {
      console.error('[billing] purchase error', e);
      showToast(`Purchase error: ${e?.message ?? 'please try again'}`, {type: 'danger'});
      logPaywall('useHomeHandlers.handleSubscriptionContinue', 'set_isSubscription_true_error', {
        userId: user?._id ?? null,
        error: e?.message ?? 'unknown',
        rcStatus: getRevenueCatStatus(),
      });
      setIsSubscription(true);
      safeSetManualSubscriptionRequested(false);
    }
  };

  const onBackFromExercise = () => {
    resume();
    setExercise(undefined);
  };

  const onBackFromFrequencyInfo = () => {
    setFrequencyInfo(undefined);
  };

  const onSelectFrequencyInfo = (data: FREQUENCY) => {
    setFrequencyInfo(data);
  };

  const onSettingsPress = () => {
    navigate(routes.SETTINGS);
  };

  const onPlayMusic = () => {
    play();
  };

  const onPauseMusic = () => {
    pauseMusic();
  };

  const setNight = () => {
    dispatch(toggleNightAndLoad());
    stopQuadrant();
  };

  const setMoodWheelItemIndex = (index: number) => {
    dispatch(setMoodWheelItemCurrentIndex(index));
  };

  const onSelectSleepTimer = (value: string) => {
    setSelectedTime(value);
    const seconds = convertToSeconds(value);

    startSleepBackgroundTimer(seconds, () => {
      pauseMusic();
      stopQuadrant();
      setExercise(undefined);
    });
  };

  const startSubscriptionReminder = () => {
    if (subscriptionIntervalRef.current) {
      clearInterval(subscriptionIntervalRef.current);
    }

    subscriptionIntervalRef.current = setInterval(() => {
      const expiryISO = user?.subscription?.expiry;
      const expiryDate = expiryISO ? new Date(expiryISO) : null;
      const hasValidExpiry =
        !!expiryDate && !Number.isNaN(expiryDate.getTime());
      const now = new Date();
      const trialActive =
        (user?.subscription?.plan ?? 'free') === 'free' &&
        hasValidExpiry &&
        expiryDate! > now;

      if (!trialActive) {
        clearInterval(subscriptionIntervalRef.current as NodeJS.Timeout);
        subscriptionIntervalRef.current = null;
        return;
      }

      setSubscriptionDismissed(false);
      logPaywall('useHomeHandlers.startSubscriptionReminder', 'set_isSubscription_true', {
        userId: user?._id ?? null,
        plan: user?.subscription?.plan ?? 'free',
        expiryISO: user?.subscription?.expiry ?? null,
        rcStatus: getRevenueCatStatus(),
      });
      if (paywallOpenSource !== 'manual') {
        setPaywallOpenSource('auto_trial');
      }
      setIsSubscription(true);
    }, 30 * 60 * 1000);
  };

  const stopSubscriptionReminder = () => {
    if (subscriptionIntervalRef.current) {
      clearInterval(subscriptionIntervalRef.current);
      subscriptionIntervalRef.current = null;
    }
  };

  const handleSubscriptionClose = () => {
    logPaywall('useHomeHandlers.handleSubscriptionClose', 'set_isSubscription_false', {
      userId: user?._id ?? null,
      plan: user?.subscription?.plan ?? 'free',
      expiryISO: user?.subscription?.expiry ?? null,
      rcStatus: getRevenueCatStatus(),
    });
    setIsSubscription(false);
    setPaywallOpenSource(null);
    safeSetManualSubscriptionRequested(false);

    const plan = user?.subscription?.plan;
    const expiryISO = user?.subscription?.expiry;
    const expiryDate = expiryISO ? new Date(expiryISO) : null;
    const hasValidExpiry =
      !!expiryDate && !Number.isNaN(expiryDate.getTime());
    const now = new Date();
    const isFreeWithActiveTrial =
      plan === 'free' && hasValidExpiry && expiryDate! > now;

    setSubscriptionDismissed(isFreeWithActiveTrial);

    if (isFreeWithActiveTrial) {
      startSubscriptionReminder();
    }
  };

  return {
    user,

    handleSubscriptionContinue,
    onBackFromExercise,
    onBackFromFrequencyInfo,
    onSelectFrequencyInfo,
    onSettingsPress,
    onPlayMusic,
    onPauseMusic,
    setNight,
    setMoodWheelItemIndex,
    onSelectSleepTimer,
    startSubscriptionReminder,
    stopSubscriptionReminder,
    handleSubscriptionClose,
  };
};

export default useHomeHandlers;
