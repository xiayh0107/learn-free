
import express from 'express';
import db from './db.js';
import jwt from 'jsonwebtoken';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-me';

// --- Optional Token Verification (for logged-in users) ---
const optionalAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET) as any;
            (req as any).user = decoded;
        } catch (error) {
            // Token invalid, but continue without user
        }
    }
    next();
};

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

// ============================================
// MARKETPLACE - Browse Published Collections
// ============================================

// GET /api/marketplace - Browse published collections
router.get('/', optionalAuth, async (req, res) => {
    try {
        const { search, sort = 'newest', page = 1, limit = 20 } = req.query;
        const offset = (Number(page) - 1) * Number(limit);

        let query = `
            SELECT qc.*, u.email as owner_email,
                   (SELECT COUNT(*) FROM collection_units WHERE collection_id = qc.id) as unit_count,
                   (SELECT COUNT(*) FROM collection_users WHERE collection_id = qc.id) as member_count
            FROM quiz_collections qc
            JOIN users u ON qc.owner_id = u.id
            WHERE qc.is_published = 1 AND qc.publish_status = 'published'
        `;

        const params: any[] = [];

        if (search) {
            query += ` AND (qc.title LIKE ? OR qc.description LIKE ?)`;
            params.push(`%${search}%`, `%${search}%`);
        }

        // Sorting
        switch (sort) {
            case 'popular':
                query += ` ORDER BY qc.user_count DESC, qc.fork_count DESC`;
                break;
            case 'trending':
                query += ` ORDER BY qc.fork_count DESC, qc.published_at DESC`;
                break;
            case 'oldest':
                query += ` ORDER BY qc.published_at ASC`;
                break;
            case 'newest':
            default:
                query += ` ORDER BY qc.published_at DESC`;
                break;
        }

        query += ` LIMIT ? OFFSET ?`;
        params.push(Number(limit), offset);

        const collections = db.prepare(query).all(...params) as any[];

        // Get total count for pagination
        let countQuery = `
            SELECT COUNT(*) as total FROM quiz_collections 
            WHERE is_published = 1 AND publish_status = 'published'
        `;
        if (search) {
            countQuery += ` AND (title LIKE ? OR description LIKE ?)`;
        }
        const countParams = search ? [`%${search}%`, `%${search}%`] : [];
        const { total } = db.prepare(countQuery).get(...countParams) as any;

        // If user is logged in, check which collections they already have
        const userId = (req as any).user?.id;
        const result = collections.map(c => {
            let userStatus = null;
            if (userId) {
                const membership = db.prepare('SELECT role FROM collection_users WHERE collection_id = ? AND user_id = ?').get(c.id, userId) as any;
                userStatus = membership ? membership.role : null;
            }
            return {
                ...c,
                owner_email: c.owner_email?.replace(/(.{2}).*(@.*)/, '$1****$2'), // Mask email
                userStatus
            };
        });

        res.json({
            data: result,
            pagination: {
                page: Number(page),
                limit: Number(limit),
                total,
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (error: any) {
        console.error('Marketplace browse error:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET /api/marketplace/trending - Get trending collections
router.get('/trending', optionalAuth, async (req, res) => {
    try {
        const collections = db.prepare(`
            SELECT qc.*, u.email as owner_email,
                   (SELECT COUNT(*) FROM collection_units WHERE collection_id = qc.id) as unit_count
            FROM quiz_collections qc
            JOIN users u ON qc.owner_id = u.id
            WHERE qc.is_published = 1 AND qc.publish_status = 'published'
            ORDER BY qc.fork_count DESC, qc.user_count DESC
            LIMIT 10
        `).all() as any[];

        const result = collections.map(c => ({
            ...c,
            owner_email: c.owner_email?.replace(/(.{2}).*(@.*)/, '$1****$2')
        }));

        res.json({ data: result });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/marketplace/:id - Get collection preview (without full content for non-members)
router.get('/:id', optionalAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = (req as any).user?.id;

        const collection = db.prepare(`
            SELECT qc.*, u.email as owner_email
            FROM quiz_collections qc
            JOIN users u ON qc.owner_id = u.id
            WHERE qc.id = ? AND qc.is_published = 1
        `).get(id) as any;

        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        // Get units (limited info)
        const units = db.prepare(`
            SELECT id, title, description, color, order_index,
                   (SELECT COUNT(*) FROM collection_lessons WHERE unit_id = collection_units.id) as lesson_count
            FROM collection_units WHERE collection_id = ? ORDER BY order_index
        `).all(id) as any[];

        // Check if user already has this collection
        let userStatus = null;
        if (userId) {
            const membership = db.prepare('SELECT role FROM collection_users WHERE collection_id = ? AND user_id = ?').get(id, userId) as any;
            userStatus = membership ? membership.role : null;
        }

        // Get challenge count
        const { count: challengeCount } = db.prepare(`
            SELECT COUNT(*) as count FROM collection_challenges cc
            JOIN collection_lessons cl ON cc.lesson_id = cl.id
            JOIN collection_units cu ON cl.unit_id = cu.id
            WHERE cu.collection_id = ?
        `).get(id) as any;

        res.json({
            data: {
                ...collection,
                owner_email: collection.owner_email?.replace(/(.{2}).*(@.*)/, '$1****$2'),
                units,
                challengeCount,
                userStatus
            }
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/marketplace/:id/use - Use (fork) a collection
router.post('/:id/use', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        // Check if already using
        const existing = db.prepare('SELECT id FROM collection_users WHERE collection_id = ? AND user_id = ?').get(id, userId);
        if (existing) {
            return res.status(400).json({ error: 'Already using this collection' });
        }

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ? AND is_published = 1').get(id) as any;
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        // Add user to collection
        db.prepare('INSERT INTO collection_users (collection_id, user_id, role) VALUES (?, ?, ?)').run(id, userId, 'user');

        // Initialize progress
        db.prepare('INSERT INTO collection_progress (collection_id, user_id, xp, hearts, streak, last_active) VALUES (?, ?, 0, 5, 0, ?)').run(id, userId, Date.now());

        // Update user count
        db.prepare('UPDATE quiz_collections SET user_count = user_count + 1 WHERE id = ?').run(id);

        res.json({ success: true, message: 'Collection added to your library' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// LEADERBOARD - Per-Collection Rankings
// ============================================

// GET /api/marketplace/:id/leaderboard - Get collection leaderboard
router.get('/:id/leaderboard', optionalAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = (req as any).user?.id;

        const collection = db.prepare('SELECT id, title FROM quiz_collections WHERE id = ?').get(id);
        if (!collection) {
            return res.status(404).json({ error: 'Collection not found' });
        }

        // Get top users by XP in this collection
        const leaderboard = db.prepare(`
            SELECT cp.*, u.email, 
                   (SELECT COUNT(*) FROM collection_lesson_progress clp 
                    WHERE clp.collection_id = cp.collection_id AND clp.user_id = cp.user_id AND clp.completed = 1) as completed_lessons
            FROM collection_progress cp
            JOIN users u ON cp.user_id = u.id
            WHERE cp.collection_id = ?
            ORDER BY cp.xp DESC
            LIMIT 100
        `).all(id) as any[];

        const result = leaderboard.map((entry, index) => ({
            rank: index + 1,
            userId: entry.user_id,
            email: entry.email?.replace(/(.{2}).*(@.*)/, '$1****$2'),
            xp: entry.xp,
            streak: entry.streak,
            completedLessons: entry.completed_lessons,
            isCurrentUser: entry.user_id === userId
        }));

        res.json({ data: result, collection });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
