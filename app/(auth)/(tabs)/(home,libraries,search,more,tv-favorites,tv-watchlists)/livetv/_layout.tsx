import { Slot, Stack } from "expo-router";
import TopTabs from "expo-router/js-top-tabs";
import { Platform, View } from "react-native";
import { transparentHeaderOptions } from "@/components/stacks/NestedTabPageStack";
import { useTransparentHeaderHeight } from "@/hooks/useTransparentHeaderPadding";

// Opens on Programs. Expo Router 58 dropped initialRouteName; without an
// anchor the tabs open on the first route by name, Channels.
export const unstable_settings = { anchor: "programs" };

const Layout = () => {
  const headerHeight = useTransparentHeaderHeight();

  // On TV, skip the Material Top Tab Navigator and render children directly
  // The TV version handles its own tab navigation internally
  if (Platform.isTV) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Slot />
      </>
    );
  }

  return (
    <View style={{ flex: 1, paddingTop: headerHeight }}>
      <Stack.Screen
        options={{
          title: "Live TV",
          ...transparentHeaderOptions,
        }}
      />
      <TopTabs
        keyboardDismissMode='none'
        screenOptions={{
          tabBarBounces: true,
          tabBarLabelStyle: { fontSize: 10 },
          tabBarItemStyle: {
            width: 100,
          },
          tabBarStyle: { backgroundColor: "transparent", elevation: 0 },
          animationEnabled: true,
          lazy: true,
          swipeEnabled: true,
          tabBarIndicatorStyle: { backgroundColor: "#9334E9" },
          tabBarScrollEnabled: true,
        }}
      >
        <TopTabs.Screen name='programs' />
        <TopTabs.Screen name='guide' />
        <TopTabs.Screen name='channels' />
        <TopTabs.Screen name='recordings' />
      </TopTabs>
    </View>
  );
};

export default Layout;
