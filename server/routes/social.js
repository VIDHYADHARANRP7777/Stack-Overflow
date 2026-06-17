import express from "express";
import auth from "../middleware/auth.js";
import { getPosts, createPost, likePost, addComment, sharePost, addFriend } from "../controller/social.js";

const router = express.Router();

router.get("/", auth, getPosts);
router.post("/", auth, createPost);
router.put("/:id/like", auth, likePost);
router.post("/:id/comment", auth, addComment);
router.put("/:id/share", auth, sharePost);
router.post("/friend/add", auth, addFriend);

export default router;
