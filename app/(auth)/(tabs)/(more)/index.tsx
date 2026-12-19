import { Platform } from "react-native";
import { MoreMenu } from "@/components/more/MoreMenu";
import { TVMoreMenu } from "@/components/more/TVMoreMenu";

export default function MoreScreen() {
  if (Platform.isTV) {
    return <TVMoreMenu />;
  }
  return <MoreMenu />;
}
