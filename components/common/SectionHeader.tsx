import { Ionicons } from "@expo/vector-icons";
import { TouchableOpacity, View } from "react-native";
import { Text } from "./Text";

type Props = {
  title: string;
  actionLabel?: string;
  actionDisabled?: boolean;
  onPressAction?: () => void;
  /** Drawn at the end of the row — a count pill, a small action. */
  accessory?: React.ReactNode;
};

export const SectionHeader: React.FC<Props> = ({
  title,
  actionLabel,
  actionDisabled = false,
  onPressAction,
  accessory,
}) => {
  const isTitleInteractive = Boolean(onPressAction);

  return (
    <View className='px-4 flex flex-row items-center justify-between mb-2'>
      {isTitleInteractive ? (
        <TouchableOpacity
          onPress={onPressAction}
          disabled={actionDisabled}
          accessibilityRole='button'
          accessibilityLabel={actionLabel ? `${title}, ${actionLabel}` : title}
          hitSlop={6}
          className='flex flex-row items-center gap-x-1 py-0.5 shrink'
        >
          <Text
            className='text-lg font-bold text-neutral-100 shrink'
            numberOfLines={1}
          >
            {title}
          </Text>
          <Ionicons
            name='chevron-forward'
            size={18}
            color={
              actionDisabled
                ? "rgba(255,255,255,0.32)"
                : "rgba(255,255,255,0.68)"
            }
          />
        </TouchableOpacity>
      ) : (
        <Text className='text-lg font-bold text-neutral-100'>{title}</Text>
      )}
      {accessory}
    </View>
  );
};
