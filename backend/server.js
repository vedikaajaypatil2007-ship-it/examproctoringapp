import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import "dotenv/config";
import pool from "./config/db.js";
import authRoutes from "./routes/auth.js";
import monitoringRoutes from "./routes/monitoring.js";
import examRoutes from "./routes/exam.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// -------------------------
// SECURITY
// -------------------------

app.use(helmet());

app.use(cors({
  origin: [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174"
  ]
}));

app.use(express.json({ limit: "10kb" }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false
});

app.use(limiter);

// -------------------------
// REQUEST LOG
// -------------------------

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// -------------------------
// DATABASE CONNECTION
// -------------------------

(async () => {
  try {
    const conn = await pool.getConnection();
    console.log("MySQL Connected ✅");
    conn.release();
  } catch (err) {
    console.error("MySQL connection error:", err.message);
  }
})();

// -------------------------
// HEALTH CHECK
// -------------------------

app.get("/api/health", async (req, res) => {
  try {
    const [result] = await pool.query("SELECT 1 as status");

    res.json({
      status: "online",
      database: result[0].status === 1 ? "connected" : "error",
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error("Health check error:", err.message);

    res.status(500).json({
      status: "online",
      database: "disconnected",
      message: "Database connection failed"
    });
  }
});

// -------------------------
// AUTH ROUTES
// -------------------------

app.use("/api", authRoutes);
app.use("/api/monitoring", monitoringRoutes);
app.use("/api/exam", examRoutes);

// -------------------------
// ADMIN STATS
// -------------------------

app.get("/api/admin/stats", async (req, res) => {
  try {
    const [studentCount] = await pool.query(
      "SELECT COUNT(*) as count FROM students"
    );

    const [examCount] = await pool.query(
      "SELECT COUNT(*) as count FROM student_assessments"
    );

    const [avgScore] = await pool.query(
      "SELECT AVG(score) as avg FROM student_assessments WHERE status = 'completed'"
    );

    res.json({
      totalStudents: studentCount[0].count,
      totalExams: examCount[0].count,
      averageScore: Math.round(avgScore[0].avg || 0)
    });
  } catch (err) {
    console.error("Admin stats error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// -------------------------
// ALL STUDENTS
// -------------------------

app.get("/api/admin/students", async (req, res) => {
  try {
    const [students] = await pool.query(`
      SELECT u.id, u.username, u.full_name as name, s.enrollment_no
      FROM users u
      JOIN students s ON u.id = s.user_id
      WHERE u.role = 'student'
    `);

    res.json(students);
  } catch (err) {
    console.error("Fetch students error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// -------------------------
// PROCTORING INCIDENT
// -------------------------

app.post("/api/proctoring/incident", async (req, res) => {
  try {
    const { examId, type, severity, details, snapshotPath } = req.body;

    if (!examId || !type) {
      return res.status(400).json({
        message: "examId and type are required"
      });
    }

    const [result] = await pool.query(
      `INSERT INTO proctoring_incidents
       (exam_id, type, severity, details, snapshot_path)
       VALUES (?, ?, ?, ?, ?)`,
      [examId, type, severity || "low", details, snapshotPath]
    );

    res.status(201).json({
      message: "Incident logged",
      incidentId: result.insertId
    });
  } catch (err) {
    console.error("Proctoring error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// -------------------------
// ASSESSMENT QUESTIONS
// -------------------------

app.get("/api/assessments/:id/questions", async (req, res) => {
  try {
    const assessmentId = req.params.id;

    const [questions] = await pool.query(
      `SELECT q.id, q.question_text, q.question_type,
              q.difficulty, q.default_marks
       FROM questions q
       JOIN assessment_questions aq ON q.id = aq.question_id
       WHERE aq.assessment_id = ?
       ORDER BY aq.order_no`,
      [assessmentId]
    );

    for (const q of questions) {
      if (q.question_type === "mcq") {
        const [options] = await pool.query(
          "SELECT id, option_text FROM options WHERE question_id = ?",
          [q.id]
        );

        q.options = options;
      }
    }

    res.status(200).json(questions);
  } catch (err) {
    console.error("Fetch questions error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// -------------------------
// FRONTEND
// -------------------------

const distPath = path.join(__dirname, "dist");

app.use(express.static(distPath));

app.get(/.*/, (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

// -------------------------
// START SERVER
// -------------------------

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});