import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as Haptics from 'expo-haptics';
import { StyleSheet, View } from 'react-native';

import { nextRating } from '../lib/library';
import { useTheme } from '../theme/ThemeProvider';
import { PressableScale } from './PressableScale';

const STARS = [1, 2, 3, 4, 5];

type Props = { rating: number | null | undefined; onRate: (rating: number) => void };

export function RatingStars({ rating, onRate }: Props) {
  const { palette } = useTheme();
  const current = rating ?? 0;
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Rating">
      {STARS.map((stars) => (
        <PressableScale
          key={stars}
          pressedScale={0.85}
          accessibilityRole="radio"
          accessibilityState={{ checked: current === stars }}
          accessibilityLabel={stars === 1 ? '1 star' : `${stars} stars`}
          onPress={() => {
            void Haptics.selectionAsync();
            onRate(nextRating(rating, stars));
          }}
          style={styles.star}
        >
          <FontAwesome
            name={stars <= current ? 'star' : 'star-o'}
            size={24}
            color={stars <= current ? palette.accent : palette.muted}
          />
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  star: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
