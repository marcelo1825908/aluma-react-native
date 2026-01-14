import React from 'react';
import {Dimensions, View} from 'react-native';
import Svg, {Text, TextPath, Defs, Path, G} from 'react-native-svg';
import Fonts from '../../../assets/fonts';
import {FREQUENCY} from '../../../redux/slice/moodSlice';

const {width} = Dimensions.get('window');
const circleSize = width * 0.9;

const DEFAULT_FONT_SIZE = 11;
const AVERAGE_CHAR_WIDTH_RATIO = 0.58;
const MIN_LABEL_CHARS = 4;
const MAX_LABEL_CHARS = 40;
const FALLBACK_LABEL_CHARS = 24;

export interface CurvedTextSectorMetadata {
  sectorAngleDeg: number;
  labelRadiusPx: number;
  fontSize: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const calculateMaxCharacters = (
  metadata: CurvedTextSectorMetadata | undefined,
  fallbackFontSize: number,
) => {
  if (!metadata) {
    return FALLBACK_LABEL_CHARS;
  }

  const {labelRadiusPx, sectorAngleDeg, fontSize} = metadata;
  if (!labelRadiusPx || sectorAngleDeg <= 0) {
    return FALLBACK_LABEL_CHARS;
  }

  const appliedFontSize = fontSize || fallbackFontSize;
  const avgCharWidth = appliedFontSize * AVERAGE_CHAR_WIDTH_RATIO;
  if (avgCharWidth <= 0) {
    return FALLBACK_LABEL_CHARS;
  }

  const arcLength =
    (2 * Math.PI * labelRadiusPx * sectorAngleDeg) / 360;
  const rawChars = Math.floor(arcLength / avgCharWidth);
  return clamp(rawChars, MIN_LABEL_CHARS, MAX_LABEL_CHARS);
};

const truncateLabel = (value: string, maxCharacters: number) => {
  if (!value) {
    return '';
  }
  if (value.length <= maxCharacters) {
    return value;
  }
  const safeLength = Math.max(1, maxCharacters - 3);
  return `${value.slice(0, safeLength)}...`;
};

interface CurvedTextProps {
  texts?: string[];
  onTextPress?: (id: number) => void;
  frequency: FREQUENCY | undefined;
  selectedIndex?: number;
  sectorMetadata?: Record<number, CurvedTextSectorMetadata>;
  labelFontSize?: number;
}

const CurvedText: React.FC<CurvedTextProps> = ({
  texts = ['Ocean Waves', 'Rain Forest', 'Ocean', 'Rain'],
  frequency,
  selectedIndex = -1,
  sectorMetadata,
  labelFontSize = DEFAULT_FONT_SIZE,
}) => {
  const quadrants = frequency?.moodWheelItems?.[0]?.quadrants || [];

  const calculateQuadrantCenters = (
    textArray: string[],
    numQuadrants: number,
  ): string[] => {
    const centers: string[] = [];

    if (numQuadrants === 1) {
      centers.push('50%');
      return centers;
    }

    if (numQuadrants === 3) {
      centers.push('37.5%');
      centers.push('75%');
      centers.push('12.5%');
      return centers;
    }

    if (numQuadrants === 4) {
      centers.push('37.5%');
      centers.push('62.5%');
      centers.push('12.5%');
      centers.push('87.5%');
      return centers;
    }

    for (let i = 0; i < numQuadrants; i++) {
      const quadrantAngle = 360 / numQuadrants;
      const centerAngle = i * quadrantAngle + quadrantAngle / 2;
      const percentage = (centerAngle / 360) * 100;
      centers.push(`${percentage.toFixed(1)}%`);
    }

    return centers;
  };

  const centerOffsets = calculateQuadrantCenters(
    texts,
    quadrants.length || texts.length,
  );

  return (
    <View>
      <Svg
        tabIndex={0}
        height={circleSize}
        width={circleSize}
        transform="rotate(-180 100 100)"
        viewBox="0 0 200 200">
        <Defs>
          <Path id="curvePath" d="M 100,10 A 90,90 0 1,1 99.99,10" />
        </Defs>
        {quadrants?.map((item, index) => {
          const rawText = item?.title ?? texts[index] ?? '';
          const metadata = sectorMetadata?.[index];
          const maxCharacters = calculateMaxCharacters(
            metadata,
            labelFontSize,
          );
          const displayText = truncateLabel(rawText, maxCharacters);

          return (
            <G key={index}>
              <Text
                fill={selectedIndex === index ? 'white' : 'white'}
                fontSize={labelFontSize}
                fontWeight="500"
                fontFamily={Fonts.FigtreeMedium}
                textAnchor="middle">
                {' '}
                <TextPath
                  href="#curvePath"
                  startOffset={centerOffsets[index] || '50%'}>
                  {displayText}
                </TextPath>
              </Text>
            </G>
          );
        })}
      </Svg>
    </View>
  );
};

export default CurvedText;
