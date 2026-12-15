import { ANDROID_BACK_GESTURE_DP, edgeControlInset } from '../edges';

describe('controls near the screen edge', () => {
  it('keeps a draggable control at its outermost position clear of the Android back gesture', () => {
    const thumbRadius = 9;
    expect(edgeControlInset - thumbRadius).toBeGreaterThanOrEqual(ANDROID_BACK_GESTURE_DP);
  });
});
