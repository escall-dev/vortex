import { useEffect } from "react";
import { mediaService } from "../services/native/mediaService";
import { useWidgetsStore } from "../stores/useWidgetsStore";

export function useMediaSync(active: boolean): void {
  const setLiveMedia = useWidgetsStore((s) => s.setLiveMedia);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let inFlight = false;

    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const session = await mediaService.getMediaSession();
        if (!cancelled) {
          setLiveMedia(session);
        }
      } catch {
        // Ignore transient GSMTC query errors
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const id = window.setInterval(() => {
      void poll();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [active, setLiveMedia]);
}
