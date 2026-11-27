import { useMemo, useState, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';
import { categoryDogs, categoryInfo, type DrawDog } from '@/lib/draw';
import { cn } from '@/lib/utils';
import { Button, ConfirmButton, Notice, Panel } from './ui';
import { plural } from './format';
import type { StepProps } from './types';

const EMPTY_FORM = { pedigreeName: '', breed: '', dogsNzRegistration: '', exhibitorName: '' };

export function CheckInStep({
  state,
  code,
  actions,
  goTo,
  entriesLoading,
  entriesError,
}: StepProps & { entriesLoading: boolean; entriesError: string | null }) {
  const category = categoryInfo(code);
  const cat = state.categories[code];
  const entered = state.roster?.dogs[code] ?? [];
  const dogs = useMemo(() => categoryDogs(state, code), [state, code]);
  const checked = useMemo(() => new Set(cat.checkedIds), [cat.checkedIds]);

  const [search, setSearch] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [acknowledged, setAcknowledged] = useState(false);

  const present = dogs.filter((dog) => checked.has(dog.id));
  const absent = entered.filter((dog) => !checked.has(dog.id));
  const difference = present.length - category.expected;
  const editable = !cat.checkInConfirmed;

  const q = search.trim().toLowerCase();
  const visible = q
    ? dogs.filter((dog) =>
        [dog.pedigreeName, dog.breed, dog.dogsNzRegistration, dog.exhibitorName].some((text) =>
          text.toLowerCase().includes(q),
        ),
      )
    : dogs;

  const setChecked = (ids: string[]) => {
    setAcknowledged(false);
    actions.updateCategory(code, (c) => ({ ...c, checkedIds: ids }));
  };

  const toggle = (id: string) =>
    setChecked(checked.has(id) ? cat.checkedIds.filter((x) => x !== id) : [...cat.checkedIds, id]);

  const addManual = (event: FormEvent) => {
    event.preventDefault();
    if (!form.pedigreeName.trim()) return;
    const dog: DrawDog = {
      id: `manual-${code}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      pedigreeName: form.pedigreeName.trim(),
      breed: form.breed.trim(),
      dogsNzRegistration: form.dogsNzRegistration.trim(),
      exhibitorName: form.exhibitorName.trim(),
      manual: true,
    };
    setAcknowledged(false);
    actions.updateCategory(code, (c) => ({
      ...c,
      manualDogs: [...c.manualDogs, dog],
      checkedIds: [...c.checkedIds, dog.id],
    }));
    setForm(EMPTY_FORM);
  };

  const removeManual = (id: string) => {
    setAcknowledged(false);
    actions.updateCategory(code, (c) => ({
      ...c,
      manualDogs: c.manualDogs.filter((dog) => dog.id !== id),
      checkedIds: c.checkedIds.filter((x) => x !== id),
    }));
  };

  const reopen = () =>
    actions.updateCategory(code, (c) => ({ ...c, checkInConfirmed: false, bracket: null, winnerId: null }));

  return (
    <div className="space-y-5">
      {entriesLoading && entered.length === 0 && <Notice>Loading the entry list…</Notice>}

      {entriesError && (
        <Notice tone="warn">
          The entry list could not be loaded just now ({entriesError}).{' '}
          {state.roster
            ? `Using the list saved on this machine at ${new Date(state.roster.fetchedAt).toLocaleString('en-NZ')}.`
            : 'No saved list is on this machine. Add dogs by hand below, or use the spreadsheet fallback.'}
        </Notice>
      )}

      {entered.length !== category.expected && !entriesLoading && (
        <Notice tone="warn">
          The entry list has {plural(entered.length, 'dog', 'dogs')} in {category.title}. The committee count
          on 9 Nov 2026 was {category.expected}. That is a difference of{' '}
          {Math.abs(entered.length - category.expected)}. Check with the committee before confirming.
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-4 border border-show-rule bg-white p-5">
        <p className="mr-auto text-base font-medium text-show-ink">
          Checked <span className="code">{present.length}</span> of{' '}
          <span className="code">{category.expected}</span> expected
        </p>
        {editable && (
          <>
            <Button variant="quiet" onClick={() => setChecked(dogs.map((dog) => dog.id))}>
              Check all
            </Button>
            <Button variant="quiet" onClick={() => setChecked([])}>
              Clear all
            </Button>
          </>
        )}
      </div>

      {difference !== 0 && (
        <Notice tone="warn">
          <p className="font-medium">
            {difference < 0
              ? `${Math.abs(difference)} fewer than the expected ${category.expected}.`
              : `${difference} more than the expected ${category.expected}.`}
          </p>
          {absent.length > 0 && absent.length <= 15 && (
            <p className="mt-1">Not checked in: {absent.map((dog) => dog.pedigreeName).join('; ')}.</p>
          )}
          {absent.length > 15 && <p className="mt-1">{absent.length} entered dogs are not checked in yet.</p>}
          {cat.manualDogs.length > 0 && (
            <p className="mt-1">Added on the night: {cat.manualDogs.map((dog) => dog.pedigreeName).join('; ')}.</p>
          )}
        </Notice>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-show-charcoal" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Find a dog, breed, registration or exhibitor"
          aria-label="Find a dog"
          className="h-11 w-full border border-show-rule bg-white pl-9 pr-3 text-sm"
        />
      </div>

      <div className="border border-show-rule bg-white">
        {visible.length === 0 && (
          <p className="p-6 text-sm text-show-charcoal">
            {dogs.length === 0 ? 'No dogs in this category yet.' : 'Nothing matches that.'}
          </p>
        )}
        {visible.map((dog) => (
          <label
            key={dog.id}
            className={cn(
              'flex items-center gap-4 border-b border-show-rule px-5 py-3 last:border-b-0',
              editable && 'cursor-pointer hover:bg-show-wash',
            )}
          >
            <input
              type="checkbox"
              checked={checked.has(dog.id)}
              disabled={!editable}
              onChange={() => toggle(dog.id)}
              className="h-5 w-5 shrink-0 accent-[var(--red)]"
            />
            <span className="min-w-0 flex-1">
              <span className="pedigree block text-sm text-show-ink">
                {dog.pedigreeName}
                {dog.manual && <span className="ml-2 text-xs not-italic text-show-red">added on the night</span>}
              </span>
              <span className="block text-xs text-show-charcoal">
                {dog.breed} <span className="code">· {dog.dogsNzRegistration || 'no registration given'}</span> ·{' '}
                {dog.exhibitorName || 'no exhibitor given'}
              </span>
            </span>
            {dog.manual && editable && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  removeManual(dog.id);
                }}
                className="inline-flex shrink-0 items-center gap-1 text-xs text-show-charcoal hover:text-show-red"
              >
                <X className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </label>
        ))}
      </div>

      {editable && (
        <Panel title="Add a dog missing from entries">
          <form onSubmit={addManual} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['pedigreeName', 'Pedigree name'],
                ['breed', 'Breed'],
                ['dogsNzRegistration', 'Dogs NZ registration'],
                ['exhibitorName', 'Exhibitor'],
              ] as const
            ).map(([field, placeholder]) => (
              <input
                key={field}
                value={form[field]}
                onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
                placeholder={placeholder}
                aria-label={placeholder}
                className="h-11 border border-show-rule bg-white px-3 text-sm"
              />
            ))}
            <Button type="submit" disabled={!form.pedigreeName.trim()} className="sm:col-span-2 lg:col-span-4 lg:w-fit">
              Add dog and check it in
            </Button>
          </form>
        </Panel>
      )}

      <Panel title="Confirm check-in">
        {editable ? (
          <div className="space-y-3">
            {difference !== 0 && (
              <label className="flex items-start gap-3 text-sm text-show-ink">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0"
                />
                {present.length} dogs are present for {category.short} and that is correct, even though the
                expected count was {category.expected}.
              </label>
            )}
            {present.length < 2 && (
              <p className="text-sm text-show-charcoal">A draw needs at least 2 dogs checked in.</p>
            )}
            <Button
              variant="primary"
              disabled={present.length < 2 || (difference !== 0 && !acknowledged)}
              onClick={() => {
                actions.updateCategory(code, (c) => ({ ...c, checkInConfirmed: true }));
                goTo('draw');
              }}
            >
              Confirm {plural(present.length, 'dog', 'dogs')} for {category.short}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-show-ink">
              Check-in confirmed with {plural(present.length, 'dog', 'dogs')}.
            </p>
            {cat.locked ? (
              <p className="text-sm text-show-charcoal">
                The draw is locked, so check-in is closed. To start this category again, use Reset on the
                Overall tab.
              </p>
            ) : cat.bracket ? (
              <ConfirmButton
                label="Reopen check-in"
                message="Reopening check-in discards the draw that has been run for this category. You will need to run the draw again."
                confirmLabel="Discard the draw and reopen"
                onConfirm={reopen}
              />
            ) : (
              <Button onClick={reopen}>Reopen check-in</Button>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
