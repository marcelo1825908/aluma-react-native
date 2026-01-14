import React, {useState, useEffect, useRef} from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import {styles} from './styles';
import LinearGradient from 'react-native-linear-gradient';
import {logPaywall} from '../../../utils/paywallLogger';

type BottomSheetProps = {
  title: string;
  open: boolean;
  onClose: () => void;
  height?: number;
  children: React.ReactNode;
  noGutters?: boolean;
  isScrollable?: boolean;
  showHeader?: boolean;
  isHome?: boolean;
  showAvailabilityToggle?: boolean;
  backgroundColor?: string;
  draggable?: boolean;
  disableClose?: boolean;
  showCloseButton?: boolean;
  logContext?: Record<string, unknown>;
};

export interface RBSheetRef {
  open: () => void;
  close: () => void;
}

const BottomSheet = ({
  title,
  open,
  onClose,
  children,
  height,
  isScrollable = true,
  noGutters = false,
  showHeader = true,
  showAvailabilityToggle = false,
  draggable = false,
  disableClose = false,
  showCloseButton = true,
  logContext,
}: BottomSheetProps) => {
  const [, setShow] = useState(false);
  const refRBSheet = useRef<RBSheetRef>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openStateRef = useRef(open);

  useEffect(() => {
    setShow(open);
    openStateRef.current = open;
  }, [open]);

  const handleClose = () => {
    if (!disableClose && open) {
      logPaywall('BottomSheet.handleClose', 'close_requested', {
        timestamp: new Date().toISOString(),
        open,
        disableClose,
        refReady: !!refRBSheet.current,
        context: logContext ?? null,
      });
      onClose();
    }
  };

  useEffect(() => {
    if (!refRBSheet.current) {
      logPaywall('BottomSheet.useEffect', 'ref_missing', {
        timestamp: new Date().toISOString(),
        open,
        context: logContext ?? null,
      });
      return;
    }

    if (open) {
      if (openTimerRef.current) {
        clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
        logPaywall('BottomSheet.useEffect', 'open_timer_cleared', {
          timestamp: new Date().toISOString(),
          context: logContext ?? null,
        });
      }
      logPaywall('BottomSheet.useEffect', 'open_requested', {
        timestamp: new Date().toISOString(),
        refReady: !!refRBSheet.current,
        disableClose,
        context: logContext ?? null,
      });
      openTimerRef.current = setTimeout(() => {
        if (!openStateRef.current) {
          logPaywall('BottomSheet.useEffect', 'open_skipped_state_changed', {
            timestamp: new Date().toISOString(),
            context: logContext ?? null,
          });
          return;
        }
        if (!refRBSheet.current) {
          logPaywall('BottomSheet.useEffect', 'open_skipped_ref_missing', {
            timestamp: new Date().toISOString(),
            context: logContext ?? null,
          });
          return;
        }
        refRBSheet.current?.open();
        logPaywall('BottomSheet.useEffect', 'open_invoked', {
          timestamp: new Date().toISOString(),
          context: logContext ?? null,
        });
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }).start();
      }, 50);
    } else {
      if (openTimerRef.current) {
        clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
        logPaywall('BottomSheet.useEffect', 'open_timer_cleared_on_close', {
          timestamp: new Date().toISOString(),
          context: logContext ?? null,
        });
      }
      logPaywall('BottomSheet.useEffect', 'close_requested', {
        timestamp: new Date().toISOString(),
        refReady: !!refRBSheet.current,
        disableClose,
        context: logContext ?? null,
      });
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        if (!refRBSheet.current) {
          logPaywall('BottomSheet.useEffect', 'close_skipped_ref_missing', {
            timestamp: new Date().toISOString(),
            context: logContext ?? null,
          });
          return;
        }
        refRBSheet.current?.close();
        logPaywall('BottomSheet.useEffect', 'close_invoked', {
          timestamp: new Date().toISOString(),
          context: logContext ?? null,
        });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <RBSheet
      openDuration={500}
      ref={refRBSheet}
      onClose={handleClose}
      height={height}
      draggable={draggable && !disableClose}
      dragOnContent={true}
      closeOnPressBack={!disableClose}
      closeOnPressMask={!disableClose}
      customStyles={{
        wrapper: {},
        container: {
          backgroundColor: '#113D56',
          borderTopLeftRadius: 37,
          borderTopRightRadius: 37,
          overflow: 'hidden',
        },
      }}>
      <LinearGradient
        colors={['#1E2746', '#113D56', '#045466']}
        style={[styles.modalView, styles.gradientContainer]}
        start={{x: 0, y: 0}}
        end={{x: 0, y: 1}}>
        <View style={styles.contentContainer}>
          {showHeader && (
            <View
              style={[
                styles.row,
                styles.headerWrapper,
                showAvailabilityToggle
                  ? styles.headerWrapperWithToggle
                  : styles.headerWrapperWithoutToggle,
                !showCloseButton && styles.headerNoCloseButton,
              ]}>
              {showCloseButton ? (
                <View style={styles.closeButtonContainer}>
                  <Pressable
                    onPress={handleClose}
                    style={styles.closeButton}
                    disabled={disableClose}>
                    <Text style={[styles.close, disableClose && {opacity: 0}]}>
                      X
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.closeButtonPlaceholder} />
              )}

              <Text style={styles.title}>{title}</Text>
            </View>
          )}

          <ScrollView
            scrollEnabled={isScrollable}
            showsVerticalScrollIndicator={false}
            style={noGutters ? styles.scrollViewNoGutters : styles.scrollView}
            contentContainerStyle={styles.scrollViewContent}>
            {children}
          </ScrollView>
        </View>
      </LinearGradient>
    </RBSheet>
  );
};

export default BottomSheet;
