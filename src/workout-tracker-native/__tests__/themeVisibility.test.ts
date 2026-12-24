/**
 * Skeleton blocks and the paused-timer triangle have no text to carry them, so a
 * tone that matches what's behind it leaves an empty screen.
 */
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import React from 'react';
import { Bone } from '../components/Skeleton';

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

describe.each(['light', 'dark'] as const)('%s mode', mode => {
  it.each(['background', 'surface'])('skeleton blocks show on the %s', on => {
    const colors = buildColors(mode, ACCENT_PRESETS[0]);
    expect(contrast(colors.skeleton, colors[on])).toBeGreaterThanOrEqual(1.4);
  });

  // The placeholder also labels empty pickers ("Select template"), so it is held to text contrast
  it.each(['background', 'surface'])('placeholder text reads at 4.5:1 on the %s', on => {
    const colors = buildColors(mode, ACCENT_PRESETS[0]);
    expect(contrast(colors.placeholder, colors[on])).toBeGreaterThanOrEqual(4.5);
  });

  it('the muscle diagram outline shows on the card', () => {
    const colors = buildColors(mode, ACCENT_PRESETS[0]);
    expect(contrast(colors.inputBorder, colors.surface)).toBeGreaterThanOrEqual(3);
  });

  it.each(ACCENT_PRESETS as { name: string }[])('the accent, which draws the paused-timer triangle, shows in $name', preset => {
    const colors = buildColors(mode, preset);
    expect(contrast(colors.accent, colors.background)).toBeGreaterThanOrEqual(3);
  });
});

it('draws skeleton blocks in the skeleton tone', () => {
  const tree = render(React.createElement(Bone, { height: 10 })).toJSON() as any;
  // The mocked theme's skeleton color, in jest.setup.ts
  expect(StyleSheet.flatten(tree.props.style).backgroundColor).toBe('#3E3E41');
});
