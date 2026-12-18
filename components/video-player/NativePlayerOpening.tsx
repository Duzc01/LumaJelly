import { Ionicons } from "@expo/vector-icons";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Loader } from "@/components/Loader";

export function NativePlayerOpening({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => back.remove();
  }, [onBack]);

  return (
    <View
      testID='native-player-opening'
      style={styles.screen}
      accessibilityViewIsModal
    >
      <Loader size='large' />
      <SafeAreaView style={styles.navigation} edges={["top", "left"]}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={t("common.back")}
          onPress={onBack}
          style={styles.back}
        >
          <Ionicons name='chevron-back' size={24} color='white' />
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "black",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
  },
  navigation: {
    position: "absolute",
    top: 0,
    left: 0,
    padding: 8,
  },
  back: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
