import { Ionicons } from "@expo/vector-icons";
import {
  type ComponentProps,
  type ComponentRef,
  type FC,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { setAndroidImmersiveMode } from "@/utils/directPlayer/immersiveMode";
import { PLAYER_PILL, PLAYER_POPOVER, PLAYER_THEME } from "./constants";

export type PopoverIconName = ComponentProps<typeof Ionicons>["name"];
export type PopoverPlacement = "bottom-end" | "top-end" | "left-center";
export type PopoverSize = "compact" | "standard";

export type PlayerPopoverItem =
  | {
      type: "action";
      id: string;
      label: string;
      subtitle?: string;
      value?: string;
      icon?: PopoverIconName;
      selected?: boolean;
      disabled?: boolean;
      keepOpen?: boolean;
      onPress: () => void;
    }
  | {
      type: "submenu";
      id: string;
      label: string;
      value?: string;
      icon?: PopoverIconName;
      disabled?: boolean;
      items: PlayerPopoverItem[];
    }
  | {
      type: "header";
      id: string;
      label: string;
    }
  | {
      type: "divider";
      id: string;
    };

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlayerPopoverMenuProps {
  title?: string;
  items: PlayerPopoverItem[];
  trigger: ReactNode;
  placement?: PopoverPlacement;
  size?: PopoverSize;
  disabled?: boolean;
  accessibilityLabel?: string;
  onOpenChange?: (open: boolean) => void;
  testID?: string;
}

interface SubmenuFrame {
  title: string;
  items: PlayerPopoverItem[];
}

export const resolvePopoverPosition = ({
  anchor,
  placement,
  popoverWidth,
  maxHeight,
  screenWidth,
  screenHeight,
}: {
  anchor: AnchorRect | null;
  placement: PopoverPlacement;
  popoverWidth: number;
  maxHeight: number;
  screenWidth: number;
  screenHeight: number;
}) => {
  const margin = PLAYER_POPOVER.EDGE_MARGIN;
  const gap = PLAYER_POPOVER.ANCHOR_GAP;

  if (!anchor) {
    return {
      left: Math.max(margin, screenWidth - popoverWidth - margin),
      top: placement === "top-end" ? undefined : Math.max(margin, 56),
      bottom: placement === "top-end" ? Math.max(margin, 72) : undefined,
    };
  }

  const clampX = (raw: number) =>
    Math.max(margin, Math.min(raw, screenWidth - popoverWidth - margin));
  const clampTop = (raw: number) =>
    Math.max(
      margin,
      Math.min(raw, screenHeight - Math.min(maxHeight, 160) - margin),
    );

  if (placement === "left-center") {
    const rawLeft = anchor.x - popoverWidth - gap;
    const centerY = anchor.y + anchor.height / 2;
    const rawTop = centerY - Math.min(maxHeight, 220) / 2;
    return {
      left: clampX(rawLeft),
      top: clampTop(rawTop),
      bottom: undefined,
    };
  }

  if (placement === "top-end") {
    const rawLeft = anchor.x + anchor.width - popoverWidth;
    const rawBottom = screenHeight - anchor.y + gap;
    return {
      left: clampX(rawLeft),
      top: undefined,
      bottom: Math.max(margin, Math.min(rawBottom, screenHeight - margin - 80)),
    };
  }

  const rawLeft = anchor.x + anchor.width - popoverWidth;
  const rawTop = anchor.y + anchor.height + gap;
  return {
    left: clampX(rawLeft),
    top: clampTop(rawTop),
    bottom: undefined,
  };
};

export const PlayerPopoverMenu: FC<PlayerPopoverMenuProps> = ({
  title,
  items,
  trigger,
  placement = "bottom-end",
  size = "standard",
  disabled = false,
  accessibilityLabel,
  onOpenChange,
  testID,
}) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const lastAnchorRef = useRef<AnchorRect | null>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [stack, setStack] = useState<SubmenuFrame[]>([]);
  const anim = useRef(new Animated.Value(0)).current;

  const popoverWidth =
    size === "compact"
      ? Math.min(PLAYER_POPOVER.COMPACT_MAX_WIDTH, screenWidth - 24)
      : Math.min(PLAYER_POPOVER.STANDARD_MAX_WIDTH, screenWidth - 24);
  const maxHeight = Math.min(
    PLAYER_POPOVER.MAX_HEIGHT,
    Math.max(180, screenHeight * 0.72),
  );

  const closeMenu = useCallback(() => {
    Animated.timing(anim, {
      toValue: 0,
      duration: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setOpen(false);
      setStack([]);
      onOpenChange?.(false);
      setAndroidImmersiveMode(true);
    });
  }, [anim, onOpenChange]);

  const refreshAnchor = useCallback(() => {
    if (
      triggerRef.current &&
      typeof triggerRef.current.measureInWindow === "function"
    ) {
      triggerRef.current.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          const rect = { x, y, width, height };
          lastAnchorRef.current = rect;
          setAnchor(rect);
        }
      });
    }
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || items.length === 0) return;
    setAnchor(lastAnchorRef.current);
    setStack([]);
    setOpen(true);
    onOpenChange?.(true);
    setAndroidImmersiveMode(true);
    refreshAnchor();
  }, [disabled, items.length, onOpenChange, refreshAnchor]);

  useEffect(() => {
    if (!open) return;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: PLAYER_POPOVER.ANIMATION_MS,
      easing: Easing.bezier(0.215, 0.61, 0.355, 1),
      useNativeDriver: true,
    }).start();
  }, [anim, open]);

  const currentFrame = stack[stack.length - 1];
  const currentItems = currentFrame ? currentFrame.items : items;
  const currentTitle = currentFrame ? currentFrame.title : title;

  const position = useMemo(
    () =>
      resolvePopoverPosition({
        anchor,
        placement,
        popoverWidth,
        maxHeight,
        screenWidth,
        screenHeight,
      }),
    [anchor, placement, popoverWidth, maxHeight, screenWidth, screenHeight],
  );

  const animatedCardStyle = {
    opacity: anim,
    transform: [
      {
        scale: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.94, 1],
        }),
      },
    ],
  };

  return (
    <>
      <View ref={triggerRef} collapsable={false} onLayout={refreshAnchor}>
        <Pressable
          onPress={openMenu}
          disabled={disabled}
          accessibilityRole='button'
          accessibilityLabel={accessibilityLabel ?? title}
          testID={testID}
          style={({ pressed }) => [
            pressed && !disabled && styles.triggerPressed,
          ]}
        >
          {trigger}
        </Pressable>
      </View>
      <Modal
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        visible={open}
        animationType='none'
        supportedOrientations={["portrait", "landscape"]}
        onRequestClose={closeMenu}
      >
        <View style={styles.modalRoot} pointerEvents='box-none'>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeMenu}
            accessibilityLabel='Close menu'
          />
          <Animated.View
            testID={testID ? `${testID}-popover` : "player-popover-card"}
            style={[
              styles.card,
              animatedCardStyle,
              {
                width: popoverWidth,
                maxHeight,
                left: position.left,
                top: position.top,
                bottom: position.bottom,
              },
            ]}
          >
            {(stack.length > 0 || currentTitle) && (
              <View style={styles.header}>
                {stack.length > 0 ? (
                  <Pressable
                    onPress={() => setStack((prev) => prev.slice(0, -1))}
                    style={({ pressed }) => [
                      styles.backButton,
                      pressed && styles.rowPressed,
                    ]}
                    accessibilityRole='button'
                    accessibilityLabel='Back'
                  >
                    <Ionicons
                      name='chevron-back'
                      size={16}
                      color={PLAYER_THEME.TEXT_PRIMARY}
                    />
                    <Text style={styles.headerTitle} numberOfLines={1}>
                      {currentTitle}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={styles.headerStaticTitle} numberOfLines={1}>
                    {currentTitle}
                  </Text>
                )}
              </View>
            )}
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              {currentItems.map((entry) => {
                if (entry.type === "divider") {
                  return <View key={entry.id} style={styles.divider} />;
                }
                if (entry.type === "header") {
                  return (
                    <Text
                      key={entry.id}
                      style={styles.sectionHeader}
                      numberOfLines={1}
                    >
                      {entry.label}
                    </Text>
                  );
                }
                if (entry.type === "submenu") {
                  return (
                    <Pressable
                      key={entry.id}
                      disabled={entry.disabled}
                      onPress={() =>
                        setStack((prev) => [
                          ...prev,
                          { title: entry.label, items: entry.items },
                        ])
                      }
                      style={({ pressed }) => [
                        styles.row,
                        pressed && !entry.disabled && styles.rowPressed,
                        entry.disabled && styles.rowDisabled,
                      ]}
                    >
                      {entry.icon && (
                        <View style={styles.leadingIconSlot}>
                          <Ionicons
                            name={entry.icon}
                            size={17}
                            color={PLAYER_THEME.TEXT_PRIMARY}
                          />
                        </View>
                      )}
                      <View style={styles.rowTextWrap}>
                        <Text style={styles.rowLabel} numberOfLines={1}>
                          {entry.label}
                        </Text>
                      </View>
                      <View style={styles.rowTrailing}>
                        {entry.value ? (
                          <Text style={styles.rowValue} numberOfLines={1}>
                            {entry.value}
                          </Text>
                        ) : null}
                        <View style={styles.trailingIconSlot}>
                          <Ionicons
                            name='chevron-forward'
                            size={15}
                            color={PLAYER_THEME.TEXT_SECONDARY}
                          />
                        </View>
                      </View>
                    </Pressable>
                  );
                }
                return (
                  <Pressable
                    key={entry.id}
                    disabled={entry.disabled}
                    onPress={() => {
                      entry.onPress();
                      if (!entry.keepOpen) closeMenu();
                    }}
                    style={({ pressed }) => [
                      styles.row,
                      entry.selected && styles.rowSelected,
                      pressed && !entry.disabled && styles.rowPressed,
                      entry.disabled && !entry.selected && styles.rowDisabled,
                    ]}
                  >
                    {entry.icon && (
                      <View style={styles.leadingIconSlot}>
                        <Ionicons
                          name={entry.icon}
                          size={17}
                          color={PLAYER_THEME.TEXT_PRIMARY}
                        />
                      </View>
                    )}
                    <View style={styles.rowTextWrap}>
                      <Text style={styles.rowLabel} numberOfLines={1}>
                        {entry.label}
                      </Text>
                      {entry.subtitle ? (
                        <Text style={styles.rowSubtitle} numberOfLines={1}>
                          {entry.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {entry.value || entry.selected ? (
                      <View style={styles.rowTrailing}>
                        {entry.value ? (
                          <Text style={styles.rowValue} numberOfLines={1}>
                            {entry.value}
                          </Text>
                        ) : null}
                        {entry.selected ? (
                          <View style={styles.trailingIconSlot}>
                            <Ionicons
                              name='checkmark'
                              size={16}
                              color={PLAYER_THEME.ACCENT}
                            />
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  triggerPressed: {
    opacity: 0.85,
  },
  modalRoot: {
    flex: 1,
  },
  card: {
    position: "absolute",
    backgroundColor: PLAYER_THEME.POPOVER_SURFACE,
    borderRadius: PLAYER_POPOVER.RADIUS,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
    padding: PLAYER_POPOVER.PADDING,
    shadowColor: "#000000",
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PLAYER_THEME.POPOVER_DIVIDER,
    marginBottom: 4,
    paddingBottom: 4,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 6,
    borderRadius: PLAYER_POPOVER.ROW_RADIUS,
  },
  headerTitle: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    flex: 1,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  headerStaticTitle: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 5,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  scrollContent: {
    gap: 2,
  },
  sectionHeader: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 3,
    includeFontPadding: false,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: PLAYER_THEME.POPOVER_DIVIDER,
    marginVertical: 4,
    marginHorizontal: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: PLAYER_POPOVER.ROW_MIN_HEIGHT,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: PLAYER_POPOVER.ROW_RADIUS,
  },
  rowSelected: {
    backgroundColor: PLAYER_THEME.POPOVER_ROW_SELECTED,
  },
  rowPressed: {
    backgroundColor: PLAYER_THEME.POPOVER_ROW_PRESSED,
  },
  rowDisabled: {
    opacity: 0.4,
  },
  leadingIconSlot: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  rowLabel: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: "500",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  rowSubtitle: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 11.5,
    lineHeight: 15,
    marginTop: 2,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  rowTrailing: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    flexShrink: 0,
  },
  rowValue: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
    maxWidth: 96,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  trailingIconSlot: {
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
