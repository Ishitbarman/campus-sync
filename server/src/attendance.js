export const DEFAULTER_BELOW = 75;
const HEADER = ['usn', 'name', 'held', 'attended'];

function splitLine(line) {
  const cells = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted && c === '"' && line[i + 1] === '"') { cells[cells.length - 1] += '"'; i += 1; }
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) cells.push('');
    else cells[cells.length - 1] += c;
  }
  return cells.map((cell) => cell.trim());
}

export function parseAttendance(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  const header = splitLine(lines[0] ?? '').map((h) => h.toLowerCase());
  if (HEADER.some((h) => !header.includes(h))) throw new Error('The CSV needs the columns usn,name,held,attended');
  const at = Object.fromEntries(HEADER.map((h) => [h, header.indexOf(h)]));

  const rows = lines.slice(1).map((line, i) => {
    const cells = splitLine(line);
    const held = Number(cells[at.held]);
    const attended = Number(cells[at.attended]);
    if (!cells[at.usn] || !Number.isInteger(held) || !Number.isInteger(attended) || held <= 0 || attended < 0 || attended > held) {
      throw new Error(`Bad attendance row ${i + 2}`);
    }
    const exact = (attended / held) * 100;
    return {
      usn: cells[at.usn], name: cells[at.name], held, attended,
      percentage: Math.round(exact * 10) / 10,
      defaulter: exact < DEFAULTER_BELOW,
    };
  });
  if (rows.length === 0) throw new Error('The CSV has no students');

  const percentages = rows.map((r) => r.percentage);
  return {
    rows,
    stats: {
      students: rows.length,
      defaulters: rows.filter((r) => r.defaulter).length,
      average: Math.round((percentages.reduce((a, b) => a + b, 0) / rows.length) * 10) / 10,
      highest: Math.max(...percentages),
      lowest: Math.min(...percentages),
    },
  };
}
