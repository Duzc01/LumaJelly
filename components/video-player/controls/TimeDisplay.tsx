import type { FC } from "react";
import { View } from "react-native";
import { Text } from "@/components/common/Text";
import { formatPlayerTimestamp } from "@/utils/time";

interface TimeDisplayProps {
  currentTime: number;
  remainingTime: number;
  durationMs?: number;
}

/**
 * Compact Hills-style inline elapsed / duration timestamp (`00:28 / 10:34`).
 */
export const TimeDisplay: FC<TimeDisplayProps> = ({
  currentTime,
  remainingTime,
  durationMs,
}) => {
  const totalMs =
    typeof durationMs === "number" && durationMs > 0
      ? durationMs
      : currentTime + Math.max(0, remainingTime);

  return (
    <View className='flex flex-row items-center'>
      <Text
        className='text-[12px] font-medium text-white/95'
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {formatPlayerTimestamp(currentTime, "ms")}
        <Text className='text-[12px] text-white/55'>
          {` / ${formatPlayerTimestamp(totalMs, "ms")}`}
        </Text>
      </Text>
    </View>
  );
};
