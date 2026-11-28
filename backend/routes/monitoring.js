import express from "express";
import pool from "../config/db.js";
import { verifyToken, adminOnly } from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(verifyToken, adminOnly);

// Get all students' monitoring status
router.get("/students", async (req, res) => {
  try {
    const [students] = await pool.query(`
      SELECT
        s.id AS student_id,
        s.user_id,
        u.full_name AS name,
        s.enrollment_no,
        s.is_online,
        s.is_in_exam,
        s.is_camera_on,
        s.is_mic_on,
        s.is_speaking,
        s.is_tab_active,
        s.last_activity,
        s.warnings
      FROM students s
      JOIN users u ON s.user_id = u.id
      ORDER BY s.id DESC
    `);

    res.json(students);
  } catch (error) {
    console.error("Monitoring students error:", error);
    res.status(500).json({ message: "Failed to fetch monitoring data" });
  }
});

// Get student activity history
router.get("/activities/:studentId", async (req, res) => {
  try {
    const { studentId } = req.params;

    const [activities] = await pool.query(
      `SELECT id, student_id, type, details, timestamp
       FROM student_activities
       WHERE student_id = ?
       ORDER BY timestamp DESC
       LIMIT 100`,
      [studentId]
    );

    res.json(activities);
  } catch (error) {
    console.error("Student activities error:", error);
    res.status(500).json({ message: "Failed to fetch activities" });
  }
});

export default router;