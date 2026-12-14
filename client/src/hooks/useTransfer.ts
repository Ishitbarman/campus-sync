import { useEffect, useRef, useState } from 'react';
import { startTransfer } from '../api';
import type { Summary, TransferEvent } from '../types';

export interface Live {
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  id: string | null;
  events: TransferEvent[];
  summary: Summary | null;
  queue: number;
  error: string | null;
}

const IDLE: Live = { status: 'idle', id: null, events: [], summary: null, queue: 0, error: null };

/** Uploads a file and follows its event stream. */
export function useTransfer() {
  const [live, setLive] = useState<Live>(IDLE);
  const source = useRef<EventSource | null>(null);
  useEffect(() => () => source.current?.close(), []);

  async function start(form: FormData) {
    source.current?.close();
    setLive({ ...IDLE, status: 'running' });
    try {
      const { id } = await startTransfer(form);
      const stream = new EventSource(`/api/transfers/${id}/stream`);
      source.current = stream;
      setLive((l) => ({ ...l, id }));
      const on = (type: string, handle: (data: any) => void) =>
        stream.addEventListener(type, (message) => handle(JSON.parse((message as MessageEvent).data)));
      on('event', (event: TransferEvent) => setLive((l) => ({ ...l, events: [...l.events, event] })));
      on('queue', ({ position }) => setLive((l) => ({ ...l, queue: position, status: position > 0 ? 'queued' : 'running' })));
      on('failed', ({ message }) => setLive((l) => ({ ...l, error: message, status: 'failed' })));
      on('summary', (summary: Summary) => {
        stream.close();
        setLive((l) => ({ ...l, summary, status: l.error ? 'failed' : 'done' }));
      });
      stream.onerror = () => {
        stream.close();
        setLive((l) => (l.summary ? l : { ...l, status: 'failed', error: l.error ?? 'Lost the connection to the server' }));
      };
    } catch (error) {
      setLive({ ...IDLE, status: 'failed', error: (error as Error).message });
    }
  }

  return { live, start };
}
