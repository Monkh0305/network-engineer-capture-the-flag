import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { User } from '../types';
import { api } from '../services/api';
import { supabase } from '../services/supabase';

interface GoogleAuthCallbackPageProps {
  onLoginSuccess: (user: User) => void;
}

export function GoogleAuthCallbackPage({ onLoginSuccess }: GoogleAuthCallbackPageProps) {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const completeLogin = async () => {
      try {
        if (!supabase) throw new Error('Supabase is not configured.');
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) throw new Error('Google sign-in session was not found. Please try again.');

        const response = await api.loginWithSupabaseAccessToken(data.session.access_token);
        onLoginSuccess(response.user);
      } catch (err: any) {
        setError(err.message || 'Google sign-in could not be completed.');
      }
    };

    void completeLogin();
  }, [onLoginSuccess]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B0F14] p-4 text-[#F4F6F8]">
      <div className="w-full max-w-md rounded-2xl border border-[#263241] bg-[#111820] p-8 text-center shadow-2xl">
        {error ? (
          <>
            <h1 className="text-lg font-bold text-[#FF7070]">Google sign-in failed</h1>
            <p className="mt-3 text-sm text-[#8D9BA8]">{error}</p>
            <Link className="mt-6 inline-block rounded-lg bg-[#F5C542] px-4 py-2 text-xs font-bold text-[#0B0F14]" to="/login">
              Back to login
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#F5C542] border-t-transparent" />
            <h1 className="mt-4 text-lg font-bold">Signing you in with Google</h1>
            <p className="mt-2 text-sm text-[#8D9BA8]">Please wait a moment…</p>
          </>
        )}
      </div>
    </div>
  );
}
