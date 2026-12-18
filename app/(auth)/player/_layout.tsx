import { Stack } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform, StatusBar } from "react-native";
import { SystemBars } from "react-native-edge-to-edge";

import { useOrientation } from "@/hooks/useOrientation";
import { setAndroidImmersiveMode } from "@/utils/directPlayer/immersiveMode";

export default function Layout() {
  const { unlockOrientation } = useOrientation();

  useEffect(() => {
    if (Platform.isTV) {
      return () => {
        unlockOrientation();
      };
    }

    const applyImmersive = () => {
      StatusBar.setHidden(true, "none");
      setAndroidImmersiveMode(true);
    };

    applyImmersive();
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        applyImmersive();
      }
    });

    return () => {
      appStateSub.remove();
      StatusBar.setHidden(false, "fade");
      setAndroidImmersiveMode(false);
      unlockOrientation();
    };
  }, [unlockOrientation]);

  return (
    <>
      <SystemBars hidden />
      {!Platform.isTV && <StatusBar hidden />}
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: "#000000" },
        }}
      >
        <Stack.Screen
          name='direct-player'
          options={{
            headerShown: false,
            autoHideHomeIndicator: true,
            contentStyle: { backgroundColor: "#000000" },
            ...(!Platform.isTV && {
              statusBarHidden: true,
              ...(Platform.OS === "android" && { navigationBarHidden: true }),
            }),
            title: "",
            animation: Platform.isTV ? "fade" : "none",
          }}
        />
      </Stack>
    </>
  );
}
