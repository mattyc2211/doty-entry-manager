/**
 * The 2026 catalogue, printed 12 November 2026: catalogue number against Dogs
 * NZ registration, per category, in catalogue order.
 * Puppy is 1 to 48, Show Dog 65 to 127, Neuter 130 to 140. Numbers 49 to 64
 * and 128 to 129 are not used in the catalogue.
 *
 * PANDORRAS HELL OF A WINTER (02572-2026) is printed as 18 in the catalogue,
 * a misprint: it is number 45, and the first 18 (TOPGUN REBEL RISING,
 * 03246-2026) is the correct 18. The list below uses 45 for PANDORRAS.
 *
 * The draw uses it for three things:
 *   1. to show each dog's catalogue number, which is what the ring works from,
 *   2. to leave out test entries and an entry that was made twice, so the
 *      check-in list is the same 122 dogs as the printed catalogue,
 *   3. to add the one dog the committee entered by hand outside the system.
 *
 * Pure data and pure functions, like draw.ts, so scripts/test-draw.mjs can run it.
 */
import type { CategoryCode, DrawDog } from '../lib/draw.ts';

/** Letters and digits only, upper case, leading zeros dropped. "No:00925-2020" and "00925-2020" differ; see ALIASES. */
export function normaliseRegistration(registration: string): string {
  return registration.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
}

const PUPPY = `04483-2025 02837-2025 01149-2026 05148-2025 7100058075 02894-2025 03346-2025 05107-2025
04684-2025 04198-2025 05040-2025 04419-2025 05106-2025 03240-2025 05041-2025 01571-2026
03469-2026 03246-2026 03391-2025 3100506256 04117-2025 01400-2025 01322-2026 03247-2026
05173-2025 05294-2025 01150-2026 04008-2025 03728-2025 02284-2025 6100152885 03248-2026
04744-2025 05293-2025 02994-2025 02560-2025 03195-2025 01325-2026 7100059014 01321-2026
00931-2026 02484-2026 02492-2025 03249-2026 02572-2026 01460-2026 03067-2026 03908-2025`;

const SHOW_DOG = `00925-2020 CMKU/YT/102115/22/24 00100-2025 01208-2024 05107-2025 04699-2022 02944-2022 3100473743
3100070614 2100591281 3100391551 08619-2020 00513-2020 06503-2023 05771-2019 08133-2020
05814-2023 05934-2024 04117-2025 07278-2020 BEK-207591 06353-2023 00332-2022 01216-2024
4100257560 01723-2020 05155-2024 04258-2023 04903-2021 03750-2023 08722-2022 06769-2018
01149-2026 05173-2025 01903-2024 DN77474101 BCU169-001386 5100119231 2100530861 2100616226
03644-2023 00660-2022 DN52908006 08812-2022 03195-2025 04646-2021 01736-2023 01480-2023
03280-2022 6100148127 02748-2025 03479-2022 04419-2025 00151-2020 02859-2017 03391-2025
06622-2020 05909-2024 3100479300 06414-2021 01755-2020 05518-2024 BA18059201`;

const NEUTER = `02381-2020 05943-2023 00859-2018 DN56950801 02181-2017 01435-2016 01774-2019 01177-2024
00001-2025 01499-2020 04047-2018`;

/** The catalogue's registrations in catalogue order, for the dev harness and tests. */
export const CATALOGUE_REGISTRATIONS: Record<CategoryCode, string[]> = {
  puppy: PUPPY.split(/\s+/),
  show_dog: SHOW_DOG.split(/\s+/),
  neuter: NEUTER.split(/\s+/),
};

/** Registrations as typed into the entry form where they differ from the sheet. */
const ALIASES: Record<CategoryCode, Record<string, string>> = {
  puppy: { 'No:01149-2026': '01149-2026', '01325-3026': '01325-2026' },
  show_dog: { 'No:00925-2020': '00925-2020', '01480': '01480-2023', '106868': '06414-2021' },
  neuter: { '092257': '00859-2018' },
};

/** Entries made to test the entry form. They are not dogs in the show. */
const TEST_REGISTRATIONS = ['1234-2026', '4321-2025', '0123456789', '32188321'].map(normaliseRegistration);

/** Dogs the committee accepted by hand, so they are not in the entry system. */
const LATE_ENTRIES: Record<CategoryCode, DrawDog[]> = {
  puppy: [
    {
      id: 'late-puppy-33',
      pedigreeName: 'CHESTERHOPE THE CHERRY ON TOP',
      breed: 'Pointer',
      dogsNzRegistration: '04744-2025',
      exhibitorName: 'Late entry taken by the committee',
    },
  ],
  show_dog: [],
  neuter: [],
};

function numberMap(list: string, first: number, aliases: Record<string, string>): Map<string, number> {
  const map = new Map<string, number>();
  list.split(/\s+/).forEach((registration, i) => map.set(normaliseRegistration(registration), first + i));
  for (const [typed, real] of Object.entries(aliases)) {
    const number = map.get(normaliseRegistration(real));
    if (number !== undefined) map.set(normaliseRegistration(typed), number);
  }
  return map;
}

const NUMBERS: Record<CategoryCode, Map<string, number>> = {
  puppy: numberMap(PUPPY, 1, ALIASES.puppy),
  show_dog: numberMap(SHOW_DOG, 65, ALIASES.show_dog),
  neuter: numberMap(NEUTER, 130, ALIASES.neuter),
};

export function catalogueNumber(code: CategoryCode, registration: string): number | null {
  return NUMBERS[code].get(normaliseRegistration(registration)) ?? null;
}

export interface CatalogueReport {
  /** Entries left out, with the reason, for the organiser to see. */
  leftOut: { category: CategoryCode; pedigreeName: string; reason: string }[];
  /** Dogs added because the committee took the entry by hand. */
  added: { category: CategoryCode; pedigreeName: string }[];
  /** Dogs in the entry system that are not in the printed catalogue. They stay in the list. */
  unnumbered: { category: CategoryCode; pedigreeName: string }[];
}

/**
 * Lines the entry list up with the catalogue. Nothing real is ever dropped: a
 * dog that is in the entry system but not on the sheet stays in the list,
 * without a number, and is reported.
 */
export function applyCatalogue(roster: Record<CategoryCode, DrawDog[]>): {
  dogs: Record<CategoryCode, DrawDog[]>;
  report: CatalogueReport;
} {
  const report: CatalogueReport = { leftOut: [], added: [], unnumbered: [] };
  const dogs = {} as Record<CategoryCode, DrawDog[]>;

  for (const code of Object.keys(roster) as CategoryCode[]) {
    const seen = new Set<string>();
    const kept: DrawDog[] = [];
    for (const dog of roster[code]) {
      const registration = normaliseRegistration(dog.dogsNzRegistration);
      if (TEST_REGISTRATIONS.includes(registration)) {
        report.leftOut.push({ category: code, pedigreeName: dog.pedigreeName, reason: 'test entry' });
        continue;
      }
      const number = catalogueNumber(code, dog.dogsNzRegistration);
      // The same dog entered twice in one category: keep the first.
      const key = number !== null ? `n${number}` : `r${registration}`;
      if (registration !== '' && seen.has(key)) {
        report.leftOut.push({ category: code, pedigreeName: dog.pedigreeName, reason: 'entered twice' });
        continue;
      }
      seen.add(key);
      if (number === null) report.unnumbered.push({ category: code, pedigreeName: dog.pedigreeName });
      kept.push(number === null ? dog : { ...dog, catalogueNumber: number });
    }
    for (const late of LATE_ENTRIES[code]) {
      const number = catalogueNumber(code, late.dogsNzRegistration);
      if (number !== null && seen.has(`n${number}`)) continue;
      kept.push(number === null ? late : { ...late, catalogueNumber: number });
      report.added.push({ category: code, pedigreeName: late.pedigreeName });
    }
    kept.sort(
      (a, b) =>
        (a.catalogueNumber ?? Number.MAX_SAFE_INTEGER) - (b.catalogueNumber ?? Number.MAX_SAFE_INTEGER) ||
        a.pedigreeName.localeCompare(b.pedigreeName),
    );
    dogs[code] = kept;
  }
  return { dogs, report };
}
