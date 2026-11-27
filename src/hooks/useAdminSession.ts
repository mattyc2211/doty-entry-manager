import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/**
 * The admin session.
 *
 * The 2025 build called someone an admin if `localStorage.admin_session` held a
 * timestamp under 24 hours old, checked in the browser. Anyone could type that
 * into devtools, and it worked, because the tables granted SELECT to everyone
 * anyway. Here the session is a real Supabase JWT and the database decides what
 * it can reach: `isAdmin` is the result of a query the server answers, not a
 * claim the client makes about itself.
 *
 * One allowance is made for show night, when the venue connection may drop. If
 * the server cannot be asked at all, an organiser this browser has already
 * confirmed keeps the organiser screens. That only decides which screens are
 * drawn. Every read and write of entries still goes to the database, which
 * still decides for itself, so nothing is exposed that the server would refuse.
 */

/** Remembers which user the server last confirmed as an organiser in this browser. */
const CONFIRMED_KEY = 'doty-organiser-confirmed';
const CHECK_TIMEOUT_MS = 8000;

function readConfirmed(): string | null {
  try {
    return localStorage.getItem(CONFIRMED_KEY);
  } catch {
    return null;
  }
}

function writeConfirmed(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(CONFIRMED_KEY, userId);
    else localStorage.removeItem(CONFIRMED_KEY);
  } catch {
    // Storage blocked. The check simply runs again next time.
  }
}

/** True when this browser holds an organiser the server confirmed and who has not signed out. */
export function hasConfirmedOrganiser(): boolean {
  return readConfirmed() !== null;
}

type Answer = 'yes' | 'no' | 'unreachable';

async function askServer(): Promise<Answer> {
  try {
    const result = await Promise.race([
      supabase.rpc('is_admin'),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), CHECK_TIMEOUT_MS)),
    ]);
    if (result === null) return 'unreachable';
    if (!result.error) return result.data === true ? 'yes' : 'no';
    // PostgREST answers carry a code. A failed fetch does not.
    return result.error.code ? 'no' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

export function useAdminSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  // The user the server has confirmed during this visit to the page.
  const confirmedNow = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    const check = async (next: Session | null) => {
      if (!active) return;
      setSession(next);

      if (!next) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      const answer = await askServer();
      if (!active) return;
      if (answer === 'yes') {
        confirmedNow.current = next.user.id;
        writeConfirmed(next.user.id);
        setIsAdmin(true);
      } else if (answer === 'no') {
        confirmedNow.current = null;
        writeConfirmed(null);
        setIsAdmin(false);
      } else {
        // The server could not be reached. Go by what it said last time.
        setIsAdmin(readConfirmed() === next.user.id);
      }
      setLoading(false);
    };

    // With the connection down and the sign-in run out, Supabase keeps trying
    // to renew it and this never answers. Stop waiting after a few seconds so
    // the gate can offer the draw saved on this machine.
    let answered = false;
    const first = (next: Session | null) => {
      if (answered) return;
      answered = true;
      check(next);
    };
    const giveUp = setTimeout(() => first(null), CHECK_TIMEOUT_MS);
    supabase.auth
      .getSession()
      .then(({ data }) => first(data.session))
      .catch(() => first(null));

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      // A refreshed token or a changed password is the same person with the
      // same access. Re-running the admin check here would flip `loading` and
      // unmount whatever page they are on, mid-form.
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setSession(next);
        return;
      }

      if (event === 'SIGNED_OUT') writeConfirmed(null);

      // Coming back to the tab makes Supabase announce the sign-in again. For
      // someone already confirmed in this visit that is not news, and treating
      // it as news would take the page away in the middle of judging and, with
      // the connection down, fail to give it back.
      if (next && confirmedNow.current === next.user.id) {
        setSession(next);
        return;
      }

      setLoading(true);
      // Deferred rather than awaited. Supabase holds its auth lock while it
      // notifies subscribers, and a Supabase call made inside this callback
      // waits for that same lock: the two deadlock and the page hangs on
      // "Checking your access". Letting the callback return first releases it.
      setTimeout(() => check(next), 0);
    });

    return () => {
      active = false;
      clearTimeout(giveUp);
      sub.subscription.unsubscribe();
    };
  }, []);

  return {
    session,
    isAdmin,
    loading,
    signOut: () => {
      confirmedNow.current = null;
      writeConfirmed(null);
      return supabase.auth.signOut();
    },
  };
}
