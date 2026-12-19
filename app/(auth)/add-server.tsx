import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { AddServerScreen } from "@/components/servers/AddServerScreen";
import { TVAddServerScreen } from "@/components/servers/TVAddServerScreen";

export default function AddServerRoute() {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("servers.add_server") }} />
      {Platform.isTV ? <TVAddServerScreen /> : <AddServerScreen />}
    </>
  );
}
