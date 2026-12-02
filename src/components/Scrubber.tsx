import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { spring } from '../theme/tokens';

type Props = {
  value: number;
  color: string;
  track: string;
  onPreview: (value: number | null) => void;
  onCommit: (value: number) => void;
};

const THUMB = 18;

export function Scrubber({ value, color, track, onPreview, onCommit }: Props) {
  const [width, setWidth] = useState(0);
  const position = useSharedValue(value);
  const active = useSharedValue(0);
  const trackWidth = useSharedValue(0);

  useEffect(() => {
    if (active.get() === 0) position.set(withSpring(value, spring));
  }, [active, position, value]);

  const clamp = (x: number) => {
    'worklet';
    return trackWidth.value > 0 ? Math.min(1, Math.max(0, x / trackWidth.value)) : 0;
  };

  const startHaptic = () => void Haptics.selectionAsync();

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      active.set(withSpring(1, spring));
      position.set(clamp(e.x));
      scheduleOnRN(startHaptic);
      scheduleOnRN(onPreview, position.value);
    },
    onUpdate: (e) => {
      position.set(clamp(e.x));
      scheduleOnRN(onPreview, position.value);
    },
    onFinalize: (e) => {
      active.set(withSpring(0, spring));
      scheduleOnRN(onPreview, null);
      if (!e.canceled) scheduleOnRN(onCommit, position.value);
    },
  });

  const fill = useAnimatedStyle(() => ({ width: position.value * trackWidth.value }));
  const thumb = useAnimatedStyle(() => ({
    transform: [
      { translateX: position.value * trackWidth.value - THUMB / 2 },
      { scale: 1 + active.value * 0.35 },
    ],
  }));
  const bar = useAnimatedStyle(() => ({ height: 4 + active.value * 3 }));

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
    trackWidth.set(e.nativeEvent.layout.width);
  };

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.hit}
        onLayout={onLayout}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          onCommit(
            Math.min(
              1,
              Math.max(0, value + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05)),
            ),
          )
        }
      >
        <Animated.View style={[styles.track, { backgroundColor: track }, bar]}>
          <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
        </Animated.View>
        {width > 0 ? (
          <Animated.View style={[styles.thumb, { backgroundColor: color }, thumb]} />
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hit: { height: 36, justifyContent: 'center' },
  track: { borderRadius: 999, overflow: 'hidden', width: '100%' },
  fill: { height: '100%' },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
