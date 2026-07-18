import { rateLimiter } from "../rate-limiter";

import { tokenManager } from "./token-manager";

import {
  PlaylistTransferRequestProps,
  TransferResultResponseProps,
} from "@/types";

/**
 * Transfer API functions
 * These handle the actual playlist transfer logic and communicate with the backend.
 */
export const transferAPI = {
  /**
   * Direct transfer using POST with enhanced backend
   */
  directTransfer: async (
    data: PlaylistTransferRequestProps,
  ): Promise<TransferResultResponseProps> => {
    // Check rate limit before proceeding
    if (!rateLimiter.checkLimit("transfer")) {
      const resetTime = rateLimiter.getTimeUntilReset("transfer");
      const resetSeconds = Math.ceil(resetTime / 1000);

      throw new Error(
        `Rate limit exceeded. Please wait ${resetSeconds} seconds before trying again.`,
      );
    }

    // Get user's tokens, refreshing them first if they are expired/expiring
    const tokens = await tokenManager.getValidTokens();

    if (!tokens.spotify || !tokens.youtube) {
      throw new Error(
        "Your session has expired. Please reconnect your accounts on the home page.",
      );
    }

    // Import api here to avoid circular dependency
    const api = (await import("./index")).default;

    const postTransfer = async (spotifyToken: string, youtubeToken: string) =>
      api.post(
        "/transfer",
        {
          playlist_url: data.url,
          playlist_name: data.name,
          is_public: data.isPublic,
          description: data.description || "",
        },
        {
          headers: {
            "X-Spotify-Token": spotifyToken,
            "X-YouTube-Token": youtubeToken,
          },
        },
      );

    let response;

    try {
      response = await postTransfer(tokens.spotify, tokens.youtube);
    } catch (error: any) {
      // If the backend rejected our tokens, force-refresh both and retry once
      if (error?.response?.status !== 401) throw error;

      const [spotifyRefreshed, youtubeRefreshed] = await Promise.all([
        tokenManager.refreshSpotifyToken(),
        tokenManager.refreshYouTubeToken(),
      ]);

      if (!spotifyRefreshed && !youtubeRefreshed) throw error;

      const freshTokens = tokenManager.getTokens();

      if (!freshTokens.spotify || !freshTokens.youtube) throw error;

      response = await postTransfer(freshTokens.spotify, freshTokens.youtube);
    }

    // Backend returns the exact format we need
    const backendData = response.data;

    return {
      playlistId: backendData.playlist_id,
      playlistUrl: backendData.playlist_url,
      totalSongs: backendData.total_songs,
      transferredSongs: backendData.transferred_songs,
      failedSongs: backendData.failed_songs,
      songs: backendData.songs.map((song: any) => ({
        id: song.id,
        title: song.title,
        artist: song.artist,
        album: song.album,
        thumbnail: song.thumbnail,
        status: song.status,
        spotifyUrl: song.spotify_url,
        youtubeUrl: song.youtube_url,
        error: song.error,
      })),
      transferDuration: backendData.transfer_duration,
      createdAt: backendData.created_at,
    };
  },
};
