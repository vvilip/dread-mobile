import { forwardRef, useImperativeHandle, useRef, type ReactNode } from 'react';
import { type GestureResponderEvent, StyleSheet, useWindowDimensions, View } from 'react-native';

import { classifyTap, type TouchPoint } from '../../lib/tapZones';

const DOUBLE_TAP_WINDOW_MS = 260;

export type TapZonesHandle = { cancel: () => void };

type Props = {
  children: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  onCenter: () => void;
  blocked?: () => boolean;
  edgeDelayMs?: number;
};

function point(event: GestureResponderEvent): TouchPoint {
  return { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, time: Date.now() };
}

export const TapZones = forwardRef<TapZonesHandle, Props>(function TapZones(
  { children, onPrev, onNext, onCenter, blocked, edgeDelayMs = 0 },
  ref,
) {
  const { width } = useWindowDimensions();
  const start = useRef<TouchPoint | null>(null);
  const multiTouch = useRef(false);
  const pendingCenter = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEdge = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = () => {
    if (pendingCenter.current) clearTimeout(pendingCenter.current);
    if (pendingEdge.current) clearTimeout(pendingEdge.current);
    pendingCenter.current = null;
    pendingEdge.current = null;
  };

  useImperativeHandle(ref, () => ({ cancel }));

  const turn = (action: () => void) => {
    if (edgeDelayMs <= 0) {
      action();
      return;
    }
    if (pendingEdge.current) clearTimeout(pendingEdge.current);
    pendingEdge.current = setTimeout(() => {
      pendingEdge.current = null;
      action();
    }, edgeDelayMs);
  };

  const onTouchStart = (event: GestureResponderEvent) => {
    multiTouch.current = event.nativeEvent.touches.length > 1;
    start.current = multiTouch.current || blocked?.() ? null : point(event);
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
    if (zone === 'prev') turn(onPrev);
    else if (zone === 'next') turn(onNext);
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
});

const styles = StyleSheet.create({ root: { flex: 1 } });
