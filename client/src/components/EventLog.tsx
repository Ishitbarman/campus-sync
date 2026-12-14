import { useEffect, useRef } from 'react';
import type { TransferEvent } from '../types';

export function EventLog({ events, cursor, onSeek }: { events: TransferEvent[]; cursor: number; onSeek: (to: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const box = list.current;
    const row = box?.children[cursor - 1] as HTMLElement | undefined;
    if (!box || !row) return;
    box.scrollTop = cursor >= events.length ? 0 : row.offsetTop - box.clientHeight / 2;
  }, [cursor, events]);

  return (
    <ol className="event-log" ref={list}>
      {events.map((e, i) => (
        <li key={e.id} className={`${e.kind}${i === cursor - 1 ? ' current' : ''}${i >= cursor ? ' future' : ''}`} onClick={() => onSeek(i + 1)}>
          <time>{e.t} ms</time>
          <b>{e.actor}</b>
          <span>{e.note}</span>
        </li>
      ))}
    </ol>
  );
}
