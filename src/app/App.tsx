import { useEffect } from "react";
import { CompactView } from "../components/island/CompactView";
import { IslandContainer } from "../components/island/IslandContainer";
import { useClock } from "../hooks/useClock";
import { useSimulatedActivity } from "../hooks/useSimulatedActivity";
import { subscribeToVisibilityChanges } from "../services/events/islandEvents";
import { windowService } from "../services/native/windowService";
import { useIslandStore } from "../stores/useIslandStore";

export function App() {
  const visible = useIslandStore((state) => state.visible);
  const setVisible = useIslandStore((state) => state.setVisible);
  const setStatus = useIslandStore((state) => state.setStatus);

  useEffect(() => {
    let active = true;

    void windowService.getIslandStatus().then((status) => {
      if (active) {
        setStatus(status);
      }
    });

    const unsubscribe = subscribeToVisibilityChanges((payload) => {
      if (active) {
        setVisible(payload.visible);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [setStatus, setVisible]);

  const time = useClock(visible);
  const activity = useSimulatedActivity(visible);

  return (
    <IslandContainer visible={visible}>
      <CompactView time={time} activity={activity} active={visible} />
    </IslandContainer>
  );
}

export default App;
