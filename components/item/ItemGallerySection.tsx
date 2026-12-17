import { Ionicons } from "@expo/vector-icons";
import type { Api } from "@jellyfin/sdk";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useAtom } from "jotai";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { SectionHeader } from "@/components/common/SectionHeader";
import { Image } from "@/components/common/ServerImage";
import { HillsTheme } from "@/constants/Colors";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { apiAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { itemImageUrl } from "@/utils/jellyfin/image/itemImageUrl";

const GALLERY_CARD_WIDTH = 216;
const GALLERY_CARD_HEIGHT = Math.round((GALLERY_CARD_WIDTH * 9) / 16);
const GALLERY_CARD_GAP = 10;

export interface GalleryPhoto {
  key: string;
  thumbUrl: string;
  fullUrl: string;
}

export function buildItemGalleryPhotos(
  api: Api | null | undefined,
  item: BaseItemDto | null | undefined,
): GalleryPhoto[] {
  if (!api || !item?.Id) return [];

  const photos: GalleryPhoto[] = [];
  const backdropTags = item.BackdropImageTags ?? [];

  for (let index = 0; index < backdropTags.length; index++) {
    const tag = backdropTags[index];
    if (!tag) continue;
    photos.push({
      key: `backdrop-${item.Id}-${index}`,
      thumbUrl: itemImageUrl(api, item.Id, "Backdrop", {
        imageIndex: index,
        tag,
        maxWidth: 640,
        quality: 86,
      }),
      fullUrl: itemImageUrl(api, item.Id, "Backdrop", {
        imageIndex: index,
        tag,
        maxWidth: 1600,
        quality: 92,
      }),
    });
  }

  if (
    photos.length === 0 &&
    item.ParentBackdropItemId &&
    item.ParentBackdropImageTags?.length
  ) {
    for (let index = 0; index < item.ParentBackdropImageTags.length; index++) {
      const tag = item.ParentBackdropImageTags[index];
      if (!tag) continue;
      photos.push({
        key: `parent-backdrop-${item.ParentBackdropItemId}-${index}`,
        thumbUrl: itemImageUrl(api, item.ParentBackdropItemId, "Backdrop", {
          imageIndex: index,
          tag,
          maxWidth: 640,
          quality: 86,
        }),
        fullUrl: itemImageUrl(api, item.ParentBackdropItemId, "Backdrop", {
          imageIndex: index,
          tag,
          maxWidth: 1600,
          quality: 92,
        }),
      });
    }
  }

  if (item.ImageTags?.Thumb) {
    photos.push({
      key: `thumb-${item.Id}`,
      thumbUrl: itemImageUrl(api, item.Id, "Thumb", {
        tag: item.ImageTags.Thumb,
        maxWidth: 640,
        quality: 86,
      }),
      fullUrl: itemImageUrl(api, item.Id, "Thumb", {
        tag: item.ImageTags.Thumb,
        maxWidth: 1600,
        quality: 92,
      }),
    });
  }

  return photos;
}

interface Props {
  item: BaseItemDto;
}

export const ItemGallerySection: React.FC<Props> = ({ item }) => {
  const [api] = useAtom(apiAtom);
  const isOffline = useOfflineMode();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [previewPhoto, setPreviewPhoto] = useState<GalleryPhoto | null>(null);

  const photos = useMemo(
    () => (isOffline ? [] : buildItemGalleryPhotos(api, item)),
    [api, isOffline, item],
  );

  if (photos.length === 0) return null;

  return (
    <View testID='item-gallery-section' style={styles.section}>
      <SectionHeader title={t("item_card.details.gallery")} />
      <FlatList
        data={photos}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(photo) => photo.key}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => (
          <View style={{ width: GALLERY_CARD_GAP }} />
        )}
        renderItem={({ item: photo, index }) => (
          <TouchableOpacity
            testID={`item-gallery-photo-${index}`}
            activeOpacity={0.85}
            onPress={() => setPreviewPhoto(photo)}
            style={styles.photoCard}
          >
            <Image
              source={{ uri: photo.thumbUrl }}
              style={styles.photoImage}
              contentFit='cover'
            />
          </TouchableOpacity>
        )}
      />

      <Modal
        visible={Boolean(previewPhoto)}
        transparent
        animationType='fade'
        onRequestClose={() => setPreviewPhoto(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            testID='item-gallery-close'
            accessibilityRole='button'
            accessibilityLabel={t("common.close")}
            onPress={() => setPreviewPhoto(null)}
            style={[styles.closeButton, { top: insets.top + 12 }]}
          >
            <Ionicons name='close' size={22} color='#FFFFFF' />
          </Pressable>
          {previewPhoto ? (
            <Image
              source={{ uri: previewPhoto.fullUrl }}
              style={styles.previewImage}
              contentFit='contain'
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    marginTop: 14,
  },
  listContent: {
    paddingHorizontal: 16,
  },
  photoCard: {
    width: GALLERY_CARD_WIDTH,
    height: GALLERY_CARD_HEIGHT,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
  },
  photoImage: {
    width: "100%",
    height: "100%",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.94)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeButton: {
    position: "absolute",
    right: 16,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImage: {
    width: "100%",
    height: "80%",
  },
});
