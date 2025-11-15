import React, { useEffect, useState, useCallback } from "react";

// --- Helper Functions ---

const storeAuthData = (token, userId, email) => {
  localStorage.setItem("token", token);
  localStorage.setItem("userId", userId);
  localStorage.setItem("email", email);
};

const clearAuthData = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("userId");
  localStorage.removeItem("email");
};

const getToken = () => localStorage.getItem("token");

// Mock Auth Screen Component
function AuthScreen({ login, signup, loading }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return alert("Email and password are required.");
    if (isLogin) {
      await login(email, password);
    } else {
      await signup(email, password);
    }
  };

  return (
    <div className="auth-container">
      <div className="panel auth-panel">
        <h2>{isLogin ? "Log In" : "Sign Up"}</h2>
        <form onSubmit={handleSubmit}>
          <input
            className="input"
            placeholder="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Processing..." : isLogin ? "Log In" : "Sign Up"}
          </button>
        </form>
        <p className="auth-switch">
          {isLogin ? "Need an account? " : "Already have an account? "}
          <span onClick={() => setIsLogin(!isLogin)} className="switch-link">
            {isLogin ? "Sign Up" : "Log In"}
          </span>
        </p>
      </div>
    </div>
  );
}

// Notes App Component with Content View
function NotesApp({ user, logout, API_BASE, getToken }) {
  const [notes, setNotes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [flashcards, setFlashcards] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchWithAuth = useCallback(
    (url, options = {}) => {
      const token = getToken();
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      };
      return fetch(url, { ...options, headers });
    },
    [getToken]
  );

  useEffect(() => {
    fetchNotes();
  }, []);

  async function fetchNotes() {
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${API_BASE}/api/notes`);
      if (res.status === 401) throw new Error("Unauthorized");
      const data = await res.json();
      setNotes(data);
    } catch (error) {
      console.error("Error fetching notes:", error);
      if (error.message === "Unauthorized") logout();
    }
    setLoading(false);
  }

  async function createNote(e) {
    e.preventDefault();
    if (!title || !content) return alert("title and content required");
    setLoading(true);
    const res = await fetchWithAuth(`${API_BASE}/api/notes`, {
      method: "POST",
      body: JSON.stringify({ title, content }),
    });
    const note = await res.json();
    setTitle("");
    setContent("");
    setLoading(false);
    fetchNotes();
    setSelected(note.id);
  }

  function viewNote(id) {
    setSelected(id);
    setFlashcards([]);
  }

  async function generateFlashcards(id) {
    setLoading(true);
    const res = await fetchWithAuth(`${API_BASE}/api/notes/${id}/flashcards`, {
      method: "POST",
    });
    const data = await res.json();
    setFlashcards(data.flashcards || []);
    setLoading(false);
  }

  async function deleteNote(id) {
    if (!confirm("Delete this note?")) return;
    await fetchWithAuth(`${API_BASE}/api/notes/${id}`, { method: "DELETE" });
    if (selected === id) setSelected(null);
    fetchNotes();
  }

  // Find the selected note
  const selectedNote = notes.find((n) => n.id === selected);

  return (
    <div className="container">
      <button onClick={logout} className="btn logout-btn">
        Log Out ({user.email})
      </button>

      <div className="grid">
        {/* New Note Panel */}
        <div className="panel">
          <h2>New Note</h2>
          <form onSubmit={createNote}>
            <input
              className="input"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <textarea
              className="textarea"
              placeholder="Content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
            />
            <button className="btn" disabled={loading}>
              {loading ? "Saving..." : "Save Note"}
            </button>
          </form>
        </div>

        {/* Notes List Panel */}
        <div className="panel scroll">
          <h2>Notes</h2>
          {loading && notes.length === 0 ? (
            <p>Loading notes...</p>
          ) : notes.length === 0 ? (
            <p>No notes yet. Create your first note!</p>
          ) : (
            <ul className="notes-list">
              {notes.map((n) => (
                <li key={n.id} className="note-item">
                  <div className="note-left" onClick={() => viewNote(n.id)}>
                    <div className="note-title">{n.title}</div>
                    <div className="note-excerpt">
                      {n.content.substring(0, 50)}...
                    </div>
                  </div>
                  <div className="note-actions">
                    <button
                      onClick={() => generateFlashcards(n.id)}
                      className="btn-small btn-green"
                      disabled={loading}
                    >
                      Flashcards
                    </button>
                    <button
                      onClick={() => deleteNote(n.id)}
                      className="btn-small btn-red"
                      disabled={loading}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Preview / Flashcards Panel */}
        <div className="panel scroll">
          <h2>Note Details</h2>
          {selectedNote ? (
            <div>
              {/* Note Content View */}
              <div className="note-content-view">
                <div className="note-content-header">
                  <h3 className="note-content-title">{selectedNote.title}</h3>
                </div>
                <div className="note-content-body">{selectedNote.content}</div>
                <div className="note-content-actions">
                  <button
                    onClick={() => generateFlashcards(selectedNote.id)}
                    className="btn-small btn-green"
                    disabled={loading}
                  >
                    {loading ? "Generating..." : "Generate Flashcards"}
                  </button>
                  <button
                    onClick={() => deleteNote(selectedNote.id)}
                    className="btn-small btn-red"
                    disabled={loading}
                  >
                    Delete Note
                  </button>
                </div>
              </div>

              {/* Flashcards Section */}
              {flashcards.length > 0 ? (
                <div>
                  <h4>Flashcards ({flashcards.length})</h4>
                  <ol>
                    {flashcards.map((f, i) => (
                      <li key={i} className="flashcard-item">
                        <strong>{f.question}</strong> — <em>{f.answer}</em>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p>
                  Click "Generate Flashcards" to create study cards from this
                  note.
                </p>
              )}
            </div>
          ) : (
            <p>
              Select a note from the list to view its content and generate
              flashcards.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Main Application Component ---

export default function App() {
  const API_BASE = "http://localhost:3000"; // Update with your API
  const [user, setUser] = useState(() => {
    const token = getToken();
    const email = localStorage.getItem("email");
    const userId = localStorage.getItem("userId");
    return token && email && userId ? { token, email, userId } : null;
  });
  const [authLoading, setAuthLoading] = useState(false);

  const handleAuthResponse = async (res) => {
    const data = await res.json();
    if (res.ok) {
      storeAuthData(data.token, data.userId, data.email);
      setUser({ token: data.token, email: data.email, userId: data.userId });
      return true;
    } else {
      alert(data.error || "Authentication failed.");
      return false;
    }
  };

  const login = async (email, password) => {
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      await handleAuthResponse(res);
    } catch (error) {
      alert("Network error during login.");
    }
    setAuthLoading(false);
  };

  const signup = async (email, password) => {
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      await handleAuthResponse(res);
    } catch (error) {
      alert("Network error during registration.");
    }
    setAuthLoading(false);
  };

  const logout = () => {
    clearAuthData();
    setUser(null);
  };

  return (
    <div className="app-wrapper">
      {user ? (
        <NotesApp
          user={user}
          logout={logout}
          API_BASE={API_BASE}
          getToken={getToken}
        />
      ) : (
        <AuthScreen login={login} signup={signup} loading={authLoading} />
      )}
    </div>
  );
}
