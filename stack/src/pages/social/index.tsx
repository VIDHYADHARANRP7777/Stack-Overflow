import Mainlayout from "@/layout/Mainlayout";
import { useAuth } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { useRouter } from "next/router";
import React, { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

interface Comment { _id: string; authorName: string; text: string; createdAt: string; }
interface Post {
  _id: string; authorName: string; authorAvatar: string; caption: string;
  mediaUrl: string; mediaType: "image" | "video" | "none";
  likeCount: number; likedByMe: boolean; shares: number; comments: Comment[]; createdAt: string;
}

function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function avatar(name: string) {
  return `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(name)}`;
}

const SocialFeedPage = () => {
  const { user } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [caption, setCaption] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaType, setMediaType] = useState<"image" | "video" | "none">("none");
  const [posting, setPosting] = useState(false);
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [showComments, setShowComments] = useState<Record<string, boolean>>({});
  const [friendId, setFriendId] = useState("");

  const fetchPosts = async () => {
    try {
      const res = await axiosInstance.get("/api/social");
      setPosts(res.data.posts || []);
    } catch { toast.error("Failed to load posts"); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchPosts(); }, []);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { toast.error("Please login to post"); router.push("/auth"); return; }
    if (!caption.trim() && !mediaUrl) { toast.error("Add a caption or media URL"); return; }
    setPosting(true);
    try {
      const res = await axiosInstance.post("/api/social", { caption, mediaUrl, mediaType });
      setPosts([res.data.post, ...posts]);
      setCaption(""); setMediaUrl(""); setMediaType("none");
      toast.success("Posted!");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to post");
    } finally { setPosting(false); }
  };

  const handleLike = async (id: string) => {
    if (!user) { toast.error("Login to like"); return; }
    try {
      const res = await axiosInstance.put(`/api/social/${id}/like`, {});
      setPosts(posts.map(p => p._id === id ? { ...p, likeCount: res.data.likeCount, likedByMe: res.data.likedByMe } : p));
    } catch { toast.error("Failed to like"); }
  };

  const handleShare = async (id: string) => {
    if (!user) { toast.error("Login to share"); return; }
    try {
      const res = await axiosInstance.put(`/api/social/${id}/share`, {});
      setPosts(posts.map(p => p._id === id ? { ...p, shares: res.data.shares } : p));
      toast.success("Shared!");
    } catch { toast.error("Failed to share"); }
  };

  const handleComment = async (id: string) => {
    if (!user) { toast.error("Login to comment"); return; }
    const text = commentText[id]?.trim();
    if (!text) { toast.error("Comment cannot be empty"); return; }
    try {
      const res = await axiosInstance.post(`/api/social/${id}/comment`, { text });
      setPosts(posts.map(p => p._id === id ? { ...p, comments: [...p.comments, res.data.comment] } : p));
      setCommentText({ ...commentText, [id]: "" });
    } catch { toast.error("Failed to comment"); }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { toast.error("Login first"); return; }
    if (!friendId.trim()) { toast.error("Enter a user ID"); return; }
    try {
      await axiosInstance.post("/api/social/friend/add", { friendId: friendId.trim() });
      toast.success("Friend added! You now have more posting privileges.");
      setFriendId("");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to add friend");
    }
  };

  return (
    <Mainlayout>
      <div className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Social Feed</h1>

        {/* Add Friend */}
        {user && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
            <h2 className="text-sm font-semibold text-blue-800 mb-2">Add a Friend to unlock more posts</h2>
            <form onSubmit={handleAddFriend} className="flex gap-2">
              <input
                type="text"
                value={friendId}
                onChange={e => setFriendId(e.target.value)}
                placeholder="Enter friend's user ID"
                className="flex-1 border border-blue-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
                Add Friend
              </button>
            </form>
            <p className="text-xs text-blue-600 mt-2">
              0 friends = no posts · 1 friend = 1 post/day · 2 friends = 2 posts/day · 10+ friends = unlimited
            </p>
          </div>
        )}

        {/* Create Post */}
        {user && (
          <form onSubmit={handlePost} className="bg-white border border-gray-200 rounded-xl p-5 mb-6 shadow-sm">
            <div className="flex items-start gap-3">
              <img src={avatar((user as any).name)} alt="me" className="w-10 h-10 rounded-full border-2 border-orange-400" />
              <div className="flex-1 space-y-3">
                <textarea
                  value={caption}
                  onChange={e => setCaption(e.target.value)}
                  placeholder="What's on your mind?"
                  className="w-full border border-gray-200 rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-orange-400"
                  rows={3}
                />
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={mediaUrl}
                    onChange={e => setMediaUrl(e.target.value)}
                    placeholder="Optional: Image/Video URL"
                    className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                  <select
                    value={mediaType}
                    onChange={e => setMediaType(e.target.value as any)}
                    className="border border-gray-200 rounded-lg px-2 py-2 text-sm"
                  >
                    <option value="none">No media</option>
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={posting}
                  className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
                >
                  {posting ? "Posting..." : "Post"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Feed */}
        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading posts...</div>
        ) : posts.length === 0 ? (
          <div className="text-center py-12 text-gray-500">No posts yet. Be the first to post!</div>
        ) : (
          <div className="space-y-5">
            {posts.map(post => (
              <div key={post._id} className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <img src={post.authorAvatar || avatar(post.authorName)} alt={post.authorName} className="w-10 h-10 rounded-full border-2 border-orange-300" />
                  <div>
                    <p className="font-semibold text-sm text-gray-800">{post.authorName}</p>
                    <p className="text-xs text-gray-400">{timeAgo(post.createdAt)}</p>
                  </div>
                </div>

                {post.caption && <p className="px-4 pb-3 text-sm text-gray-700">{post.caption}</p>}

                {post.mediaUrl && post.mediaType === "image" && (
                  <img src={post.mediaUrl} alt="post media" className="w-full max-h-96 object-cover" />
                )}
                {post.mediaUrl && post.mediaType === "video" && (
                  <video src={post.mediaUrl} controls className="w-full max-h-96" />
                )}

                <div className="flex items-center gap-4 px-4 py-3 border-t border-gray-100">
                  <button onClick={() => handleLike(post._id)} className={`flex items-center gap-1 text-sm ${post.likedByMe ? "text-red-500 font-semibold" : "text-gray-500 hover:text-red-400"}`}>
                    ❤️ {post.likeCount}
                  </button>
                  <button onClick={() => setShowComments({ ...showComments, [post._id]: !showComments[post._id] })} className="flex items-center gap-1 text-sm text-gray-500 hover:text-blue-500">
                    💬 {post.comments.length}
                  </button>
                  <button onClick={() => handleShare(post._id)} className="flex items-center gap-1 text-sm text-gray-500 hover:text-green-500">
                    🔗 {post.shares}
                  </button>
                </div>

                {showComments[post._id] && (
                  <div className="px-4 pb-4 space-y-3">
                    {post.comments.map(c => (
                      <div key={c._id} className="bg-gray-50 rounded-lg p-3">
                        <p className="text-xs font-semibold text-gray-700">{c.authorName} <span className="font-normal text-gray-400">· {timeAgo(c.createdAt)}</span></p>
                        <p className="text-sm text-gray-600 mt-1">{c.text}</p>
                      </div>
                    ))}
                    {user && (
                      <div className="flex gap-2">
                        <input
                          value={commentText[post._id] || ""}
                          onChange={e => setCommentText({ ...commentText, [post._id]: e.target.value })}
                          placeholder="Write a comment..."
                          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                          onKeyDown={e => e.key === "Enter" && handleComment(post._id)}
                        />
                        <button onClick={() => handleComment(post._id)} className="bg-orange-500 text-white px-3 py-2 rounded-lg text-sm hover:bg-orange-600">
                          Post
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Mainlayout>
  );
};

export default SocialFeedPage;
