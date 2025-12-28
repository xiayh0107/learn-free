
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db, { initDb } from './server/db.js';

// Routers
import aiRouter from './server/ai.js';
import tasksRouter from './server/tasks.js';
import curriculumRouter from './server/curriculum.js';
import authRouter from './server/auth.js';
import collectionsRouter from './server/collections.js';
import marketplaceRouter from './server/marketplace.js';
import invitationsRouter from './server/invitations.js';
import userRouter from './server/user.js';

// ES Module compatibility for __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize Database on startup
try {
  initDb();
} catch (e) {
  console.error("Failed to initialize database:", e);
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Middleware to verify JWT for protected routes
import jwt from 'jsonwebtoken';
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-me';

const verifyToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Missing authentication token' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    (req as any).user = decoded; // { id, email, role }
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// 1. Auth Routes
app.use('/api/auth', authRouter);

// 2. AI Routes
app.use('/api/ai', aiRouter);

// 3. Task Management Routes
app.use('/api/tasks', tasksRouter);

// 4. Curriculum v2 Routes
app.use('/api/v2', curriculumRouter);

// 5. Quiz Collections Routes (New Architecture)
app.use('/api/collections', collectionsRouter);

// 6. Marketplace Routes
app.use('/api/marketplace', marketplaceRouter);

// 7. Invitations Routes
app.use('/api/invitations', invitationsRouter);

// 8. User Routes (AI settings, Question Banks, etc.)
app.use('/api/user', userRouter);

// Serve static files from the React app
// When running from dist/server.js, __dirname is 'dist/', so serve from same directory
// When running from source with tsx, __dirname is project root, so serve from 'dist/'
const distPath = fs.existsSync(path.join(__dirname, 'index.html'))
  ? __dirname
  : path.join(__dirname, 'dist');

console.log('[Static Files] __dirname:', __dirname);
console.log('[Static Files] distPath:', distPath);
console.log('[Static Files] index.html exists:', fs.existsSync(path.join(distPath, 'index.html')));
console.log('[Static Files] assets exists:', fs.existsSync(path.join(distPath, 'assets')));

if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  console.log('[Static Files] Serving static files from:', distPath);
}

// --- Legacy/Other API ROUTES Refactored to SQLite ---

// Knowledge Base
app.get('/api/knowledge-base', verifyToken, async (req, res) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin' && user.email !== 'admin@labzoon.com') {
      const admin = db.prepare('SELECT email FROM app_admins WHERE email = ?').get(user.email);
      if (!admin) return res.status(403).json({ error: 'Admin access required' });
    }

    const rows = db.prepare('SELECT * FROM knowledge_base ORDER BY created_at DESC').all();
    res.json({ data: rows });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/knowledge-base', verifyToken, async (req, res) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin' && user.email !== 'admin@labzoon.com') {
      const admin = db.prepare('SELECT email FROM app_admins WHERE email = ?').get(user.email);
      if (!admin) return res.status(403).json({ error: 'Admin access required' });
    }

    const { id, title, content, type, imageData } = req.body;

    db.prepare(`
      INSERT INTO knowledge_base (id, title, content, type, image_data, created_at)
      VALUES (@id, @title, @content, @type, @imageData, @createdAt)
    `).run({ id, title, content, type, imageData, createdAt: Date.now() });

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/knowledge-base/:id', verifyToken, async (req, res) => {
  try {
    const user = (req as any).user;
    if (user.role !== 'admin' && user.email !== 'admin@labzoon.com') {
      const admin = db.prepare('SELECT email FROM app_admins WHERE email = ?').get(user.email);
      if (!admin) return res.status(403).json({ error: 'Admin access required' });
    }
    const { id } = req.params;
    db.prepare('DELETE FROM knowledge_base WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Admins
app.get('/api/admins', async (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM app_admins ORDER BY created_at').all();
    res.json({ data: rows });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/admins', verifyToken, async (req, res) => {
  try {
    const { email } = req.body;
    db.prepare('INSERT INTO app_admins (email, created_at) VALUES (?, ?)').run(email, Date.now());
    db.prepare('UPDATE users SET role = ? WHERE email = ?').run('admin', email);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/admins/:email', verifyToken, async (req, res) => {
  try {
    const { email } = req.params;
    db.prepare('DELETE FROM app_admins WHERE email = ?').run(email);
    db.prepare('UPDATE users SET role = ? WHERE email = ?').run('user', email);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Leaderboard
app.get('/api/leaderboard', async (req, res) => {
  try {
    const rows = db.prepare(`
        SELECT user_id, data FROM user_progress 
        ORDER BY json_extract(data, '$.xp') DESC 
        LIMIT 100
    `).all() as any[];

    const leaderboard = rows.map(item => {
      const data = JSON.parse(item.data);
      return {
        userId: item.user_id,
        email: data.email,
        username: data.username,
        xp: data.xp || 0,
        hearts: data.hearts || 0,
        streak: data.streak || 0
      };
    });

    res.json({ data: leaderboard });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Init User (Deprecated? handled by signup. keeping for compatibility)
app.post('/api/init-user', verifyToken, async (req, res) => {
  // Already done in signup, but idempotent
  res.json({ success: true });
});

// SPA Fallback
app.get('*', (req, res) => {
  if (fs.existsSync(path.join(distPath, 'index.html'))) {
    res.sendFile(path.join(distPath, 'index.html'));
  } else {
    res.status(404).send('Not found. If you are in development, please use port 3000.');
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
