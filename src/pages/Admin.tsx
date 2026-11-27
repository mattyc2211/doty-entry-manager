import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { hasConfirmedOrganiser, useAdminSession } from '@/hooks/useAdminSession';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { AdminShell } from '@/components/admin/AdminShell';
import { AdminDraw } from '@/components/admin/AdminDraw';
import { DRAW_STORAGE_KEY } from '@/lib/drawStore';

/** What the organiser pages get from the gate: who is signed in. */
export interface AdminContext {
  userId: string;
  email: string;
}

/** True when this browser holds a draw, so there is something to carry on with offline. */
function hasSavedDraw(): boolean {
  try {
    return localStorage.getItem(DRAW_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export default function Admin() {
  const { session, isAdmin, loading, signOut } = useAdminSession();
  const location = useLocation();
  const [openSavedDraw, setOpenSavedDraw] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-wash text-sm text-show-charcoal">
        Checking your access…
      </div>
    );
  }

  if (!session) {
    // Show night with the connection down: the sign-in cannot be renewed, but
    // the draw lives in this browser and needs nothing from the server. An
    // organiser already confirmed here, who has not signed out, can carry on
    // with it. Entries stay out of reach until the sign-in works again.
    const drawIsHere =
      location.pathname.startsWith('/admin/draw') && hasConfirmedOrganiser() && hasSavedDraw();
    if (drawIsHere && (openSavedDraw || navigator.onLine === false)) {
      return (
        <AdminShell onSignOut={signOut}>
          <div className="mx-auto max-w-6xl px-5 pt-5 lg:px-8 print:hidden">
            <div className="border border-show-red bg-white p-4 text-sm text-show-red">
              No connection, so the sign-in could not be renewed. The draw is saved on this laptop and
              works as normal. Keep going. The other organiser pages need the connection back.
            </div>
          </div>
          <AdminDraw />
        </AdminShell>
      );
    }
    return (
      <>
        {drawIsHere && (
          <div className="bg-wash px-5 pt-8">
            <div className="mx-auto max-w-sm border border-show-rule bg-white p-5 text-center">
              <p className="text-sm text-show-ink">
                Cannot sign in because the connection is down? The draw is saved on this laptop.
              </p>
              <button
                type="button"
                onClick={() => setOpenSavedDraw(true)}
                className="mt-3 bg-show-red px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-show-red-deep"
              >
                Open the saved draw
              </button>
            </div>
          </div>
        )}
        <AdminLogin />
      </>
    );
  }

  // Signed in, but not an organiser. This state exists because being
  // authenticated is not the same as being allowed: the database gates on
  // membership of public.admins, and this screen just says so out loud rather
  // than showing an empty dashboard that looks broken.
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-wash px-5">
        <div className="max-w-sm border border-show-rule bg-white p-8 text-center">
          <h1 className="display text-xl text-show-ink">Not an organiser account</h1>
          <p className="mt-3 text-sm text-show-charcoal">
            You are signed in, but this account has not been given access to
            entries. If the connection has just dropped, reload the page once it is back.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-6 border border-show-ink px-5 py-2.5 text-sm font-medium text-show-ink transition-colors hover:bg-show-ink hover:text-white"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const context: AdminContext = {
    userId: session.user.id,
    email: session.user.email ?? '',
  };

  return (
    <AdminShell onSignOut={signOut}>
      <Outlet context={context} />
    </AdminShell>
  );
}
