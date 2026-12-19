import { Ionicons } from "@expo/vector-icons";
import type React from "react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  ScrollView,
  TVFocusGuideView,
  View,
  type ViewInstance,
} from "react-native";
import { Text } from "@/components/common/Text";
import { TVButton } from "@/components/tv/TVButton";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { requestTVFocus } from "@/utils/requestTVFocus";
import { scaleSize } from "@/utils/scaleSize";

const ACTION_MIN_WIDTH = scaleSize(136);
const DISABLED_OPACITY = 0.4;
const FOCUS_RESTORE_DELAY_MS = 300;

export interface TVLibraryToolbarAction {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

interface Props {
  title: string;
  /** The library's tabs, when it has more than one. */
  tabs?: React.ReactNode;
  actions: TVLibraryToolbarAction[];
  subHeader?: React.ReactNode;
  /**
   * A tab without filters has no actions. They are hidden rather than
   * unmounted: mounted again, the first one's preferred focus would pull the
   * focus off the tab that was just pressed.
   */
  actionsHidden?: boolean;
  /** What the filters are set to, shown under the row while any is. */
  summary?: string;
  totalCount?: number;
  /**
   * The action to hand the focus back to, by key. A sheet that closes leaves
   * Android TV with nothing focused, and the next Back then leaves the page:
   * the page asks for the button that opened the sheet. A new object asks
   * again.
   */
  focusRequest?: { key: string } | null;
}

/**
 * The one row above a TV library's posters: its name, its tabs and its
 * actions. Everything an action sets lives in a sheet, so the posters start
 * right below. A focus guide as wide as the page: tvOS only moves the focus
 * to what lies straight ahead, and the posters are narrower than this row.
 */
export const TVLibraryToolbar: React.FC<Props> = ({
  title,
  tabs,
  actions,
  subHeader,
  actionsHidden = false,
  summary,
  totalCount,
  focusRequest,
}) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const buttons = useRef<Record<string, ViewInstance | null>>({});

  // A disabled Play all cannot take preferred focus while the movie grid loads;
  // tvOS can then fall back to Home's native tab (docs/conventions/tv.md).
  const preferredActionKey =
    Platform.isTV && Platform.OS === "ios" && actions[0]?.key === "play"
      ? (
          actions.find((action) => action.key === "sort" && !action.disabled) ??
          actions.find((action) => !action.disabled)
        )?.key
      : actions[0]?.key;

  useEffect(() => {
    if (!focusRequest) return;
    const timer = setTimeout(
      () => requestTVFocus(buttons.current[focusRequest.key]),
      FOCUS_RESTORE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [focusRequest]);

  return (
    <View style={{ paddingBottom: scaleSize(24), gap: scaleSize(14) }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: scaleSize(20),
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            fontSize: typography.title,
            fontWeight: "700",
            color: HillsTheme.textPrimary,
            flexShrink: 1,
          }}
        >
          {title}
        </Text>
        {typeof totalCount === "number" && !actionsHidden ? (
          <Text
            testID='tv-library-total-count'
            numberOfLines={1}
            style={{
              fontSize: typography.callout,
              color: HillsTheme.textMuted,
              flexShrink: 0,
            }}
          >
            {t("library.items_count", { count: totalCount })}
          </Text>
        ) : null}
      </View>
      {tabs}
      <View
        style={{
          display: actionsHidden ? "none" : "flex",
          width: "100%",
        }}
      >
        <TVFocusGuideView autoFocus style={{ width: "100%" }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ width: "100%", overflow: "visible" }}
            contentContainerStyle={{
              flexDirection: "row",
              alignItems: "center",
              gap: scaleSize(12),
              paddingVertical: scaleSize(6),
              paddingHorizontal: scaleSize(4),
            }}
          >
            {actions.map(({ key, icon, label, onPress, disabled }) => (
              <TVButton
                key={key}
                onPress={onPress}
                disabled={disabled}
                variant='glass'
                hasTVPreferredFocus={key === preferredActionKey}
                refSetter={(ref) => {
                  buttons.current[key] = ref;
                }}
                style={{
                  minWidth: ACTION_MIN_WIDTH,
                  paddingHorizontal: scaleSize(22),
                  paddingVertical: scaleSize(12),
                  borderRadius: scaleSize(999),
                  opacity: disabled ? DISABLED_OPACITY : 1,
                }}
              >
                <Ionicons
                  name={icon}
                  size={scaleSize(22)}
                  color='#FFFFFF'
                  style={{ marginRight: scaleSize(8) }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: typography.callout,
                    fontWeight: "600",
                    color: "#FFFFFF",
                    flexShrink: 1,
                  }}
                >
                  {label}
                </Text>
              </TVButton>
            ))}
          </ScrollView>
        </TVFocusGuideView>
      </View>
      {subHeader}
      {!!summary && !actionsHidden && (
        <View
          style={{
            alignSelf: "flex-start",
            paddingHorizontal: scaleSize(16),
            paddingVertical: scaleSize(8),
            borderRadius: scaleSize(999),
            backgroundColor: HillsTheme.surface,
            borderWidth: 1,
            borderColor: HillsTheme.border,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: typography.callout,
              color: HillsTheme.textSecondary,
            }}
          >
            {summary}
          </Text>
        </View>
      )}
    </View>
  );
};
