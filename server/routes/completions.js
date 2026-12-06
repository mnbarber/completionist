import { Router } from "express";
import mongoose from "mongoose";
import Completion from "../models/Completion.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth); // everything below needs a logged-in user

router.get("/", async (req, res) => {
  const completions = await Completion.find({ userId: req.uid }).sort({
    finishedOn: -1,
    createdAt: -1,
  });
  res.json(completions);
});

router.post("/", async (req, res) => {
  const {
    mediaType,
    title,
    year,
    creator,
    rating,
    finishedOn,
    notes,
    externalId,
    posterUrl,
  } = req.body;
  try {
    const completion = await Completion.create({
      mediaType,
      title,
      year,
      creator,
      rating,
      finishedOn,
      notes,
      externalId,
      posterUrl,
      userId: req.uid,
    });
    res.status(201).json(completion);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "Not found" });
  }
  const deleted = await Completion.findOneAndDelete({
    _id: req.params.id,
    userId: req.uid,
  });
  if (!deleted) return res.status(404).json({ error: "Not found" });
  res.status(204).end();
});

export default router;
