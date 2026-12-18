import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  stackScreenOptions,
  transparentHeaderOptions,
} from "@/components/stacks/NestedTabPageStack";

export const unstable_settings = { anchor: "index" };

export default function WatchingLayout() {
  const { t } = useTranslation();

  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen
        name='index'
        options={{
          ...transparentHeaderOptions,
          headerShown: false,
          headerTitle: t("tabs.watching"),
        }}
      />
    </Stack>
  );
}
