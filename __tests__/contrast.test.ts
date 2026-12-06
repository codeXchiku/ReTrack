import { darkPalette, lightPalette } from '@/core/theme';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const linearize = (channel: number): number =>
    channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;

  return (
    0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
  );
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG palette contrast compliance', () => {
  const palettes = [
    { name: 'dark', palette: darkPalette },
    { name: 'light', palette: lightPalette },
  ] as const;

  it.each(palettes)(
    '$name theme body text and muted text on background/surface meet >= 4.5:1',
    ({ palette }) => {
      expect(contrastRatio(palette.text, palette.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.text, palette.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.textMuted, palette.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.textMuted, palette.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.textMuted, palette.surfaceAlt)).toBeGreaterThanOrEqual(3.0);
    },
  );

  it.each(palettes)(
    '$name theme onPrimary on primary meets >= 4.5:1',
    ({ palette }) => {
      expect(contrastRatio(palette.onPrimary, palette.primary)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(palettes)(
    '$name theme semantic colors (danger, success) meet large-text >= 3.0:1 on background/surface',
    ({ name, palette }) => {
      expect(contrastRatio(palette.danger, palette.background)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(palette.danger, palette.surface)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(palette.success, palette.background)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(palette.success, palette.surface)).toBeGreaterThanOrEqual(3.0);

      if (name === 'light') {
        expect(contrastRatio(palette.danger, palette.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.danger, palette.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.success, palette.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.success, palette.surface)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
