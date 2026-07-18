"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRouter } from "next/navigation";

import Phone from "@/components/phone";
import ConnectionCard from "@/components/auth/connectionCard";
import { authAPI } from "@/utils/api";
import { useAuthStatus } from "@/utils/useAuthStatus";
import { killAnimations } from "@/utils/cleaning_animations";
import { inactivityTracker } from "@/utils/inactivity-tracker";
import { numPlaylistTransfered } from "@/utils/site";

export default function Hero() {
  const heroRef = useRef<HTMLDivElement>(null);
  const celebrationRef = useRef<HTMLDivElement>(null);
  const musicNotesRef = useRef<HTMLDivElement>(null);
  const auth = useAuthStatus();
  const [backendStatus, setBackendStatus] = useState<{
    spotify_configured: boolean;
    youtube_configured: boolean;
    message: string;
  } | null>(null);

  const router = useRouter();

  // Animation constants
  const MUSIC_NOTES_COUNT = 8;
  const MUSIC_NOTE_SYMBOLS = ["♪", "♫", "♬", "♩"];

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    // Check backend OAuth configuration
    authAPI
      .checkStatus()
      .then(setBackendStatus)
      .catch(() => {
        // Backend OAuth status check failed
      });

    // Check if animation has already played in this session
    const hasPlayedAnimation = sessionStorage.getItem("heroAnimated");

    // Small delay to ensure DOM is ready
    const timeoutId = setTimeout(() => {
      // Only play the entrance animations once per session — replaying them on
      // every navigation back to the home page makes it feel like a full reload
      if (!hasPlayedAnimation) {
        // Enhanced title animation with rotation and scale
        gsap.fromTo(
          ".hero-title",
          { y: 50, opacity: 0, rotationX: -15 },
          {
            y: 0,
            opacity: 1,
            rotationX: 0,
            duration: 1,
            delay: 0.2,
            ease: "power3.out",
          },
        );

        gsap.fromTo(
          ".hero-description",
          { y: 50, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            delay: 0.4,
            ease: "power3.out",
          },
        );

        // Stagger animation for buttons
        gsap.fromTo(
          ".hero-buttons > div",
          { x: -30, opacity: 0, scale: 0.9 },
          {
            x: 0,
            opacity: 1,
            scale: 1,
            duration: 0.6,
            delay: 0.6,
            stagger: 0.1,
            ease: "back.out(1.4)",
          },
        );

        // Enhanced phone animation with rotation
        gsap.fromTo(
          ".hero-image",
          { scale: 0.7, opacity: 0, rotationY: -20 },
          {
            scale: 1,
            opacity: 1,
            rotationY: 0,
            duration: 1.2,
            delay: 0.5,
            ease: "elastic.out(1, 0.6)",
          },
        );

        // Animate gradient orbs with pulsing effect
        gsap.fromTo(
          ".gradient-orb",
          { scale: 0, opacity: 0 },
          {
            scale: 1,
            opacity: 1,
            duration: 1.5,
            delay: 0.3,
            stagger: 0.2,
            ease: "power2.out",
          },
        );
      }

      // Create floating music notes
      if (musicNotesRef.current) {
        for (let i = 0; i < MUSIC_NOTES_COUNT; i++) {
          const note = document.createElement("div");
          const noteSymbol =
            MUSIC_NOTE_SYMBOLS[
              Math.floor(Math.random() * MUSIC_NOTE_SYMBOLS.length)
            ];

          note.className =
            "absolute text-2xl opacity-0 pointer-events-none music-note";
          note.textContent = noteSymbol;
          note.style.left = `${Math.random() * 100}%`;
          note.style.top = `${Math.random() * 100}%`;
          note.style.color = i % 2 === 0 ? "#22c55e" : "#ef4444";

          musicNotesRef.current.appendChild(note);

          // Animate notes floating across
          gsap.to(note, {
            x: (Math.random() - 0.5) * 400,
            y: (Math.random() - 0.5) * 300 - 100,
            opacity: 0.6,
            rotation: Math.random() * 360,
            duration: 3 + Math.random() * 2,
            delay: 1 + i * 0.2,
            ease: "power1.inOut",
            repeat: -1,
            repeatDelay: 2,
            onRepeat: () => {
              // Reset position
              gsap.set(note, {
                x: 0,
                y: 0,
                opacity: 0,
              });
            },
          });
        }
      }

      // Mark animation as played in session storage
      if (typeof window !== "undefined") {
        sessionStorage.setItem("heroAnimated", "true");
      }
    }, 100);

    return () => {
      clearTimeout(timeoutId);

      [
        "hero-title",
        "hero-description",
        "hero-buttons",
        "hero-image",
        "gradient-orb",
        "music-note",
      ].forEach((selector) => {
        killAnimations(selector);
      });

      // Clean up music notes
      if (musicNotesRef.current) {
        musicNotesRef.current.innerHTML = "";
      }
    };
  }, []);

  const canProceed = auth.spotify && auth.youtube;

  // Track inactivity while any account is connected
  useEffect(() => {
    if (auth.spotify || auth.youtube) {
      inactivityTracker.start();
    } else {
      inactivityTracker.stop();
    }
  }, [auth.spotify, auth.youtube]);

  var hasPlayedCelebration =
    typeof window !== "undefined"
      ? sessionStorage.getItem("heroAuthenticationCelebrationPlayed")
      : null;

  // Trigger celebration animation when both accounts are connected
  useEffect(() => {
    if (canProceed && celebrationRef.current) {
      hasPlayedCelebration = sessionStorage.getItem(
        "heroAuthenticationCelebrationPlayed",
      );
      if (hasPlayedCelebration) return;

      triggerCelebration();
    }
  }, [canProceed]);

  const triggerCelebration = () => {
    // Mark celebration as played in session storage to avoid repeating
    sessionStorage.setItem("heroAuthenticationCelebrationPlayed", "true");

    // Create floating particles
    // Note: Particles animate for 2s, then component unmounts on redirect
    // Particles are cleaned up naturally via DOM cleanup on unmount
    if (celebrationRef.current) {
      for (let i = 0; i < 15; i++) {
        const particle = document.createElement("div");

        particle.className = "absolute w-3 h-3 rounded-full opacity-0";
        particle.style.background = i % 2 === 0 ? "#22c55e" : "#3b82f6";
        particle.style.left = "50%";
        particle.style.top = "50%";
        celebrationRef.current.appendChild(particle);

        gsap.to(particle, {
          x: (Math.random() - 0.5) * 200,
          y: (Math.random() - 0.5) * 200,
          opacity: 1,
          scale: Math.random() * 1.5 + 0.5,
          duration: 2,
          ease: "power2.out",
          onComplete: () => {
            // Safely remove particle if it still exists in the DOM
            if (particle && particle.parentNode) {
              particle.remove();
            }
          },
        });
      }
    }

    // Animate the celebration text
    gsap.fromTo(
      ".celebration-text",
      { scale: 0, opacity: 0, rotation: -10 },
      {
        scale: 1,
        opacity: 1,
        rotation: 0,
        duration: 1,
        ease: "back.out(1.7)",
        onComplete: () => {
          // Auto-hide after 2 seconds and then redirect
          setTimeout(() => {
            gsap.to(".celebration-text", {
              scale: 0.8,
              opacity: 0,
              duration: 0.5,
              ease: "power2.in",
              onComplete: () => {
                // Redirect to get-started after animation completes
                router.push("/get-started");
              },
            });
          }, 2000);
        },
      },
    );
  };

  const handleDisconnected = () => {
    // If both services are now logged out, allow the celebration to replay on reconnect
    if (!auth.spotify && !auth.youtube) {
      sessionStorage.removeItem("heroAuthenticationCelebrationPlayed");
    }
  };

  // Add useEffect for heartbeat animation
  useEffect(() => {
    if (canProceed) {
      const heartbeat = gsap.timeline({ repeat: -1 });

      heartbeat
        .to(".heartbeat-text", {
          opacity: 0.3,
          duration: 1.5,
          ease: "power2.inOut",
        })
        .to(".heartbeat-text", {
          opacity: 1,
          duration: 1.5,
          ease: "power2.inOut",
        });

      return () => {
        heartbeat.kill();
      };
    }
  }, [canProceed]);

  return (
    <section
      ref={heroRef}
      className="pt-32 pb-24 px-4 lg:px-16 md:pt-40 md:pb-32"
    >
      <div className="container mx-auto grid md:grid-cols-2 gap-12 items-center">
        <div>
          <h1 className="hero-title w-full text-4xl md:text-5xl lg:text-6xl font-extrabold mb-6">
            <span className="block">Transfer Your</span>
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-red-500 to-red-600">
              YouTube
            </span>
            <span className="block">Playlists to</span>
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-green-400 to-green-500">
              Spotify
            </span>
          </h1>
          <p className="hero-description text-gray-400 text-lg md:text-xl mb-8">
            Seamlessly migrate your music collections between platforms with
            just a few clicks. No more manual searching and rebuilding
            playlists.
          </p>

          {/* Celebration Animation - Fixed spacing */}
          <div
            ref={celebrationRef}
            className="relative mb-6 flex justify-center h-0"
          >
            {canProceed && !hasPlayedCelebration && (
              <div className="celebration-text absolute flex items-center gap-3 px-6 py-3 bg-gradient-to-r from-green-500/20 to-blue-500/20 backdrop-blur-md rounded-full border border-green-500/30 -top-12">
                <Sparkles className="text-yellow-400 animate-pulse" size={20} />
                <span className="text-white font-medium">
                  All Set! Ready to transfer your playlists
                </span>
                <Sparkles className="text-yellow-400 animate-pulse" size={20} />
              </div>
            )}
          </div>

          <div className="hero-buttons flex flex-col gap-3" id="get-started">
            <ConnectionCard
              isConnected={auth.youtube}
              platform="youtube"
              user={auth.youtubeUser}
              onDisconnected={handleDisconnected}
            />
            <ConnectionCard
              isConnected={auth.spotify}
              platform="spotify"
              user={auth.spotifyUser}
              onDisconnected={handleDisconnected}
            />
          </div>

          {/* Help Text */}
          <p className="text-gray-400 text-sm mt-4 mb-16 lg:mb-0 animate-pulse">
            {!canProceed &&
              "Connect both accounts to start transferring your playlists"}
            {canProceed &&
              "Head to Get Started in the navigation to begin transferring!"}
          </p>
        </div>

        <div className="hero-image relative">
          <div className="relative h-[400px] w-full">
            {/* Enhanced gradient orbs with class for animation */}
            <div className="gradient-orb absolute top-0 right-0 h-64 w-64 bg-green-500/20 rounded-full filter blur-3xl" />
            <div className="gradient-orb absolute bottom-0 left-0 h-64 w-64 bg-red-500/20 rounded-full filter blur-3xl" />
            <div className="gradient-orb absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 h-48 w-48 bg-purple-500/20 rounded-full filter blur-3xl" />

            {/* Music notes container */}
            <div
              ref={musicNotesRef}
              className="absolute inset-0 overflow-hidden pointer-events-none"
            />

            <div className="absolute inset-0 flex items-center justify-center">
              <Phone />
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto max-w-6xl mt-20 text-center">
        <div className="inline-flex gap-2 items-center px-4 py-2 bg-gray-800/50 rounded-full border border-gray-700">
          <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse" />
          <p className="text-sm">
            <span className="font-bold text-green-400">
              {numPlaylistTransfered}+
            </span>{" "}
            playlists transferred today
          </p>
        </div>
      </div>
    </section>
  );
}
