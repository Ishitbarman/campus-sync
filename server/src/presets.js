const base = { protocol: 'gbn', mode: 'demo10', windowSize: 4, delayMs: 100, timeoutMs: 800, lossPercent: 0, seed: 1, loseData: [], loseAcks: [] };

export const PRESETS = [
  { id: 'q7', name: 'Q7 Go-Back-N demo', sample: 'attendance', values: { ...base, kind: 'attendance', loseData: [3] } },
  { id: 'q8', name: 'Q8 Selective Repeat demo', sample: 'lecture', values: { ...base, kind: 'lecture', protocol: 'sr', loseData: [5] } },
  { id: 'hostel', name: 'Hostel Wi-Fi (10%)', values: { lossPercent: 10, seed: 7, delayMs: 100, timeoutMs: 800, loseData: [], loseAcks: [] } },
  { id: 'crowded', name: 'Crowded network (25%)', values: { lossPercent: 25, seed: 11, delayMs: 150, timeoutMs: 900, loseData: [], loseAcks: [] } },
  { id: 'good', name: 'Good Wi-Fi (0%)', values: { lossPercent: 0, seed: 1, delayMs: 30, timeoutMs: 500, loseData: [], loseAcks: [] } },
];
