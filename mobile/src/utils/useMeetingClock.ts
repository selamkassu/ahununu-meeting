import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import type { MeetingStatus } from "../types";
import { getMeetingStartTimestamp } from "./permissions";

const MAX_TIMEOUT_MS = 2_147_483_000;

export interface ClockTrackedMeeting {
  date: string | Date;
  startTime: string;
  status?: MeetingStatus | string;
}

/**
 * Maintain a live wall-clock timestamp that refreshes on foreground resume and
 * schedules a boundary wakeup when any upcoming SCHEDULED meeting starts soon.
 */
export function useMeetingClock(
  meetings: (ClockTrackedMeeting | null | undefined)[]
): [number, () => number] {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const refreshNow = useCallback(() => {
    const fresh = Date.now();
    setNowMs(fresh);
    return fresh;
  }, []);

  useEffect(() => {
    const subscription = AppState?.addEventListener?.("change", (state) => {
      if (state === "active") {
        setNowMs(Date.now());
      }
    });
    return () => {
      subscription?.remove?.();
    };
  }, []);

  const nextStartTs = useMemo(() => {
    let soonest: number | null = null;
    for (const m of meetings) {
      if (!m || m.status !== "SCHEDULED") continue;
      const startTs = getMeetingStartTimestamp(m);
      if (startTs !== null && startTs > nowMs) {
        soonest = soonest === null ? startTs : Math.min(soonest, startTs);
      }
    }
    return soonest;
  }, [meetings, nowMs]);

  useEffect(() => {
    if (nextStartTs === null) return;
    const delay = nextStartTs - Date.now();
    if (delay <= 0) {
      setNowMs(Date.now());
      return;
    }
    if (delay > MAX_TIMEOUT_MS) return;
    const timer = setTimeout(() => setNowMs(Date.now()), delay + 250);
    return () => clearTimeout(timer);
  }, [nextStartTs]);

  return [nowMs, refreshNow];
}
