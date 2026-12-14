import { useEffect, useState } from 'react';
import type { TransferEvent } from '../types';

/** Cursor = how many events are shown. Starts at the end; Play restarts from the beginning. */
export function useReplay(events: TransferEvent[]) {
  const [cursor, setCursor] = useState(events.length);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  useEffect(() => { setCursor(events.length); setPlaying(false); }, [events]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= events.length) { setPlaying(false); return; }
    const gap = cursor === 0 ? 0 : events[cursor].t - events[cursor - 1].t;
    const timer = setTimeout(() => setCursor((c) => c + 1), Math.min(900, Math.max(60, gap * 3)) / speed);
    return () => clearTimeout(timer);
  }, [playing, cursor, speed, events]);

  return {
    cursor,
    playing,
    speed,
    setSpeed,
    toggle() {
      if (!playing && cursor >= events.length) setCursor(0);
      setPlaying(!playing);
    },
    seek(to: number) {
      setPlaying(false);
      setCursor(Math.min(events.length, Math.max(0, to)));
    },
  };
}
