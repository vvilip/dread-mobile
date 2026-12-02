import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, radius, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

type ToastTone = 'neutral' | 'error' | 'success';
type ToastItem = { id: number; message: string; tone: ToastTone };

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();

  const show = useCallback((message: string, tone: ToastTone = 'neutral') => {
    const id = nextId.current++;
    setItems((current) => [...current.slice(-2), { id, message, tone }]);
    setTimeout(() => setItems((current) => current.filter((t) => t.id !== id)), 3200);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Animated.View pointerEvents="none" style={[styles.stack, { top: insets.top + 8 }]}>
        {items.map((item) => (
          <Animated.View
            key={item.id}
            entering={FadeInUp.springify().stiffness(spring.stiffness).damping(spring.damping)}
            exiting={FadeOutUp.duration(180)}
            layout={LinearTransition.springify()
              .stiffness(spring.stiffness)
              .damping(spring.damping)}
            style={[
              styles.toast,
              {
                backgroundColor: item.tone === 'error' ? '#8C2F39' : palette.ink,
              },
            ]}
          >
            <Text style={[styles.text, { color: item.tone === 'error' ? '#FBEFEF' : palette.bg }]}>
              {item.message}
            </Text>
          </Animated.View>
        ))}
      </Animated.View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    gap: 8,
  },
  toast: {
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 11,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  text: {
    fontFamily: fonts.uiMedium,
    fontSize: 14,
  },
});
