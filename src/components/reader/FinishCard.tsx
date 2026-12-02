import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import type { Palette } from '../../theme/tokens';
import { fonts, radius, spring } from '../../theme/tokens';
import { PressableScale } from '../PressableScale';

type Props = {
  palette: Palette;
  bottom: number;
  onFinish: () => void;
  onDismiss: () => void;
};

const PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  return { dx: Math.cos(angle), dy: Math.sin(angle), size: 5 + (i % 3) * 2, delay: (i % 4) * 30 };
});

function Particle({
  color,
  dx,
  dy,
  size,
  delay,
  burst,
}: {
  color: string;
  dx: number;
  dy: number;
  size: number;
  delay: number;
  burst: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })));
  }, [burst, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [
      { translateX: dx * 90 * t.value },
      { translateY: dy * 60 * t.value - 30 * t.value },
      { scale: 1 - t.value * 0.5 },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.particle,
        { backgroundColor: color, width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    />
  );
}

export function FinishCard({ palette, bottom, onFinish, onDismiss }: Props) {
  const reduceMotion = useReducedMotion();
  const [celebrated, setCelebrated] = useState(false);

  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  return (
    <Animated.View
      entering={FadeInDown.springify().stiffness(spring.stiffness).damping(spring.damping)}
      exiting={FadeOut.duration(200)}
      style={[styles.card, { bottom, backgroundColor: palette.surface, borderColor: palette.line }]}
    >
      {celebrated && !reduceMotion ? (
        <View pointerEvents="none" style={styles.burst}>
          {PARTICLES.map((p, i) => (
            <Particle key={i} {...p} burst={1} color={i % 2 ? palette.accent : palette.ink} />
          ))}
        </View>
      ) : null}
      <Text style={[styles.title, { color: palette.ink }]}>
        {celebrated ? 'Finished!' : 'You reached the end'}
      </Text>
      <Text style={[styles.text, { color: palette.muted }]}>
        {celebrated ? 'Moved to your Done shelf.' : 'Mark this book as finished?'}
      </Text>
      {celebrated ? null : (
        <View style={styles.row}>
          <PressableScale
            onPress={onDismiss}
            style={[styles.button, { borderColor: palette.line, borderWidth: 1 }]}
            accessibilityLabel="Not yet"
          >
            <Text style={[styles.buttonText, { color: palette.ink }]}>Not yet</Text>
          </PressableScale>
          <PressableScale
            onPress={() => {
              setCelebrated(true);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onFinish();
              setTimeout(onDismiss, 1600);
            }}
            style={[styles.button, { backgroundColor: palette.accent }]}
            accessibilityLabel="Mark as finished"
          >
            <Text style={[styles.buttonText, { color: palette.accentInk }]}>Mark as finished</Text>
          </PressableScale>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: radius.card * 1.4,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 4,
    alignItems: 'center',
    shadowColor: '#1C1A17',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  burst: { position: 'absolute', top: 30, left: '50%', width: 0, height: 0 },
  particle: { position: 'absolute' },
  title: { fontFamily: fonts.display, fontSize: 22 },
  text: { fontFamily: fonts.ui, fontSize: 14, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  button: {
    flex: 1,
    height: 46,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.uiBold, fontSize: 15 },
});
