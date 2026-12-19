import { Platform } from "react-native";
import { ServersManager } from "@/components/servers/ServersManager";
import { TVServersManager } from "@/components/servers/TVServersManager";

export default function ServersRoute() {
  if (Platform.isTV) {
    return <TVServersManager />;
  }
  return <ServersManager />;
}
