import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewProps,
} from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { tc } from "@/utils/textTools";

interface Props extends ViewProps {
  text?: string | null;
  characterLimit?: number;
  showHeading?: boolean;
}

export const OverviewText: React.FC<Props> = ({
  text,
  characterLimit = 100,
  showHeading = true,
  ...props
}) => {
  const [limit, setLimit] = useState(characterLimit);
  const { t } = useTranslation();

  if (!text) return null;

  return (
    <View className='flex flex-col' {...props}>
      {showHeading ? (
        <Text className='text-lg font-bold mb-2'>
          {t("item_card.overview")}
        </Text>
      ) : null}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() =>
          setLimit((prev) =>
            prev === characterLimit ? text.length : characterLimit,
          )
        }
      >
        <View>
          <Text style={styles.body}>{tc(text, limit)}</Text>
          {text.length > characterLimit && (
            <Text style={styles.toggle}>
              {limit === characterLimit
                ? t("item_card.show_more")
                : t("item_card.show_less")}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  body: {
    color: HillsTheme.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  toggle: {
    color: HillsTheme.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
    opacity: 0.9,
  },
});
