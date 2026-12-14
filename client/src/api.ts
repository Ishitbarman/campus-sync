import type { Attendance, HistoryItem, Preset, Summary, TransferEvent } from './types';

async function json<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

export const getHistory = () => fetch('/api/transfers').then((r) => json<HistoryItem[]>(r));
export const getPresets = () => fetch('/api/presets').then((r) => json<Preset[]>(r));
export const getAttendance = (id: string) => fetch(`/api/attendance/${id}`).then((r) => json<Attendance>(r));
export const getTransfer = (id: string) =>
  fetch(`/api/transfers/${id}`).then((r) => json<{ summary: Summary | null; events: TransferEvent[] }>(r));
export const startTransfer = (form: FormData) =>
  fetch('/api/transfers', { method: 'POST', body: form }).then((r) => json<{ id: string }>(r));
export const runCompare = <T>(form: FormData) => fetch('/api/compare', { method: 'POST', body: form }).then((r) => json<T>(r));

export async function loadSample(id: 'attendance' | 'lecture'): Promise<File> {
  const response = await fetch(`/api/samples/${id}`);
  if (!response.ok) await json(response);
  const name = id === 'attendance' ? 'attendance_10_frames.csv' : 'lecture_demo.mp4';
  return new File([await response.blob()], name);
}
