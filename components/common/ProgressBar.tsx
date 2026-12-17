import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import React, { useMemo } from "react";
import { Platform, View } from "react-native";
import { HillsTheme } from "@/constants/Colors";

interface ProgressBarProps {
  item: BaseItemDto;
}

/**
 * How far through an item the user is, 0-100. A live TV program has no watch
 * state, so it reports how much of its air time has elapsed instead.
 */
export const getItemProgressPercentage = (item: BaseItemDto): number => {
  if (item.Type === "Program") {
    if (!item.StartDate || !item.EndDate) {
      return 0;
    }
    const startDate = new Date(item.StartDate);
    const endDate = new Date(item.EndDate);
    const now = new Date();
    const total = endDate.getTime() - startDate.getTime();
    if (total <= 0) {
      return 0;
    }
    const elapsed = now.getTime() - startDate.getTime();
    return (elapsed / total) * 100;
  }
  return item.UserData?.PlayedPercentage || 0;
};

export const ProgressBar: React.FC<ProgressBarProps> = ({ item }) => {
  const progress = useMemo(() => getItemProgressPercentage(item), [item]);

  if (progress <= 0) {
    return null;
  }

  return (
    <>
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 3.5,
          backgroundColor: "rgba(255, 255, 255, 0.2)",
        }}
      />
      <View
        style={
          Platform.isTV
            ? {
                position: "absolute",
                bottom: 0,
                left: 0,
                height: 3.5,
                width: `${progress}%`,
                backgroundColor: "#ffffff",
              }
            : {
                position: "absolute",
                bottom: 0,
                left: 0,
                height: 3.5,
                borderTopRightRadius: 999,
                borderBottomRightRadius: 999,
                width: `${progress}%`,
                backgroundColor: HillsTheme.accent,
              }
        }
      />
    </>
  );
};
