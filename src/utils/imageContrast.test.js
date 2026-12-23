import { describe, expect, it } from 'vitest';
import { isPredominantlyDarkImageData } from './imageContrast';

const imageData = (colors) => new Uint8ClampedArray(colors.flatMap(([red, green, blue, alpha = 255]) => [
  red, green, blue, alpha,
]));

describe('isPredominantlyDarkImageData', () => {
  it('recognizes logos with an overwhelming amount of dark artwork and ignores transparency', () => {
    const darkPixels = Array.from({ length: 9 }, () => [10, 15, 20]);
    const transparentPixels = Array.from({ length: 3 }, () => [0, 0, 0, 0]);
    const lightPixels = [[255, 255, 255]];

    expect(isPredominantlyDarkImageData(imageData([
      ...darkPixels,
      ...transparentPixels,
      ...lightPixels,
    ]))).toBe(true);
  });

  it('does not add a backing to colorful logos with substantial bright artwork', () => {
    const darkDetails = Array.from({ length: 7 }, () => [20, 35, 90]);
    const brightArtwork = Array.from({ length: 3 }, () => [245, 190, 35]);

    expect(isPredominantlyDarkImageData(imageData([...darkDetails, ...brightArtwork]))).toBe(false);
  });

  it('does not add a backing when red-hued pixels make up most visible artwork', () => {
    const darkRedArtwork = Array.from({ length: 6 }, () => [150, 20, 30]);
    const darkNeutralDetails = Array.from({ length: 4 }, () => [15, 15, 15]);

    expect(isPredominantlyDarkImageData(imageData([
      ...darkRedArtwork,
      ...darkNeutralDetails,
    ]))).toBe(false);
  });

  it('still adds a backing when red is only an accent on predominantly dark artwork', () => {
    const darkNeutralArtwork = Array.from({ length: 6 }, () => [15, 15, 15]);
    const redAccents = Array.from({ length: 4 }, () => [150, 20, 30]);

    expect(isPredominantlyDarkImageData(imageData([
      ...darkNeutralArtwork,
      ...redAccents,
    ]))).toBe(true);
  });

  it('does not classify bright logos or empty images as dark', () => {
    expect(isPredominantlyDarkImageData(imageData([[245, 245, 245], [255, 255, 255]]))).toBe(false);
    expect(isPredominantlyDarkImageData(imageData([[0, 0, 0, 0]]))).toBe(false);
    expect(isPredominantlyDarkImageData(null)).toBe(false);
  });
});
