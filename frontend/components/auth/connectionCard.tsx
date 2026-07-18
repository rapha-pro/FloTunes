"use client";

import { useState } from "react";
import { Button, Card, CardBody, Chip } from "@heroui/react";
import { CheckCircle2, LogOut } from "lucide-react";

import { SpotifyIcon, YouTubeIcon } from "@/components/icons";
import { oauthFlow, tokenManager } from "@/utils/api";
import { ConnectedUser } from "@/utils/useAuthStatus";

interface ConnectionCardProps {
  platform: "spotify" | "youtube";
  isConnected: boolean;
  user: ConnectedUser | null;
  onDisconnected?: () => void;
}

const PLATFORM_CONFIG = {
  spotify: {
    label: "Spotify",
    Icon: SpotifyIcon,
    iconColor: "text-green-500",
    iconBg: "bg-green-500/10",
    connectClass: "bg-green-600 hover:bg-green-500 text-white",
    ringClass: "border-green-500/40",
    description: "Where your playlist will be created",
  },
  youtube: {
    label: "YouTube",
    Icon: YouTubeIcon,
    iconColor: "text-red-500",
    iconBg: "bg-red-500/10",
    connectClass: "bg-red-600 hover:bg-red-500 text-white",
    ringClass: "border-red-500/40",
    description: "Where your playlist comes from",
  },
} as const;

/**
 * Standard account-connection card: brand icon, platform name, connection
 * status with the connected account's avatar/name, and a Connect/Disconnect
 * action.
 */
export default function ConnectionCard({
  platform,
  isConnected,
  user,
  onDisconnected,
}: ConnectionCardProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const config = PLATFORM_CONFIG[platform];
  const { Icon } = config;

  const handleConnect = () => {
    setError(null);
    setIsConnecting(true);

    try {
      if (platform === "spotify") {
        oauthFlow.startSpotifyAuth();
      } else {
        oauthFlow.startYouTubeAuth();
      }
      // The browser navigates away to the provider; no need to reset state
    } catch {
      setIsConnecting(false);
      setError(`Could not start ${config.label} login. Please try again.`);
    }
  };

  const handleDisconnect = () => {
    if (platform === "spotify") {
      tokenManager.clearSpotifyTokens();
    } else {
      tokenManager.clearYouTubeTokens();
    }
    onDisconnected?.();
  };

  return (
    <Card
      className={`w-full bg-gray-800/60 backdrop-blur-sm border ${
        isConnected ? config.ringClass : "border-gray-700"
      }`}
    >
      <CardBody className="p-4">
        <div className="flex items-center gap-3">
          {/* Brand icon or connected user's avatar */}
          {isConnected && user?.image ? (
            <img
              alt={user.name}
              className="h-10 w-10 rounded-full object-cover shrink-0"
              src={user.image}
            />
          ) : (
            <div
              className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${config.iconBg}`}
            >
              <Icon className={config.iconColor} size={22} />
            </div>
          )}

          {/* Status text */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-white font-semibold">{config.label}</span>
              {isConnected && (
                <Chip
                  color="success"
                  size="sm"
                  startContent={<CheckCircle2 size={14} />}
                  variant="flat"
                >
                  Connected
                </Chip>
              )}
            </div>
            <p className="text-gray-400 text-sm truncate">
              {isConnected
                ? user?.name || "Account connected"
                : config.description}
            </p>
          </div>

          {/* Action */}
          {isConnected ? (
            <Button
              className="text-gray-300 shrink-0"
              size="sm"
              startContent={<LogOut size={14} />}
              variant="bordered"
              onPress={handleDisconnect}
            >
              Disconnect
            </Button>
          ) : (
            <Button
              className={`shrink-0 ${config.connectClass}`}
              isLoading={isConnecting}
              size="sm"
              startContent={!isConnecting && <Icon size={16} />}
              onPress={handleConnect}
            >
              Connect
            </Button>
          )}
        </div>

        {error && <p className="text-red-400 text-sm mt-3">{error}</p>}
      </CardBody>
    </Card>
  );
}
