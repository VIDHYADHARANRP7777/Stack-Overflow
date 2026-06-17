"use client";

import { useState, useEffect, useRef } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Comment {
  _id: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
}

interface Post {
  _id: string;
  authorName: string;
  authorAvatar: string;
  caption: string;
  mediaUrl: string;
  mediaType: "image" | "video" | "none";
  likeCount: number;
  likedByMe: boolean;
  shares: number;
  comments: Comment[];
  createdAt: string;
}

interface CurrentUser {
  _id: string;
  name: string;
  avatar?: string;
  friends?: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const API = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:5000";

function getToken(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("token") ?? "";
}

function friendLabel(count: number): string {
  if (count === 0) return "Make a friend to unlock posting";
  if (count > 10) return "Unlimited posts today 🎉";
  const limit = count <= 2 ? count : Math.min(count, 10);
  return `${limit} post${limit !== 1 ? "s" : ""} allowed today`;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function avatarUrl(seed: string): string {
  return `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(seed)}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Avatar({ src, name, size = 40 }: { src?: string; name: string; size?: number }) {
  const url = src || avatarUrl(name);
  return (
    <img
      src={url}
      alt={name}
      width={size}
      height={size}
      style={{
        borderRadius: "50%",
        objectFit: "cover",
        border: "2px solid #f0a500",
        flexShrink: 0,
        background: "#1e1e2e",
      }}
    />
  );
}

function Toast({ message }: { message: string }) {
  return <div style={styles.toast}>{message}</div>;
}

function PostCard({
  post,
  onLike,
  onShare,
  onComment,
}: {
  post: Post;
  onLike: (id: string) => void;
  onShare: (id: string) => void;
  onComment: (id: string, text: string) => void;
}) {
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleComment() {
    if (!commentText.trim() || submitting) return;
    setSubmitting(true);
    await onComment(post._id, commentText.trim());
    setCommentText("");
    setSubmitting(false);
  }

  return (
    <article style={styles.card}>
      {/* Header */}
      <div style={styles.cardHeader}>
        <Avatar src={post.authorAvatar} name={post.authorName} />
        <div style={{ flex: 1 }}>
          <span style={styles.authorName}>{post.authorName}</span>
          <span style={styles.timeText}>{timeAgo(post.createdAt)}</span>
        </div>
      </div>

      {/* Caption */}
      {post.caption && <p style={styles.caption}>{post.caption}</p>}

      {/* Media */}
      {post.mediaUrl && post.mediaType === "image" && (
        <img src={post.mediaUrl} alt="post" style={styles.media} />
      )}
      {post.mediaUrl && post.mediaType === "video" && (
        <video src={post.mediaUrl} controls style={styles.media} />
      )}

      {/* Actions */}
      <div style={styles.actions}>
        <button
          style={{ ...styles.actionBtn, color: post.likedByMe ? "#f0a500" : "#94a3b8" }}
          onClick={() => onLike(post._id)}
        >
          {post.likedByMe ? "♥" : "♡"} {post.likeCount}
        </button>
        <button
          style={styles.actionBtn}
          onClick={() => setShowComments((v) => !v)}
        >
          💬 {post.comments.length}
        </button>
        <button style={styles.actionBtn} onClick={() => onShare(post._id)}>
          ↗ {post.shares}
        </button>
      </div>

      {/* Comments */}
      {showComments && (
        <div style={styles.commentsSection}>
          {post.comments.map((c) => (
            <div key={c._id} style={styles.commentRow}>
              <Avatar src={c.authorAvatar} name={c.authorName} size={28} />
              <div style={styles.commentBubble}>
                <span style={styles.commentAuthor}>{c.authorName}</span>
                <span style={styles.commentText}>{c.text}</span>
                <span style={styles.commentTime}>{timeAgo(c.createdAt)}</span>
              </div>
            </div>
          ))}
          <div style={styles.commentInputRow}>
            <input
              style={styles.commentInput}
              placeholder="Write a comment…"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleComment()}
            />
            <button style={styles.sendBtn} onClick={handleComment} disabled={submitting}>
              ➤
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

// ─── Main Page Component ──────────────────────────────────────────────────────

export default function SocialFeed() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [caption, setCaption] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<"image" | "video">("image");
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const friendCount = currentUser?.friends?.length ?? 0;
  const canPost = friendCount > 0;

  // ── Load user from localStorage (set by your existing auth flow) ──────────
  useEffect(() => {
    const raw = localStorage.getItem("user");
    if (raw) {
      try {
        setCurrentUser(JSON.parse(raw));
      } catch (_) {}
    }
    fetchPosts();
  }, []);

  function showToast(msg: string, ms = 3500) {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  }

  // ── Fetch posts ───────────────────────────────────────────────────────────
  async function fetchPosts() {
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/social`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) setPosts(data.posts);
    } catch {
      showToast("Could not load posts. Is the server running?");
    } finally {
      setLoading(false);
    }
  }

  // ── Handle media file pick ────────────────────────────────────────────────
  function handleMediaChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaFile(file);
    setMediaType(file.type.startsWith("video") ? "video" : "image");
    setMediaPreview(URL.createObjectURL(file));
  }

  // ── Create post ───────────────────────────────────────────────────────────
  async function handlePost() {
    if (!canPost) {
      showToast("You need at least 1 friend to post. Connect with someone first!");
      return;
    }
    if (!caption.trim() && !mediaFile) {
      showToast("Add a caption or media to post.");
      return;
    }

    setPosting(true);

    try {
      // If there's a file, upload it first (adjust endpoint to match your setup)
      let uploadedUrl = "";
      if (mediaFile) {
        const form = new FormData();
        form.append("file", mediaFile);
        const upRes = await fetch(`${API}/api/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${getToken()}` },
          body: form,
        });
        if (upRes.ok) {
          const upData = await upRes.json();
          uploadedUrl = upData.url ?? "";
        }
      }

      const res = await fetch(`${API}/api/social`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          caption: caption.trim(),
          mediaUrl: uploadedUrl,
          mediaType: uploadedUrl ? mediaType : "none",
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        showToast("Posted! 🎉");
        setCaption("");
        setMediaFile(null);
        setMediaPreview(null);
        if (fileRef.current) fileRef.current.value = "";
        // Prepend new post optimistically
        const newPost: Post = {
          ...data.post,
          likeCount: 0,
          likedByMe: false,
          comments: [],
        };
        setPosts((prev) => [newPost, ...prev]);
      } else {
        showToast(data.message ?? "Failed to post.");
      }
    } catch {
      showToast("Network error. Please try again.");
    } finally {
      setPosting(false);
    }
  }

  // ── Like ──────────────────────────────────────────────────────────────────
  async function handleLike(id: string) {
    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p._id === id
          ? { ...p, likedByMe: !p.likedByMe, likeCount: p.likedByMe ? p.likeCount - 1 : p.likeCount + 1 }
          : p
      )
    );
    try {
      await fetch(`${API}/api/social/${id}/like`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
    } catch {
      // revert on failure
      setPosts((prev) =>
        prev.map((p) =>
          p._id === id
            ? { ...p, likedByMe: !p.likedByMe, likeCount: p.likedByMe ? p.likeCount - 1 : p.likeCount + 1 }
            : p
        )
      );
    }
  }

  // ── Share ─────────────────────────────────────────────────────────────────
  async function handleShare(id: string) {
    setPosts((prev) => prev.map((p) => (p._id === id ? { ...p, shares: p.shares + 1 } : p)));
    try {
      await fetch(`${API}/api/social/${id}/share`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      showToast("Shared! ↗");
    } catch {}
  }

  // ── Comment ───────────────────────────────────────────────────────────────
  async function handleComment(id: string, text: string) {
    try {
      const res = await fetch(`${API}/api/social/${id}/comment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (data.success) {
        setPosts((prev) =>
          prev.map((p) =>
            p._id === id ? { ...p, comments: [...p.comments, data.comment] } : p
          )
        );
      }
    } catch {}
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div style={styles.root}>
      {toast && <Toast message={toast} />}

      <div style={styles.container}>
        {/* Header */}
        <header style={styles.pageHeader}>
          <h1 style={styles.pageTitle}>Community Feed</h1>
          <p style={styles.pageSubtitle}>Share moments · Connect with peers</p>
        </header>

        {/* Composer */}
        {currentUser && (
          <section style={styles.composer}>
            <div style={styles.composerTop}>
              <Avatar src={currentUser.avatar} name={currentUser.name} size={44} />
              <textarea
                style={styles.captionInput}
                placeholder={
                  canPost ? "What's on your mind?" : "Add friends to unlock posting…"
                }
                value={caption}
                disabled={!canPost}
                onChange={(e) => setCaption(e.target.value)}
                rows={2}
              />
            </div>

            {mediaPreview && (
              <div style={styles.previewWrapper}>
                {mediaType === "image" ? (
                  <img src={mediaPreview} alt="preview" style={styles.mediaPreview} />
                ) : (
                  <video src={mediaPreview} controls style={styles.mediaPreview} />
                )}
                <button
                  style={styles.removeMedia}
                  onClick={() => {
                    setMediaFile(null);
                    setMediaPreview(null);
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                >
                  ✕
                </button>
              </div>
            )}

            <div style={styles.composerFooter}>
              <span style={{ ...styles.limitBadge, color: canPost ? "#4ade80" : "#f87171" }}>
                {friendLabel(friendCount)}
              </span>
              <div style={styles.composerActions}>
                <label style={styles.uploadLabel} title="Attach photo/video">
                  📎
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,video/*"
                    style={{ display: "none" }}
                    onChange={handleMediaChange}
                    disabled={!canPost}
                  />
                </label>
                <button
                  style={{
                    ...styles.postBtn,
                    opacity: canPost && !posting ? 1 : 0.45,
                    cursor: canPost && !posting ? "pointer" : "not-allowed",
                  }}
                  onClick={handlePost}
                  disabled={!canPost || posting}
                >
                  {posting ? "Posting…" : "Post"}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Feed */}
        {loading ? (
          <div style={styles.loadingState}>Loading feed…</div>
        ) : posts.length === 0 ? (
          <div style={styles.emptyState}>No posts yet. Be the first to share something!</div>
        ) : (
          <section style={styles.feed}>
            {posts.map((post) => (
              <PostCard
                key={post._id}
                post={post}
                onLike={handleLike}
                onShare={handleShare}
                onComment={handleComment}
              />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  root: {
    minHeight: "100vh",
    background: "linear-gradient(135deg,#0f0f1a 0%,#1a1a2e 60%,#16213e 100%)",
    fontFamily: "'DM Sans','Segoe UI',sans-serif",
    color: "#e2e8f0",
    padding: "24px 16px",
    position: "relative",
  },
  container: { maxWidth: 680, margin: "0 auto", display: "flex", flexDirection: "column", gap: 24 },
  pageHeader: { textAlign: "center", paddingBottom: 8, borderBottom: "1px solid #ffffff12" },
  pageTitle: {
    margin: 0,
    fontSize: 28,
    fontWeight: 800,
    letterSpacing: "-0.5px",
    background: "linear-gradient(90deg,#f0a500,#ff6b6b)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  pageSubtitle: { margin: "4px 0 0", fontSize: 13, color: "#94a3b8" },
  composer: {
    background: "#1e1e2e",
    borderRadius: 16,
    padding: 20,
    border: "1px solid #ffffff0f",
    boxShadow: "0 4px 24px #00000040",
    display: "flex",
    flexDirection: "column",
    gap: 14,
  },
  composerTop: { display: "flex", gap: 14, alignItems: "flex-start" },
  captionInput: {
    flex: 1,
    background: "#12121e",
    border: "1px solid #ffffff14",
    borderRadius: 10,
    padding: "10px 14px",
    color: "#e2e8f0",
    fontSize: 15,
    resize: "none",
    outline: "none",
    fontFamily: "inherit",
    width: "100%",
    boxSizing: "border-box",
  },
  composerFooter: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap",
  },
  limitBadge: { fontSize: 12, fontWeight: 600 },
  composerActions: { display: "flex", gap: 10, alignItems: "center" },
  uploadLabel: { fontSize: 20, cursor: "pointer", lineHeight: 1 },
  postBtn: {
    background: "linear-gradient(90deg,#f0a500,#ff6b6b)",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    padding: "8px 22px",
    fontWeight: 700,
    fontSize: 14,
    transition: "opacity 0.2s",
  },
  previewWrapper: { position: "relative", borderRadius: 10, overflow: "hidden" },
  mediaPreview: { width: "100%", maxHeight: 220, objectFit: "cover", display: "block", borderRadius: 10 },
  removeMedia: {
    position: "absolute",
    top: 8,
    right: 8,
    background: "#000000aa",
    color: "#fff",
    border: "none",
    borderRadius: "50%",
    width: 26,
    height: 26,
    cursor: "pointer",
    fontSize: 12,
  },
  feed: { display: "flex", flexDirection: "column", gap: 20 },
  loadingState: { textAlign: "center", color: "#64748b", padding: 40 },
  emptyState: { textAlign: "center", color: "#64748b", padding: 40, fontSize: 15 },
  card: {
    background: "#1e1e2e",
    borderRadius: 16,
    border: "1px solid #ffffff0f",
    boxShadow: "0 4px 20px #00000030",
    overflow: "hidden",
  },
  cardHeader: { display: "flex", gap: 12, alignItems: "center", padding: "16px 16px 0" },
  authorName: { fontWeight: 700, fontSize: 15, display: "block" },
  timeText: { fontSize: 11, color: "#64748b", display: "block", marginTop: 2 },
  caption: { margin: "12px 16px 10px", fontSize: 14, lineHeight: 1.55, color: "#cbd5e1" },
  media: { width: "100%", maxHeight: 400, objectFit: "cover", display: "block" },
  actions: { display: "flex", borderTop: "1px solid #ffffff0a" },
  actionBtn: {
    flex: 1,
    background: "none",
    border: "none",
    color: "#94a3b8",
    fontWeight: 600,
    fontSize: 14,
    padding: "12px 0",
    cursor: "pointer",
  },
  commentsSection: {
    padding: "10px 16px 14px",
    display: "flex",
    flexDirection: "column",
    gap: 10,
    borderTop: "1px solid #ffffff0a",
    background: "#12121e",
  },
  commentRow: { display: "flex", gap: 10, alignItems: "flex-start" },
  commentBubble: {
    background: "#1e1e2e",
    borderRadius: 10,
    padding: "7px 12px",
    display: "flex",
    flexDirection: "column",
    gap: 2,
    flex: 1,
  },
  commentAuthor: { fontWeight: 700, fontSize: 12, color: "#f0a500" },
  commentText: { fontSize: 13, color: "#cbd5e1" },
  commentTime: { fontSize: 10, color: "#475569" },
  commentInputRow: { display: "flex", gap: 8, alignItems: "center" },
  commentInput: {
    flex: 1,
    background: "#1e1e2e",
    border: "1px solid #ffffff12",
    borderRadius: 8,
    padding: "7px 12px",
    color: "#e2e8f0",
    fontSize: 13,
    outline: "none",
    fontFamily: "inherit",
  },
  sendBtn: {
    background: "linear-gradient(90deg,#f0a500,#ff6b6b)",
    border: "none",
    borderRadius: 8,
    color: "#fff",
    fontWeight: 700,
    width: 32,
    height: 32,
    cursor: "pointer",
    fontSize: 13,
    flexShrink: 0,
  },
  toast: {
    position: "fixed",
    bottom: 28,
    left: "50%",
    transform: "translateX(-50%)",
    background: "#1e1e2e",
    border: "1px solid #f0a50044",
    color: "#f0a500",
    padding: "10px 22px",
    borderRadius: 10,
    fontWeight: 600,
    fontSize: 14,
    zIndex: 9999,
    boxShadow: "0 4px 20px #00000050",
    whiteSpace: "nowrap",
  },
};