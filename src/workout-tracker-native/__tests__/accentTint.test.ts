/**
 * accentTint is the pale fill behind accent-colored text on secondary buttons
 * (the template and day Log buttons). A stronger tint looks nicer and fails:
 * at 12% Blue in dark mode drops to 4.07:1. This holds every preset at 4.5:1.
 */
// jest.setup.ts mocks ThemeContext; these are the real palettes
const { ACCENT_PRESETS, buildColors } = jest.requireActual('../context/ThemeContext');

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(['light', 'dark'] as const)('accent text on the accent tint in %s mode', mode => {
  const presets: { name: string }[] = ACCENT_PRESETS;
  it.each(presets)('$name reads at 4.5:1', preset => {
    const colors = buildColors(mode, preset);
    expect(colors.accentTint).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrast(colors.accent, colors.accentTint)).toBeGreaterThanOrEqual(4.5);
  });
});
