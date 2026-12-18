import { useCallback, useEffect, useRef } from "react";
import type { GestureResponderEvent } from "react-native";
import { CONTROLS_CONSTANTS } from "../constants";

const DOUBLE_TAP_MAX_DISTANCE_PX = 80;

export interface SwipeGestureOptions {
  longPressDuration?: number;
  doubleTapDelay?: number;
  onHorizontalDragStart?: (initialX: number) => void;
  onHorizontalDragMove?: (deltaX: number, currentX: number) => void;
  onHorizontalDragEnd?: (deltaX: number) => void;
  onHorizontalDragCancel?: () => void;
  onVerticalDragStart?: (side: "left" | "right", initialY: number) => void;
  onVerticalDragMove?: (
    side: "left" | "right",
    deltaY: number,
    currentY: number,
  ) => void;
  onVerticalDragEnd?: (side: "left" | "right") => void;
  onTap?: () => void;
  onDoubleTap?: () => void;
  onLongPressStart?: () => void;
  onLongPressEnd?: () => void;
  windowWidth?: number;
  windowHeight?: number;
}

export const useGestureDetection = ({
  longPressDuration = CONTROLS_CONSTANTS.HOLD_SPEED_DELAY,
  doubleTapDelay = CONTROLS_CONSTANTS.DOUBLE_TAP_WINDOW_MS,
  onHorizontalDragStart,
  onHorizontalDragMove,
  onHorizontalDragEnd,
  onHorizontalDragCancel,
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
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(
    null,
  );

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

  // Clear any pending timers on unmount
  useEffect(() => {
    return () => {
      cancelLongPressTimer();
      cancelSingleTapTimer();
    };
  }, [cancelLongPressTimer, cancelSingleTapTimer]);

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

      if (!hasMovedEnough.current && totalDistance > 10) {
        hasMovedEnough.current = true;
        cancelLongPressTimer();
        cancelSingleTapTimer();
        lastTapRef.current = null;

        if (absY > absX) {
          gestureType.current = "vertical";
          const side =
            touchStartPosition.current.x < windowWidth / 2 ? "left" : "right";
          isDragging.current = true;
          dragSide.current = side;
          onVerticalDragStart?.(side, touchStartPosition.current.y);
        } else {
          gestureType.current = "horizontal";
          isDragging.current = true;
          onHorizontalDragStart?.(touchStartPosition.current.x);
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
      } else if (isDragging.current && gestureType.current === "horizontal") {
        onHorizontalDragMove?.(deltaX, currentPosition.x);
      }

      lastTouchPosition.current = currentPosition;
    },
    [
      onHorizontalDragStart,
      onHorizontalDragMove,
      onVerticalDragStart,
      onVerticalDragMove,
      windowWidth,
      cancelLongPressTimer,
      cancelSingleTapTimer,
    ],
  );

  const handleTouchEnd = useCallback(
    (event: GestureResponderEvent) => {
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
      const totalDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

      if (isDragging.current && gestureType.current === "horizontal") {
        onHorizontalDragEnd?.(deltaX);
        isDragging.current = false;
        dragSide.current = null;
        hasMovedEnough.current = false;
        gestureType.current = "none";
        return;
      }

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

      if (
        !hasMovedEnough.current &&
        touchDuration < 300 &&
        totalDistance < 10
      ) {
        if (!onDoubleTap) {
          onTap?.();
        } else {
          const previousTap = lastTapRef.current;
          const isWithinDoubleTapWindow =
            previousTap !== null &&
            touchEndTime - previousTap.time <= doubleTapDelay &&
            Math.hypot(
              touchEndPosition.x - previousTap.x,
              touchEndPosition.y - previousTap.y,
            ) <= DOUBLE_TAP_MAX_DISTANCE_PX;

          if (isWithinDoubleTapWindow) {
            cancelSingleTapTimer();
            lastTapRef.current = null;
            onDoubleTap();
          } else {
            lastTapRef.current = {
              time: touchEndTime,
              x: touchEndPosition.x,
              y: touchEndPosition.y,
            };
            cancelSingleTapTimer();
            singleTapTimeout.current = setTimeout(() => {
              singleTapTimeout.current = null;
              lastTapRef.current = null;
              onTap?.();
            }, doubleTapDelay);
          }
        }
      }

      hasMovedEnough.current = false;
      gestureType.current = "none";
    },
    [
      doubleTapDelay,
      onHorizontalDragEnd,
      onVerticalDragEnd,
      onTap,
      onDoubleTap,
      onLongPressEnd,
      cancelLongPressTimer,
      cancelSingleTapTimer,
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
    if (isDragging.current && gestureType.current === "horizontal") {
      onHorizontalDragCancel?.();
    } else if (isDragging.current && dragSide.current) {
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
    onHorizontalDragCancel,
    onVerticalDragEnd,
  ]);

  return {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleTouchCancel,
  };
};
