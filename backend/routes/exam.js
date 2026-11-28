import express from "express";
import pool from "../config/db.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verifyToken);

// Get logged-in student's exam history and progress
router.get("/my-exams", async (req, res) => {
  try {
    if (req.user.role !== "student" || !req.user.studentId) {
      return res.status(403).json({ message: "Student access only" });
    }

    const [exams] = await pool.query(
      `SELECT
        e.id,
        e.assessment_id,
        a.title,
        e.exam_start_time,
        e.exam_end_time,
        e.questions_attempted,
        e.score,
        e.status,
        e.warnings
      FROM exams e
      JOIN assessments a ON a.id = e.assessment_id
      WHERE e.student_id = ?
      ORDER BY e.id DESC`,
      [req.user.studentId]
    );

    res.json(exams);
  } catch (error) {
    console.error("Student exams error:", error);
    res.status(500).json({ message: "Failed to fetch exam progress" });
  }
});

export default router;