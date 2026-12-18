import { Stack } from "expo-router";
import {
  stackScreenOptions,
  tvTabIndexScreenOptions,
} from "@/components/stacks/NestedTabPageStack";

// The Watchlists tab of the TV bar (utils/tvTabs.ts).
export default function TVWatchlistsLayout() {
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name='index' options={tvTabIndexScreenOptions} />
    </Stack>
  );
}
