export type Protocol = 'gbn' | 'sr';
export type Actor = 'sender' | 'link' | 'receiver';
export type Kind =
  | 'SEND' | 'RETX' | 'DATA_RECV' | 'DROP' | 'DISCARD' | 'BUFFER' | 'DELIVER'
  | 'ACK_SEND' | 'ACK_RECV' | 'TIMEOUT' | 'WINDOW';

export interface TransferEvent {
  id: number;
  t: number;
  actor: Actor;
  kind: Kind;
  seq: number | null;
  pkt?: 'DATA' | 'ACK';
  base?: number;
  next?: number;
  note: string;
}

export interface Summary {
  id: string;
  kind: 'attendance' | 'lecture' | 'other';
  fileName: string;
  fileSize: number;
  protocol: Protocol;
  frames: number;
  windowSize: number;
  transmissions: number;
  retransmissions: number;
  retransmittedBytes: number;
  bytesOnWire: number;
  acksSent: number;
  timeouts: number;
  delivered: number;
  inOrder: boolean;
  checksumOk: boolean;
  durationMs: number;
  efficiencyPercent: number;
  link: { delayMs: number; lossPercent: number; seed: number; loseData: number[]; loseAcks: number[] };
}

export interface HistoryItem extends Summary {
  createdAt: string;
  onceOnlyBytes: number;
  error: string | null;
}

export interface Settings {
  windowSize: number;
  delayMs: number;
  timeoutMs: number;
  lossPercent: number;
  seed: number;
  loseData: string;
  loseAcks: string;
}

export interface Preset {
  id: string;
  name: string;
  sample?: 'attendance' | 'lecture';
  values: Record<string, unknown>;
}

export interface Attendance {
  rows: { usn: string; name: string; held: number; attended: number; percentage: number; defaulter: boolean }[];
  stats: { students: number; defaulters: number; average: number; highest: number; lowest: number };
}

export interface CompareRow {
  protocol: Protocol;
  lossPercent: number;
  retransmissions: number;
  retransmittedBytes: number;
  bytesOnWire: number;
  durationMs: number;
  efficiencyPercent: number;
  checksumOk: boolean;
}

export interface CompareResult {
  fileSize: number;
  frames: number;
  windowSize: number;
  seed: number;
  rows: CompareRow[];
}
