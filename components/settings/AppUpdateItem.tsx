import { useTranslation } from "react-i18next";
import { Platform, type ViewProps } from "react-native";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { ListItem } from "../list/ListItem";

/**
 * Android-only "Check for updates" row. CI snapshot builds follow the
 * developer prerelease; every other build follows the latest stable release.
 * Hidden in local Metro builds, which are debug-signed and cannot be replaced
 * by a release-signed APK.
 */
export const AppUpdateItem: React.FC<ViewProps> = ({ ...props }) => {
  const { t } = useTranslation();
  const { status, channel, update, error, progress, check, install } =
    useAppUpdate();

  if (Platform.OS !== "android" || Platform.isTV || __DEV__) return null;

  let subtitle: string | undefined;
  let value: string | null | undefined;
  let subtitleColor: "red" | undefined;
  let busy = false;

  switch (status) {
    case "idle":
      subtitle =
        channel === "developer"
          ? t("home.settings.user_info.developer_channel")
          : undefined;
      break;
    case "checking":
      subtitle = t("home.settings.user_info.update_checking");
      busy = true;
      break;
    case "up-to-date":
      subtitle = t("home.settings.user_info.update_up_to_date");
      break;
    case "available":
      subtitle = t("home.settings.user_info.update_available_tap");
      value = update?.version;
      break;
    case "installing":
      subtitle =
        progress !== null
          ? t("home.settings.user_info.update_downloading_progress", {
              progress,
            })
          : t("home.settings.user_info.update_downloading");
      busy = true;
      break;
    case "error":
      subtitle =
        error === "install"
          ? t("home.settings.user_info.update_install_error")
          : error === "invalid-proxy"
            ? t("home.settings.user_info.update_proxy_invalid")
            : t("home.settings.user_info.update_check_error");
      subtitleColor = "red";
      break;
  }

  const onPress = () => {
    if (status === "available" || (status === "error" && error === "install")) {
      void install();
    } else if (!busy) {
      void check();
    }
  };

  return (
    <ListItem
      {...props}
      title={t("home.settings.user_info.check_for_updates")}
      subtitle={subtitle}
      subtitleColor={subtitleColor}
      value={value}
      showArrow
      disabled={busy}
      onPress={onPress}
    />
  );
};
