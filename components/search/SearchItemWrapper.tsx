import { FlashList } from "@shopify/flash-list";
import { useAtom } from "jotai";
import type React from "react";
import type { PropsWithChildren } from "react";
import { View } from "react-native";
import { HillsTheme } from "@/constants/Colors";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { Text } from "../common/Text";

type SearchItemWrapperProps<T> = {
  items?: T[];
  renderItem: (item: any) => React.ReactElement | null;
  header?: string;
  onEndReached?: (() => void) | null | undefined;
};

export const SearchItemWrapper = <T,>({
  items,
  renderItem,
  header,
  onEndReached,
}: PropsWithChildren<SearchItemWrapperProps<T>>) => {
  const [_api] = useAtom(apiAtom);
  const [_user] = useAtom(userAtom);

  if (!items || items.length === 0) return null;

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          marginBottom: 8,
          marginTop: 4,
        }}
      >
        <Text
          style={{
            fontSize: 17,
            fontWeight: "700",
            color: HillsTheme.textPrimary,
          }}
        >
          {header}
        </Text>
        <Text
          style={{
            fontSize: 12,
            fontWeight: "600",
            color: HillsTheme.textMuted,
            fontVariant: ["tabular-nums"],
          }}
        >
          {items.length}
        </Text>
      </View>
      <FlashList
        horizontal
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 8,
        }}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, index) => index.toString()}
        data={items}
        onEndReachedThreshold={1}
        onEndReached={onEndReached}
        renderItem={({ item }) => (item ? renderItem(item) : null)}
      />
    </>
  );
};
