import { useAtomValue } from "jotai";
import { useCallback, useEffect } from "react";
import { TVSubtitlePanel } from "@/components/tv/TVSubtitlePanel";
import type { Track } from "@/components/video-player/controls/types";
import useRouter from "@/hooks/useAppRouter";
import { tvSubtitleModalAtom } from "@/utils/atoms/tvSubtitleModal";
import { store } from "@/utils/store";

export default function TVSubtitleModal() {
  const router = useRouter();
  const modalState = useAtomValue(tvSubtitleModalAtom);
  const clear = useCallback(() => store.set(tvSubtitleModalAtom, null), []);
  useEffect(() => clear, [clear]);

  return (
    <TVSubtitlePanel
      modalState={modalState}
      onClose={() => {
        clear();
        router.back();
      }}
      onTracksChange={(subtitleTracks: Track[]) => {
        store.set(tvSubtitleModalAtom, (current) =>
          current ? { ...current, subtitleTracks } : null,
        );
      }}
    />
  );
}
