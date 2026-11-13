export const defaults = {waveform:'sine',frequency:440,frequencyEnd:110,release:0.3,volume:0.4};
export function readPatch(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const patch = {...defaults};
  if (['sine','square','triangle','sawtooth','noise'].includes(p.get('waveform'))) patch.waveform = p.get('waveform');
  for (const [key,min,max] of [['frequency',20,2000],['frequencyEnd',20,2000],['release',0.05,2],['volume',0,1]]) {
    const raw = p.get(key);
    const value = Number(raw);
    if (raw !== null && raw.trim() !== '' && Number.isFinite(value)) {
      patch[key] = Math.min(max, Math.max(min, value));
    }
  }
  return patch;
}
