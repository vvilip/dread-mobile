import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { fonts, radius, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

type PillProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  iconOnly?: boolean;
};

export function PillButton({
  label,
  onPress,
  variant = 'ghost',
  icon,
  loading,
  disabled,
  iconOnly,
}: PillProps) {
  const { palette } = useTheme();
  const primary = variant === 'primary';
  const fg = primary ? palette.accentInk : palette.ink;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.pill,
        primary
          ? { backgroundColor: palette.accent }
          : { borderColor: palette.line, borderWidth: 1 },
        iconOnly && styles.iconOnly,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.pillRow}>
          {icon ? <Icon name={icon} size={14} color={fg} /> : null}
          {iconOnly ? null : <Text style={[styles.pillText, { color: fg }]}>{label}</Text>}
        </View>
      )}
    </PressableScale>
  );
}

type RowProps = {
  title: string;
  meta?: string;
  icon: IconName;
  index: number;
  onPress?: () => void;
  children?: ReactNode;
};

export function SocialRow({ title, meta, icon, index, onPress, children }: RowProps) {
  const { palette } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(Math.min(index, 10) * 40)
              .springify()
              .stiffness(spring.stiffness)
              .damping(spring.damping)
      }
      layout={reduceMotion ? undefined : LinearTransition.duration(200)}
    >
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        style={({ pressed }) => [
          styles.row,
          { borderColor: palette.line },
          pressed && onPress ? { backgroundColor: palette.line } : null,
        ]}
      >
        <View
          style={[styles.avatar, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Icon name={icon} size={16} color={palette.accent} />
        </View>
        <View style={styles.text}>
          <Text numberOfLines={1} style={[styles.title, { color: palette.ink }]}>
            {title}
          </Text>
          {meta ? (
            <Text numberOfLines={1} style={[styles.meta, { color: palette.muted }]}>
              {meta}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>{children}</View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 34,
    minWidth: 34,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillText: { fontFamily: fonts.uiBold, fontSize: 13 },
  iconOnly: { paddingHorizontal: 0 },
  disabled: { opacity: 0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.uiBold, fontSize: 15 },
  meta: { fontFamily: fonts.ui, fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
