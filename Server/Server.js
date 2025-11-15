// -----------------------------
// NOTES + FLASHCARDS BACKEND
// Authenticated Express + Postgres
// -----------------------------

const { Pool } = require("pg"),
  express = require("express"),
  dotenv = require("dotenv"),
  bodyParser = require("body-parser"),
  cors = require("cors"),
  bcrypt = require("bcrypt"),
  jwt = require("jsonwebtoken");

const app = express();
app.use(
  cors({
    origin: "*",
  })
);
app.use(bodyParser.json());

// Load environment variables (API keys, DB connection, JWT secret)
dotenv.config();

// ---------------------------------------------
// POSTGRES CONNECTION
// ---------------------------------------------

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Create tables (including new users table and user_id foreign keys)
const initDb = async () => {
  await pool.query(`
    -- 1. Users table
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL, -- Hashed password
      created_at TIMESTAMP DEFAULT NOW()
    );

    -- 2. Notes table (now linked to users)
    CREATE TABLE IF NOT EXISTS notes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );

    -- 3. Flashcards table (linked to notes)
    CREATE TABLE IF NOT EXISTS flashcards (
      id SERIAL PRIMARY KEY,
      note_id INTEGER REFERENCES notes(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      answer TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS FEEDBACK (
      feedback_id SERIAL primary key,
      user_id int references Users(id),
      feedback varchar(255)
    );
  `);

  console.log("📦 Database ready with Users, Notes, and Flashcards tables.");
};

// ---------------------------------------------
// AUTHENTICATION MIDDLEWARE
// ---------------------------------------------

const authMiddleware = (req, res, next) => {
  try {
    const token = req.headers.authorization.split(" ")[1]; // Expects "Bearer TOKEN"
    if (!token) {
      return res
        .status(401)
        .json({ message: "Authentication failed: No token provided." });
    }

    // Verify and decode the token
    const decodedToken = jwt.verify(
      token,
      process.env.JWT_SECRET || "SUPER_SECRET_FALLBACK"
    );

    // Attach the user's ID to the request object
    req.userId = decodedToken.userId;
    next(); // Proceed to the route handler
  } catch (error) {
    console.error("Auth Error:", error.message);
    return res
      .status(401)
      .json({ message: "Authentication failed: Invalid token." });
  }
};

// ---------------------------------------------
// AUTHENTICATION ROUTES
// ---------------------------------------------

// POST /api/auth/register
app.post("/api/auth/register", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: "Email and password required." });

  try {
    // 1. Check if user already exists
    const existingUser = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: "User already exists." });
    }

    // 2. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 3. Save new user
    const result = await pool.query(
      "INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id",
      [email, hashedPassword]
    );

    // 4. Generate token and log user in immediately
    const userId = result.rows[0].id;
    const token = jwt.sign(
      { userId: userId },
      process.env.JWT_SECRET || "SUPER_SECRET_FALLBACK",
      { expiresIn: "1h" }
    );

    res.status(201).json({ userId, email, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during registration." });
  }
});

// POST /api/auth/login
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: "Email and password required." });

  try {
    // 1. Find user
    const userResult = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const user = userResult.rows[0];

    // 2. Compare passwords
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // 3. Generate token
    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET || "SUPER_SECRET_FALLBACK",
      { expiresIn: "1h" }
    );

    res.json({ userId: user.id, email: user.email, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during login." });
  }
});

// ---------------------------------------------
// PROTECTED NOTES ROUTES (All use authMiddleware)
// ---------------------------------------------

// GET ALL NOTES FOR AUTHENTICATED USER
app.get("/api/notes", authMiddleware, async (req, res) => {
  const result = await pool.query(
    "SELECT * FROM notes WHERE user_id = $1 ORDER BY created_at DESC",
    [req.userId]
  );
  res.json(result.rows);
});

// GET SINGLE NOTE BY ID (Must belong to user)
app.get("/api/notes/:id", authMiddleware, async (req, res) => {
  const result = await pool.query(
    "SELECT * FROM notes WHERE id = $1 AND user_id = $2",
    [req.params.id, req.userId]
  );

  if (result.rows.length === 0)
    // Return 404/403 (Not found OR Forbidden access)
    return res.status(404).json({ error: "Note not found or access denied" });

  res.json(result.rows[0]);
});

// CREATE NOTE (Now includes user_id)
app.post("/api/notes", authMiddleware, async (req, res) => {
  const { title, content } = req.body;

  const result = await pool.query(
    "INSERT INTO notes (user_id, title, content) VALUES ($1, $2, $3) RETURNING *",
    [req.userId, title, content]
  );

  res.status(201).json(result.rows[0]);
});

// DELETE NOTE (Must belong to user)
app.delete("/api/notes/:id", authMiddleware, async (req, res) => {
  const result = await pool.query(
    "DELETE FROM notes WHERE id = $1 AND user_id = $2 RETURNING id",
    [req.params.id, req.userId]
  );

  if (result.rowCount === 0) {
    return res.status(404).json({ error: "Note not found or access denied" });
  }

  res.json({ success: true, message: "Note deleted." });
});

// ---------------------------------------------
// PROTECTED FLASHCARDS (AI GENERATION) ROUTES
// ---------------------------------------------

// GET FLASHCARDS FOR A NOTE (Must belong to user's note)
app.get("/api/notes/:id/flashcards", authMiddleware, async (req, res) => {
  // We join notes to ensure the note belongs to the authenticated user
  const result = await pool.query(
    `SELECT f.* FROM flashcards f
         JOIN notes n ON f.note_id = n.id
         WHERE f.note_id = $1 AND n.user_id = $2`,
    [req.params.id, req.userId]
  );

  res.json(result.rows);
});

// GENERATE FLASHCARDS USING AI (Must belong to user's note)
app.post("/api/notes/:id/flashcards", authMiddleware, async (req, res) => {
  const noteId = req.params.id;

  // 1. Verify Note Ownership and fetch content
  const noteResult = await pool.query(
    "SELECT content FROM notes WHERE id = $1 AND user_id = $2",
    [noteId, req.userId]
  );

  if (noteResult.rows.length === 0) {
    return res.status(404).json({ error: "Note not found or access denied." });
  }

  const { content } = noteResult.rows[0]; // Use content from DB, not body

  try {
    // Clear existing flashcards before generating new ones (optional, but clean)
    await pool.query("DELETE FROM flashcards WHERE note_id = $1", [noteId]);

    // --- AI CALL (OpenAI or any provider) ---
    // (This part remains largely the same, but the URL is now /api/notes/:id/flashcards)

    // ... AI generation logic ...

    const aiResponse = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            {
              role: "user",
              content: `Generate 5 flashcards from this text. Respond ONLY in JSON array format:
              [{ "question": "...", "answer": "..." }, ...]
              Text: ${content}`,
            },
          ],
        }),
      }
    );

    const data = await aiResponse.json();
    console.log(data);
    const flashcards = JSON.parse(data.choices[0].message.content);

    // Save to DB
    for (const card of flashcards) {
      await pool.query(
        "INSERT INTO flashcards (note_id, question, answer) VALUES ($1, $2, $3)",
        [noteId, card.question, card.answer]
      );
    }

    res.json({ success: true, flashcards });
  } catch (err) {
    console.error("Flashcard generation error:", err);
    res.status(500).json({ error: "AI flashcard generation failed." });
  }
});

// ---------------------------------------------
// START SERVER
// ---------------------------------------------
const PORT = process.env.PORT || 5000;

app.listen(PORT, async () => {
  await initDb();
  console.log(`🚀 Server running on port ${PORT}`);
});
