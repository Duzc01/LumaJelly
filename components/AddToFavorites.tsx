import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { useTranslation } from "react-i18next";
import { HeaderButton } from "@/components/common/HeaderButton";
import { HeaderIcon } from "@/components/common/HeaderIcon";
import { Colors } from "@/constants/Colors";
import { useFavorite } from "@/hooks/useFavorite";

export const AddToFavorites = ({ item }: { item: BaseItemDto }) => {
  const { t } = useTranslation();
  const { isFavorite, toggleFavorite } = useFavorite(item, "detail");

  return (
    <HeaderButton
      accessibilityRole='button'
      accessibilityLabel={t(
        isFavorite
          ? "music.track_options.remove_from_favorites"
          : "music.track_options.add_to_favorites",
      )}
      accessibilityState={{ selected: !!isFavorite }}
      onPress={toggleFavorite}
    >
      <HeaderIcon
        name={isFavorite ? "favorited" : "favorite"}
        tintColor={isFavorite ? Colors.favorite : "white"}
      />
    </HeaderButton>
  );
};
