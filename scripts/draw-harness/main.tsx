/**
 * Local test harness for the draw tool. Dev server only: `npm run dev`, then
 * open /scripts/draw-harness/index.html. It renders the real AdminDraw page
 * with a made-up entry list (48 puppies, 11 neuters, 63 show dogs), so the
 * whole night can be clicked through without the organiser login or any real
 * exhibitor data. It is not part of the production build.
 */
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminShell } from '@/components/admin/AdminShell';
import { AdminDraw } from '@/components/admin/AdminDraw';
import '@/index.css';

const KENNELS = ['Bramblewood', 'Kowhai Ridge', 'Tussock Downs', 'Silverfern', 'Harbour Lights', 'Ngaio Park', 'Stonebridge', 'Windermere', 'Pounamu', 'Lakeview'];
const NAMES = ['Midnight Serenade', 'Southern Cross', 'Quiet Thunder', 'Gold Rush', 'Paper Moon', 'Storm Chaser', 'Morning Glory', 'Wild Honey', 'Second Chance', 'Northern Star', 'Sweet Clementine', 'Black Tie Affair'];
const BREEDS = ['Border Collie', 'Whippet', 'Cavalier King Charles Spaniel', 'Samoyed', 'Pembroke Welsh Corgi', 'Standard Poodle', 'Staffordshire Bull Terrier', 'Hungarian Vizsla'];

function dog(prefix: string, i: number, title: string) {
  return {
    id: `${prefix}-${String(i).padStart(3, '0')}`,
    pedigreeName: `${i % 3 === 0 ? 'Ch ' : ''}${KENNELS[i % KENNELS.length]} ${NAMES[(i * 7) % NAMES.length]} ${prefix.toUpperCase()}${i}`,
    dogsNzRegistration: `0${(1000 + i * 37) % 9000}-20${20 + (i % 6)}`,
    breed: BREEDS[i % BREEDS.length],
    photoUrl: null,
    events: [{ title }],
  };
}

function entries(count: { puppy: number; neuter: number; show: number }) {
  const dogs = [
    ...Array.from({ length: count.puppy }, (_, i) => dog('p', i + 1, 'Puppy of the Year')),
    ...Array.from({ length: count.neuter }, (_, i) => dog('n', i + 1, 'Neuter of the Year')),
    ...Array.from({ length: count.show }, (_, i) => dog('s', i + 1, 'Show Dog of the Year')),
  ];
  // One dog entered in two categories, as happens in the real list.
  dogs[0].events.push({ title: 'Show Dog of the Year' });
  return dogs.map((d, i) => ({ id: `sub-${i}`, exhibitorName: `Exhibitor ${i + 1}`, dogs: [d] }));
}

const params = new URLSearchParams(location.search);
const data = entries({
  puppy: Number(params.get('puppy') ?? 48),
  neuter: Number(params.get('neuter') ?? 11),
  // One fewer because the two-category dog counts in Show Dog as well.
  show: Number(params.get('show') ?? 62),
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
