import { useEffect } from "react";
import { interactionEngine } from "../engine/interactionEngine";
import {
  selectEffectiveReducedMotion,
  useInteractionStore,
} from "../../../stores/useInteractionStore";

export function useReducedMotionPreference(): boolean {
  const reducedMotion = useInteractionStore(selectEffectiveReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    interactionEngine.setSystemReducedMotion(mediaQuery.matches);

    const onChange = (event: MediaQueryListEvent) => {
      interactionEngine.setSystemReducedMotion(event.matches);
    };

    mediaQuery.addEventListener("change", onChange);
    return () => {
      mediaQuery.removeEventListener("change", onChange);
    };
  }, []);

  return reducedMotion;
}
