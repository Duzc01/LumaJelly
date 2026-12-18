import { Ionicons } from "@expo/vector-icons";
import { type FC, type ReactNode, useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import {
  PLAYER_EDGE_INSETS,
  PLAYER_PILL,
  PLAYER_THEME,
  resolveHorizontalEdgeInset,
} from "./constants";

interface PlayerSideDrawerProps {
  title?: string;
  headerLeft?: ReactNode;
  onClose: () => void;
  fillHeight?: boolean;
  children: ReactNode;
}

export const PlayerSideDrawer: FC<PlayerSideDrawerProps> = ({
  title,
  headerLeft,
  onClose,
  fillHeight = false,
  children,
}) => {
  const { width, height } = useWindowDimensions();
  const insets = useControlsSafeAreaInsets();
  const isLandscape = width > height;
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 200,
      easing: Easing.bezier(0.215, 0.61, 0.355, 1),
      useNativeDriver: true,
    }).start();
  }, [anim]);

  const panelWidth = Math.min(368, Math.max(280, Math.round(width * 0.44)));
  const edgeRight = resolveHorizontalEdgeInset(insets.right);
  const edgeTop = Math.max(insets.top, PLAYER_EDGE_INSETS.TOP_MIN + 4);
  const edgeBottom = Math.max(insets.bottom, PLAYER_EDGE_INSETS.BOTTOM_MIN);

  const animatedPanelStyle = {
    opacity: anim,
    transform: [
      isLandscape
        ? {
            translateX: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [28, 0],
            }),
          }
        : {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [28, 0],
            }),
          },
    ],
  };

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.root]}
      pointerEvents='box-none'
    >
      <Pressable
        style={[StyleSheet.absoluteFill, styles.backdrop]}
        onPress={onClose}
        accessibilityLabel='Close panel'
      />
      <Animated.View
        testID='player-side-drawer'
        style={[
          styles.panel,
          animatedPanelStyle,
          isLandscape
            ? {
                width: panelWidth,
                top: edgeTop,
                bottom: edgeBottom,
                right: edgeRight,
              }
            : {
                left: PLAYER_EDGE_INSETS.HORIZONTAL_MIN,
                right: PLAYER_EDGE_INSETS.HORIZONTAL_MIN,
                bottom: edgeBottom,
                ...(fillHeight
                  ? { height: Math.round(height * 0.68) }
                  : { maxHeight: Math.round(height * 0.68) }),
              },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {headerLeft}
            {!headerLeft && title ? (
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.closeButtonPressed,
            ]}
            accessibilityRole='button'
            accessibilityLabel='Close'
          >
            <Ionicons
              name='close'
              size={18}
              color={PLAYER_THEME.TEXT_PRIMARY}
            />
          </Pressable>
        </View>
        <View style={styles.body}>{children}</View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    zIndex: 40,
    elevation: 40,
  },
  backdrop: {
    backgroundColor: "rgba(4, 7, 12, 0.42)",
  },
  panel: {
    position: "absolute",
    backgroundColor: PLAYER_THEME.POPOVER_SURFACE,
    borderRadius: 16,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.48,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PLAYER_THEME.POPOVER_DIVIDER,
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minWidth: 0,
  },
  title: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: "600",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  closeButtonPressed: {
    backgroundColor: PLAYER_THEME.POPOVER_ROW_PRESSED,
  },
  body: {
    flex: 1,
  },
});
