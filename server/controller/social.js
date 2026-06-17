import SocialPost from "../models/socialPost.js";
import User from "../models/auth.js";

function getDailyLimit(friendCount) {
  if (friendCount === 0) return 0;
  if (friendCount === 1) return 1;
  if (friendCount === 2) return 2;
  if (friendCount > 10) return Infinity;
  return friendCount; // 3–10: one extra per friend
}

export const getPosts = async (req, res) => {
  try {
    const posts = await SocialPost.find().sort({ createdAt: -1 }).lean();
    const userId = req.userId;
    const formatted = posts.map((p) => ({
      ...p,
      likedByMe: userId ? p.likes.map(String).includes(String(userId)) : false,
      likeCount: p.likes.length,
    }));
    res.json({ success: true, posts: formatted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to fetch posts" });
  }
};

export const createPost = async (req, res) => {
  try {
    const userId = req.userId;
    const userDoc = await User.findById(userId);
    if (!userDoc) return res.status(401).json({ success: false, message: "Unauthorized" });

    const friendCount = userDoc.friends?.length ?? 0;
    const limit = getDailyLimit(friendCount);

    if (limit === 0) {
      return res.status(403).json({
        success: false,
        message: "You need at least 1 friend to post. Connect with someone first!",
      });
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayCount = await SocialPost.countDocuments({
      author: userId,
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
      author: userId,
      authorName: userDoc.name,
      authorAvatar: userDoc.avatar || "",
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

export const likePost = async (req, res) => {
  try {
    const post = await SocialPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });
    const userId = req.userId;
    const alreadyLiked = post.likes.map(String).includes(String(userId));
    if (alreadyLiked) {
      post.likes = post.likes.filter((id) => String(id) !== String(userId));
    } else {
      post.likes.push(userId);
    }
    await post.save();
    res.json({ success: true, likeCount: post.likes.length, likedByMe: !alreadyLiked });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to toggle like" });
  }
};

export const addComment = async (req, res) => {
  try {
    const post = await SocialPost.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });
    const { text } = req.body;
    if (!text?.trim()) return res.status(400).json({ success: false, message: "Comment cannot be empty" });
    const userDoc = await User.findById(req.userId);
    const comment = {
      author: req.userId,
      authorName: userDoc?.name || "User",
      authorAvatar: userDoc?.avatar || "",
      text: text.trim(),
    };
    post.comments.push(comment);
    await post.save();
    res.status(201).json({ success: true, comment: post.comments[post.comments.length - 1] });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to add comment" });
  }
};

export const sharePost = async (req, res) => {
  try {
    const post = await SocialPost.findByIdAndUpdate(
      req.params.id,
      { $inc: { shares: 1 } },
      { new: true }
    );
    if (!post) return res.status(404).json({ success: false, message: "Post not found" });
    res.json({ success: true, shares: post.shares });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to share post" });
  }
};

// Add/remove friend
export const addFriend = async (req, res) => {
  try {
    const userId = req.userId;
    const { friendId } = req.body;
    if (!friendId) return res.status(400).json({ success: false, message: "friendId required" });
    const userDoc = await User.findById(userId);
    if (userDoc.friends.includes(friendId)) {
      return res.status(400).json({ success: false, message: "Already friends" });
    }
    userDoc.friends.push(friendId);
    await userDoc.save();
    res.json({ success: true, friends: userDoc.friends });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to add friend" });
  }
};
