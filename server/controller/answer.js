import mongoose from "mongoose";
import question from "../models/question.js";
import User from "../models/auth.js";

// TASK 4: Reward system — points formula for a single answer.
// - Base 5 points for answering.
// - +5 bonus once the answer reaches 5 upvotes.
// - -5 for every downvote it currently has (never below 0).
function computeAnswerPoints(ans) {
  let pts = 5;
  if ((ans.upvote?.length || 0) >= 5) pts += 5;
  pts -= (ans.downvote?.length || 0) * 5;
  return Math.max(0, pts);
}

async function adjustUserPoints(userid, delta) {
  if (!userid || !delta) return;
  const userDoc = await User.findById(userid);
  if (!userDoc) return;
  userDoc.points = Math.max(0, (userDoc.points || 0) + delta);
  await userDoc.save();
}

export const Askanswer = async (req, res) => {
  const { id: _id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(400).json({ message: "question unavailable" });
  }
  const { answerbody, useranswered, userid } = req.body;
  if (!answerbody?.trim()) {
    return res.status(400).json({ message: "Answer cannot be empty" });
  }

  try {
    const existing = await question.findById(_id);
    if (!existing) return res.status(404).json({ message: "Question not found" });

    const newAnswer = {
      answerbody,
      useranswered,
      userid,
      pointsAwarded: 5, // TASK 4: 5 points for answering a question
    };

    // Bug fix: the original code did `$addToSet: { answer: [{...}] }`, which
    // pushes the literal array as a single element instead of the object —
    // corrupting the `answer` array. $push with the object itself is correct.
    const updatequestion = await question.findByIdAndUpdate(
      _id,
      {
        $push: { answer: newAnswer },
        $set: { noofanswer: existing.answer.length + 1 },
      },
      { new: true }
    );

    // Award the 5 points for answering.
    await adjustUserPoints(userid, 5);

    res.status(200).json({ data: updatequestion });
  } catch (error) {
    console.log(error);
    res.status(500).json("something went wrong..");
    return;
  }
};

// TASK 4: Vote on an individual answer (upvote/downvote), recomputing and
// syncing reward points for the answer's author.
export const voteAnswer = async (req, res) => {
  const { id: questionId, answerId } = req.params;
  const { value, userid } = req.body;
  if (!mongoose.Types.ObjectId.isValid(questionId) || !mongoose.Types.ObjectId.isValid(answerId)) {
    return res.status(400).json({ message: "Invalid question or answer id" });
  }
  try {
    const questionDoc = await question.findById(questionId);
    if (!questionDoc) return res.status(404).json({ message: "Question not found" });

    const ans = questionDoc.answer.find((a) => String(a._id) === String(answerId));
    if (!ans) return res.status(404).json({ message: "Answer not found" });

    const upIndex = ans.upvote.findIndex((id) => id === String(userid));
    const downIndex = ans.downvote.findIndex((id) => id === String(userid));

    if (value === "upvote") {
      if (downIndex !== -1) ans.downvote.splice(downIndex, 1);
      if (upIndex === -1) ans.upvote.push(String(userid));
      else ans.upvote.splice(upIndex, 1);
    } else if (value === "downvote") {
      if (upIndex !== -1) ans.upvote.splice(upIndex, 1);
      if (downIndex === -1) ans.downvote.push(String(userid));
      else ans.downvote.splice(downIndex, 1);
    } else {
      return res.status(400).json({ message: "value must be 'upvote' or 'downvote'" });
    }

    const oldPoints = ans.pointsAwarded || 0;
    const newPoints = computeAnswerPoints(ans);
    ans.pointsAwarded = newPoints;

    await questionDoc.save();
    await adjustUserPoints(ans.userid, newPoints - oldPoints);

    res.status(200).json({ data: questionDoc });
  } catch (error) {
    console.log(error);
    res.status(500).json("something went wrong..");
  }
};

const updatenoofanswer = async (_id, noofanswer) => {
  try {
    await question.findByIdAndUpdate(_id, { $set: { noofanswer: noofanswer } });
  } catch (error) {
    console.log(error);
  }
};

export const deleteanswer = async (req, res) => {
  const { id: _id } = req.params;
  const { answerid } = req.body;
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(400).json({ message: "question unavailable" });
  }
  if (!mongoose.Types.ObjectId.isValid(answerid)) {
    return res.status(400).json({ message: "answer unavailable" });
  }
  try {
    const questionDoc = await question.findById(_id);
    if (!questionDoc) return res.status(404).json({ message: "Question not found" });

    const ans = questionDoc.answer.find((a) => String(a._id) === String(answerid));

    // TASK 4: deduct whatever points this answer had earned, since the
    // answer is being removed ("points will be deducted if an answer is removed").
    if (ans) {
      await adjustUserPoints(ans.userid, -(ans.pointsAwarded || 0));
    }

    const updatequestion = await question.updateOne(
      { _id },
      { $pull: { answer: { _id: answerid } } }
    );
    await updatenoofanswer(_id, Math.max(0, (questionDoc.answer?.length || 1) - 1));

    res.status(200).json({ data: updatequestion });
  } catch (error) {
    console.log(error);
    res.status(500).json("something went wrong..");
    return;
  }
};