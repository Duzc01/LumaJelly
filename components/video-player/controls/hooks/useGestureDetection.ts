import { useCallback, useEffect, useRef } from "react";
import type { GestureResponderEvent } from "react-native";
import { CONTROLS_CONSTANTS } from "../constants";

export interface SwipeGestureOptions {
  minDistance?: number;
  maxDuration?: number;
  longPressDuration?: number;
  doubleTapDelay?: number;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onVerticalDragStart?: (side: "left" | "right", initialY: number) => void;
  onVerticalDragMove?: (
    side: "left" | "right",
    deltaY: number,
    currentY: number,
  ) => void;
  onVerticalDragEnd?: (side: "left" | "right") => void;
  onTap?: () => void;
  onDoubleTap?: (side: "left" | "right") => void;
  onLongPressStart?: () => void;
  onLongPressEnd?: () => void;
  windowWidth?: number;
  windowHeight?: number;
}

export const useGestureDetection = ({
  minDistance = 50,
  maxDuration = 800,
  longPressDuration = CONTROLS_CONSTANTS.HOLD_SPEED_DELAY,
  doubleTapDelay = CONTROLS_CONSTANTS.DOUBLE_TAP_WINDOW_MS,
  onSwipeLeft,
  onSwipeRight,
  onVerticalDragStart,
  onVerticalDragMove,
  onVerticalDragEnd,
  onTap,
  onDoubleTap,
  onLongPressStart,
  onLongPressEnd,
  windowWidth = 400,
  windowHeight = 800,
}: SwipeGestureOptions = {}) => {
  const touchStartTime = useRef(0);
  const touchStartPosition = useRef({ x: 0, y: 0 });
  const lastTouchPosition = useRef({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const dragSide = useRef<"left" | "right" | null>(null);
  const hasMovedEnough = useRef(false);
  const gestureType = useRef<"none" | "horizontal" | "vertical">("none");
  const startedInEdgeZone = useRef(false);
  const longPressTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressing = useRef(false);
  const singleTapTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; side: "left" | "right" } | null>(
    null,
  );
  const chainSeekSideRef = useRef<"left" | "right" | null>(null);
  const chainResetTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelLongPressTimer = useCallback(() => {
    if (longPressTimeout.current !== null) {
      clearTimeout(longPressTimeout.current);
      longPressTimeout.current = null;
    }
  }, []);

  const cancelSingleTapTimer = useCallback(() => {
    if (singleTapTimeout.current !== null) {
      clearTimeout(singleTapTimeout.current);
      singleTapTimeout.current = null;
    }
  }, []);

  const cancelChainResetTimer = useCallback(() => {
    if (chainResetTimeout.current !== null) {
      clearTimeout(chainResetTimeout.current);
      chainResetTimeout.current = null;
    }
  }, []);

  // Clear any pending timers on unmount
  useEffect(() => {
    return () => {
      cancelLongPressTimer();
      cancelSingleTapTimer();
      cancelChainResetTimer();
    };
  }, [cancelLongPressTimer, cancelSingleTapTimer, cancelChainResetTimer]);

  const handleTouchStart = useCallback(
    (event: GestureResponderEvent) => {
      // A held long press owns the gesture, so ignore extra touches
      if (isLongPressing.current) {
        return;
      }

      const startX = event.nativeEvent.pageX;
      const startY = event.nativeEvent.pageY;

      // Narrow top/bottom edge strip reserved for system gestures (drags only;
      // taps anywhere on the video still toggle controls cleanly).
      const edgeZone = CONTROLS_CONSTANTS.EDGE_DRAG_DEAD_ZONE_PX;
      startedInEdgeZone.current =
        startY < edgeZone || startY > windowHeight - edgeZone;

      touchStartTime.current = Date.now();
      touchStartPosition.current = { x: startX, y: startY };
      lastTouchPosition.current = { x: startX, y: startY };
      isDragging.current = false;
      dragSide.current = null;
      hasMovedEnough.current = false;
      gestureType.current = "none";

      cancelLongPressTimer();
      isLongPressing.current = false;
      if (onLongPressStart && !startedInEdgeZone.current) {
        longPressTimeout.current = setTimeout(() => {
          longPressTimeout.current = null;
          isLongPressing.current = true;
          cancelSingleTapTimer();
          onLongPressStart();
        }, longPressDuration);
      }
    },
    [
      windowHeight,
      cancelLongPressTimer,
      cancelSingleTapTimer,
      longPressDuration,
      onLongPressStart,
    ],
  );

  const handleTouchMove = useCallback(
    (event: GestureResponderEvent) => {
      // Ignore drags starting in the system edge strip or while holding 2x speed
      if (startedInEdgeZone.current || isLongPressing.current) {
        return;
      }

      const currentPosition = {
        x: event.nativeEvent.pageX,
        y: event.nativeEvent.pageY,
      };

      const deltaX = currentPosition.x - touchStartPosition.current.x;
      const deltaY = currentPosition.y - touchStartPosition.current.y;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      const totalDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

      if (!hasMovedEnough.current && totalDistance > 8) {
        hasMovedEnough.current = true;
        cancelLongPressTimer();
        cancelSingleTapTimer();
        lastTapRef.current = null;

        if (absY > absX && absY > 5) {
          gestureType.current = "vertical";
          const side =
            touchStartPosition.current.x < windowWidth / 2 ? "left" : "right";
          isDragging.current = true;
          dragSide.current = side;
          onVerticalDragStart?.(side, touchStartPosition.current.y);
        } else if (absX > absY && absX > 10) {
          gestureType.current = "horizontal";
        }
      }

      if (
        isDragging.current &&
        dragSide.current &&
        gestureType.current === "vertical"
      ) {
        const deltaFromStart = currentPosition.y - touchStartPosition.current.y;
        onVerticalDragMove?.(
          dragSide.current,
          deltaFromStart,
          currentPosition.y,
        );
      }

      lastTouchPosition.current = currentPosition;
    },
    [
      onVerticalDragStart,
      onVerticalDragMove,
      windowWidth,
      cancelLongPressTimer,
      cancelSingleTapTimer,
    ],
  );

  const handleTouchEnd = useCallback(
    (event: GestureResponderEvent) => {
      const wasEdgeTouch = startedInEdgeZone.current;
      startedInEdgeZone.current = false;

      cancelLongPressTimer();

      if (isLongPressing.current) {
        isLongPressing.current = false;
        hasMovedEnough.current = false;
        gestureType.current = "none";
        onLongPressEnd?.();
        return;
      }

      const touchEndTime = Date.now();
      const touchEndPosition = {
        x: event.nativeEvent.pageX,
        y: event.nativeEvent.pageY,
      };

      const touchDuration = touchEndTime - touchStartTime.current;
      const deltaX = touchEndPosition.x - touchStartPosition.current.x;
      const deltaY = touchEndPosition.y - touchStartPosition.current.y;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      const totalDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

      if (
        isDragging.current &&
        dragSide.current &&
        gestureType.current === "vertical"
      ) {
        onVerticalDragEnd?.(dragSide.current);
        isDragging.current = false;
        dragSide.current = null;
        hasMovedEnough.current = false;
        gestureType.current = "none";
        return;
      }

      if (touchDuration > maxDuration) {
        hasMovedEnough.current = false;
        gestureType.current = "none";
        return;
      }

      if (
        !wasEdgeTouch &&
        gestureType.current === "horizontal" &&
        hasMovedEnough.current &&
        absX > absY &&
        totalDistance > minDistance
      ) {
        if (deltaX > 0) {
          onSwipeRight?.();
        } else {
          onSwipeLeft?.();
        }
      } else if (
        !hasMovedEnough.current &&
        touchDuration < 300 &&
        totalDistance < 10
      ) {
        const tapSide: "left" | "right" =
          touchEndPosition.x < windowWidth / 2 ? "left" : "right";

        if (!onDoubleTap) {
          onTap?.();
        } else if (chainSeekSideRef.current === tapSide) {
          // Consecutive tap on the same side while double-tap seek is active
          // immediately chains another skip (Hills-style multi-tap seek).
          cancelSingleTapTimer();
          cancelChainResetTimer();
          lastTapRef.current = null;
          onDoubleTap(tapSide);
          chainResetTimeout.current = setTimeout(() => {
            chainSeekSideRef.current = null;
          }, CONTROLS_CONSTANTS.DOUBLE_TAP_CHAIN_RESET_MS);
        } else if (
          lastTapRef.current &&
          lastTapRef.current.side === tapSide &&
          touchEndTime - lastTapRef.current.time <= doubleTapDelay
        ) {
          cancelSingleTapTimer();
          cancelChainResetTimer();
          lastTapRef.current = null;
          chainSeekSideRef.current = tapSide;
          onDoubleTap(tapSide);
          chainResetTimeout.current = setTimeout(() => {
            chainSeekSideRef.current = null;
          }, CONTROLS_CONSTANTS.DOUBLE_TAP_CHAIN_RESET_MS);
        } else {
          chainSeekSideRef.current = null;
          cancelChainResetTimer();
          lastTapRef.current = { time: touchEndTime, side: tapSide };
          cancelSingleTapTimer();
          singleTapTimeout.current = setTimeout(() => {
            singleTapTimeout.current = null;
            lastTapRef.current = null;
            onTap?.();
          }, doubleTapDelay);
        }
      }

      hasMovedEnough.current = false;
      gestureType.current = "none";
    },
    [
      maxDuration,
      minDistance,
      doubleTapDelay,
      windowWidth,
      onSwipeLeft,
      onSwipeRight,
      onVerticalDragEnd,
      onTap,
      onDoubleTap,
      onLongPressEnd,
      cancelLongPressTimer,
      cancelSingleTapTimer,
      cancelChainResetTimer,
    ],
  );

  // A cancelled touch never delivers touchEnd, so release whatever is
  // engaged without treating it as a tap or swipe
  const handleTouchCancel = useCallback(() => {
    cancelLongPressTimer();
    cancelSingleTapTimer();
    if (isLongPressing.current) {
      isLongPressing.current = false;
      onLongPressEnd?.();
    }
    if (isDragging.current && dragSide.current) {
      onVerticalDragEnd?.(dragSide.current);
    }
    isDragging.current = false;
    dragSide.current = null;
    hasMovedEnough.current = false;
    gestureType.current = "none";
    startedInEdgeZone.current = false;
  }, [
    cancelLongPressTimer,
    cancelSingleTapTimer,
    onLongPressEnd,
    onVerticalDragEnd,
  ]);

  return {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleTouchCancel,
  };
};
