// Unit tests for the pure workspace helpers. Node 24 runs the .ts file directly.
//   npm run test:unit
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DIVISION_CODE,
  brandThemeCss,
  divisionColor,
  hexToHsl,
  newDivisionId,
  nextOrganizationId,
  nextProjectNumber,
  projectNumberSeries,
} from '../../src/lib/workspace.ts';

describe('projectNumberSeries', () => {
  it('names the shared counter and formats the reserved number', () => {
    const bld = projectNumberSeries(['PRJ-BLD-004', 'PRJ-ENG-009'], 'BLD');
    assert.equal(bld.counterKey, 'projects-BLD');
    assert.equal(bld.highest, 4);
    assert.equal(bld.format(5), 'PRJ-BLD-005');
    const none = projectNumberSeries(['PRJ-012'], '');
    assert.equal(none.counterKey, 'projects');
    assert.equal(none.highest, 12);
    assert.equal(none.format(13), 'PRJ-013');
  });
});

describe('nextProjectNumber', () => {
  it('starts each division series at 001', () => {
    assert.equal(nextProjectNumber([], 'BLD'), 'PRJ-BLD-001');
  });

  it('continues from the highest number in the same series', () => {
    const existing = ['PRJ-BLD-001', 'PRJ-BLD-004', 'PRJ-ENG-009', undefined];
    assert.equal(nextProjectNumber(existing, 'BLD'), 'PRJ-BLD-005');
    assert.equal(nextProjectNumber(existing, 'ENG'), 'PRJ-ENG-010');
  });

  it('uses PRJ-NNN when there is no division', () => {
    assert.equal(nextProjectNumber(['PRJ-BLD-007'], undefined), 'PRJ-001');
    assert.equal(nextProjectNumber(['PRJ-001', 'PRJ-012'], ''), 'PRJ-013');
  });

  it('keeps legacy series valid (migrated GPT / SDE codes)', () => {
    assert.equal(nextProjectNumber(['PRJ-GPT-041'], 'GPT'), 'PRJ-GPT-042');
  });

  it('grows past 999 without truncating', () => {
    assert.equal(nextProjectNumber(['PRJ-999'], undefined), 'PRJ-1000');
  });
});

describe('nextOrganizationId', () => {
  it('uses up to three initials of the client name', () => {
    assert.equal(nextOrganizationId('Acme Facilities LLC', []), 'ORG-AFL-001');
    assert.equal(nextOrganizationId('noor', []), 'ORG-N-001');
  });

  it('counts past the highest existing id with the same initials', () => {
    assert.equal(nextOrganizationId('Acme Facilities LLC', ['ORG-AFL-001', 'ORG-AFL-003', 'ORG-XYZ-009']), 'ORG-AFL-004');
  });

  it('ignores punctuation and extra spaces', () => {
    assert.equal(nextOrganizationId('  Al-Futtaim   & Sons ', []), 'ORG-AS-001');
  });

  it('falls back to CL when the name has no letters', () => {
    assert.equal(nextOrganizationId('123', []), 'ORG-CL-001');
  });
});

describe('hexToHsl', () => {
  it('converts a hex colour to the "H S% L%" form the theme variables use', () => {
    assert.equal(hexToHsl('#16a34a'), '142 76% 36%');
    assert.equal(hexToHsl('#2563EB'), '221 83% 53%');
    assert.equal(hexToHsl('#000000'), '0 0% 0%');
    assert.equal(hexToHsl('#fff'), '0 0% 100%');
  });

  it('returns null for anything that is not a hex colour', () => {
    assert.equal(hexToHsl(''), null);
    assert.equal(hexToHsl('green'), null);
    assert.equal(hexToHsl('#12345'), null);
    assert.equal(hexToHsl(undefined), null);
  });
});

// WCAG contrast between two "H S% L%" colours.
const hslToRgb = (hsl) => {
  const [h, s, l] = hsl.replace(/%/g, '').split(' ').map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n) => { const k = (n + h / 30) % 12; return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
};
const luminance = (hsl) => {
  const c = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = hslToRgb(hsl).map(c);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const varOf = (css, mode, name) => {
  const body = css.split(mode === 'light' ? ':root' : '.dark')[1].split('}')[0];
  return body.match(new RegExp(`${name}: ([^;]+);`))?.[1];
};
const WHITE = '0 0% 100%';

describe('brandThemeCss', () => {
  it('re-hues the light and dark themes to the brand colour', () => {
    const css = brandThemeCss('#2563eb');
    assert.match(varOf(css, 'light', '--primary'), /^221 83% /);
    assert.equal(varOf(css, 'light', '--border'), '221 12% 84%');
    assert.equal(varOf(css, 'dark', '--background'), '221 30% 8%');
    assert.match(varOf(css, 'dark', '--primary'), /^221 83% /);
  });

  for (const hex of ['#2563eb', '#fde047', '#22d3ee', '#0b1d3a', '#ff0000', '#00ff00', '#0000ff', '#a855f7']) {
    it(`keeps buttons and links readable for brand colour ${hex}`, () => {
      const css = brandThemeCss(hex);
      // Light: white text on the button (the same colour is used for links on the page).
      assert.ok(contrast(WHITE, varOf(css, 'light', '--primary')) >= 4.5, 'light button');
      // Dark: dark text on the button, and the colour as link text on dark cards.
      assert.ok(contrast(varOf(css, 'dark', '--primary-foreground'), varOf(css, 'dark', '--primary')) >= 4.5, 'dark button');
      assert.ok(contrast(varOf(css, 'dark', '--primary'), varOf(css, 'dark', '--card')) >= 4.5, 'dark link');
      // The selected menu item, in both modes.
      for (const mode of ['light', 'dark']) {
        assert.ok(contrast(varOf(css, mode, '--sidebar-primary-foreground'), varOf(css, mode, '--sidebar-primary')) >= 4.5, `${mode} menu`);
      }
    });
  }

  it('never touches the semantic success colour', () => {
    assert.doesNotMatch(brandThemeCss('#2563eb'), /--success/);
  });

  it('returns empty CSS for an invalid colour (keeps the default theme)', () => {
    assert.equal(brandThemeCss('nope'), '');
    assert.equal(brandThemeCss(undefined), '');
  });
});

describe('divisions', () => {
  it('codes are 2-4 uppercase letters', () => {
    assert.ok(DIVISION_CODE.test('BLD'));
    assert.ok(DIVISION_CODE.test('GPT'));
    assert.ok(!DIVISION_CODE.test('b'));
    assert.ok(!DIVISION_CODE.test('ABCDE'));
    assert.ok(!DIVISION_CODE.test('A1'));
  });

  it('colours cycle through a fixed palette', () => {
    assert.equal(typeof divisionColor(0), 'string');
    assert.notEqual(divisionColor(0), divisionColor(1));
    assert.equal(divisionColor(0), divisionColor(100 * 6));
  });

  it('ids are unique', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newDivisionId()));
    assert.equal(ids.size, 50);
  });
});
