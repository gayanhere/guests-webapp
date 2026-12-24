// phone.test.ts: unit tests for normalisePhone (FR-08-AC3, FR-08-AC4, owner decision
// 2026-12-22: Sri Lankan mobiles plus overseas numbers starting with "+").
//
// Selenium/Java comparison: plain JUnit/TestNG tests of one method, with data tables
// (like a TestNG @DataProvider): each row is one typed number and the expected result.
//
// All numbers are made up (test strategy section 7). The overseas examples use ranges that
// countries reserve for films and testing (Australia 0491 570 xxx, North America 555-01xx), so
// they belong to nobody.

import { describe, expect, it } from 'vitest';
import { normalisePhone } from './phone';

describe('normalisePhone', () => {
  // ---- FR-08-AC3: every way of writing the same Sri Lankan mobile gives one standard form ----
  it.each([
    // The four forms named in the requirement.
    ['0771234567', 'the usual 10-digit form'],
    ['077 123 4567', 'with spaces'],
    ['+94771234567', 'already standard'],
    ['94771234567', 'country code without +'],
    // Other common ways of writing it.
    ['077-123-4567', 'with hyphens'],
    ['(077) 123 4567', 'with brackets'],
    ['077.123.4567', 'with dots'],
    ['+94 77 123 4567', 'standard with spaces'],
    ['0094771234567', '00 instead of +'],
    ['771234567', 'leading 0 lost (Excel)'],
    ['  0771234567  ', 'spaces around it'],
    ['077\u00a0123\u00a04567', 'non-breaking spaces (pasted from a phone)'],
  ])('FR-08-AC3 "%s" (%s) becomes +94771234567', (typed) => {
    // Act + Assert
    expect(normalisePhone(typed)).toEqual({ kind: 'ok', e164: '+94771234567' });
  });

  it('FR-08-AC3 every Sri Lankan mobile prefix (070 to 079) is accepted', () => {
    // Arrange + Act + Assert: 070xxxxxxx ... 079xxxxxxx all become +9470... +9479...
    for (let digit = 0; digit <= 9; digit++) {
      expect(normalisePhone(`07${digit}1234567`)).toEqual({
        kind: 'ok',
        e164: `+947${digit}1234567`,
      });
    }
  });

  // ---- FR-08-AC3: overseas numbers are kept as typed, spaces removed ----
  it.each([
    ['+61 491 570 006', '+61491570006', 'Australia mobile'],
    ['+61 (491) 570-156', '+61491570156', 'Australia, with brackets and a hyphen'],
    ['+1 613 555 0123', '+16135550123', 'Canada'],
    ['0061 491 570 006', '+61491570006', '00 instead of +'],
  ])('FR-08-AC3 overseas "%s" becomes %s (%s)', (typed, expected) => {
    // Act + Assert
    expect(normalisePhone(typed)).toEqual({ kind: 'ok', e164: expected });
  });

  // ---- FR-08-AC1: a phone number is optional ----
  it.each([[''], ['   '], [' - ']])('FR-08-AC1 "%s" means "no phone number"', (typed) => {
    // Act + Assert
    expect(normalisePhone(typed)).toEqual({ kind: 'empty' });
  });

  // ---- FR-08-AC4: wrong numbers are refused ----
  it.each([
    ['077123456', 'one digit short'],
    ['07712345678', 'one digit too many'],
    ['077 123 456a', 'a letter'],
    ['O771234567', 'letter O instead of zero'],
    ['phone', 'no digits at all'],
    ['+94 77 123 456', '+94 but too short'],
    ['+94 11 234 5678', 'Sri Lankan landline with +94 (no WhatsApp)'],
    ['0112345678', 'Sri Lankan landline'],
    ['0812345678', 'Sri Lankan landline (Kandy)'],
    ['12345', 'too short, no country'],
    ['+61 491 57', 'overseas but too short'],
    ['+999 1234567', 'country code that does not exist'],
    ['++94771234567', 'two plus signs'],
    ['0771234567+', 'plus sign at the end'],
    ['077 123 4567 ext 2', 'extra words'],
  ])('FR-08-AC4 "%s" (%s) is refused', (typed) => {
    // Act + Assert
    expect(normalisePhone(typed)).toEqual({ kind: 'invalid' });
  });
});
