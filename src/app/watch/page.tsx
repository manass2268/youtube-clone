/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Header from "../../components/Header";
import { Loader2, ThumbsUp, Share2, Check } from "lucide-react";

function WatchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const videoId = searchParams.get("v");

  const [videoDetails, setVideoDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!videoId) return;

    const fetchVideoDetails = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoId}&key=${process.env.NEXT_PUBLIC_YOUTUBE_API_KEY}`
        );
        const data = await res.json();
        if (data.items && data.items.length > 0) {
          setVideoDetails(data.items[0]);
        }
      } catch (err) {
        console.error("Error fetching video details:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchVideoDetails();
  }, [videoId]);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!videoId) {
    return (
      <div className="flex items-center justify-center h-screen bg-white dark:bg-[#0f0f0f] text-black dark:text-white">
        No video selected.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#0f0f0f] text-black dark:text-[#f1f1f1]">
      <Header
        toggleSidebar={() => router.push("/")}
        onSearch={(term) => router.push(`/?search=${encodeURIComponent(term)}`)}
      />

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6">
        {/* Video Player */}
        <div className="w-full aspect-video rounded-xl overflow-hidden bg-black">
          <iframe
            className="w-full h-full"
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
            title="YouTube video player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>

        {/* Video Info */}
        {loading ? (
          <div className="py-6 flex items-center gap-2 text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading details...
          </div>
        ) : videoDetails ? (
          <div className="mt-4">
            <h1 className="text-xl font-bold">{videoDetails.snippet.title}</h1>

            <div className="flex flex-wrap items-center justify-between gap-4 mt-3 pb-4 border-b border-gray-200 dark:border-[#272727]">
              <div>
                <p className="font-semibold text-base">
                  {videoDetails.snippet.channelTitle}
                </p>
                <p className="text-xs text-gray-500 dark:text-[#aaaaaa]">
                  {Number(videoDetails.statistics?.viewCount || 0).toLocaleString()} views
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button className="flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#3f3f3f] text-sm font-medium transition-colors">
                  <ThumbsUp className="w-4 h-4" />
                  {Number(videoDetails.statistics?.likeCount || 0).toLocaleString()}
                </button>
                <button
                  onClick={handleShare}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#3f3f3f] text-sm font-medium transition-colors"
                >
                  {copied ? <Check className="w-4 h-4 text-green-500" /> : <Share2 className="w-4 h-4" />}
                  {copied ? "Copied" : "Share"}
                </button>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-xl bg-gray-100 dark:bg-[#272727] text-sm whitespace-pre-line">
              {videoDetails.snippet.description}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center h-screen bg-[#0f0f0f]">
          <Loader2 className="w-10 h-10 animate-spin text-[#aaaaaa]" />
        </div>
      }
    >
      <WatchContent />
    </Suspense>
  );
}