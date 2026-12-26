/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Header from "../../components/Header";
import { formatViews, parseDuration, timeAgo } from "../../utils/helpers";
import {
  Loader2,
  ThumbsUp,
  ThumbsDown,
  Share2,
  Check,
  Bell,
  ListPlus,
} from "lucide-react";

function WatchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: session } = useSession();
  const videoId = searchParams.get("v");

  const [videoDetails, setVideoDetails] = useState<any>(null);
  const [channelDetails, setChannelDetails] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [relatedVideos, setRelatedVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Interactive UI states
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    if (!videoId) return;

    const API_KEY = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;

    const fetchWatchPageData = async () => {
      setLoading(true);
      setShowFullDesc(false);
      try {
        // 1. Video details (1 unit)
        const vidRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoId}&key=${API_KEY}`
        );
        const vidData = await vidRes.json();
        const vid = vidData.items?.[0];
        if (vid) {
          setVideoDetails(vid);

          // 2. Channel avatar & subscriber count (1 unit)
          const chRes = await fetch(
            `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${vid.snippet.channelId}&key=${API_KEY}`
          );
          const chData = await chRes.json();
          setChannelDetails(chData.items?.[0] || null);
        }

        // 3. Real YouTube Comments (1 unit)
        const commRes = await fetch(
          `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${videoId}&maxResults=15&order=relevance&key=${API_KEY}`
        );
        const commData = await commRes.json();
        setComments(commData.items || []);

        // 4. Right Sidebar Recommended Videos (1 unit + cached)
        const cachedRelated = sessionStorage.getItem("yt_watch_related");
        if (cachedRelated) {
          setRelatedVideos(JSON.parse(cachedRelated));
        } else {
          const relRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&chart=mostPopular&regionCode=IN&maxResults=15&key=${API_KEY}`
          );
          const relData = await relRes.json();
          if (relData.items) {
            setRelatedVideos(relData.items);
            sessionStorage.setItem("yt_watch_related", JSON.stringify(relData.items));
          }
        }
      } catch (err) {
        console.error("Error loading watch page:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchWatchPageData();
  }, [videoId]);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const localComment = {
      id: Date.now().toString(),
      snippet: {
        topLevelComment: {
          snippet: {
            authorDisplayName: session?.user?.name || "You",
            authorProfileImageUrl: session?.user?.image || "",
            textDisplay: newComment,
            publishedAt: new Date().toISOString(),
            likeCount: 0,
          },
        },
      },
    };
    setComments((prev) => [localComment, ...prev]);
    setNewComment("");
  };

  if (!videoId) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#0f0f0f] text-white">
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

      {/* Main 2-Column YouTube Layout */}
      <div className="max-w-[1750px] mx-auto px-4 lg:px-6 py-4 flex flex-col lg:flex-row gap-6">
        
        {/* LEFT COLUMN: Video Player + Info + Comments */}
        <div className="flex-1 min-w-0">
          {/* 16:9 Video Player */}
          <div className="w-full aspect-video rounded-xl overflow-hidden bg-black shadow-lg">
            <iframe
              className="w-full h-full"
              src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
              title="YouTube video player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>

          {loading ? (
            <div className="py-8 flex items-center gap-2 text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading video details...
            </div>
          ) : videoDetails ? (
            <>
              {/* Video Title */}
              <h1 className="text-lg sm:text-xl font-bold mt-3 leading-snug">
                {videoDetails.snippet.title}
              </h1>

              {/* Channel Info & Action Buttons Row */}
              <div className="flex flex-wrap items-center justify-between gap-4 mt-3">
                {/* Channel Avatar + Name + Subscribe */}
                <div className="flex items-center gap-3">
                  {channelDetails?.snippet?.thumbnails?.default?.url ? (
                    <img
                      src={channelDetails.snippet.thumbnails.default.url}
                      alt={videoDetails.snippet.channelTitle}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center font-bold">
                      {videoDetails.snippet.channelTitle?.[0]}
                    </div>
                  )}

                  <div className="mr-2">
                    <p className="font-semibold text-[15px] leading-tight">
                      {videoDetails.snippet.channelTitle}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-[#aaaaaa]">
                      {channelDetails?.statistics?.subscriberCount
                        ? `${formatViews(channelDetails.statistics.subscriberCount)} subscribers`
                        : "Channel"}
                    </p>
                  </div>

                  <button
                    onClick={() => setSubscribed(!subscribed)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                      subscribed
                        ? "bg-gray-200 dark:bg-[#272727] text-black dark:text-white hover:bg-gray-300 dark:hover:bg-[#3f3f3f]"
                        : "bg-black dark:bg-[#f1f1f1] text-white dark:text-[#0f0f0f] hover:opacity-90"
                    }`}
                  >
                    {subscribed && <Bell className="w-4 h-4" />}
                    {subscribed ? "Subscribed" : "Subscribe"}
                  </button>
                </div>

                {/* Action Pills (Like/Dislike, Share, Save) */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center rounded-full bg-gray-100 dark:bg-[#272727] overflow-hidden">
                    <button
                      onClick={() => {
                        setLiked(!liked);
                        if (disliked) setDisliked(false);
                      }}
                      className={`flex items-center gap-2 px-4 py-2 text-sm font-medium hover:bg-gray-200 dark:hover:bg-[#3f3f3f] transition-colors cursor-pointer ${
                        liked ? "text-blue-500" : ""
                      }`}
                    >
                      <ThumbsUp className={`w-4 h-4 ${liked ? "fill-current" : ""}`} />
                      {formatViews(
                        String(
                          Number(videoDetails.statistics?.likeCount || 0) + (liked ? 1 : 0)
                        )
                      )}
                    </button>
                    <div className="w-[1px] h-6 bg-gray-300 dark:bg-[#3f3f3f]" />
                    <button
                      onClick={() => {
                        setDisliked(!disliked);
                        if (liked) setLiked(false);
                      }}
                      className={`px-3.5 py-2 hover:bg-gray-200 dark:hover:bg-[#3f3f3f] transition-colors cursor-pointer ${
                        disliked ? "text-blue-500" : ""
                      }`}
                    >
                      <ThumbsDown className={`w-4 h-4 ${disliked ? "fill-current" : ""}`} />
                    </button>
                  </div>

                  <button
                    onClick={handleShare}
                    className="flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#3f3f3f] text-sm font-medium transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-green-500" />
                    ) : (
                      <Share2 className="w-4 h-4" />
                    )}
                    {copied ? "Copied" : "Share"}
                  </button>

                  <button className="flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#3f3f3f] text-sm font-medium transition-colors cursor-pointer">
                    <ListPlus className="w-4 h-4" /> Save
                  </button>
                </div>
              </div>

              {/* Collapsible Description Box */}
              <div
                onClick={() => !showFullDesc && setShowFullDesc(true)}
                className={`mt-4 p-3.5 rounded-xl bg-gray-100 dark:bg-[#272727] text-sm ${
                  !showFullDesc ? "cursor-pointer hover:bg-gray-200 dark:hover:bg-[#333333]" : ""
                }`}
              >
                <div className="font-semibold mb-1 flex gap-2">
                  <span>{Number(videoDetails.statistics?.viewCount || 0).toLocaleString()} views</span>
                  <span>•</span>
                  <span>{timeAgo(videoDetails.snippet.publishedAt)}</span>
                </div>
                <p className={`whitespace-pre-line text-gray-800 dark:text-[#e5e5e5] ${!showFullDesc ? "line-clamp-3" : ""}`}>
                  {videoDetails.snippet.description}
                </p>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowFullDesc(!showFullDesc);
                  }}
                  className="mt-2 font-semibold text-black dark:text-white cursor-pointer"
                >
                  {showFullDesc ? "Show less" : "...more"}
                </button>
              </div>

              {/* Comments Section */}
              <div className="mt-6">
                <h2 className="text-lg font-bold mb-4">
                  {Number(videoDetails.statistics?.commentCount || comments.length).toLocaleString()} Comments
                </h2>

                {/* Add Comment Input */}
                <form onSubmit={handleAddComment} className="flex items-start gap-3 mb-6">
                  {session?.user?.image ? (
                    <img
                      src={session.user.image}
                      alt="User"
                      className="w-10 h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-purple-600 text-white flex items-center justify-center font-semibold text-sm shrink-0">
                      {session?.user?.name?.[0] || "U"}
                    </div>
                  )}
                  <div className="flex-1">
                    <input
                      type="text"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Add a comment..."
                      className="w-full bg-transparent border-b border-gray-300 dark:border-[#3f3f3f] focus:border-black dark:focus:border-white outline-none pb-1.5 text-sm"
                    />
                    {newComment && (
                      <div className="flex justify-end gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => setNewComment("")}
                          className="px-3.5 py-1.5 rounded-full text-sm font-medium hover:bg-gray-200 dark:hover:bg-[#272727]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 rounded-full text-sm font-medium bg-blue-600 text-white hover:bg-blue-700"
                        >
                          Comment
                        </button>
                      </div>
                    )}
                  </div>
                </form>

                {/* Comments List */}
                <div className="space-y-5">
                  {comments.map((item) => {
                    const c = item.snippet.topLevelComment.snippet;
                    return (
                      <div key={item.id} className="flex gap-3">
                        {c.authorProfileImageUrl ? (
                          <img
                            src={c.authorProfileImageUrl}
                            alt={c.authorDisplayName}
                            className="w-10 h-10 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center text-sm font-bold shrink-0">
                            {c.authorDisplayName?.[0] || "U"}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-black dark:text-[#f1f1f1]">
                              {c.authorDisplayName}
                            </span>
                            <span className="text-gray-500 dark:text-[#aaaaaa]">
                              {timeAgo(c.publishedAt)}
                            </span>
                          </div>
                          <p
                            className="text-sm mt-1 text-gray-800 dark:text-[#f1f1f1] break-words"
                            dangerouslySetInnerHTML={{ __html: c.textDisplay }}
                          />
                          <div className="flex items-center gap-4 mt-2 text-xs text-gray-500 dark:text-[#aaaaaa]">
                            <span className="flex items-center gap-1">
                              <ThumbsUp className="w-3.5 h-3.5" /> {c.likeCount || 0}
                            </span>
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* RIGHT COLUMN: Recommended Videos Sidebar */}
        <div className="w-full lg:w-[400px] xl:w-[420px] shrink-0">
          <h3 className="text-sm font-semibold mb-3 text-gray-500 dark:text-[#aaaaaa]">
            Up Next
          </h3>
          <div className="flex flex-col gap-3">
            {relatedVideos
              .filter((v) => v.id !== videoId)
              .map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => router.push(`/watch?v=${vid.id}`)}
                  className="flex gap-2.5 cursor-pointer group"
                >
                  {/* Compact Thumbnail */}
                  <div className="relative w-[168px] h-[94px] rounded-lg overflow-hidden bg-gray-800 shrink-0">
                    <img
                      src={vid.snippet?.thumbnails?.medium?.url}
                      alt={vid.snippet?.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    {vid.contentDetails?.duration && (
                      <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[11px] font-medium px-1 py-0.5 rounded">
                        {parseDuration(vid.contentDetails.duration)}
                      </span>
                    )}
                  </div>

                  {/* Video Meta */}
                  <div className="flex flex-col min-w-0">
                    <h4 className="text-sm font-semibold line-clamp-2 leading-snug group-hover:text-blue-400 transition-colors">
                      {vid.snippet?.title}
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-[#aaaaaa] mt-1 truncate">
                      {vid.snippet?.channelTitle}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-[#aaaaaa]">
                      {formatViews(vid.statistics?.viewCount || "0")} views •{" "}
                      {timeAgo(vid.snippet?.publishedAt)}
                    </p>
                  </div>
                </div>
              ))}
          </div>
        </div>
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