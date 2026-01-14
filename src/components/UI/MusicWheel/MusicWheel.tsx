import React, {useCallback, useEffect, useState} from 'react';
import {View, TouchableOpacity, ActivityIndicator} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {styles, MUSIC_WHEEL_SIZE} from './styles';
import CurvedText, {
  CurvedTextSectorMetadata,
} from '../CurvedText/CurvedText';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withRepeat,
  withSequence,
} from 'react-native-reanimated';
import BreathCircle from '../BreathCircle';
import {BreathworkExercise, QUADRANTS, VoiceGuide} from '../../../utils/types';

import {useAppSelector} from '../../../redux/store';
import {getVoiceGuideByTutorAndExerciseId} from '../../../utils/functions';
import {FREQUENCY} from '../../../redux/slice/moodSlice';
import {FlexibleGridLayout} from './Layout';

interface CircularSoundSelectorProps {
  onSelectSound: (index: number) => void;
  wheelOnLongPress: () => void;
  breathWorkData: BreathworkExercise | undefined;
  isModalVisible: boolean;
  currentFrequency: FREQUENCY | undefined;
  muteAudio?: boolean;
  onBreathCycleComplete?: () => void;
  selectedIndex?: number;
  isQuadrantLoading?: boolean;
  loadingQuadrantIndex?: number | null;
  isQuadrantPlaying?: boolean;
}

const polarToCartesian = (
  centerX: number,
  centerY: number,
  radius: number,
  angleInDegrees: number,
) => {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
};

const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
const getForwardAngleDiff = (fromAngle: number, toAngle: number) =>
  normalizeAngle(toAngle - fromAngle);
const getMidpointAngleBetween = (fromAngle: number, toAngle: number) => {
  const normalizedFrom = normalizeAngle(fromAngle);
  const diff = getForwardAngleDiff(normalizedFrom, toAngle);
  return normalizeAngle(normalizedFrom + diff / 2);
};

const TEXT_RADIUS_RATIO = 0.9;
const OUTER_RING_RATIO = 0.77;

const calculateQuadrantCenterOffsets = (numQuadrants: number): number[] => {
  const calculatePercentages = () => {
    if (numQuadrants === 1) {
      return [50];
    }
    if (numQuadrants === 3) {
      return [37.5, 75, 12.5];
    }
    if (numQuadrants === 4) {
      return [37.5, 62.5, 12.5, 87.5];
    }
    const values: number[] = [];
    for (let i = 0; i < numQuadrants; i++) {
      const quadrantAngle = 360 / numQuadrants;
      const centerAngle = i * quadrantAngle + quadrantAngle / 2;
      values.push(centerAngle / 360 * 100);
    }
    return values;
  };

  return calculatePercentages();
};

const getCenterAngleFromPercent = (percent: number) => {
  const normalizedPercent = ((percent % 100) + 100) % 100;
  const angleFromTop = (normalizedPercent / 100) * 360;
  return (angleFromTop - 180 + 360) % 360;
};

const describeRingSegment = (
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
) => {
  const outerStart = polarToCartesian(cx, cy, outerRadius, startAngle);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endAngle);
  const innerStart = polarToCartesian(cx, cy, innerRadius, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerRadius, startAngle);
  const angleDiff = getForwardAngleDiff(startAngle, endAngle);
  const largeArcFlag = angleDiff > 180 ? '1' : '0';

  return `
    M ${outerStart.x} ${outerStart.y}
    A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}
    L ${innerStart.x} ${innerStart.y}
    A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${innerEnd.x} ${innerEnd.y}
    Z
  `;
};

const MusicWheel: React.FC<CircularSoundSelectorProps> = ({
  onSelectSound,
  currentFrequency,
  wheelOnLongPress,
  breathWorkData,
  isModalVisible,
  muteAudio = false,
  selectedIndex = -1,
  isQuadrantLoading = false,
  loadingQuadrantIndex = null,
  onBreathCycleComplete,
  isQuadrantPlaying = false,
}) => {
  const selectedTutor = useAppSelector(state => state.tutor.selectedTutor);
  const voiceGuide = useAppSelector(state => state.voiceGuide.allVoiceGuides);
  const [tutorVoiceGuide, setTutorVoiceGuide] = useState<VoiceGuide | undefined>();

  const scale = useSharedValue(0);
  const outerScale = useSharedValue(0);
  const opacity = useSharedValue(0.6);
  const centerPulseScale = useSharedValue(1);
  const centerPulseOpacity = useSharedValue(0);

  const quadrants: QUADRANTS[] =
    currentFrequency?.moodWheelItems?.[0]?.quadrants || [];
  const centerOffsets = React.useMemo(
    () => calculateQuadrantCenterOffsets(quadrants.length),
    [quadrants.length],
  );
  const centerAngles = React.useMemo(
    () => centerOffsets.map(percent => getCenterAngleFromPercent(percent)),
    [centerOffsets],
  );
  const sortedAngles = React.useMemo(() => {
    if (!centerAngles.length) {
      return [];
    }
    return [...centerAngles]
      .map((angle, index) => ({angle, index}))
      .sort((a, b) => a.angle - b.angle);
  }, [centerAngles]);

  const wheelRadius = MUSIC_WHEEL_SIZE / 2;
  const labelRadius = wheelRadius * TEXT_RADIUS_RATIO;
  const labelFontSize = 11;

  const sectorMetadataByIndex = React.useMemo(() => {
    if (!sortedAngles.length) {
      return {};
    }

    if (sortedAngles.length === 1) {
      const only = sortedAngles[0];
      return {
        [only.index]: {
          index: only.index,
          centerAngle: only.angle,
          startAngle: 0,
          endAngle: 360,
          sectorAngleDeg: 360,
          labelRadiusPx: labelRadius,
          fontSize: labelFontSize,
        },
      };
    }

    const entries = sortedAngles.map((entry, sortedIdx) => {
      const prevAngle =
        sortedAngles[
          (sortedIdx - 1 + sortedAngles.length) % sortedAngles.length
        ].angle;
      const nextAngle =
        sortedAngles[(sortedIdx + 1) % sortedAngles.length].angle;
      const startAngle = getMidpointAngleBetween(prevAngle, entry.angle);
      const endAngle = getMidpointAngleBetween(entry.angle, nextAngle);
      const sectorAngleDeg = getForwardAngleDiff(startAngle, endAngle);

      return {
        index: entry.index,
        centerAngle: entry.angle,
        startAngle,
        endAngle,
        sectorAngleDeg,
        labelRadiusPx: labelRadius,
        fontSize: labelFontSize,
      };
    });

    if (entries.length === 3) {
      const major = entries.reduce(
        (biggest, candidate) =>
          candidate.sectorAngleDeg > biggest.sectorAngleDeg ? candidate : biggest,
        entries[0],
      );

      entries.forEach(entry => {
        const center = entry.centerAngle;
        if (entry.index === major.index) {
          entry.startAngle = normalizeAngle(center - 90);
          entry.endAngle = normalizeAngle(center + 90);
          entry.sectorAngleDeg = 180;
        } else {
          entry.startAngle = normalizeAngle(center - 45);
          entry.endAngle = normalizeAngle(center + 45);
          entry.sectorAngleDeg = 90;
        }
      });
    }

    return entries.reduce<Record<number, CurvedTextSectorMetadata>>((map, entry) => {
      map[entry.index] = entry;
      return map;
    }, {});
  }, [sortedAngles, labelRadius, labelFontSize]);

  useEffect(() => {
    if (muteAudio) {
      setTutorVoiceGuide(undefined);
      return;
    }

    if (breathWorkData && selectedTutor && voiceGuide) {
      const vg = getVoiceGuideByTutorAndExerciseId(
        voiceGuide,
        selectedTutor._id,
        breathWorkData._id,
      );
      setTutorVoiceGuide(vg);
    }
  }, [breathWorkData, selectedTutor, voiceGuide, muteAudio]);

  useEffect(() => {
    if (!isModalVisible) {
      startAnimationLoop();
    } else {
      stopAnimation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModalVisible]);

  const startAnimationLoop = () => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.6, {duration: 0}),
        withTiming(0, {duration: 5500}),
      ),
      -1,
      false,
    );

    outerScale.value = withRepeat(
      withSequence(
        withTiming(1.2, {duration: 5500}),
        withTiming(0, {duration: 0}),
      ),
      -1,
      false,
    );

    scale.value = withRepeat(
      withSequence(
        withTiming(1.2, {duration: 5500}),
        withTiming(0, {duration: 0}),
      ),
      -1,
      false,
    );
  };

  const stopAnimation = () => {
    scale.value = withTiming(0.33, {duration: 500});
    outerScale.value = withTiming(0.33, {duration: 500});
    opacity.value = withTiming(0, {duration: 500});
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
    opacity: opacity.value,
  }));

  const outerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: outerScale.value}],
    opacity: opacity.value,
  }));

  const centerPulseStyle = useAnimatedStyle(() => ({
    transform: [{scale: centerPulseScale.value}],
    opacity: centerPulseOpacity.value,
  }));

  const handleCenterLongPress = useCallback(() => {
    centerPulseScale.value = 1;
    centerPulseOpacity.value = 0.5;

    centerPulseScale.value = withSequence(
      withTiming(1.2, {duration: 160}),
      withTiming(1, {duration: 220}),
    );

    centerPulseOpacity.value = withSequence(
      withTiming(0.5, {duration: 0}),
      withTiming(0, {duration: 380}),
    );

    wheelOnLongPress();
  }, [centerPulseOpacity, centerPulseScale, wheelOnLongPress]);

  const renderItem = ({item, index}: {item: QUADRANTS; index: number}) => (
    <TouchableOpacity
      key={item?._id ?? index}
      onPress={() => {
        onSelectSound(index);
      }}
      style={{
        flex: 1,
        backgroundColor: 'transparent',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    />
  );

  const activeIndex =
    isQuadrantLoading && loadingQuadrantIndex != null
      ? loadingQuadrantIndex
      : selectedIndex != null && selectedIndex >= 0
      ? selectedIndex
      : -1;

  const outerRingRadius = MUSIC_WHEEL_SIZE * OUTER_RING_RATIO * 0.5;
  const outerRingThickness = wheelRadius - outerRingRadius;

  const renderArcHighlight = () => {
    if (
      activeIndex == null ||
      activeIndex < 0 ||
      quadrants.length === 0
    ) {
      return null;
    }

    const meta = sectorMetadataByIndex[activeIndex];
    if (!meta) {
      return null;
    }

    const outerRadius = wheelRadius;
    const innerRadius = Math.max(outerRadius - outerRingThickness, 0);
    const path = describeRingSegment(
      MUSIC_WHEEL_SIZE / 2,
      MUSIC_WHEEL_SIZE / 2,
      outerRadius,
      innerRadius,
      meta.startAngle,
      meta.endAngle,
    );

    const indicatorRadius = (innerRadius + outerRadius) / 2;
    const indicatorCoord = polarToCartesian(
      MUSIC_WHEEL_SIZE / 2,
      MUSIC_WHEEL_SIZE / 2,
      indicatorRadius,
      meta.centerAngle,
    );
    const shouldShowLoading =
      isQuadrantLoading && loadingQuadrantIndex === activeIndex;
    const indicatorSize = 24;

    return (
      <View style={styles.highlightArcContainer}>
        <Svg
          width={MUSIC_WHEEL_SIZE}
          height={MUSIC_WHEEL_SIZE}
          viewBox={`0 0 ${MUSIC_WHEEL_SIZE} ${MUSIC_WHEEL_SIZE}`}
          style={styles.highlightArcSvg}
          pointerEvents="none">
          <Path d={path} fill="rgba(255,255,255,0.3)" />
        </Svg>
        {/* {shouldShowLoading && (
          <View
            style={[
              styles.loadingIndicator,
              {
                left: indicatorCoord.x - indicatorSize / 2,
                top: indicatorCoord.y - indicatorSize / 2,
              },
            ]}>
            <ActivityIndicator size="small" color="#ffff" />
          </View>
        )} */}
      </View>
    );
  };

  return (
    <View style={styles.mainContainer}>
      {!breathWorkData?.steps ? (
        <>
          <View style={styles.container}>
            <View style={styles.overlay}>
              <View style={styles.outerCircle}>
                <CurvedText
                  frequency={currentFrequency}
                  selectedIndex={activeIndex}
                  labelFontSize={labelFontSize}
                  sectorMetadata={sectorMetadataByIndex}
                />

                <View style={styles.highlightRing}>
                  <View style={styles.blueRing} />
                </View>

                {renderArcHighlight()}

                <FlexibleGridLayout
                  soundOptions={quadrants}
                  renderItem={renderItem}
                  styles={styles}
                />

                <View style={styles.absolute}>
                  <TouchableOpacity
                    onLongPress={handleCenterLongPress}
                    style={styles.centerButton}
                    activeOpacity={0.9}>
                    <Animated.View
                      pointerEvents="none"
                      style={[styles.centerPulse, centerPulseStyle]}
                    />
                  </TouchableOpacity>
                </View>

                {!isModalVisible && (
                  <View style={styles.concentricCircles}>
                    {/* Anel externo + inner, como na versão antiga */}
                    <Animated.View style={[styles.circle, outerAnimatedStyle]} />
                    <Animated.View style={[styles.innerCircle, animatedStyle]} />
                  </View>
                )}
              </View>
            </View>
          </View>
          <View />
        </>
      ) : (
        <BreathCircle
          key={breathWorkData?._id} // NEW: force remount per exercise to reset animation/audio
          tutorVoiceGuide={tutorVoiceGuide}
          breathWorkData={breathWorkData}
          durations={breathWorkData?.steps}
          onCycleComplete={onBreathCycleComplete}
        />
      )}
    </View>
  );
};

export default MusicWheel;
