/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useSession } from "next-auth/react";

const CACHE_TTL = 10 * 60 * 1000; // 10 minutes cache

function getCached(key: string) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.timestamp > CACHE_TTL) {
      sessionStorage.removeItem(key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function setCached(key: string, data: any) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ timestamp: Date.now(), data }));
  } catch {
    // Ignore storage quota errors
  }
}

export function useYouTubeData(
  selectedCategory: string,
  activeTab: string,
  urlSearchQuery: string | null
) {
  const { data: session, status } = useSession();
  const [searchQuery, setSearchQuery] = useState("");
  const [videos, setVideos] = useState<any[]>([]);
  const [shorts, setShorts] = useState<any[]>([]);
  const [channelInfo, setChannelInfo] = useState<any>(null);
  const [isChannelView, setIsChannelView] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState("");

  // Prevent duplicate simultaneous fetches (Strict Mode / rapid clicks)
  const lastFetchKeyRef = useRef<string>("");
  const isFetchingRef = useRef<boolean>(false);

  const accessToken = (session as any)?.accessToken || "";

  const enrichVideosWithChannels = async (items: any[], alreadyHasDetails = false) => {
    const API_KEY = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
    let detailedItems = items;

    if (!alreadyHasDetails) {
      const videoIds = items.map((item: any) => item.id?.videoId || item.id).filter(Boolean).join(',');
      if (!videoIds) return [];

      const detailsRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoIds}&key=${API_KEY}`
      );
      const detailsData = await detailsRes.json();
      if (!detailsData.items) return [];
      detailedItems = detailsData.items;
    }

    const channelIds = [...new Set(detailedItems.map((item: any) => item.snippet.channelId))].join(',');
    if (!channelIds) return detailedItems;

    const channelsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${channelIds}&key=${API_KEY}`
    );
    const channelsData = await channelsRes.json();

    const channelAvatarMap: Record<string, string> = {};
    channelsData.items?.forEach((ch: any) => {
      channelAvatarMap[ch.id] = ch.snippet.thumbnails?.default?.url || '';
    });

    return detailedItems.map((vid: any) => ({
      ...vid,
      channelAvatar: channelAvatarMap[vid.snippet.channelId] || ''
    }));
  };

  const fetchYouTubeData = useCallback(async (term = "", pageToken = "", isLoadMore = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (isLoadMore) setIsFetchingMore(true);
    else setLoading(true);

    try {
      const API_KEY = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
      const cacheKey = `yt_cache_${selectedCategory}_${term}_${pageToken}`;

      // 1. Check cache first (0 API units!)
      if (!isLoadMore) {
        const cached = getCached(cacheKey);
        if (cached) {
          setVideos(cached.videos || []);
          setShorts(cached.shorts || []);
          setNextPageToken(cached.nextPageToken || "");
          setChannelInfo(cached.channelInfo || null);
          setIsChannelView(!!cached.isChannelView);
          return;
        }
      }

      const headers: any = {};
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
        headers.Accept = "application/json";
      }

      if (!isLoadMore) {
        setIsChannelView(false);
        setChannelInfo(null);
        setShorts([]);
      }

      // 2. Subscriptions (requires OAuth token)
      if (selectedCategory === "Subscriptions" && accessToken && !term) {
        let url = `https://www.googleapis.com/youtube/v3/subscriptions?part=snippet,contentDetails&mine=true&maxResults=20`;
        if (pageToken) url += `&pageToken=${pageToken}`;
        const res = await fetch(url, { headers });
        const data = await res.json();

        if (data.items) {
          const mappedChannels = data.items.map((item: any) => ({
            id: item.snippet.resourceId.channelId,
            snippet: { ...item.snippet, channelTitle: "Subscribed Channel" },
          }));
          setNextPageToken(data.nextPageToken || "");
          setVideos(isLoadMore ? prev => [...prev, ...mappedChannels] : mappedChannels);
          if (!isLoadMore) setCached(cacheKey, { videos: mappedChannels, nextPageToken: data.nextPageToken || "" });
        }
        return;
      }

      // 3. Liked Videos (requires OAuth token)
      if (selectedCategory === "Liked Videos" && accessToken && !term) {
        let url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&myRating=like&maxResults=20`;
        if (pageToken) url += `&pageToken=${pageToken}`;
        const res = await fetch(url, { headers });
        const data = await res.json();

        if (data.items) {
          const enriched = await enrichVideosWithChannels(data.items, true);
          setNextPageToken(data.nextPageToken || "");
          setVideos(isLoadMore ? prev => [...prev, ...enriched] : enriched);
          if (!isLoadMore) setCached(cacheKey, { videos: enriched, nextPageToken: data.nextPageToken || "" });
        }
        return;
      }

      // 4. Homepage "All" -> Use mostPopular (Costs only 1 unit instead of 100!)
      if (selectedCategory === "All" && !term) {
        let popularUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&chart=mostPopular&regionCode=IN&maxResults=16&key=${API_KEY}`;
        if (pageToken) popularUrl += `&pageToken=${pageToken}`;

        const res = await fetch(popularUrl);
        const data = await res.json();

        if (data.items) {
          const enrichedVideos = await enrichVideosWithChannels(data.items, true);
          setNextPageToken(data.nextPageToken || "");
          setVideos(isLoadMore ? prev => [...prev, ...enrichedVideos] : enrichedVideos);

          // Fetch Shorts only once and cache separately
          let fetchedShorts: any[] = [];
          if (!isLoadMore) {
            const cachedShorts = getCached("yt_cache_shorts_india");
            if (cachedShorts) {
              fetchedShorts = cachedShorts;
            } else {
              const shortsRes = await fetch(
                `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=8&q=${encodeURIComponent("#shorts india")}&type=video&videoDuration=short&regionCode=IN&key=${API_KEY}`
              );
              const shortsData = await shortsRes.json();
              if (shortsData.items) {
                const shortIds = shortsData.items.map((item: any) => item.id.videoId).filter(Boolean).join(',');
                if (shortIds) {
                  const sDetailsRes = await fetch(
                    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${shortIds}&key=${API_KEY}`
                  );
                  const sDetailsData = await sDetailsRes.json();
                  fetchedShorts = sDetailsData.items || [];
                  setCached("yt_cache_shorts_india", fetchedShorts);
                }
              }
            }
            setShorts(fetchedShorts);
            setCached(cacheKey, {
              videos: enrichedVideos,
              shorts: fetchedShorts,
              nextPageToken: data.nextPageToken || "",
            });
          }
        }
        return;
      }

      // 5. Category or Search Query
      const queryTerm = term || selectedCategory;
      let searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=16&q=${encodeURIComponent(queryTerm)}&type=video&order=relevance&regionCode=IN&key=${API_KEY}`;
      if (pageToken) searchUrl += `&pageToken=${pageToken}`;

      const searchRes = await fetch(searchUrl);
      const searchData = await searchRes.json();

      if (searchData.items) {
        const enrichedVideos = await enrichVideosWithChannels(searchData.items, false);
        setNextPageToken(searchData.nextPageToken || "");
        setVideos(isLoadMore ? prev => [...prev, ...enrichedVideos] : enrichedVideos);
        if (!isLoadMore) {
          setCached(cacheKey, { videos: enrichedVideos, nextPageToken: searchData.nextPageToken || "" });
        }
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
      setIsFetchingMore(false);
      isFetchingRef.current = false;
    }
  }, [selectedCategory, accessToken]);

  useEffect(() => {
    if (status === "loading") return;

    const currentKey = `${selectedCategory}|${activeTab}|${urlSearchQuery || ""}|${accessToken ? "auth" : "guest"}`;
    if (lastFetchKeyRef.current === currentKey) return;
    lastFetchKeyRef.current = currentKey;

    if (urlSearchQuery) {
      setSearchQuery(urlSearchQuery);
      fetchYouTubeData(urlSearchQuery);
    } else if (activeTab === "Home") {
      setSearchQuery("");
      setNextPageToken("");
      fetchYouTubeData();
    }
  }, [selectedCategory, activeTab, urlSearchQuery, accessToken, status, fetchYouTubeData]);

  return {
    searchQuery, setSearchQuery,
    videos, shorts, channelInfo, isChannelView,
    loading, isFetchingMore, nextPageToken, fetchYouTubeData
  };
}