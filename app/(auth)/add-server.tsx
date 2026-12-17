import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { AddServerScreen } from "@/components/servers/AddServerScreen";

export default function AddServerRoute() {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("servers.add_server") }} />
      <AddServerScreen />
    </>
  );
}
