/**
 * Test stand-in for the detected hardware (T81): `VIDTSX_FAKE_HARDWARE=<vramGB>,<ramGB>`
 * makes the fit checks grade a machine of that size, so a driver can open the
 * AI Models screen as a machine under a model's floors. Honoured only in a dev
 * (unpackaged) app; anything malformed is ignored.
 */
export interface FakeHardware {
  vramGB: number | null;
  ramGB: number | null;
}

function parseGB(text: string | undefined): number | null | undefined {
  const t = (text ?? '').trim();
  if (t === '' || t === 'null') return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n <= 1024 ? n : undefined;
}

export function parseFakeHardware(value: string | undefined, packaged: boolean): FakeHardware | null {
  if (packaged || !value) return null;
  const parts = value.split(',');
  if (parts.length !== 2) return null;
  const vramGB = parseGB(parts[0]);
  const ramGB = parseGB(parts[1]);
  if (vramGB === undefined || ramGB === undefined) return null;
  return { vramGB, ramGB };
}
