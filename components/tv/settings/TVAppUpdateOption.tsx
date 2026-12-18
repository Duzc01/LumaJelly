import type React from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { TVSettingsOptionButton } from "./TVSettingsOptionButton";

export const TVAppUpdateOption: React.FC<{ disabled?: boolean }> = ({
  disabled = false,
}) => {
  const { t } = useTranslation();
  const { status, channel, update, error, progress, check, install } =
    useAppUpdate();

  if (Platform.OS !== "android" || !Platform.isTV || __DEV__) return null;

  let value = "";
  let busy = false;

  switch (status) {
    case "idle":
      value =
        channel === "developer"
          ? t("home.settings.user_info.developer_channel")
          : "";
      break;
    case "checking":
      value = t("home.settings.user_info.update_checking");
      busy = true;
      break;
    case "up-to-date":
      value = t("home.settings.user_info.update_up_to_date");
      break;
    case "available":
      value = update?.version
        ? `${update.version} · ${t("home.settings.user_info.update_available_tap")}`
        : t("home.settings.user_info.update_available_tap");
      break;
    case "installing":
      value =
        progress !== null
          ? t("home.settings.user_info.update_downloading_progress", {
              progress,
            })
          : t("home.settings.user_info.update_downloading");
      busy = true;
      break;
    case "error":
      value =
        error === "install"
          ? t("home.settings.user_info.update_install_error")
          : t("home.settings.user_info.update_check_error");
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
    <TVSettingsOptionButton
      label={t("home.settings.user_info.check_for_updates")}
      value={value}
      onPress={onPress}
      disabled={disabled || busy}
    />
  );
};
