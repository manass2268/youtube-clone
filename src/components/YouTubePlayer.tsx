/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  Settings,
  Subtitles,
  RectangleHorizontal,
  SkipForward,
} from "lucide-react";

interface YouTubePlayerProps {
  videoId: string;
  onNextVideo?: () => void;
  isTheater?: boolean;
  onToggleTheater?: () => void;
}

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

function formatTime(seconds: number): string {
  if (!seconds || isNaN(seconds)) return "0:00";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const secsStr = secs < 10 ? `0${secs}` : `${secs}`;
  if (hrs > 0) {
    const minsStr = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hrs}:${minsStr}:${secsStr}`;
  }
  return `${mins}:${secsStr}`;
}

export default function YouTubePlayer({
  videoId,
  onNextVideo,
  isTheater = false,
  onToggleTheater,
}: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerHostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const hideTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [autoplay, setAutoplay] = useState(true);
  const [ccEnabled, setCcEnabled] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  const resetHideTimer = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (playerRef.current?.getPlayerState?.() === 1) {
        setShowControls(false);
        setShowSettings(false);
      }
    }, 3000);
  }, []);

  // Load YouTube IFrame API & Initialize Player
  useEffect(() => {
    let isMounted = true;

    const initPlayer = () => {
      if (!isMounted || !playerHostRef.current) return;

      // Destroy old player if exists
      if (playerRef.current?.destroy) {
        playerRef.current.destroy();
      }

      playerRef.current = new window.YT.Player(playerHostRef.current, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 1,
          controls: 0, // Hide default YouTube embed controls
          disablekb: 1,
          fs: 0,
          rel: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (event: any) => {
            if (!isMounted) return;
            setIsReady(true);
            setDuration(event.target.getDuration() || 0);
            setVolume(event.target.getVolume() ?? 100);
            event.target.playVideo();
          },
          onStateChange: (event: any) => {
            if (!isMounted) return;
            const state = event.data;
            if (state === 1) {
              setIsPlaying(true);
              setDuration(event.target.getDuration() || 0);
              resetHideTimer();
            } else if (state === 2) {
              setIsPlaying(false);
              setShowControls(true);
            } else if (state === 0) {
              setIsPlaying(false);
              setShowControls(true);
              if (autoplay && onNextVideo) onNextVideo();
            }
          },
        },
      });
    };

    if (window.YT && window.YT.Player) {
      initPlayer();
    } else {
      const existingScript = document.getElementById("youtube-iframe-api");
      if (!existingScript) {
        const tag = document.createElement("script");
        tag.id = "youtube-iframe-api";
        tag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(tag);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevReady) prevReady();
        initPlayer();
      };
    }

    return () => {
      isMounted = false;
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (playerRef.current?.destroy) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
    };
  }, [videoId]);

  // Update progress bar every 500ms
  useEffect(() => {
    const interval = setInterval(() => {
      if (playerRef.current?.getCurrentTime) {
        const time = playerRef.current.getCurrentTime();
        if (typeof time === "number") setCurrentTime(time);
      }
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Track Fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const togglePlay = () => {
    if (!playerRef.current || !isReady) return;
    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
    resetHideTimer();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = Number(e.target.value);
    setCurrentTime(newTime);
    playerRef.current?.seekTo?.(newTime, true);
    resetHideTimer();
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    if (val === 0) {
      setIsMuted(true);
      playerRef.current?.mute?.();
    } else {
      setIsMuted(false);
      playerRef.current?.unMute?.();
      playerRef.current?.setVolume?.(val);
    }
  };

  const toggleMute = () => {
    if (!playerRef.current) return;
    if (isMuted) {
      playerRef.current.unMute();
      setIsMuted(false);
      if (volume === 0) {
        setVolume(50);
        playerRef.current.setVolume(50);
      }
    } else {
      playerRef.current.mute();
      setIsMuted(true);
    }
  };

  const toggleCC = () => {
    if (!playerRef.current) return;
    const next = !ccEnabled;
    setCcEnabled(next);
    if (next) {
      playerRef.current.loadModule?.("captions");
      playerRef.current.setOption?.("captions", "track", { languageCode: "en" });
    } else {
      playerRef.current.unloadModule?.("captions");
    }
  };

  const changeSpeed = (rate: number) => {
    setPlaybackRate(rate);
    playerRef.current?.setPlaybackRate?.(rate);
    setShowSettings(false);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={resetHideTimer}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      className="relative w-full aspect-video rounded-xl overflow-hidden bg-black select-none group shadow-lg"
    >
      {/* YouTube IFrame Mount */}
      <div className="w-full h-full pointer-events-none">
        <div ref={playerHostRef} className="w-full h-full" />
      </div>

      {/* Clickable Overlay (Play/Pause on click, Fullscreen on double-click) */}
      <div
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        className="absolute inset-0 z-10 cursor-pointer"
      />

      {/* Center Play Icon when Paused */}
      {!isPlaying && isReady && (
        <div
          onClick={togglePlay}
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 cursor-pointer"
        >
          <div className="w-16 h-16 rounded-full bg-black/70 flex items-center justify-center text-white hover:scale-105 transition-transform">
            <Play className="w-8 h-8 fill-white ml-1" />
          </div>
        </div>
      )}

      {/* Playback Speed Settings Menu */}
      {showSettings && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-16 right-4 z-30 w-44 bg-[#1f1f1f]/95 backdrop-blur-md text-white rounded-xl py-2 shadow-2xl border border-white/10 text-sm"
        >
          <p className="px-3 py-1.5 text-xs text-gray-400 font-semibold border-b border-white/10">
            Playback speed
          </p>
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
            <button
              key={rate}
              onClick={() => changeSpeed(rate)}
              className={`w-full text-left px-3 py-1.5 hover:bg-white/10 flex items-center justify-between cursor-pointer ${
                playbackRate === rate ? "text-red-500 font-semibold" : ""
              }`}
            >
              <span>{rate === 1 ? "Normal" : `${rate}x`}</span>
              {playbackRate === rate && <span>✓</span>}
            </button>
          ))}
        </div>
      )}

      {/* Real YouTube-Style Bottom Control Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 left-0 right-0 z-20 px-3 pb-2.5 pt-10 bg-gradient-to-t from-black/90 via-black/45 to-transparent transition-opacity duration-200 ${
          showControls ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Red Progress / Seek Bar */}
        <div className="relative w-full h-3 flex items-center group/seek mb-1">
          <div className="w-full h-1 group-hover/seek:h-1.5 bg-white/30 rounded-full overflow-hidden transition-all">
            <div
              className="h-full bg-[#ff0000]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            onChange={handleSeek}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <div
            className="pointer-events-none absolute w-3 h-3 bg-[#ff0000] rounded-full -ml-1.5 opacity-0 group-hover/seek:opacity-100 transition-opacity"
            style={{ left: `${progressPercent}%` }}
          />
        </div>

        {/* Bottom Buttons Row */}
        <div className="flex items-center justify-between text-white">
          {/* Left Controls: Play, Next, Volume, Timestamp */}
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-white" />
              ) : (
                <Play className="w-5 h-5 fill-white" />
              )}
            </button>

            {onNextVideo && (
              <button
                onClick={onNextVideo}
                className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
                title="Next"
              >
                <SkipForward className="w-5 h-5 fill-white" />
              </button>
            )}

            {/* Volume + Hover Slider */}
            <div className="flex items-center gap-1.5 group/vol">
              <button
                onClick={toggleMute}
                className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-5 h-5" />
                ) : volume < 50 ? (
                  <Volume1 className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-0 group-hover/vol:w-16 transition-all duration-200 accent-white h-1 cursor-pointer opacity-0 group-hover/vol:opacity-100"
              />
            </div>

            {/* Timestamp */}
            <span className="text-xs font-medium text-white/90 tabular-nums ml-1">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Right Controls: Autoplay, CC, Settings, Theater, Fullscreen */}
          <div className="flex items-center gap-2">
            {/* Autoplay Toggle Pill */}
            <button
              onClick={() => setAutoplay(!autoplay)}
              title={`Autoplay is ${autoplay ? "on" : "off"}`}
              className="flex items-center px-1.5 py-1 cursor-pointer"
            >
              <div
                className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                  autoplay ? "bg-white/90 justify-end" : "bg-white/30 justify-start"
                }`}
              >
                <div className="w-3 h-3 rounded-full bg-black flex items-center justify-center">
                  <Play className="w-2 h-2 fill-white text-white" />
                </div>
              </div>
            </button>

            {/* Subtitles / CC */}
            <button
              onClick={toggleCC}
              className={`p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer relative ${
                ccEnabled ? "text-white" : "text-white/80"
              }`}
              title="Subtitles/closed captions"
            >
              <Subtitles className="w-5 h-5" />
              {ccEnabled && (
                <span className="absolute bottom-0.5 left-2 right-2 h-0.5 bg-[#ff0000] rounded-full" />
              )}
            </button>

            {/* Settings */}
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`p-1.5 hover:bg-white/10 rounded-full transition-transform duration-200 cursor-pointer ${
                showSettings ? "rotate-45" : ""
              }`}
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>

            {/* Theater Mode */}
            {onToggleTheater && (
              <button
                onClick={onToggleTheater}
                className={`p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer hidden lg:block ${
                  isTheater ? "text-white" : "text-white/80"
                }`}
                title={isTheater ? "Default view" : "Theater mode"}
              >
                <RectangleHorizontal className="w-5 h-5" />
              </button>
            )}

            {/* Fullscreen */}
            <button
              onClick={toggleFullscreen}
              className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title={isFullscreen ? "Exit full screen" : "Full screen"}
            >
              {isFullscreen ? (
                <Minimize className="w-5 h-5" />
              ) : (
                <Maximize className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}