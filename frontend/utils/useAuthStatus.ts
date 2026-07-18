"use client";

import { useCallback, useEffect, useState } from "react";

import { tokenManager, AUTH_CHANGED_EVENT } from "./api/token-manager";

export interface ConnectedUser {
  id: string;
  name: string;
  email?: string;
  image?: string;
  platform: string;
}

export interface AuthState {
  spotify: boolean;
  youtube: boolean;
  spotifyUser: ConnectedUser | null;
  youtubeUser: ConnectedUser | null;
}

const readAuthState = (): AuthState => ({
  ...tokenManager.getAuthStatus(),
  spotifyUser: tokenManager.getUserInfo("spotify"),
  youtubeUser: tokenManager.getUserInfo("youtube"),
});

/**
 * Live authentication state for both platforms.
 *
 * Re-reads whenever tokens are stored/cleared (custom event), when another
 * tab changes localStorage (storage event), or when the window regains focus,
 * so the UI can never show a stale connected/disconnected state.
 */
export function useAuthStatus(): AuthState & { refresh: () => void } {
  // Start disconnected so server render matches; real state is read on mount
  const [state, setState] = useState<AuthState>({
    spotify: false,
    youtube: false,
    spotifyUser: null,
    youtubeUser: null,
  });

  const refresh = useCallback(() => {
    setState(readAuthState());
  }, []);

  useEffect(() => {
    refresh();

    window.addEventListener(AUTH_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  return { ...state, refresh };
}
