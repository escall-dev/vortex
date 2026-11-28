import { useEffect, useState } from "react";

export function formatLocalTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function useClock(active: boolean): string {
  const [time, setTime] = useState<string>(() => formatLocalTime(new Date()));

  useEffect(() => {
    if (!active) return;

    setTime(formatLocalTime(new Date()));
    const interval = window.setInterval(() => {
      setTime(formatLocalTime(new Date()));
    }, 15_000);

    return () => {
      window.clearInterval(interval);
    };
  }, [active]);

  return time;
}
