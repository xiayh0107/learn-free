
import express from 'express';
import db from './db.js';
import jwt from 'jsonwebtoken';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-me';

// --- Middleware: Verify Token ---
const verifyToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
        return res.status(401).json({ error: 'Missing authentication token' });
    }
    try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        (req as any).user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
};

// --- Types ---
interface QuizCollection {
    id: string;
    owner_id: string;
    title: string;
    description?: string;
    cover_image?: string;
    color: string;
    icon: string;
    is_published: boolean;
    publish_status: string;
    published_at?: number;
    forked_from?: string;
    fork_count: number;
    user_count: number;
    created_at: number;
    updated_at: number;
}

// --- Permission Helpers ---
const hasEditPermission = (collectionId: string, userId: string) => {
    const collection = db.prepare('SELECT owner_id FROM quiz_collections WHERE id = ?').get(collectionId) as any;
    if (!collection) return false;
    if (collection.owner_id === userId) return true;

    const userRole = db.prepare('SELECT role FROM collection_users WHERE collection_id = ? AND user_id = ?').get(collectionId, userId) as any;
    return userRole?.role === 'collaborator';
};

// ============================================
// COLLECTIONS CRUD
// ============================================

// GET /api/collections - List user's collections (owned + joined)
router.get('/', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;

        // Get collections where user is owner or member
        const collections = db.prepare(`
            SELECT DISTINCT qc.*, 
                   CASE WHEN qc.owner_id = ? THEN 'owner' ELSE cu.role END as user_role
            FROM quiz_collections qc
            LEFT JOIN collection_users cu ON qc.id = cu.collection_id AND cu.user_id = ?
            WHERE qc.owner_id = ? OR cu.user_id = ?
            ORDER BY qc.updated_at DESC
        `).all(userId, userId, userId, userId) as any[];

        // Get unit counts for each collection
        const result = collections.map(c => {
            const unitCount = db.prepare('SELECT COUNT(*) as count FROM collection_units WHERE collection_id = ?').get(c.id) as any;
            const lessonCount = db.prepare(`
                SELECT COUNT(*) as count FROM collection_lessons cl
                JOIN collection_units cu ON cl.unit_id = cu.id
                WHERE cu.collection_id = ?
            `).get(c.id) as any;
            const challengeCount = db.prepare(`
                SELECT COUNT(*) as count FROM collection_challenges cc
                JOIN collection_lessons cl ON cc.lesson_id = cl.id
                JOIN collection_units cu ON cl.unit_id = cu.id
                WHERE cu.collection_id = ?
            `).get(c.id) as any;

            return {
                ...c,
                unitCount: unitCount.count,
                lessonCount: lessonCount.count,
                challengeCount: challengeCount.count
            };
        });

        res.json({ data: result });
    } catch (error: any) {
        console.error('Fetch collections error:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST /api/collections - Create new collection
router.post('/', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { title, description, color, icon, cover_image } = req.body;

        if (!title?.trim()) {
            return res.status(400).json({ error: 'Title is required' });
        }

        const id = crypto.randomUUID();
        const now = Date.now();

        db.prepare(`
            INSERT INTO quiz_collections (id, owner_id, title, description, color, icon, cover_image, user_count, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(id, userId, title.trim(), description || '', color || 'blue', icon || '📚', cover_image || null, now, now);

        // Add owner to collection_users
        db.prepare(`
            INSERT INTO collection_users (collection_id, user_id, role) VALUES (?, ?, 'owner')
        `).run(id, userId);

        // Initialize collection progress for owner
        db.prepare(`
            INSERT INTO collection_progress (collection_id, user_id, xp, hearts, streak, last_active)
            VALUES (?, ?, 0, 5, 0, ?)
        `).run(id, userId, now);

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id);
        res.json({ data: collection });
    } catch (error: any) {
        console.error('Create collection error:', error);
        res.status(500).json({ error: error.message });
    }
});


// ============================================
// PUBLISHING
// ============================================

// POST /api/collections/:id/publish - Publish to marketplace
router.post('/:id/publish', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection || !hasEditPermission(id, userId)) {
            return res.status(403).json({ error: 'Permission denied' });
        }

        db.prepare(`
            UPDATE quiz_collections 
            SET is_published = 1, publish_status = 'published', published_at = ?, updated_at = ?
            WHERE id = ?
        `).run(Date.now(), Date.now(), id);

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/collections/:id/unpublish - Remove from marketplace
router.post('/:id/unpublish', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection || !hasEditPermission(id, userId)) {
            return res.status(403).json({ error: 'Permission denied' });
        }

        db.prepare(`
            UPDATE quiz_collections 
            SET is_published = 0, publish_status = 'draft', updated_at = ?
            WHERE id = ?
        `).run(Date.now(), id);

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/collections/:id/fork - Fork a published collection
router.post('/:id/fork', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const source = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!source) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        if (!source.is_published && source.owner_id !== userId) {
            return res.status(403).json({ error: 'Cannot fork unpublished collection' });
        }

        const newId = crypto.randomUUID();
        const now = Date.now();

        // Create forked collection
        db.prepare(`
            INSERT INTO quiz_collections (id, owner_id, title, description, color, icon, cover_image, forked_from, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(newId, userId, `${source.title} (Copy)`, source.description, source.color, source.icon, source.cover_image, id, now, now);

        // Copy units
        const units = db.prepare('SELECT * FROM collection_units WHERE collection_id = ? ORDER BY order_index').all(id) as any[];
        for (const unit of units) {
            const newUnitId = crypto.randomUUID();
            db.prepare(`
                INSERT INTO collection_units (id, collection_id, title, description, color, order_index, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(newUnitId, newId, unit.title, unit.description, unit.color, unit.order_index, now);

            // Copy lessons
            const lessons = db.prepare('SELECT * FROM collection_lessons WHERE unit_id = ? ORDER BY order_index').all(unit.id) as any[];
            for (const lesson of lessons) {
                const newLessonId = crypto.randomUUID();
                db.prepare(`
                    INSERT INTO collection_lessons (id, unit_id, title, order_index, created_at)
                    VALUES (?, ?, ?, ?, ?)
                `).run(newLessonId, newUnitId, lesson.title, lesson.order_index, now);

                // Copy challenges
                const challenges = db.prepare('SELECT * FROM collection_challenges WHERE lesson_id = ? ORDER BY order_index').all(lesson.id) as any[];
                for (const ch of challenges) {
                    db.prepare(`
                        INSERT INTO collection_challenges (id, lesson_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `).run(crypto.randomUUID(), newLessonId, ch.type, ch.question, ch.correct_answer, ch.options, ch.explanation, ch.image_url, ch.order_index, now);
                }
            }
        }

        // Update fork count on source
        db.prepare('UPDATE quiz_collections SET fork_count = fork_count + 1 WHERE id = ?').run(id);

        // Add owner to new collection
        db.prepare('INSERT INTO collection_users (collection_id, user_id, role) VALUES (?, ?, ?)')
            .run(newId, userId, 'owner');

        // Initialize progress
        db.prepare('INSERT INTO collection_progress (collection_id, user_id, xp, hearts, streak, last_active) VALUES (?, ?, 0, 5, 0, ?)')
            .run(newId, userId, now);

        const forked = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(newId);
        res.json({ data: forked });
    } catch (error: any) {
        console.error('Fork collection error:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// UNITS CRUD
// ============================================

// POST /api/collections/:id/units - Create unit
router.post('/:id/units', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id: collectionId } = req.params;
        const { title, description, color } = req.body;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(collectionId) as QuizCollection | undefined;
        if (!collection || !hasEditPermission(collectionId, userId)) {
            return res.status(403).json({ error: 'Permission denied' });
        }

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM collection_units WHERE collection_id = ?').get(collectionId) as any;
        const unitId = crypto.randomUUID();
        const now = Date.now();

        db.prepare(`
            INSERT INTO collection_units (id, collection_id, title, description, color, order_index, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(unitId, collectionId, title, description || '', color || 'blue', (maxOrder?.m || 0) + 1, now, now);

        // Update collection timestamp
        db.prepare('UPDATE quiz_collections SET updated_at = ? WHERE id = ?').run(now, collectionId);

        const unit = db.prepare('SELECT * FROM collection_units WHERE id = ?').get(unitId);
        res.json({ data: unit });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// PUT /api/collections/units/:unitId - Update unit
router.put('/units/:unitId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { unitId } = req.params;
        const { title, description, color, order_index } = req.body;

        const unit = db.prepare('SELECT cu.*, qc.owner_id FROM collection_units cu JOIN quiz_collections qc ON cu.collection_id = qc.id WHERE cu.id = ?').get(unitId) as any;
        if (!unit || !hasEditPermission(unit.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare(`
            UPDATE collection_units 
            SET title = COALESCE(?, title), description = COALESCE(?, description), 
                color = COALESCE(?, color), order_index = COALESCE(?, order_index), updated_at = ?
            WHERE id = ?
        `).run(title, description, color, order_index, Date.now(), unitId);

        const updated = db.prepare('SELECT * FROM collection_units WHERE id = ?').get(unitId);
        res.json({ data: updated });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/collections/units/:unitId - Delete unit
router.delete('/units/:unitId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { unitId } = req.params;

        const unit = db.prepare('SELECT cu.*, qc.owner_id FROM collection_units cu JOIN quiz_collections qc ON cu.collection_id = qc.id WHERE cu.id = ?').get(unitId) as any;
        if (!unit || !hasEditPermission(unit.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare('DELETE FROM collection_units WHERE id = ?').run(unitId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// LESSONS CRUD
// ============================================

// POST /api/collections/units/:unitId/lessons - Create lesson
router.post('/units/:unitId/lessons', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { unitId } = req.params;
        const { title } = req.body;

        const unit = db.prepare('SELECT cu.*, qc.owner_id FROM collection_units cu JOIN quiz_collections qc ON cu.collection_id = qc.id WHERE cu.id = ?').get(unitId) as any;
        if (!unit || !hasEditPermission(unit.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM collection_lessons WHERE unit_id = ?').get(unitId) as any;
        const lessonId = crypto.randomUUID();
        const now = Date.now();

        db.prepare(`
            INSERT INTO collection_lessons (id, unit_id, title, order_index, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(lessonId, unitId, title, (maxOrder?.m || 0) + 1, now, now);

        const lesson = db.prepare('SELECT * FROM collection_lessons WHERE id = ?').get(lessonId);
        res.json({ data: lesson });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// PUT /api/collections/lessons/:lessonId - Update lesson
router.put('/lessons/:lessonId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { lessonId } = req.params;
        const { title, order_index } = req.body;

        const lesson = db.prepare(`
            SELECT cl.*, cu.collection_id, qc.owner_id FROM collection_lessons cl 
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cl.id = ?
        `).get(lessonId) as any;
        if (!lesson || !hasEditPermission(lesson.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare(`
            UPDATE collection_lessons SET title = COALESCE(?, title), order_index = COALESCE(?, order_index), updated_at = ?
            WHERE id = ?
        `).run(title, order_index, Date.now(), lessonId);

        const updated = db.prepare('SELECT * FROM collection_lessons WHERE id = ?').get(lessonId);
        res.json({ data: updated });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/collections/lessons/:lessonId - Delete lesson
router.delete('/lessons/:lessonId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { lessonId } = req.params;

        const lesson = db.prepare(`
            SELECT cl.*, cu.collection_id, qc.owner_id FROM collection_lessons cl 
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cl.id = ?
        `).get(lessonId) as any;
        if (!lesson || !hasEditPermission(lesson.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare('DELETE FROM collection_lessons WHERE id = ?').run(lessonId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/collections/lessons/:lessonId - Get lesson with challenges
router.get('/lessons/:lessonId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { lessonId } = req.params;

        const lesson = db.prepare(`
            SELECT cl.*, cu.collection_id, qc.owner_id, qc.is_published FROM collection_lessons cl 
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cl.id = ?
        `).get(lessonId) as any;

        if (!lesson) {
            return res.status(404).json({ error: 'Lesson not found' });
        }

        // Check access
        const isMember = db.prepare('SELECT id FROM collection_users WHERE collection_id = ? AND user_id = ?').get(lesson.collection_id, userId);
        if (!isMember && lesson.owner_id !== userId && !lesson.is_published) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const challenges = db.prepare('SELECT * FROM collection_challenges WHERE lesson_id = ? ORDER BY order_index').all(lessonId) as any[];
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

// ============================================
// CHALLENGES CRUD
// ============================================

// POST /api/collections/lessons/:lessonId/challenges - Create challenge
router.post('/lessons/:lessonId/challenges', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { lessonId } = req.params;
        const { type, question, correct_answer, options, explanation, image_url } = req.body;

        const lesson = db.prepare(`
            SELECT cl.*, cu.collection_id, qc.owner_id FROM collection_lessons cl 
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cl.id = ?
        `).get(lessonId) as any;
        if (!lesson || !hasEditPermission(lesson.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM collection_challenges WHERE lesson_id = ?').get(lessonId) as any;
        const challengeId = crypto.randomUUID();
        const now = Date.now();

        db.prepare(`
            INSERT INTO collection_challenges (id, lesson_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(challengeId, lessonId, type || 'SINGLE_CHOICE', question, correct_answer, options ? JSON.stringify(options) : null, explanation, image_url, (maxOrder?.m || 0) + 1, now, now);

        const challenge = db.prepare('SELECT * FROM collection_challenges WHERE id = ?').get(challengeId) as any;
        res.json({
            data: {
                ...challenge,
                options: challenge.options ? JSON.parse(challenge.options) : []
            }
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});




// POST /api/collections/lessons/:lessonId/challenges/batch - Batch create challenges
router.post('/lessons/:lessonId/challenges/batch', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { lessonId } = req.params;
        const { challenges } = req.body;

        const lesson = db.prepare(`
            SELECT cl.*, cu.collection_id, qc.owner_id FROM collection_lessons cl 
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cl.id = ?
        `).get(lessonId) as any;
        if (!lesson || !hasEditPermission(lesson.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM collection_challenges WHERE lesson_id = ?').get(lessonId) as any;
        let orderIndex = (maxOrder?.m || 0) + 1;
        const now = Date.now();

        const insertStmt = db.prepare(`
            INSERT OR REPLACE INTO collection_challenges (id, lesson_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        // Validate first
        for (const ch of challenges) {
            if (!ch.question || !ch.correct_answer) {
                return res.status(400).json({ error: 'Missing required fields: question and correct_answer are required for all challenges.' });
            }
        }

        const runTransaction = db.transaction((challenges: any[]) => {
            const results = [];
            for (const ch of challenges) {
                const id = ch.id || crypto.randomUUID();
                insertStmt.run(id, lessonId, ch.type || 'SINGLE_CHOICE', ch.question, ch.correct_answer, ch.options ? JSON.stringify(ch.options) : null, ch.explanation, ch.image_url, orderIndex++, now, now);
                results.push({ ...ch, id });
            }
            return results;
        });

        const created = runTransaction(challenges);
        res.json({ data: created, count: created.length });
    } catch (error: any) {
        console.error('Batch create challenges error:', error);
        res.status(500).json({ error: error.message });
    }
});

// PUT /api/collections/challenges/:challengeId - Update challenge
router.put('/challenges/:challengeId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { challengeId } = req.params;
        const { type, question, correct_answer, options, explanation, image_url, order_index } = req.body;

        const challenge = db.prepare(`
            SELECT cc.*, cu.collection_id, qc.owner_id FROM collection_challenges cc
            JOIN collection_lessons cl ON cc.lesson_id = cl.id
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cc.id = ?
        `).get(challengeId) as any;
        if (!challenge || !hasEditPermission(challenge.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare(`
            UPDATE collection_challenges 
            SET type = COALESCE(?, type), question = COALESCE(?, question), correct_answer = COALESCE(?, correct_answer),
                options = COALESCE(?, options), explanation = COALESCE(?, explanation), image_url = COALESCE(?, image_url),
                order_index = COALESCE(?, order_index), updated_at = ?
            WHERE id = ?
        `).run(type, question, correct_answer, options ? JSON.stringify(options) : null, explanation, image_url, order_index, Date.now(), challengeId);

        const updated = db.prepare('SELECT * FROM collection_challenges WHERE id = ?').get(challengeId) as any;
        res.json({
            data: {
                ...updated,
                options: updated.options ? JSON.parse(updated.options) : []
            }
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/collections/challenges/:challengeId - Delete challenge
router.delete('/challenges/:challengeId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { challengeId } = req.params;

        const challenge = db.prepare(`
            SELECT cc.*, cu.collection_id, qc.owner_id FROM collection_challenges cc
            JOIN collection_lessons cl ON cc.lesson_id = cl.id
            JOIN collection_units cu ON cl.unit_id = cu.id 
            JOIN quiz_collections qc ON cu.collection_id = qc.id 
            WHERE cc.id = ?
        `).get(challengeId) as any;
        if (!challenge || !hasEditPermission(challenge.collection_id, userId)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare('DELETE FROM collection_challenges WHERE id = ?').run(challengeId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// MEMBERS MANAGEMENT
// ============================================

// GET /api/collections/:id/members - List collection members
router.get('/:id/members', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        // Check access: owner or member
        const isMember = db.prepare('SELECT id FROM collection_users WHERE collection_id = ? AND user_id = ?').get(id, userId);
        if (!isMember && collection.owner_id !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Get all members with user info
        const members = db.prepare(`
            SELECT cu.user_id, u.email as user_email, cu.role, cu.joined_at,
                   cp.xp, cp.streak
            FROM collection_users cu
            JOIN users u ON cu.user_id = u.id
            LEFT JOIN collection_progress cp ON cu.collection_id = cp.collection_id AND cu.user_id = cp.user_id
            WHERE cu.collection_id = ?
            ORDER BY 
                CASE cu.role 
                    WHEN 'owner' THEN 1 
                    WHEN 'collaborator' THEN 2 
                    ELSE 3 
                END,
                cu.joined_at ASC
        `).all(id);

        res.json({ data: members });
    } catch (error: any) {
        console.error('Fetch members error:', error);
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/collections/:id/members/:userId - Remove member from collection
router.delete('/:id/members/:memberId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id, memberId } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        // Check if user can remove member:
        // - Owner can remove anyone except themselves
        // - Collaborator can remove users (but not other collaborators or owner)
        // - Users can only remove themselves
        const requesterRole = db.prepare('SELECT role FROM collection_users WHERE collection_id = ? AND user_id = ?').get(id, userId) as any;
        const targetRole = db.prepare('SELECT role FROM collection_users WHERE collection_id = ? AND user_id = ?').get(id, memberId) as any;

        const isOwner = collection.owner_id === userId;
        const isSelf = userId === memberId;

        if (!isOwner && !isSelf) {
            // Collaborator can only remove users
            if (requesterRole?.role !== 'collaborator' || targetRole?.role !== 'user') {
                return res.status(403).json({ error: 'Insufficient permissions' });
            }
        }

        // Cannot remove owner
        if (targetRole?.role === 'owner') {
            return res.status(403).json({ error: 'Cannot remove owner' });
        }

        db.prepare('DELETE FROM collection_users WHERE collection_id = ? AND user_id = ?').run(id, memberId);
        db.prepare('DELETE FROM collection_progress WHERE collection_id = ? AND user_id = ?').run(id, memberId);

        // Update user count
        db.prepare('UPDATE quiz_collections SET user_count = user_count - 1 WHERE id = ? AND user_count > 0').run(id);

        res.json({ success: true });
    } catch (error: any) {
        console.error('Remove member error:', error);
        res.status(500).json({ error: error.message });
    }
});


// ============================================
// GENERIC COLLECTION ROUTES (at bottom)
// ============================================

// GET /api/collections/:id - Get collection details with structure
router.get('/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        // Check access: owner, member, or published
        const isMember = db.prepare('SELECT id FROM collection_users WHERE collection_id = ? AND user_id = ?').get(id, userId);
        if (!isMember && collection.owner_id !== userId && !collection.is_published) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Get units with lessons
        const units = db.prepare('SELECT * FROM collection_units WHERE collection_id = ? ORDER BY order_index').all(id) as any[];

        const unitsWithLessons = units.map(unit => {
            const lessons = db.prepare('SELECT * FROM collection_lessons WHERE unit_id = ? ORDER BY order_index').all(unit.id) as any[];
            const lessonsWithCounts = lessons.map(lesson => {
                const count = db.prepare('SELECT COUNT(*) as count FROM collection_challenges WHERE lesson_id = ?').get(lesson.id) as any;
                return { ...lesson, challengeCount: count.count };
            });
            return { ...unit, lessons: lessonsWithCounts };
        });

        // Get user's progress if member
        let progress = null;
        if (isMember || collection.owner_id === userId) {
            progress = db.prepare('SELECT * FROM collection_progress WHERE collection_id = ? AND user_id = ?').get(id, userId);
        }

        res.json({
            data: {
                ...collection,
                units: unitsWithLessons,
                progress
            }
        });
    } catch (error: any) {
        console.error('Get collection error:', error);
        res.status(500).json({ error: error.message });
    }
});

// PUT /api/collections/:id - Update collection
router.put('/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;
        const { title, description, color, icon, cover_image } = req.body;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        if (!hasEditPermission(id, userId)) {
            return res.status(403).json({ error: 'Permission denied' });
        }

        db.prepare(`
            UPDATE quiz_collections 
            SET title = COALESCE(?, title),
                description = COALESCE(?, description),
                color = COALESCE(?, color),
                icon = COALESCE(?, icon),
                cover_image = COALESCE(?, cover_image),
                updated_at = ?
            WHERE id = ?
        `).run(title, description, color, icon, cover_image, Date.now(), id);

        const updated = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id);
        res.json({ data: updated });
    } catch (error: any) {
        console.error('Update collection error:', error);
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/collections/:id - Delete collection
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(id) as QuizCollection | undefined;
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        if (collection.owner_id !== userId) {
            return res.status(403).json({ error: 'Only owner can delete collection' });
        }

        db.prepare('DELETE FROM quiz_collections WHERE id = ?').run(id);
        res.json({ success: true });
    } catch (error: any) {
        console.error('Delete collection error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Catch-all for diagnostics
router.use((req, res) => {
    console.warn(`[CollectionsRouter] 404 - Unmatched request: ${req.method} ${req.originalUrl}`);
    res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
});

export default router;
