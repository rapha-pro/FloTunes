// Track in-flight refreshes so simultaneous callers share one request
let spotifyRefreshPromise: Promise<boolean> | null = null;
let youtubeRefreshPromise: Promise<boolean> | null = null;

/** Event fired whenever tokens are stored or cleared, so UI can stay in sync */
export const AUTH_CHANGED_EVENT = "flotunes:auth-changed";

const notifyAuthChanged = (): void => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
};

/**
 * Token management utilities for storing and retrieving authentication tokens
 * Note: Tokens are stored in localStorage. In production, consider more secure storage options.
 */
export const tokenManager = {
  /**
   * Check if user has valid authentication tokens
   */
  getAuthStatus: (): {
    spotify: boolean;
    youtube: boolean;
  } => {
    const spotifyToken = localStorage.getItem("spotify_access_token");
    const youtubeToken = localStorage.getItem("youtube_access_token");

    // A user counts as connected if their token is still valid OR we hold a
    // refresh token that lets us silently get a new one.
    const spotifyValid =
      spotifyToken &&
      (!tokenManager.isTokenExpired("spotify") ||
        !!localStorage.getItem("spotify_refresh_token"));
    const youtubeValid =
      youtubeToken &&
      (!tokenManager.isTokenExpired("youtube") ||
        !!localStorage.getItem("youtube_refresh_token"));

    return {
      spotify: !!spotifyValid,
      youtube: !!youtubeValid,
    };
  },

  /**
   * Check if a token is expired
   */
  isTokenExpired: (platform: "spotify" | "youtube"): boolean => {
    const expiryKey = `${platform}_token_expiry`;
    const expiryTimeStr = localStorage.getItem(expiryKey);

    if (!expiryTimeStr) {
      // No expiry time stored, assume token is valid (for backwards compatibility)
      return false;
    }

    const expiryTime = parseInt(expiryTimeStr, 10);
    const now = Date.now();

    // Add a 5-minute buffer before actual expiry
    const bufferMs = 5 * 60 * 1000;

    return now >= expiryTime - bufferMs;
  },

  /**
   * Get stored tokens for API requests
   * Returns actual token strings (or null if not found/expired)
   * Note: Use with caution - do not log the returned values
   */
  getTokens: (): {
    spotify: string | null;
    youtube: string | null;
  } => {
    // Check if tokens are expired before returning
    const spotifyExpired = tokenManager.isTokenExpired("spotify");
    const youtubeExpired = tokenManager.isTokenExpired("youtube");

    // Only clear tokens when there is no refresh token to recover with
    if (spotifyExpired && !localStorage.getItem("spotify_refresh_token")) {
      tokenManager.clearSpotifyTokens();
    }

    if (youtubeExpired && !localStorage.getItem("youtube_refresh_token")) {
      tokenManager.clearYouTubeTokens();
    }

    return {
      spotify: spotifyExpired
        ? null
        : localStorage.getItem("spotify_access_token"),
      youtube: youtubeExpired
        ? null
        : localStorage.getItem("youtube_access_token"),
    };
  },

  /**
   * Get tokens for API requests, refreshing them first if they are expired
   * or close to expiry. This is what API calls should use.
   */
  getValidTokens: async (): Promise<{
    spotify: string | null;
    youtube: string | null;
  }> => {
    if (
      tokenManager.isTokenExpired("spotify") ||
      tokenManager.needsRefresh("spotify")
    ) {
      await tokenManager.refreshSpotifyToken();
    }

    if (
      tokenManager.isTokenExpired("youtube") ||
      tokenManager.needsRefresh("youtube")
    ) {
      await tokenManager.refreshYouTubeToken();
    }

    return {
      spotify: tokenManager.isTokenExpired("spotify")
        ? null
        : localStorage.getItem("spotify_access_token"),
      youtube: tokenManager.isTokenExpired("youtube")
        ? null
        : localStorage.getItem("youtube_access_token"),
    };
  },

  /**
   * Store Spotify tokens with expiration tracking
   */
  storeSpotifyTokens: (data: {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    user_info?: any;
  }): void => {
    localStorage.setItem("spotify_access_token", data.access_token);

    if (data.refresh_token) {
      localStorage.setItem("spotify_refresh_token", data.refresh_token);
    }

    if (data.user_info) {
      localStorage.setItem("spotify_user", JSON.stringify(data.user_info));
    }

    // Store expiration time (current time + expires_in seconds)
    if (data.expires_in) {
      const expiryTime = Date.now() + data.expires_in * 1000;

      localStorage.setItem("spotify_token_expiry", expiryTime.toString());
    }

    notifyAuthChanged();
  },

  /**
   * Store YouTube tokens with expiration tracking
   */
  storeYouTubeTokens: (data: {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    user_info?: any;
  }): void => {
    localStorage.setItem("youtube_access_token", data.access_token);

    if (data.refresh_token) {
      localStorage.setItem("youtube_refresh_token", data.refresh_token);
    }

    if (data.user_info) {
      localStorage.setItem("youtube_user", JSON.stringify(data.user_info));
    }

    // Store expiration time (current time + expires_in seconds)
    if (data.expires_in) {
      const expiryTime = Date.now() + data.expires_in * 1000;

      localStorage.setItem("youtube_token_expiry", expiryTime.toString());
    }

    notifyAuthChanged();
  },

  /**
   * Clear Spotify tokens
   */
  clearSpotifyTokens: (): void => {
    localStorage.removeItem("spotify_access_token");
    localStorage.removeItem("spotify_refresh_token");
    localStorage.removeItem("spotify_user");
    localStorage.removeItem("spotify_token_expiry");
    notifyAuthChanged();
  },

  /**
   * Clear YouTube tokens
   */
  clearYouTubeTokens: (): void => {
    localStorage.removeItem("youtube_access_token");
    localStorage.removeItem("youtube_refresh_token");
    localStorage.removeItem("youtube_user");
    localStorage.removeItem("youtube_token_expiry");
    notifyAuthChanged();
  },

  /**
   * Get stored user info
   */
  getUserInfo: (platform: "spotify" | "youtube"): any | null => {
    const userJson = localStorage.getItem(`${platform}_user`);

    return userJson ? JSON.parse(userJson) : null;
  },

  /**
   * Check if token needs refresh (within 10 minutes of expiry)
   */
  needsRefresh: (platform: "spotify" | "youtube"): boolean => {
    const expiryKey = `${platform}_token_expiry`;
    const expiryTimeStr = localStorage.getItem(expiryKey);

    if (!expiryTimeStr) {
      return false;
    }

    const expiryTime = parseInt(expiryTimeStr, 10);
    const now = Date.now();

    // Refresh if within 10 minutes of expiry
    const refreshBufferMs = 10 * 60 * 1000;

    return now >= expiryTime - refreshBufferMs;
  },

  /**
   * Refresh the Spotify access token using the stored refresh token.
   * Returns true on success. Concurrent calls share a single request.
   */
  refreshSpotifyToken: async (): Promise<boolean> => {
    if (spotifyRefreshPromise) return spotifyRefreshPromise;

    const refreshToken = localStorage.getItem("spotify_refresh_token");

    if (!refreshToken) return false;

    spotifyRefreshPromise = (async () => {
      try {
        const { authAPI } = await import("./auth");
        const data = await authAPI.refreshSpotifyToken(refreshToken);

        tokenManager.storeSpotifyTokens(data);

        return true;
      } catch (error: any) {
        // Refresh token was revoked/invalid: clear so the UI asks to reconnect
        if (error?.response?.status === 401) {
          tokenManager.clearSpotifyTokens();
        }

        return false;
      } finally {
        spotifyRefreshPromise = null;
      }
    })();

    return spotifyRefreshPromise;
  },

  /**
   * Refresh the YouTube access token using the stored refresh token.
   * Returns true on success. Concurrent calls share a single request.
   */
  refreshYouTubeToken: async (): Promise<boolean> => {
    if (youtubeRefreshPromise) return youtubeRefreshPromise;

    const refreshToken = localStorage.getItem("youtube_refresh_token");

    if (!refreshToken) return false;

    youtubeRefreshPromise = (async () => {
      try {
        const { authAPI } = await import("./auth");
        const data = await authAPI.refreshYouTubeToken(refreshToken);

        tokenManager.storeYouTubeTokens(data);

        return true;
      } catch (error: any) {
        // Refresh token was revoked/invalid: clear so the UI asks to reconnect
        if (error?.response?.status === 401) {
          tokenManager.clearYouTubeTokens();
        }

        return false;
      } finally {
        youtubeRefreshPromise = null;
      }
    })();

    return youtubeRefreshPromise;
  },
};
