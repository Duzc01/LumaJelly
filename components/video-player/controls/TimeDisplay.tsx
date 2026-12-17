import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Text } from "@/components/common/Text";
import { formatTimeString } from "@/utils/time";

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
  const { t } = useTranslation();
  const totalMs =
    typeof durationMs === "number" && durationMs > 0
      ? durationMs
      : currentTime + Math.max(0, remainingTime);

  const getFinishTime = () => {
    if (!Number.isFinite(remainingTime)) return "—";
    const now = new Date();
    const finishTime = new Date(now.getTime() + remainingTime);
    return finishTime.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  return (
    <View className='flex flex-row items-center gap-2'>
      <Text
        className='text-[12px] font-medium text-white'
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {formatTimeString(currentTime, "ms")}
        <Text className='text-[12px] text-white/55'>
          {` / ${formatTimeString(totalMs, "ms")}`}
        </Text>
      </Text>
      {Number.isFinite(remainingTime) && remainingTime > 0 && (
        <Text
          className='text-[11px] text-white/55'
          style={{ fontVariant: ["tabular-nums"] }}
        >
          · {t("player.ends_at", { time: getFinishTime() })}
        </Text>
      )}
    </View>
  );
};
