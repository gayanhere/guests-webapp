// paste-parser.test.ts: unit tests for reading a pasted list (FR-13-AC1, FR-13-AC2, FR-13-AC3).
// Each test: Arrange (the pasted text), Act (read it), Assert (the names and phones found).

import { describe, expect, it } from 'vitest';
import { MAX_PASTE_LINES, parsePastedList, splitLine } from './paste-parser';

describe('splitLine (FR-13-AC1)', () => {
  it('FR-13-AC1 "Name, phone" is split at the comma', () => {
    expect(splitLine('Amal Silva, 077 123 4567')).toEqual({
      name: 'Amal Silva',
      phoneText: '077 123 4567',
    });
  });

  it('FR-13-AC1 "Name phone" is split without a comma', () => {
    expect(splitLine('Amal Silva 0771234567')).toEqual({
      name: 'Amal Silva',
      phoneText: '0771234567',
    });
  });

  it('FR-13-AC1 a name only gives no phone', () => {
    expect(splitLine('Amal Silva')).toEqual({ name: 'Amal Silva', phoneText: '' });
  });

  it('FR-13-AC1 numbers with +, brackets and hyphens are kept whole', () => {
    // Arrange + Act: the country code form, a bracketed form and an overseas number.
    const forms = [
      splitLine('Bimal Fernando +94 77 123 4567'),
      splitLine('Bimal Fernando (077) 123-4567'),
      splitLine('Aunty Rani; +61 491 570 006'),
    ];

    // Assert: each phone is the whole number, and the name lost the separator.
    expect(forms).toEqual([
      { name: 'Bimal Fernando', phoneText: '+94 77 123 4567' },
      { name: 'Bimal Fernando', phoneText: '(077) 123-4567' },
      { name: 'Aunty Rani', phoneText: '+61 491 570 006' },
    ]);
  });

  it('FR-13-AC1 a line copied from a spreadsheet is split at the Tab', () => {
    expect(splitLine('Perera, Nimal\t077 123 4567\textra cell')).toEqual({
      name: 'Perera, Nimal',
      phoneText: '077 123 4567',
    });
  });

  it('FR-13-AC1 numbering or a bullet at the start is removed', () => {
    expect(
      ['1. Amal 0771234567', '12) Amal 0771234567', '- Amal', '• Amal'].map(splitLine),
    ).toEqual([
      { name: 'Amal', phoneText: '0771234567' },
      { name: 'Amal', phoneText: '0771234567' },
      { name: 'Amal', phoneText: '' },
      { name: 'Amal', phoneText: '' },
    ]);
  });

  it('FR-13-AC1 a short number inside a name is not taken as a phone', () => {
    // "2" has fewer than 3 digits, so it stays part of the name.
    expect(splitLine('Room 2')).toEqual({ name: 'Room 2', phoneText: '' });
  });

  it('FR-13-AC1 a line with only a number gives an empty name (shown as a problem later)', () => {
    expect(splitLine('0771234567')).toEqual({ name: '', phoneText: '0771234567' });
  });

  it('FR-13-AC1 a wrong number is still split off, so the preview can show it as a problem', () => {
    expect(splitLine('Amal Silva 07712')).toEqual({ name: 'Amal Silva', phoneText: '07712' });
  });

  it('AC-IMP-5 Sinhala and Tamil names are kept exactly, including joined letters', () => {
    // Arrange: a Sinhala name with an invisible joiner inside ශ්‍රී, and a Tamil name.
    const sinhala = 'ශ්‍රී ප්‍රියන්ත ජයසිංහ';
    const tamil = 'சுரேஷ் குமார்';

    // Act + Assert: the names come back character for character.
    expect(splitLine(`${sinhala}, 0771234567`).name).toBe(sinhala);
    expect(splitLine(`${tamil} 0712345678`).name).toBe(tamil);
  });
});

describe('parsePastedList (FR-13-AC2, FR-13-AC3)', () => {
  it('FR-13-AC2 empty lines and extra spaces are ignored, rows are numbered from 1', () => {
    // Arrange: blank lines, a line of spaces, Windows line ends and doubled spaces.
    const text = '\n  Amal   Silva ,  077 123 4567  \r\n\r\n   \nBimal\u00a0Fernando\n\n';

    // Act
    const result = parsePastedList(text);

    // Assert: two rows, tidied, numbered 1 and 2.
    expect(result).toEqual({
      kind: 'ok',
      rows: [
        { rowNumber: 1, name: 'Amal Silva', phoneText: '077 123 4567' },
        { rowNumber: 2, name: 'Bimal Fernando', phoneText: '' },
      ],
    });
  });

  it('FR-13-AC2 a paste of only empty lines gives "empty"', () => {
    expect(parsePastedList('\n   \n\t\n')).toEqual({ kind: 'empty' });
  });

  it('FR-13-AC3 1,000 lines are accepted, 1,001 are refused', () => {
    // Arrange: exactly 1,000 lines, and one more.
    const lines = Array.from({ length: MAX_PASTE_LINES }, (_, i) => `Guest ${i} 0771234567`);

    // Act + Assert
    const ok = parsePastedList(lines.join('\n'));
    expect(ok.kind === 'ok' && ok.rows.length).toBe(1000);
    expect(parsePastedList([...lines, 'One too many'].join('\n'))).toEqual({
      kind: 'tooMany',
      lineCount: 1001,
    });
  });
});
