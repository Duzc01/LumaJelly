import { Stack } from "expo-router";
import { useEffect } from "react";
import { SystemBars } from "react-native-edge-to-edge";

import { useOrientation } from "@/hooks/useOrientation";

export default function Layout() {
  const { unlockOrientation } = useOrientation();

  useEffect(() => {
    return () => {
      unlockOrientation();
    };
  }, [unlockOrientation]);

  return (
    <>
      <SystemBars hidden />
      <Stack>
        <Stack.Screen
          name='direct-player'
          options={{
            headerShown: false,
            autoHideHomeIndicator: true,
            title: "",
            animation: "fade",
          }}
        />
      </Stack>
    </>
  );
}
