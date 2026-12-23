const DARK_PIXEL_LUMINANCE = 0.3;
const MAX_AVERAGE_LUMINANCE = 0.28;
const MIN_DARK_PIXEL_RATIO = 0.85;
const MIN_RED_PIXEL_RATIO = 0.5;

const isRedPixel = (red, green, blue) =>
  red >= 64 && red >= green * 1.25 && red >= blue * 1.2;

export const isPredominantlyDarkImageData = (pixels) => {
  if (!pixels || pixels.length < 4) return false;

  let visiblePixels = 0;
  let darkPixels = 0;
  let redPixels = 0;
  let totalLuminance = 0;

  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 32) continue;

    const luminance = (
      0.2126 * pixels[index] +
      0.7152 * pixels[index + 1] +
      0.0722 * pixels[index + 2]
    ) / 255;

    visiblePixels += 1;
    totalLuminance += luminance;
    if (luminance < DARK_PIXEL_LUMINANCE) darkPixels += 1;
    if (isRedPixel(pixels[index], pixels[index + 1], pixels[index + 2])) redPixels += 1;
  }

  if (visiblePixels === 0) return false;

  return redPixels / visiblePixels <= MIN_RED_PIXEL_RATIO &&
    totalLuminance / visiblePixels < MAX_AVERAGE_LUMINANCE &&
    darkPixels / visiblePixels >= MIN_DARK_PIXEL_RATIO;
};
