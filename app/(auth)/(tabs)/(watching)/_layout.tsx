import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import {
  nestedTabPageScreenOptions,
  stackScreenOptions,
  transparentHeaderOptions,
  watchlistSheetScreenOptions,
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
      <Stack.Screen
        name='search'
        options={{
          ...transparentHeaderOptions,
          headerShown: !Platform.isTV,
          headerTitle: t("tabs.search"),
        }}
      />
      {Object.entries(nestedTabPageScreenOptions).map(([name, options]) => (
        <Stack.Screen key={name} name={name} options={options} />
      ))}
      {Object.entries(watchlistSheetScreenOptions(t)).map(([name, options]) => (
        <Stack.Screen key={name} name={name} options={options} />
      ))}
      <Stack.Screen
        name='collections/[collectionId]'
        options={{
          ...transparentHeaderOptions,
          title: "",
          headerShown: !Platform.isTV,
        }}
      />
    </Stack>
  );
}
