import { Dimensions, Platform, PixelRatio } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Guideline sizes are based on standard iPhone size (375x812)
const guidelineBaseWidth = 375;
const guidelineBaseHeight = 812;

/**
 * Scale value based on screen width
 * @param size size in pixel
 * @returns scaled size
 */
const scale = (size: number) => (SCREEN_WIDTH / guidelineBaseWidth) * size;

/**
 * Scale value based on screen height
 * @param size size in pixel
 * @returns scaled size
 */
const verticalScale = (size: number) => (SCREEN_HEIGHT / guidelineBaseHeight) * size;

/**
 * Scale value moderately based on screen width
 * @param size size in pixel
 * @param factor resize factor (default 0.5)
 * @returns scaled size
 */
const moderateScale = (size: number, factor = 0.5) => size + (scale(size) - size) * factor;

/**
 * Scale text based on screen width
 * @param size font size in pixel
 * @returns scaled font size
 */
const fontScale = (size: number) => {
    const newSize = (SCREEN_WIDTH / guidelineBaseWidth) * size;
    if (Platform.OS === 'ios') {
        return Math.round(PixelRatio.roundToNearestPixel(newSize));
    }
    return Math.round(PixelRatio.roundToNearestPixel(newSize)) - 2;
};

export { scale, verticalScale, moderateScale, fontScale, SCREEN_WIDTH, SCREEN_HEIGHT };
