import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SiteLayout } from '@/components/layout/SiteLayout';
import Home from './pages/Home';
import Enter from './pages/Enter';
import About from './pages/About';
import Qualifying from './pages/Qualifying';
import Nominate from './pages/Nominate';
import Dinner from './pages/Dinner';
import Vote from './pages/Vote';
import Admin from './pages/Admin';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminOrganisers } from './components/admin/AdminOrganisers';
import { AdminNominations } from './components/admin/AdminNominations';
import { AdminVotes } from './components/admin/AdminVotes';
import { AdminDraw } from './components/admin/AdminDraw';
import NotFound from './pages/NotFound';

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <Routes>
          {/* Admin sits outside the public shell: it has its own header, and
              the show's navigation is not useful while reconciling payments. */}
          <Route path="/admin" element={<Admin />}>
            <Route index element={<AdminDashboard />} />
            <Route path="nominations" element={<AdminNominations />} />
            <Route path="votes" element={<AdminVotes />} />
            <Route path="draw" element={<AdminDraw />} />
            <Route path="organisers" element={<AdminOrganisers />} />
          </Route>

          <Route element={<SiteLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/enter" element={<Enter />} />
            <Route path="/about" element={<About />} />
            <Route path="/qualifying" element={<Qualifying />} />
            <Route path="/nominate" element={<Nominate />} />
            <Route path="/dinner" element={<Dinner />} />
            <Route path="/vote" element={<Vote />} />
            {/* Judges and Sponsors are hidden for now, not deleted. The pages
                and their data are still in the repo; restore by re-adding the
                imports and these two routes, plus their nav entries in
                SiteHeader and SiteFooter.
                <Route path="/judges" element={<Judges />} />
                <Route path="/sponsors" element={<Sponsors />} /> */}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
