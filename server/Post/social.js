const SocialPost = require("../models/socialPost");
const User = require("../models/auth"); // your existing User/Auth model

// ─── Helper: daily post limit based on friend count ──────────────────────────
function getDailyLimit(friendCount) {
  if (friendCount === 0) return 0;
  if (friendCount === 1) return 1;
  if (friendCount === 2) return 2;
  if (friendCount > 10) return Infinity;
  return 2 + (friendCount - 2); // 3–10 friends: scales linearly
}

// ─── GET /api/social — fetch all posts (newest first) ───────────────────────
exports.getPosts = async (req, res) => {
  try {
    const posts = await SocialPost.find().sort({ createdAt: -1 }).lean();
    const userId = req.user?._id?.toString();

    const formatted = posts.map((p) => ({
      ...p,
      likedByMe: userId ? p.likes.map(String).includes(userId) : false,
      likeCount: p.likes.length,
    }));

    res.json({ success: true, posts: formatted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to fetch posts" });
  }
};

// ─── POST /api/social — create a post (limit enforced) ──────────────────────
exports.createPost = async (req, res) => {
  try {
    const user = req.user; // injected by auth middleware
    const friendCount = user.friends?.length ?? 0;
    const limit = getDailyLimit(friendCount);

    if (limit === 0) {
      return res.status(403).json({
        success: false,
        message: "You need at least 1 friend to post. Connect with someone first!",
      });
    }

    // Count posts made by this user today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayCount = await SocialPost.countDocuments({
      author: user._id,
      createdAt: { $gte: startOfDay },
    });

    if (limit !== Infinity && todayCount >= limit) {
      return res.status(429).json({
        success: false,
        message: `Daily limit reached. You can post ${limit} time${limit !== 1 ? "s" : ""} per day with ${friendCount} friend${friendCount !== 1 ? "s" : ""}.`,
      });
    }

    const { caption, mediaUrl, mediaType } = req.body;

    if (!caption?.trim() && !mediaUrl) {
      return res.status(400).json({ success: false, message: "Post must have a caption or media." });
    }

    const post = await SocialPost.create({
      author: user._id,
      authorName: user.name || user.username,
      authorAvatar: user.avatar || "",
      caption: caption?.trim() ?? "",
      mediaUrl: mediaUrl ?? "",
      mediaType: mediaType ?? "none",
    });

    res.status(201).json({ success: true, post });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to create post" });
  }
};

// ─── PUT /api/social/:id/like — toggle like ──────────────────────────────────
exports.likePost = async (req, res) => {
  try {
    const post = await SocialPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });

    const userId = req.user._id;
    const alreadyLiked = post.likes.map(String).includes(String(userId));

    if (alreadyLiked) {
      post.likes = post.likes.filter((id) => String(id) !== String(userId));
    } else {
      post.likes.push(userId);
    }

    await post.save();
    res.json({ success: true, likeCount: post.likes.length, likedByMe: !alreadyLiked });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to toggle like" });
  }
};

// ─── POST /api/social/:id/comment — add a comment ───────────────────────────
exports.addComment = async (req, res) => {
  try {
    const post = await SocialPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });

    const { text } = req.body;
    if (!text?.trim()) return res.status(400).json({ success: false, message: "Comment cannot be empty" });

    const comment = {
      author: req.user._id,
      authorName: req.user.name || req.user.username,
      authorAvatar: req.user.avatar || "",
      text: text.trim(),
    };

    post.comments.push(comment);
    await post.save();

    const newComment = post.comments[post.comments.length - 1];
    res.status(201).json({ success: true, comment: newComment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to add comment" });
  }
};

// ─── PUT /api/social/:id/share — increment share count ──────────────────────
exports.sharePost = async (req, res) => {
  try {
    const post = await SocialPost.findByIdAndUpdate(
      req.params.id,
      { $inc: { shares: 1 } },
      { new: true }
    );
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });
    res.json({ success: true, shares: post.shares });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to share post" });
  }
};