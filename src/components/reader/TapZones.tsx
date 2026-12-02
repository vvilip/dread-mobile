import { useRef, type ReactNode } from 'react';
import { type GestureResponderEvent, StyleSheet, useWindowDimensions, View } from 'react-native';

import { classifyTap, type TouchPoint } from '../../lib/tapZones';

const DOUBLE_TAP_WINDOW_MS = 260;

type Props = {
  children: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  onCenter: () => void;
};

function point(event: GestureResponderEvent): TouchPoint {
  return { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, time: Date.now() };
}

export function TapZones({ children, onPrev, onNext, onCenter }: Props) {
  const { width } = useWindowDimensions();
  const start = useRef<TouchPoint | null>(null);
  const multiTouch = useRef(false);
  const pendingCenter = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onTouchStart = (event: GestureResponderEvent) => {
    multiTouch.current = event.nativeEvent.touches.length > 1;
    start.current = multiTouch.current ? null : point(event);
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length > 1) {
      multiTouch.current = true;
      start.current = null;
    }
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    const began = start.current;
    start.current = null;
    if (!began || multiTouch.current) return;
    const zone = classifyTap(began, point(event), width);
    if (zone === 'prev') onPrev();
    else if (zone === 'next') onNext();
    else if (zone === 'center') {
      if (pendingCenter.current) {
        clearTimeout(pendingCenter.current);
        pendingCenter.current = null;
        return;
      }
      pendingCenter.current = setTimeout(() => {
        pendingCenter.current = null;
        onCenter();
      }, DOUBLE_TAP_WINDOW_MS);
    }
  };

  return (
    <View
      style={styles.root}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        start.current = null;
      }}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
