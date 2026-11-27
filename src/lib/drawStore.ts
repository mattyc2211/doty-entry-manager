/**
 * Where the draw lives: this browser's localStorage, under one key per show
 * year. Nothing here talks to Supabase and no table is involved.
 *
 * Because localStorage belongs to one browser on one machine, the JSON export
 * is the backup. Importing it on another machine restores the whole draw.
 */
import {
  CATEGORY_CODES,
  SHOW_YEAR,
  emptyCategoryState,
  emptyDrawState,
  resolveBracket,
} from './draw.ts';
import type { CategoryCode, CategoryState, DrawState } from './draw.ts';

export const DRAW_STORAGE_KEY = `doty-draw-${SHOW_YEAR}`;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normaliseCategory(raw: unknown): CategoryState {
  const base = emptyCategoryState();
  if (!isObject(raw)) return base;
  const bracket = isObject(raw.bracket) && Array.isArray(raw.bracket.rounds) && Array.isArray(raw.bracket.dogs)
    ? resolveBracket({
        ...(raw.bracket as object),
        tweaks: Array.isArray(raw.bracket.tweaks) ? raw.bracket.tweaks : [],
      } as NonNullable<CategoryState['bracket']>)
    : null;
  return {
    checkedIds: Array.isArray(raw.checkedIds) ? raw.checkedIds.filter((id) => typeof id === 'string') : [],
    manualDogs: Array.isArray(raw.manualDogs) ? (raw.manualDogs as CategoryState['manualDogs']) : [],
    checkInConfirmed: raw.checkInConfirmed === true,
    bracket,
    locked: bracket !== null && raw.locked === true,
    lockedAt: typeof raw.lockedAt === 'string' ? raw.lockedAt : null,
    complete: bracket !== null && raw.complete === true,
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : null,
    winnerId: typeof raw.winnerId === 'string' ? raw.winnerId : null,
  };
}

/** Checks the shape of parsed JSON and fills any gaps. Throws if it is not a draw. */
export function normaliseDrawState(raw: unknown): DrawState {
  if (!isObject(raw) || !isObject(raw.categories)) {
    throw new Error('That file is not a DOTY draw export.');
  }
  if (raw.version !== 1) {
    throw new Error('That draw export is from a different version of the tool.');
  }
  if (raw.showYear !== SHOW_YEAR) {
    throw new Error(`That draw export is for ${String(raw.showYear)}. This tool is running the ${SHOW_YEAR} show.`);
  }
  const base = emptyDrawState();
  const categories = { ...base.categories };
  for (const code of CATEGORY_CODES) {
    categories[code] = normaliseCategory((raw.categories as Record<string, unknown>)[code]);
  }
  const roster =
    isObject(raw.roster) && isObject(raw.roster.dogs) && typeof raw.roster.fetchedAt === 'string'
      ? (raw.roster as unknown as DrawState['roster'])
      : null;
  if (roster) {
    for (const code of CATEGORY_CODES) {
      if (!Array.isArray(roster.dogs[code])) roster.dogs[code] = [];
    }
  }
  return {
    version: 1,
    showYear: SHOW_YEAR,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    roster,
    categories,
  };
}

/**
 * Reads the saved draw. If the saved value cannot be read it is copied to a
 * backup key before an empty draw is returned, so nothing is silently lost.
 */
export function loadDrawState(): DrawState {
  let text: string | null = null;
  try {
    text = localStorage.getItem(DRAW_STORAGE_KEY);
  } catch {
    return emptyDrawState();
  }
  if (text === null) return emptyDrawState();
  try {
    return normaliseDrawState(JSON.parse(text));
  } catch {
    try {
      localStorage.setItem(`${DRAW_STORAGE_KEY}-unreadable-${Date.now()}`, text);
    } catch {
      // Storage full or blocked. The original key is left as it was.
    }
    return emptyDrawState();
  }
}

/** Saves the draw and returns it with a fresh updatedAt. Throws if the browser refuses. */
export function saveDrawState(state: DrawState): DrawState {
  const stamped = { ...state, updatedAt: new Date().toISOString() };
  localStorage.setItem(DRAW_STORAGE_KEY, JSON.stringify(stamped));
  return stamped;
}

/** Clears check-in, draw and results for one category. Other categories are untouched. */
export function resetCategory(state: DrawState, code: CategoryCode): DrawState {
  return { ...state, categories: { ...state.categories, [code]: emptyCategoryState() } };
}

/** Clears everything except the cached entry list. */
export function resetAll(state: DrawState): DrawState {
  return { ...emptyDrawState(), roster: state.roster };
}

export function exportDrawJson(state: DrawState): string {
  return JSON.stringify(state, null, 2);
}

export function importDrawJson(text: string): DrawState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  return normaliseDrawState(parsed);
}

/** "2026-11-28-1930", for file names. */
export function fileStamp(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Where the time of the last JSON backup is remembered, so the page can show it. */
export const DRAW_BACKUP_KEY = `${DRAW_STORAGE_KEY}-last-backup`;

/** When the last JSON backup was downloaded on this machine, or null. */
export function lastBackupAt(): string | null {
  try {
    return localStorage.getItem(DRAW_BACKUP_KEY);
  } catch {
    return null;
  }
}

/** Downloads the full JSON backup and remembers when. Returns the time it was taken. */
export function downloadBackup(state: DrawState, now: Date = new Date()): string {
  downloadTextFile(`doty-draw-${SHOW_YEAR}-${fileStamp(now)}.json`, exportDrawJson(state), 'application/json');
  const at = now.toISOString();
  try {
    localStorage.setItem(DRAW_BACKUP_KEY, at);
  } catch {
    // The file has still been downloaded. Only the reminder of when is lost.
  }
  return at;
}
