// household-rules.test.ts: unit tests for the household rules the screens use before saving
// (FR-09): grouping the guest list, "may this guest be deleted?", and "who can't move into this
// household?". All names and ids are made up (test strategy section 7).

import { describe, expect, it } from 'vitest';
import {
  blockedMovers,
  deleteGuestCheck,
  groupGuestList,
  isMainContactRuleError,
  sortedByName,
  type HouseholdGuest,
  type HouseholdSummary,
} from './household-rules';

/** A made-up guest; household_id null unless given. */
function guest(id: string, fullName: string, householdId: string | null = null): HouseholdGuest {
  return { id, full_name: fullName, household_id: householdId };
}

/** A made-up household. */
function household(id: string, name: string, mainContactId: string): HouseholdSummary {
  return { id, name, main_contact_guest_id: mainContactId };
}

// English sorting rules (the screen uses the current language's rules).
const english = new Intl.Collator('en');

describe('groupGuestList (FR-09-AC1)', () => {
  it('FR-09-AC1 shows a household members together under its name, main contact first', () => {
    // Arrange: the Perera family (Sunil is the main contact) and two guests on their own.
    // The guests arrive sorted by name, as the list page gives them.
    const perera = household('h1', 'Perera family', 'sunil');
    const shown = [
      guest('amal', 'Amal Silva'),
      guest('kamala', 'Kamala Perera', 'h1'),
      guest('nimal', 'Nimal Perera', 'h1'),
      guest('sunil', 'Sunil Perera', 'h1'),
      guest('zara', 'Zara Fernando'),
    ];

    // Act
    const entries = groupGuestList(shown, [perera], english);

    // Assert: sorted by the name at the top ("Perera family" between Amal and Zara), and inside
    // the household Sunil (main contact) first, then the others in name order.
    expect(entries.map((entry) => entry.kind)).toEqual(['guest', 'household', 'guest']);
    const [, family] = entries;
    expect(family?.kind === 'household' && family.household.name).toBe('Perera family');
    expect(family?.kind === 'household' && family.members.map((m) => m.id)).toEqual([
      'sunil',
      'kamala',
      'nimal',
    ]);
  });

  it('FR-10-AC3 leaves out a household with none of its members shown', () => {
    // Arrange: the filter shows only Amal; the Perera family exists but nobody of it is shown.
    const perera = household('h1', 'Perera family', 'sunil');

    // Act
    const entries = groupGuestList([guest('amal', 'Amal Silva')], [perera], english);

    // Assert
    expect(entries).toEqual([{ kind: 'guest', guest: guest('amal', 'Amal Silva') }]);
  });

  it('FR-10-AC3 shows a household with only the members the filter shows', () => {
    // Arrange: only Kamala of the Perera family is invited to the shown event.
    const perera = household('h1', 'Perera family', 'sunil');

    // Act
    const entries = groupGuestList([guest('kamala', 'Kamala Perera', 'h1')], [perera], english);

    // Assert
    expect(entries).toEqual([
      { kind: 'household', household: perera, members: [guest('kamala', 'Kamala Perera', 'h1')] },
    ]);
  });

  it('shows a guest on their own when their household is not known (deleted a moment ago)', () => {
    // Act
    const entries = groupGuestList([guest('sunil', 'Sunil Perera', 'gone')], [], english);

    // Assert
    expect(entries).toEqual([{ kind: 'guest', guest: guest('sunil', 'Sunil Perera', 'gone') }]);
  });

  it('NFR-10 sorts households and guests with the language rules (Sinhala)', () => {
    // Arrange: a Sinhala household name and a Sinhala guest name. In Sinhala order "කමලා"
    // (k) comes before "පෙරේරා" (p).
    const perera = household('h1', 'පෙරේරා පවුල', 'sunil');
    const shown = [guest('sunil', 'සුනිල්', 'h1'), guest('kamala', 'කමලා')];

    // Act
    const entries = groupGuestList(shown, [perera], new Intl.Collator('si'));

    // Assert
    expect(entries.map((entry) => entry.kind)).toEqual(['guest', 'household']);
  });
});

describe('sortedByName', () => {
  it('FR-09 sorts households by name in the language rules, without changing the input', () => {
    // Arrange
    const input = [household('h1', 'Silva family', 'a'), household('h2', 'Perera family', 'b')];

    // Act
    const sorted = sortedByName(input, 'en');

    // Assert
    expect(sorted.map((item) => item.name)).toEqual(['Perera family', 'Silva family']);
    expect(input.map((item) => item.name)).toEqual(['Silva family', 'Perera family']);
  });
});

describe('deleteGuestCheck (owner decision 2026-12-24)', () => {
  const perera = household('h1', 'Perera family', 'sunil');
  const all = [
    guest('sunil', 'Sunil Perera', 'h1'),
    guest('kamala', 'Kamala Perera', 'h1'),
    guest('amal', 'Amal Silva'),
    guest('nimal', 'Nimal Silva', 'h2'),
  ];
  const silva = household('h2', 'Silva family', 'nimal');

  it('FR-09-AC4 blocks deleting the main contact while other members remain', () => {
    // Act + Assert
    expect(deleteGuestCheck(guest('sunil', 'Sunil Perera', 'h1'), [perera, silva], all)).toEqual({
      kind: 'blocked',
      household: perera,
    });
  });

  it('FR-09 lets an ordinary member be deleted', () => {
    // Act + Assert
    expect(deleteGuestCheck(guest('kamala', 'Kamala Perera', 'h1'), [perera, silva], all)).toEqual({
      kind: 'normal',
    });
  });

  it('FR-09 says the household goes too when its only member is deleted', () => {
    // Act + Assert: Nimal is the Silva family's only member.
    expect(deleteGuestCheck(guest('nimal', 'Nimal Silva', 'h2'), [perera, silva], all)).toEqual({
      kind: 'lastMember',
      household: silva,
    });
  });

  it('FR-08-AC6 a guest without a household is deleted normally', () => {
    // Act + Assert
    expect(deleteGuestCheck(guest('amal', 'Amal Silva'), [perera, silva], all)).toEqual({
      kind: 'normal',
    });
  });
});

describe('isMainContactRuleError', () => {
  it('FR-09-AC4 recognises the database refusing to take a main contact out of a household', () => {
    // Arrange: what the database sends back when a main contact would be deleted.
    const refused = {
      code: '23503',
      message:
        'update or delete on table "guests" violates foreign key constraint "households_main_contact_is_member" on table "households"',
      details: null,
    };

    // Act + Assert
    expect(isMainContactRuleError(refused)).toBe(true);
    // The name only in the details also counts.
    expect(
      isMainContactRuleError({ code: '23503', message: 'x', details: MAIN_CONTACT_DETAILS }),
    ).toBe(true);
  });

  it('ignores other errors', () => {
    // Act + Assert: another link rule, another code, and things that are not errors.
    expect(
      isMainContactRuleError({ code: '23503', message: 'violates "invitations_event_same_owner"' }),
    ).toBe(false);
    expect(
      isMainContactRuleError({ code: '23514', message: 'households_main_contact_is_member' }),
    ).toBe(false);
    expect(isMainContactRuleError(null)).toBe(false);
    expect(isMainContactRuleError('households_main_contact_is_member')).toBe(false);
  });
});

// Details text that names the rule (as some database versions put it).
const MAIN_CONTACT_DETAILS = 'Key is still referenced (households_main_contact_is_member).';

describe('blockedMovers (FR-09-AC5)', () => {
  // The Perera family: Sunil (main contact) and Kamala. The Silva family: Nimal alone.
  const perera = household('h1', 'Perera family', 'sunil');
  const silva = household('h2', 'Silva family', 'nimal');
  const all = [
    guest('sunil', 'Sunil Perera', 'h1'),
    guest('kamala', 'Kamala Perera', 'h1'),
    guest('nimal', 'Nimal Silva', 'h2'),
    guest('amal', 'Amal Silva'),
  ];

  it('FR-09-AC5 blocks moving the main contact of a household that keeps other members', () => {
    // Act: a new household with Sunil and Amal (Kamala would stay behind in the Perera family).
    const blocked = blockedMovers(['sunil', 'amal'], null, all, [perera, silva]);

    // Assert
    expect(blocked).toEqual([{ guest: all[0], household: perera }]);
  });

  it('FR-09-AC5 lets ordinary members and lone main contacts move', () => {
    // Act: Kamala (ordinary member) and Nimal (the Silva family's only member) move.
    const blocked = blockedMovers(['kamala', 'nimal', 'amal'], null, all, [perera, silva]);

    // Assert: nobody is blocked (the Silva family simply ends up empty and is deleted).
    expect(blocked).toEqual([]);
  });

  it('FR-09-AC5 lets the main contact move when the whole household moves too', () => {
    // Act: Sunil AND Kamala move into a new household.
    const blocked = blockedMovers(['sunil', 'kamala'], null, all, [perera, silva]);

    // Assert
    expect(blocked).toEqual([]);
  });

  it('FR-09 does not count members of the household being edited as movers', () => {
    // Act: editing the Perera family itself, keeping Sunil and adding Amal.
    const blocked = blockedMovers(['sunil', 'amal'], 'h1', all, [perera, silva]);

    // Assert
    expect(blocked).toEqual([]);
  });
});
