import { useAtomValue } from "jotai";
import { useCallback, useEffect } from "react";
import { TVOptionPanel } from "@/components/tv/TVOptionPanel";
import useRouter from "@/hooks/useAppRouter";
import { tvOptionModalAtom } from "@/utils/atoms/tvOptionModal";
import { store } from "@/utils/store";

export default function TVOptionModal() {
  const router = useRouter();
  const modalState = useAtomValue(tvOptionModalAtom);
  const clear = useCallback(() => store.set(tvOptionModalAtom, null), []);
  useEffect(() => clear, [clear]);

  return (
    <TVOptionPanel
      modalState={modalState}
      onClose={() => {
        clear();
        router.back();
      }}
    />
  );
}
