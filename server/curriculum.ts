
/**
 * Curriculum API v2 - Supports SQLite
 * Split storage for units, lessons, and challenges
 */

import express from 'express';
import db from './db.js';

const router = express.Router();

// --- Types ---
interface Unit {
  id: string;
  title: string;
  description?: string;
  color: string;
  order_index: number;
}

interface Lesson {
  id: string;
  unit_id: string;
  title: string;
  order_index: number;
}

// --- Middleware: Verify Admin ---
const verifyAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Pass through if user is already verified by main middleware
  const user = (req as any).user;
  if (!user) {
    return res.status(401).json({ error: 'Missing authentication' });
  }

  // Check admin role
  const getUser = db.prepare('SELECT role FROM users WHERE id = ?');
  const userRole = getUser.get(user.id) as { role: string } | undefined;

  if (userRole?.role !== 'admin' && user.email !== 'admin@labzoon.com') { // Fallback hardcoded admin
    return res.status(403).json({ error: 'Admin access required' });
  }

  next();
};

// ============================================
// Units API
// ============================================

// GET /api/v2/units - Get all units (with lesson count)
router.get('/units', async (req, res) => {
  try {
    const units = db.prepare('SELECT * FROM units ORDER BY order_index').all() as any[];

    // Get lesson counts
    const getCount = db.prepare('SELECT count(*) as count FROM lessons WHERE unit_id = ?');

    const unitsWithCount = units.map(u => {
      const { count } = getCount.get(u.id) as any;
      return { ...u, lessons: { count } };
    });

    res.json({ data: unitsWithCount });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/v2/units/outline - Get curriculum outline
router.get('/units/outline', async (req, res) => {
  try {
    const units = db.prepare('SELECT * FROM units ORDER BY order_index').all() as any[];
    const lessons = db.prepare('SELECT id, unit_id, title, order_index FROM lessons ORDER BY order_index').all() as any[];

    // Count challenges per lesson
    const challengeCounts = db.prepare('SELECT lesson_id, COUNT(*) as count FROM challenges GROUP BY lesson_id').all() as any[];
    const countMap = new Map<string, number>();
    challengeCounts.forEach(c => countMap.set(c.lesson_id, c.count));

    const outline = units.map(unit => ({
      ...unit,
      lessons: lessons
        .filter((l: any) => l.unit_id === unit.id)
        .map((l: any) => ({
          ...l,
          challengeCount: countMap.get(l.id) || 0
        }))
    }));

    res.json({ data: outline });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v2/units - Create unit
router.post('/units', verifyAdmin, async (req, res) => {
  try {
    const { id, title, description, color } = req.body;

    // Get max order
    const maxOrder = db.prepare('SELECT MAX(order_index) as max FROM units').get() as any;
    const newOrderIndex = (maxOrder?.max ?? -1) + 1;

    // Create snapshot
    await createSnapshot({
      type: 'before_update',
      description: 'Before creating unit',
      createdBy: (req as any).user?.email
    });

    const newUnit = {
      id: id || `unit-${Date.now()}`,
      title,
      description,
      color: color || 'blue',
      order_index: newOrderIndex,
      created_at: Date.now(),
      updated_at: Date.now()
    };

    db.prepare(`
      INSERT INTO units (id, title, description, color, order_index, created_at, updated_at)
      VALUES (@id, @title, @description, @color, @order_index, @created_at, @updated_at)
    `).run(newUnit);

    res.json({ success: true, data: newUnit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v2/units/:id - Update unit
router.put('/units/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, color, order_index } = req.body;

    const info = db.prepare(`
      UPDATE units SET 
        title = COALESCE(@title, title), 
        description = COALESCE(@description, description), 
        color = COALESCE(@color, color), 
        order_index = COALESCE(@order_index, order_index),
        updated_at = @updated_at
      WHERE id = @id
    `).run({ id, title, description, color, order_index, updated_at: Date.now() });

    if (info.changes === 0) throw new Error('Unit not found');

    const updated = db.prepare('SELECT * FROM units WHERE id = ?').get(id);
    res.json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v2/units/:id - Delete unit
router.delete('/units/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    await createSnapshot({
      type: 'before_delete',
      description: `Before delete unit ${id}`,
      createdBy: (req as any).user?.email
    });

    db.prepare('DELETE FROM units WHERE id = ?').run(id);

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Lessons API
// ============================================

// GET /api/v2/lessons/:id - Get lesson details with challenges
router.get('/lessons/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as any;
    if (!lesson) throw new Error('Lesson not found');

    // Flatten challenges options from JSON string
    const challenges = db.prepare('SELECT * FROM challenges WHERE lesson_id = ? ORDER BY order_index').all(id) as any[];

    const parsedChallenges = challenges.map(c => ({
      ...c,
      options: c.options ? JSON.parse(c.options) : []
    }));

    res.json({
      data: {
        ...lesson,
        challenges: parsedChallenges
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v2/lessons - Create lesson
router.post('/lessons', verifyAdmin, async (req, res) => {
  try {
    const { id, unit_id, title } = req.body;

    const maxOrder = db.prepare('SELECT MAX(order_index) as max FROM lessons WHERE unit_id = ?').get(unit_id) as any;
    const newOrderIndex = (maxOrder?.max ?? -1) + 1;

    const newLesson = {
      id: id || `lesson-${Date.now()}`,
      unit_id,
      title,
      order_index: newOrderIndex,
      created_at: Date.now(),
      updated_at: Date.now()
    };

    db.prepare(`
        INSERT INTO lessons (id, unit_id, title, order_index, created_at, updated_at)
        VALUES (@id, @unit_id, @title, @order_index, @created_at, @updated_at)
    `).run(newLesson);

    res.json({ success: true, data: newLesson });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v2/lessons/:id - Update lesson
router.put('/lessons/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, order_index } = req.body;

    const info = db.prepare(`
      UPDATE lessons SET title = COALESCE(@title, title), order_index = COALESCE(@order_index, order_index), updated_at = @updated_at WHERE id = @id
    `).run({ id, title, order_index, updated_at: Date.now() });

    if (info.changes === 0) throw new Error('Lesson not found');
    const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id);

    res.json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v2/lessons/:id - Delete lesson
router.delete('/lessons/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await createSnapshot({
      type: 'before_delete',
      description: `Before delete lesson ${id}`,
      createdBy: (req as any).user?.email
    });
    db.prepare('DELETE FROM lessons WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Challenges API
// ============================================

// GET /api/v2/challenges
router.get('/challenges', async (req, res) => {
  try {
    const { lesson_id, limit = 100 } = req.query;

    let query = 'SELECT * FROM challenges';
    const params: any[] = [];

    if (lesson_id) {
      query += ' WHERE lesson_id = ?';
      params.push(lesson_id);
    }

    query += ' ORDER BY order_index LIMIT ?';
    params.push(limit);

    const challenges = db.prepare(query).all(...params) as any[];
    const parsed = challenges.map(c => ({
      ...c,
      options: c.options ? JSON.parse(c.options) : []
    }));

    res.json({ data: parsed });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v2/challenges - Create challenge
router.post('/challenges', verifyAdmin, async (req, res) => {
  try {
    const { id, lesson_id, type, question, correct_answer, options, explanation, image_url } = req.body;

    const maxOrder = db.prepare('SELECT MAX(order_index) as max FROM challenges WHERE lesson_id = ?').get(lesson_id) as any;
    const newOrderIndex = (maxOrder?.max ?? -1) + 1;

    const newChallenge = {
      id: id || `challenge-${Date.now()}`,
      lesson_id,
      type,
      question,
      correct_answer,
      options: options ? JSON.stringify(options) : null,
      explanation,
      image_url,
      order_index: newOrderIndex,
      created_at: Date.now(),
      updated_at: Date.now()
    };

    db.prepare(`
        INSERT INTO challenges (id, lesson_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at, updated_at)
        VALUES (@id, @lesson_id, @type, @question, @correct_answer, @options, @explanation, @image_url, @order_index, @created_at, @updated_at)
    `).run(newChallenge);

    // Return parsed options
    res.json({ success: true, data: { ...newChallenge, options: options || [] } });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v2/challenges/batch - Batch create
router.post('/challenges/batch', verifyAdmin, async (req, res) => {
  try {
    const { lesson_id, challenges } = req.body;
    if (!lesson_id || !Array.isArray(challenges)) return res.status(400).json({ error: 'Invalid input' });

    const maxOrder = db.prepare('SELECT MAX(order_index) as max FROM challenges WHERE lesson_id = ?').get(lesson_id) as any;
    let orderIndex = (maxOrder?.max ?? -1) + 1;
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);

    const insertStmt = db.prepare(`
        INSERT INTO challenges (id, lesson_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at, updated_at)
        VALUES (@id, @lesson_id, @type, @question, @correct_answer, @options, @explanation, @image_url, @order_index, @created_at, @updated_at)
    `);

    const insertMany = db.transaction((items) => {
      for (const c of items) {
        insertStmt.run({
          id: `ch-${timestamp}-${randomSuffix}-${c.idx}`,
          lesson_id,
          type: c.type || 'SINGLE_CHOICE',
          question: c.question || '',
          correct_answer: c.correctAnswer || c.correct_answer || '',
          options: c.options ? JSON.stringify(c.options) : null,
          explanation: c.explanation || null,
          image_url: c.imageUrl || c.image_url || null,
          order_index: c.orderIndex,
          created_at: timestamp,
          updated_at: timestamp
        });
      }
    });

    const itemsToInsert = challenges.map((c: any, idx: number) => ({ ...c, idx, orderIndex: orderIndex++ }));
    insertMany(itemsToInsert);

    res.json({ success: true, count: challenges.length });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v2/challenges/:id
router.put('/challenges/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { type, question, correct_answer, options, explanation, image_url, order_index } = req.body;

    const info = db.prepare(`
        UPDATE challenges SET
            type = COALESCE(@type, type),
            question = COALESCE(@question, question),
            correct_answer = COALESCE(@correct_answer, correct_answer),
            options = COALESCE(@options, options),
            explanation = COALESCE(@explanation, explanation),
            image_url = COALESCE(@image_url, image_url),
            order_index = COALESCE(@order_index, order_index),
            updated_at = @updated_at
        WHERE id = @id
    `).run({
      id, type, question, correct_answer,
      options: options ? JSON.stringify(options) : undefined,
      explanation, image_url, order_index, updated_at: Date.now()
    });

    if (info.changes === 0) throw new Error('Challenge not found');
    const updated = db.prepare('SELECT * FROM challenges WHERE id = ?').get(id) as any;

    res.json({ success: true, data: { ...updated, options: updated.options ? JSON.parse(updated.options) : [] } });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v2/challenges/:id
router.delete('/challenges/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    db.prepare('DELETE FROM challenges WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Snapshots (Simplified for SQLite - no separate table needed mostly if we just dump/restore, 
// but sticking to schema for compatibility)
// ============================================
// NOTE: I am not fully implementing snapshot/restore logic for SQLite right now in this refactor 
// because it's complex JSON handling. I will implement a basic version that just saves JSON blobs.

async function createSnapshot({ type, description, createdBy }: { type: string, description: string, createdBy?: string }) {
  // Collect data
  const units = db.prepare('SELECT * FROM units ORDER BY order_index').all() as any[];
  const lessons = db.prepare('SELECT * FROM lessons ORDER BY order_index').all() as any[];
  const challenges = db.prepare('SELECT * FROM challenges ORDER BY order_index').all() as any[];

  // Parse options for challenges
  const parsedChallenges = challenges.map(c => ({
    ...c,
    options: c.options ? JSON.parse(c.options) : null
  }));

  const snapshotData = {
    units, lessons, challenges: parsedChallenges, snapshot_time: new Date().toISOString()
  };

  // We need a data_snapshots table. It wasn't in db.ts. I should adding it? 
  // Wait, the init script didn't have data_snapshots. I'll skip persisting it for now 
  // or add it dynamically? 
  // Ideally I should update db.ts but for now let's just log it or skip.
  // Actually, I can add it on the fly.
  db.exec(`
        CREATE TABLE IF NOT EXISTS data_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            snapshot_type TEXT,
            description TEXT,
            data TEXT, -- JSON
            created_by TEXT,
            created_at INTEGER DEFAULT (unixepoch() * 1000)
        )
    `);

  db.prepare(`
        INSERT INTO data_snapshots (snapshot_type, description, data, created_by)
        VALUES (?, ?, ?, ?)
    `).run(type, description, JSON.stringify(snapshotData), createdBy || 'system');
}

export default router;
