import { tokenManager } from "./token-manager";

export interface YouTubePlaylist {
  id: string;
  title: string;
  description: string;
  thumbnail_url: string | null;
  item_count: number;
  url: string;
}

/**
 * YouTube API functions
 */
export const youtubeAPI = {
  /**
   * List the connected user's YouTube playlists
   */
  getMyPlaylists: async (): Promise<YouTubePlaylist[]> => {
    // Refreshes the token first if it is expired/expiring
    const tokens = await tokenManager.getValidTokens();

    if (!tokens.youtube) {
      throw new Error(
        "YouTube account not connected. Please connect it on the home page.",
      );
    }

    const api = (await import("./index")).default;
    const response = await api.get("/youtube/playlists", {
      headers: { "X-YouTube-Token": tokens.youtube },
    });

    return response.data?.playlists ?? [];
  },
};
