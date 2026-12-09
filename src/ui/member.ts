import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/community';
import { useAccount } from '../lib/social';

/**
 * Wie je bent bepaalt wat je ziet: je eigen kazen, verlanglijst en kaasboeren staan in je account.
 * Zonder Supabase (lokale ontwikkeling en tests) werkt alles zonder inlog op dit apparaat.
 */
export function useMember(): { needsLogin: boolean; busy: boolean } {
  const account = useAccount();
  const member = !!supabase?.member();
  if (!supabase || member) return { needsLogin: false, busy: false };
  return { needsLogin: true, busy: account.status === 'bezig' };
}

/** Voor knoppen die iets bewaren: zonder inlog eerst naar het inlogscherm, daarna terug naar deze pagina. */
export function useRequireMember(): (why?: string) => boolean {
  const { needsLogin } = useMember();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (why) => {
    if (!needsLogin) return true;
    const q = new URLSearchParams({ terug: pathname + search });
    if (why) q.set('waarom', why);
    navigate(`/inloggen?${q}`);
    return false;
  };
}
