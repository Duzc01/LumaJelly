import { Platform } from "react-native";
import { TVWatchingHub } from "@/components/watching/TVWatchingHub";

const WatchingHub = Platform.isTV
  ? null
  : require("@/components/watching/WatchingHub").WatchingHub;

export default function WatchingPage() {
  if (Platform.isTV || !WatchingHub) {
    return <TVWatchingHub />;
  }
  return <WatchingHub />;
}
