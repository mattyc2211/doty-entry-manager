/**
 * Local test harness for the draw tool. Dev server only: `npm run dev`, then
 * open /scripts/draw-harness/index.html. It renders the real AdminDraw page
 * with made-up dogs on the real catalogue numbers (48 puppies, 11 neuters, 63 show dogs), so the
 * whole night can be clicked through without the organiser login or any real
 * exhibitor data. It is not part of the production build.
 */
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminShell } from '@/components/admin/AdminShell';
import { AdminDraw } from '@/components/admin/AdminDraw';
import { CATALOGUE_REGISTRATIONS } from '@/data/catalogue2026';
import '@/index.css';

const KENNELS = ['Bramblewood', 'Kowhai Ridge', 'Tussock Downs', 'Silverfern', 'Harbour Lights', 'Ngaio Park', 'Stonebridge', 'Windermere', 'Pounamu', 'Lakeview'];
const NAMES = ['Midnight Serenade', 'Southern Cross', 'Quiet Thunder', 'Gold Rush', 'Paper Moon', 'Storm Chaser', 'Morning Glory', 'Wild Honey', 'Second Chance', 'Northern Star', 'Sweet Clementine', 'Black Tie Affair'];
const BREEDS = ['Border Collie', 'Whippet', 'Cavalier King Charles Spaniel', 'Samoyed', 'Pembroke Welsh Corgi', 'Standard Poodle', 'Staffordshire Bull Terrier', 'Hungarian Vizsla'];

const TITLES = { puppy: 'Puppy of the Year', neuter: 'Neuter of the Year', show_dog: 'Show Dog of the Year' } as const;
const PREFIX = { puppy: 'P', neuter: 'N', show_dog: 'S' } as const;

/**
 * One made-up dog per registration in the real catalogue, so the harness shows
 * catalogue numbers and the same counts as the night (48, 11, 63). The puppy
 * the committee entered by hand is left out here, as it is in the real entry
 * list, and the tool adds it back. A dog in two categories is one entry with
 * two events.
 */
function entries(count: { puppy: number; neuter: number; show_dog: number }) {
  const byRegistration = new Map<string, { id: string; pedigreeName: string; dogsNzRegistration: string; breed: string; photoUrl: null; events: { title: string }[] }>();
  for (const code of ['puppy', 'neuter', 'show_dog'] as const) {
    CATALOGUE_REGISTRATIONS[code].slice(0, count[code]).forEach((registration, index) => {
      if (registration === '04744-2025') return;
      const i = index + 1;
      const existing = byRegistration.get(registration);
      if (existing) {
        existing.events.push({ title: TITLES[code] });
        return;
      }
      byRegistration.set(registration, {
        id: `${PREFIX[code].toLowerCase()}-${String(i).padStart(3, '0')}`,
        pedigreeName: `${i % 3 === 0 ? 'Ch ' : ''}${KENNELS[i % KENNELS.length]} ${NAMES[(i * 7) % NAMES.length]} ${PREFIX[code]}${i}`,
        dogsNzRegistration: registration,
        breed: BREEDS[i % BREEDS.length],
        photoUrl: null,
        events: [{ title: TITLES[code] }],
      });
    });
  }
  return [...byRegistration.values()].map((d, i) => ({ id: `sub-${i}`, exhibitorName: `Exhibitor ${i + 1}`, dogs: [d] }));
}

const params = new URLSearchParams(location.search);
const data = entries({
  puppy: Number(params.get('puppy') ?? 48),
  neuter: Number(params.get('neuter') ?? 11),
  show_dog: Number(params.get('show') ?? 63),
});

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
// ?entries=live leaves the real fetch in place, for tests that intercept the
// network to play a failed or empty response.
if (params.get('entries') !== 'live') queryClient.setQueryData(['admin-entries'], data);

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <MemoryRouter initialEntries={['/admin/draw']}>
      <AdminShell onSignOut={() => {}}>
        <AdminDraw />
      </AdminShell>
    </MemoryRouter>
  </QueryClientProvider>,
);
