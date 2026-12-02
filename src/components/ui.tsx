import { forwardRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { fonts, radius } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
}: ButtonProps) {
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
        styles.button,
        primary
          ? { backgroundColor: palette.accent }
          : { borderColor: palette.line, borderWidth: 1 },
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={17} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
        </View>
      )}
    </PressableScale>
  );
}

type FieldProps = TextInputProps & { label: string };

export const Field = forwardRef<TextInputInstance, FieldProps>(function Field(
  { label, style, ...rest },
  ref,
) {
  const { palette } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={palette.muted}
        autoCorrect={false}
        style={[
          styles.input,
          { color: palette.ink, backgroundColor: palette.surface, borderColor: palette.line },
          style,
        ]}
        {...rest}
      />
    </View>
  );
});

type RowProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

export function MenuRow({ icon, label, onPress, destructive }: RowProps) {
  const { palette } = useTheme();
  const color = destructive ? '#C2412D' : palette.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: palette.line }]}
    >
      <Icon name={icon} size={19} color={color} />
      <Text style={[styles.menuText, { color }]}>{label}</Text>
    </Pressable>
  );
}

type SegmentedProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  const { palette } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: palette.line }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && { backgroundColor: palette.surface }]}
          >
            <Text style={[styles.segmentText, { color: active ? palette.ink : palette.muted }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 50,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { fontFamily: fonts.uiBold, fontSize: 16 },
  field: { gap: 6 },
  label: { fontFamily: fonts.uiMedium, fontSize: 12, letterSpacing: 0.4 },
  input: {
    height: 50,
    borderRadius: radius.card,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontFamily: fonts.ui,
    fontSize: 16,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
  },
  menuText: { fontFamily: fonts.uiMedium, fontSize: 16 },
  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  segmentText: { fontFamily: fonts.uiMedium, fontSize: 13 },
});
