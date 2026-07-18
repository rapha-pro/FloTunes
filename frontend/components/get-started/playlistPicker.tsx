"use client";

import { useEffect, useState } from "react";
import { Button, Card, CardBody, Spinner } from "@heroui/react";
import { CheckCircle2, ListMusic, RefreshCw } from "lucide-react";

import { YouTubeIcon } from "@/components/icons";
import { youtubeAPI, YouTubePlaylist } from "@/utils/api";

interface PlaylistPickerProps {
  selectedId: string | null;
  onSelect: (playlist: YouTubePlaylist) => void;
}

/**
 * Scrollable list of the connected user's YouTube playlists.
 * Clicking a card selects it for transfer.
 */
export default function PlaylistPicker({
  selectedId,
  onSelect,
}: PlaylistPickerProps) {
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPlaylists = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const results = await youtubeAPI.getMyPlaylists();

      setPlaylists(results);
    } catch (err: any) {
      const message =
        err?.response?.data?.detail ||
        err?.message ||
        "Could not load your YouTube playlists.";

      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPlaylists();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-3 py-8 text-gray-400">
        <Spinner color="danger" size="sm" />
        <span>Loading your YouTube playlists...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-6">
        <p className="text-red-400 text-sm mb-3">{error}</p>
        <Button
          size="sm"
          startContent={<RefreshCw size={14} />}
          variant="bordered"
          onPress={loadPlaylists}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (playlists.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-gray-400">
        <ListMusic size={24} />
        <p className="text-sm">
          No playlists found on your YouTube account. You can paste a playlist
          URL below instead.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-gray-300">
        <YouTubeIcon className="text-red-500" size={18} />
        <span className="font-medium">Your YouTube playlists</span>
        <span className="text-gray-500 text-sm">({playlists.length})</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
        {playlists.map((playlist) => {
          const isSelected = playlist.id === selectedId;

          return (
            <Card
              key={playlist.id}
              isPressable
              className={`border transition-colors ${
                isSelected
                  ? "border-green-500 bg-green-500/10"
                  : "border-gray-700 bg-gray-800/50 hover:border-gray-500"
              }`}
              onPress={() => onSelect(playlist)}
            >
              <CardBody className="p-3">
                <div className="flex items-center gap-3">
                  {playlist.thumbnail_url ? (
                    <img
                      alt={playlist.title}
                      className="h-12 w-20 rounded-md object-cover shrink-0"
                      src={playlist.thumbnail_url}
                    />
                  ) : (
                    <div className="h-12 w-20 rounded-md bg-gray-700 flex items-center justify-center shrink-0">
                      <ListMusic className="text-gray-400" size={18} />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 text-left">
                    <p className="text-white text-sm font-medium truncate">
                      {playlist.title}
                    </p>
                    <p className="text-gray-400 text-xs">
                      {playlist.item_count}{" "}
                      {playlist.item_count === 1 ? "video" : "videos"}
                    </p>
                  </div>

                  {isSelected && (
                    <CheckCircle2 className="text-green-400 shrink-0" size={18} />
                  )}
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
