import { DEFAULTS } from './session.js';

export class BadRequest extends Error {
  status = 400;
}

const given = (v) => v !== undefined && v !== null && v !== '';

function number(body, key, { min, max, integer = true }) {
  if (!given(body[key])) return DEFAULTS[key];
  const n = Number(body[key]);
  if (!Number.isFinite(n) || (integer && !Number.isInteger(n)) || n < min || n > max) {
    throw new BadRequest(`${key} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}`);
  }
  return n;
}

function oneOf(body, key, allowed, fallback) {
  const value = given(body[key]) ? body[key] : fallback;
  if (!allowed.includes(value)) throw new BadRequest(`${key} must be one of: ${allowed.join(', ')}`);
  return value;
}

export function numberList(value, key) {
  if (!given(value)) return [];
  return String(value).split(',').map((part) => {
    const n = Number(part.trim());
    if (part.trim() === '' || !Number.isInteger(n) || n < 1) throw new BadRequest(`${key} must be a comma list of positive whole numbers`);
    return n;
  });
}

export function transferOptions(body) {
  const options = {
    kind: oneOf(body, 'kind', ['attendance', 'lecture', 'other'], 'other'),
    protocol: oneOf(body, 'protocol', ['gbn', 'sr'], 'gbn'),
    mode: oneOf(body, 'mode', ['demo10', 'auto'], 'auto'),
    windowSize: number(body, 'windowSize', { min: 1, max: 16 }),
    delayMs: number(body, 'delayMs', { min: 0, max: 400 }),
    timeoutMs: number(body, 'timeoutMs', { min: 100, max: 5000 }),
    lossPercent: number(body, 'lossPercent', { min: 0, max: 50, integer: false }),
    seed: number(body, 'seed', { min: 0, max: 1e9 }),
    loseData: numberList(body.loseData, 'loseData'),
    loseAcks: numberList(body.loseAcks, 'loseAcks'),
  };
  if (options.timeoutMs < 2 * options.delayMs + 50) {
    throw new BadRequest(`timeoutMs must be at least ${2 * options.delayMs + 50} (the round trip plus 50 ms)`);
  }
  return options;
}

export function compareOptions(body) {
  let losses = body.losses ?? [0, 5, 10, 20];
  if (typeof losses === 'string') losses = losses.replace(/[[\]\s]/g, '').split(',');
  if (!Array.isArray(losses) || losses.length < 1 || losses.length > 6) throw new BadRequest('losses must list 1 to 6 loss rates');
  losses = losses.map((value) => {
    const n = Number(value);
    if (value === '' || !Number.isFinite(n) || n < 0 || n > 50) throw new BadRequest('each loss rate must be from 0 to 50');
    return n;
  });
  return {
    losses,
    seed: number(body, 'seed', { min: 0, max: 1e9 }),
    windowSize: number(body, 'windowSize', { min: 1, max: 16 }),
    mode: oneOf(body, 'mode', ['demo10', 'auto'], 'demo10'),
  };
}
