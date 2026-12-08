export interface ColorBandInfo {
  name: string;
  hex: string;
  digit: number | null;
  multiplier: number | null;
  tolerance: string | null;
}

export const EIA_COLOR_TABLE: ColorBandInfo[] = [
  { name: 'Black', hex: '#18181b', digit: 0, multiplier: 1, tolerance: null },
  { name: 'Brown', hex: '#78350f', digit: 1, multiplier: 10, tolerance: '±1%' },
  { name: 'Red', hex: '#dc2626', digit: 2, multiplier: 100, tolerance: '±2%' },
  { name: 'Orange', hex: '#ea580c', digit: 3, multiplier: 1e3, tolerance: null },
  { name: 'Yellow', hex: '#eab308', digit: 4, multiplier: 1e4, tolerance: null },
  { name: 'Green', hex: '#16a34a', digit: 5, multiplier: 1e5, tolerance: '±0.5%' },
  { name: 'Blue', hex: '#2563eb', digit: 6, multiplier: 1e6, tolerance: '±0.25%' },
  { name: 'Violet', hex: '#7c3aed', digit: 7, multiplier: 1e7, tolerance: '±0.1%' },
  { name: 'Grey', hex: '#64748b', digit: 8, multiplier: null, tolerance: null },
  { name: 'White', hex: '#f8fafc', digit: 9, multiplier: null, tolerance: null },
  { name: 'Gold', hex: '#ca8a04', digit: null, multiplier: 0.1, tolerance: '±5%' },
  { name: 'Silver', hex: '#94a3b8', digit: null, multiplier: 0.01, tolerance: '±10%' },
];

/**
 * Encodes a resistance in Ohms into 4-band EIA colour hex values (band1, band2, mult, tol).
 */
export function getResistorColorBands(ohms: number, tolerance: '5%' | '1%' = '5%'): [string, string, string, string] {
  const safe = Math.max(1, ohms);
  const exp = Math.floor(Math.log10(safe));
  const scaled = Math.round(safe / Math.pow(10, exp - 1));
  const d1 = Math.min(9, Math.max(0, Math.floor(scaled / 10)));
  const d2 = Math.min(9, Math.max(0, scaled % 10));
  const multExp = exp - 1;

  const b1 = EIA_COLOR_TABLE[d1]?.hex ?? '#78350f';
  const b2 = EIA_COLOR_TABLE[d2]?.hex ?? '#18181b';

  let b3 = '#18181b';
  if (multExp === -1) b3 = '#ca8a04'; // Gold
  else if (multExp === -2) b3 = '#94a3b8'; // Silver
  else if (multExp >= 0 && multExp <= 7) b3 = EIA_COLOR_TABLE[multExp].hex;

  const b4 = tolerance === '1%' ? '#78350f' : '#ca8a04';
  return [b1, b2, b3, b4];
}

export function decodeResistorBands(d1: number, d2: number, multExp: number): number {
  return (10 * d1 + d2) * Math.pow(10, multExp);
}

export function getCapacitor3DigitCode(farads: number): string {
  const pf = Math.round(farads * 1e12);
  if (pf < 100) return `${pf}`;
  const exp = Math.floor(Math.log10(pf)) - 1;
  const sig = Math.round(pf / Math.pow(10, exp));
  return `${sig}${exp}`;
}

export function formatResistance(ohms: number): string {
  if (!Number.isFinite(ohms)) return '∞ Ω';
  const abs = Math.abs(ohms);
  if (abs >= 1e6) return `${(ohms / 1e6).toFixed(abs >= 1e7 ? 1 : 2)} MΩ`;
  if (abs >= 1e3) return `${(ohms / 1e3).toFixed(abs >= 1e4 ? 1 : 2).replace(/\.00$/, '')} kΩ`;
  return `${ohms.toFixed(abs < 10 ? 1 : 0)} Ω`;
}

export function formatCapacitance(farads: number): string {
  const abs = Math.abs(farads);
  if (abs >= 1e-3) return `${(farads * 1e3).toFixed(2)} mF`;
  if (abs >= 1e-6) return `${(farads * 1e6).toFixed(abs >= 1e-4 ? 0 : 2).replace(/\.00$/, '')} µF`;
  if (abs >= 1e-9) return `${(farads * 1e9).toFixed(1).replace(/\.0$/, '')} nF`;
  return `${(farads * 1e12).toFixed(0)} pF`;
}

export function formatInductance(henries: number): string {
  const abs = Math.abs(henries);
  if (abs >= 1) return `${henries.toFixed(2)} H`;
  if (abs >= 1e-3) return `${(henries * 1e3).toFixed(1).replace(/\.0$/, '')} mH`;
  return `${(henries * 1e6).toFixed(0)} µH`;
}

export function formatCurrent(amps: number): string {
  const abs = Math.abs(amps);
  if (abs >= 1) return `${amps.toFixed(3)} A`;
  if (abs >= 1e-3) return `${(amps * 1e3).toFixed(2)} mA`;
  if (abs >= 1e-6) return `${(amps * 1e6).toFixed(2)} µA`;
  return `${(amps * 1e9).toFixed(1)} nA`;
}

export function formatVoltage(volts: number): string {
  const abs = Math.abs(volts);
  if (abs >= 1 || abs === 0) return `${volts.toFixed(3)} V`;
  if (abs >= 1e-3) return `${(volts * 1e3).toFixed(1)} mV`;
  return `${(volts * 1e6).toFixed(1)} µV`;
}

export function formatFrequency(hz: number): string {
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(2)} MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(2).replace(/\.00$/, '')} kHz`;
  return `${hz.toFixed(1).replace(/\.0$/, '')} Hz`;
}
