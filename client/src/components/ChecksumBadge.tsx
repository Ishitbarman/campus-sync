import { ShieldCheckIcon } from './Icons';

export function ChecksumBadge({ ok, detailed = false }: { ok: boolean; detailed?: boolean }) {
  return (
    <span className={`badge ${ok ? 'good' : 'bad'}`}>
      {ok ? <ShieldCheckIcon width={16} height={16} /> : <span aria-hidden="true">✕</span>}
      {ok
        ? detailed
          ? 'Transfer verified, SHA-256 matches'
          : 'Verified · SHA-256'
        : 'Checksum failed'}
    </span>
  );
}
