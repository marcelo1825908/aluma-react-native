import {
  KeyboardAvoidingView,
  Platform,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
  Linking,
  ScrollView,
} from 'react-native';
import React, {useEffect, useMemo, useState} from 'react';
import Container from '../../../components/layout/Container';
import {styles} from './styles';
import {goBack, navigate} from '../../../navigation/AppNavigator';
import {features, plans} from '../../../utils/subscriptionsData';
import {styles as planStyles} from '../../../components/UI/PlanSelectionSection/styles';
import {SubscriptionPlan} from '../../../utils/types';
import {HeaderWithBack} from '../../../components/UI/HeaderWithBack';
import {useAppSelector, useAppDispatch} from '../../../redux/store';
import colors from '../../../assets/colors';
import {
  purchasePlan,
  restorePurchases,
  getCustomerInfoSafe,
  extractRcSubscriptionState,
} from '../../../service/billing/revenuecat';
import { logRCUserState } from '../../../service/billing/revenuecatDebug';
import {setFromRC} from '../../../redux/slice/subscriptionSlice';
import {setUser} from '../../../redux/slice/userSlice';
import {updateUser} from '../../../service/auth/updateUser';
import showToast from '../../../components/UI/CustomToast/CustomToast';
import routes from '../../../constants/routes';
import {RC_ENABLED} from '../../../utils/env';

const splitPrice = (price: string): [string, string | null] => {
  const match = price.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return [match[1].trim(), match[2].trim()];
  }
  return [price, null];
};

const Subscriptions = () => {
  const user = useAppSelector(state => state.user);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(
    user?.subscription?.plan === 'free' || !user?.subscription ? 'monthly' : null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const dispatch = useAppDispatch();

  const normalizedCurrentPlan: SubscriptionPlan | 'free' = useMemo(() => {
    const plan = user?.subscription?.plan;
    if (!plan || plan === 'free') {
      return 'free';
    }

    if (plan === 'annual') {
      return 'yearly';
    }

    return 'monthly';
  }, [user?.subscription?.plan]);

  const expiryISO = user?.subscription?.expiry;
  const expiryDate = expiryISO ? new Date(expiryISO) : null;
  const now = new Date();
  const hasValidExpiry =
    !!expiryDate && !Number.isNaN(expiryDate.getTime());
  const isPremiumActive =
    user?.subscription?.plan !== 'free' && hasValidExpiry && expiryDate! > now;
  const isTrialActive =
    user?.subscription?.plan === 'free' && hasValidExpiry && expiryDate! > now;
  const formattedExpiry = hasValidExpiry
    ? new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(expiryDate!)
    : undefined;

  const handlePlanSelect = (planId: SubscriptionPlan) => {
    setSelectedPlan(planId);
  };

  const getButtonText = () => {
    const currentPlan = user?.subscription?.plan;
    const isPremium = user?.subscription?.plan !== 'free' && 
                     user?.subscription?.expiry && 
                     new Date(user.subscription.expiry) > new Date();

    if (!isPremium) {
      return 'Continue';
    }

    if (!selectedPlan) {
      return 'Manage Subscription';
    }

    // User has an active subscription
    if (currentPlan === 'monthly' && selectedPlan === 'yearly') {
      return 'Upgrade to Yearly';
    } else if (currentPlan === 'annual' && selectedPlan === 'monthly') {
      return 'Downgrade to Monthly';
    } else if (currentPlan === selectedPlan || 
               (currentPlan === 'annual' && selectedPlan === 'yearly') ||
               (currentPlan === 'monthly' && selectedPlan === 'monthly')) {
      return 'Manage Subscription';
    }

    return 'Continue';
  };

  const handleContinue = async () => {
    if (!selectedPlan) {
      showToast('Select a plan to continue.', 'info');
      return;
    }

    if (isLoading) {
      return;
    }

    try {
      setIsLoading(true);

      if (!RC_ENABLED) {
        showToast('Billing is currently disabled. Please try again later.', 'error');
        setIsLoading(false);
        return;
      }

      const plan: 'monthly' | 'yearly' = selectedPlan;
      showToast(`Processing ${plan} subscription...`, 'info');

      const {customerInfo} = await purchasePlan(plan);
      logRCUserState('purchase:purchasePlan:return', customerInfo, { selectedPlan: plan });
      const info = customerInfo || await getCustomerInfoSafe();
      logRCUserState('purchase:refetchCustomerInfoSafe', info, { selectedPlan: plan });

      const rcState = extractRcSubscriptionState(info);
      const premium = rcState.isPremium;
      if (premium) {
        const normalizedPlan: 'monthly' | 'annual' =
          plan === 'yearly' ? 'annual' : 'monthly';

        const expiryISO = rcState.expiry;
        dispatch(setFromRC({isPremium: rcState.isPremium, plan: rcState.plan, expiry: rcState.expiry}));

        if (user?._id) {
          const updatedSubscription: {plan: 'monthly' | 'free' | 'annual'; expiry: string} = {
            plan: normalizedPlan,
            expiry: expiryISO ?? user.subscription?.expiry ?? new Date().toISOString(),
          };

          dispatch(
            setUser({
              ...user,
              subscription: updatedSubscription,
            })
          );

          try {
            await updateUser(user._id, {subscription: updatedSubscription});
          } catch (updateErr) {
            console.warn('[Subscriptions] Failed to persist subscription update', updateErr);
          }
        }

        showToast('Subscription activated! 🎉', 'success');
        goBack();
      } else {
        showToast('Purchase did not confirm premium. Try restoring purchases.', 'info');
      }
    } catch (e: any) {
      console.error('[Subscriptions] Purchase error:', e);
      const errorMessage = e?.message || e?.userInfo?.NSLocalizedDescription || 'Please try again';
      
      // Don't show error for user cancellation
      if (!errorMessage.includes('cancel') && !errorMessage.includes('Cancel')) {
        showToast(`Purchase error: ${errorMessage}`, 'error');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestorePurchases = async () => {
    if (isLoading) {
      return;
    }

    try {
      setIsLoading(true);
      showToast('Restoring purchases...', 'info');

      if (!RC_ENABLED) {
        showToast('Billing is currently disabled. Please try again later.', 'error');
        setIsLoading(false);
        return;
      }

      const {customerInfo} = await restorePurchases();
      logRCUserState('restore:return', customerInfo);
      const info = customerInfo || await getCustomerInfoSafe();
      logRCUserState('restore:refetchCustomerInfoSafe', info);

      const rcState = extractRcSubscriptionState(info);
      const premium = rcState.isPremium;
      if (premium) {
        const expiryISO = rcState.expiry;
        const plan = rcState.plan === 'yearly' ? 'yearly' : 'monthly';
        const normalizedPlan = plan === 'yearly' ? 'annual' : 'monthly';

        dispatch(setFromRC({
          isPremium: rcState.isPremium,
          plan: rcState.plan,
          expiry: rcState.expiry,
        }));

        if (user?._id) {
          const updatedSubscription: {plan: 'monthly' | 'free' | 'annual'; expiry: string} = {
            plan: normalizedPlan,
            expiry: expiryISO ?? user.subscription?.expiry ?? new Date().toISOString(),
          };

          dispatch(
            setUser({
              ...user,
              subscription: updatedSubscription,
            })
          );

          try {
            await updateUser(user._id, {subscription: updatedSubscription});
          } catch (updateErr) {
            console.warn('[Subscriptions] Failed to persist subscription update', updateErr);
          }
        }

        showToast('Purchases restored successfully! 🎉', 'success');
        goBack();
      } else {
        showToast('No active purchases found to restore.', 'info');
      }
    } catch (e: any) {
      console.error('[Subscriptions] Restore error:', e);
      showToast(`Restore error: ${e?.message || 'Please try again'}`, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTermsPress = () => {
    navigate(routes.TERMS_CONDITION);
  };

  const handlePrivacyPress = () => {
    navigate(routes.PRIVACY_SECURITY);
  };

  const handleManageStore = () => {
    const url =
      Platform.OS === 'ios'
        ? 'https://apps.apple.com/account/subscriptions'
        : 'https://play.google.com/store/account/subscriptions';
    Linking.openURL(url).catch(() => {
      showToast('Unable to open the store subscriptions page.', 'error');
    });
  };

  const statusLabel = isTrialActive
    ? 'Free trial active'
    : isPremiumActive
    ? 'Subscription active'
    : 'No subscription';
  const statusSubtext = isTrialActive
    ? `Your trial ends on ${formattedExpiry || 'the end of the period'}.`
    : isPremiumActive
    ? `Renews on ${formattedExpiry ?? 'the next billing date.'}`
    : 'Subscribe to unlock the full Aluma Breath experience.';

  return (
    <Container>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <HeaderWithBack title={'Subscriptions'} onBack={goBack} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <View style={styles.content}>
          

          <View style={styles.textWrapper}>
            <Text
              style={styles.titleText}
              numberOfLines={1}
              ellipsizeMode="tail">
              Choose the plan that fits your practice
            </Text>
          </View>

          <View style={planStyles.cardsContainer}>
            {plans.map(plan => {
              const isSelected = selectedPlan === plan.id;
              const isCurrent = normalizedCurrentPlan === plan.id;

              return (
                <TouchableOpacity
                  key={plan.id}
                  style={[
                    planStyles.planCard,
                    isSelected ? planStyles.selectedCard : planStyles.unselectedCard,
                    isLoading && styles.planCardDisabled,
                  ]}
                  activeOpacity={0.9}
                  onPress={() => handlePlanSelect(plan.id)}
                  disabled={isLoading}>
                  <Text
                    style={[
                      planStyles.planTitle,
                      isSelected ? planStyles.selectedText : planStyles.unselectedText,
                    ]}>
                    {plan.title}
                  </Text>
                  <Text
                    style={[
                      planStyles.planPrice,
                      splitPrice(plan.price)[1]
                        ? planStyles.planPriceWithSecondary
                        : null,
                      isSelected ? planStyles.selectedText : planStyles.unselectedText,
                    ]}>
                    {splitPrice(plan.price)[0]}
                  </Text>
                  {splitPrice(plan.price)[1] ? (
                    <Text
                      style={[
                        planStyles.planPriceSecondary,
                        isSelected ? planStyles.selectedText : planStyles.unselectedText,
                      ]}>
                      ({splitPrice(plan.price)[1]})
                    </Text>
                  ) : null}
                  <View style={planStyles.featuresContainer}>
                    {plan.features.map(feature => (
                      <View key={`${plan.id}-${feature}`} style={planStyles.featureRow}>
                        <Text
                          style={[
                            planStyles.featureText,
                            isSelected
                              ? planStyles.selectedFeatureText
                              : planStyles.unselectedFeatureText,
                          ]}>
                          {feature}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {isCurrent ? (
                    <Text
                      style={[
                        styles.currentPlanNote,
                        isSelected && styles.currentPlanNoteSelected,
                      ]}>
                      Current plan
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={planStyles.globalFeatures}>
            {features.map(feature => (
              <Text key={feature} style={planStyles.globalFeatureText}>
                {feature}
              </Text>
            ))}
          </View>

          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.continueButton, isLoading && styles.continueButtonDisabled]}
              onPress={handleContinue}
              disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.continueButtonText}>{getButtonText()}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.restoreButton}
              onPress={handleRestorePurchases}
              disabled={isLoading}>
              <Text style={styles.restoreButtonText}>Restore Purchases</Text>
            </TouchableOpacity>
            {normalizedCurrentPlan !== 'free' && (
              <TouchableOpacity
                style={styles.restoreButton}
                onPress={handleManageStore}
                disabled={isLoading}>
                <Text style={styles.restoreButtonText}>Cancel subscription</Text>
              </TouchableOpacity>
            )}

            <View style={styles.legalTextContainer}>
              <Text style={styles.legalText}>
                By continuing, you agree to our{' '}
                <Text style={styles.legalLink} onPress={handleTermsPress}>
                  Terms of Use (EULA)
                </Text>
                {' '}and{' '}
                <Text style={styles.legalLink} onPress={handlePrivacyPress}>
                  Privacy Policy
                </Text>
              </Text>
            </View>
          </View>
          {/* <View style={styles.statusCard}>
            <Text style={styles.statusLabel}>{statusLabel}</Text>
            <Text style={styles.statusDescription}>{statusSubtext}</Text>
            <View style={styles.statusMetaRow}>
              <Text style={styles.statusMetaLabel}>Current plan</Text>
              <Text style={styles.statusMetaValue}>
                {normalizedCurrentPlan === 'free'
                  ? 'Free'
                  : normalizedCurrentPlan === 'yearly'
                  ? 'Yearly'
                  : 'Monthly'}
              </Text>
            </View>
            <View style={styles.statusMetaRow}>
              <Text style={styles.statusMetaLabel}>
                {isTrialActive ? 'Trial ends' : 'Renews / expires'}
              </Text>
              <Text style={styles.statusMetaValue}>
                {formattedExpiry ?? '—'}
              </Text>
            </View>
            <Text style={styles.statusHint}>
              Cancel or re-activate anytime from your app store account.
            </Text>
            <TouchableOpacity
              style={styles.manageButton}
              onPress={handleManageStore}
              disabled={isLoading}>
              <Text style={styles.manageButtonText}>Open Store Subscription Settings</Text>
            </TouchableOpacity>
          </View>*/}
          </View> 
        </ScrollView>
      </KeyboardAvoidingView>
    </Container>
  );
};

export default Subscriptions;
