
import express from 'express';
import db from './db.js';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// --- Permission Helpers ---
const hasEditPermission = (collectionId: string, userId: string) => {
    const collection = db.prepare('SELECT owner_id FROM quiz_collections WHERE id = ?').get(collectionId) as any;
    if (!collection) return false;
    if (collection.owner_id === userId) return true;

    const userRole = db.prepare('SELECT role FROM collection_users WHERE collection_id = ? AND user_id = ?').get(collectionId, userId) as any;
    return userRole?.role === 'collaborator';
};

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-me';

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
// INVITATION SYSTEM
// ============================================

// POST /api/invitations/collections/:id/create - Create invitation
router.post('/collections/:id/create', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id: collectionId } = req.params;
        const { email, role = 'user', maxUses = 1, expiresInDays = 7 } = req.body;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(collectionId) as any;
        if (!collection || !hasEditPermission(collectionId, userId)) {
            return res.status(403).json({ error: 'Permission denied' });
        }

        const inviteId = crypto.randomUUID();
        const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();
        const expiresAt = Date.now() + (expiresInDays * 24 * 60 * 60 * 1000);

        db.prepare(`
            INSERT INTO collection_invitations (id, collection_id, invite_code, invited_email, expires_at, max_uses, role, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(inviteId, collectionId, inviteCode, email || null, expiresAt, maxUses, role, userId);

        const invitation = db.prepare('SELECT * FROM collection_invitations WHERE id = ?').get(inviteId);

        res.json({
            data: invitation,
            inviteCode: inviteCode,
            inviteLink: `/invite/${inviteCode}`
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/invitations/:code/accept - Accept invitation
router.post('/:code/accept', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const userEmail = (req as any).user.email;
        const { code } = req.params;

        const invitation = db.prepare('SELECT * FROM collection_invitations WHERE invite_code = ?').get(code) as any;
        if (!invitation) {
            return res.status(404).json({ error: 'Invalid invitation code' });
        }

        // Check expiration
        if (invitation.expires_at && invitation.expires_at < Date.now()) {
            return res.status(400).json({ error: 'Invitation has expired' });
        }

        // Check max uses
        if (invitation.max_uses && invitation.used_count >= invitation.max_uses) {
            return res.status(400).json({ error: 'Invitation has reached maximum uses' });
        }

        // Check if email-specific invitation
        if (invitation.invited_email && invitation.invited_email.toLowerCase() !== userEmail.toLowerCase()) {
            return res.status(403).json({ error: 'This invitation is for a specific email' });
        }

        // Check if already member
        const existing = db.prepare('SELECT id FROM collection_users WHERE collection_id = ? AND user_id = ?').get(invitation.collection_id, userId);
        if (existing) {
            return res.status(400).json({ error: 'Already a member of this collection' });
        }

        // Add user to collection with the role stored in the invitation
        db.prepare('INSERT INTO collection_users (collection_id, user_id, role) VALUES (?, ?, ?)')
            .run(invitation.collection_id, userId, invitation.role || 'user');

        // Initialize progress
        db.prepare('INSERT INTO collection_progress (collection_id, user_id, xp, hearts, streak, last_active) VALUES (?, ?, 0, 5, 0, ?)').run(invitation.collection_id, userId, Date.now());

        // Update invitation usage
        db.prepare('UPDATE collection_invitations SET used_count = used_count + 1 WHERE id = ?').run(invitation.id);

        // Update collection user count
        db.prepare('UPDATE quiz_collections SET user_count = user_count + 1 WHERE id = ?').run(invitation.collection_id);

        const collection = db.prepare('SELECT id, title FROM quiz_collections WHERE id = ?').get(invitation.collection_id);

        res.json({ success: true, collection });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/invitations/collections/:id - List invitations for a collection
router.get('/collections/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id: collectionId } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(collectionId) as any;
        if (!collection || collection.owner_id !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const invitations = db.prepare(`
            SELECT * FROM collection_invitations 
            WHERE collection_id = ? 
            AND used_count < max_uses 
            AND (expires_at IS NULL OR expires_at > ?)
            ORDER BY created_at DESC
        `).all(collectionId, Date.now());

        res.json({ data: invitations });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/invitations/:id - Delete invitation
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id: inviteId } = req.params;

        const invitation = db.prepare(`
            SELECT ci.*, qc.owner_id FROM collection_invitations ci
            JOIN quiz_collections qc ON ci.collection_id = qc.id
            WHERE ci.id = ?
        `).get(inviteId) as any;

        if (!invitation || invitation.owner_id !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        db.prepare('DELETE FROM collection_invitations WHERE id = ?').run(inviteId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/invitations/:code/info - Get invitation info (public)
router.get('/:code/info', async (req, res) => {
    try {
        const { code } = req.params;

        const invitation = db.prepare(`
            SELECT ci.id, ci.invite_code, ci.expires_at, ci.max_uses, ci.used_count,
                   qc.id as collection_id, qc.title, qc.description, qc.icon, qc.color,
                   u.email as owner_email
            FROM collection_invitations ci
            JOIN quiz_collections qc ON ci.collection_id = qc.id
            JOIN users u ON qc.owner_id = u.id
            WHERE ci.invite_code = ?
        `).get(code) as any;

        if (!invitation) {
            return res.status(404).json({ error: 'Invalid invitation code' });
        }

        const isExpired = invitation.expires_at && invitation.expires_at < Date.now();
        const isMaxedOut = invitation.max_uses && invitation.used_count >= invitation.max_uses;

        res.json({
            data: {
                ...invitation,
                owner_email: invitation.owner_email?.replace(/(.{2}).*(@.*)/, '$1****$2'),
                isValid: !isExpired && !isMaxedOut,
                isExpired,
                isMaxedOut
            }
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// COLLECTION MEMBERS MANAGEMENT
// ============================================

// GET /api/invitations/collections/:id/members - List members
router.get('/collections/:id/members', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id: collectionId } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(collectionId) as any;
        if (!collection || collection.owner_id !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const members = db.prepare(`
            SELECT cu.*, u.email as user_email,
                   cp.xp, cp.streak
            FROM collection_users cu
            JOIN users u ON cu.user_id = u.id
            LEFT JOIN collection_progress cp ON cu.collection_id = cp.collection_id AND cu.user_id = cp.user_id
            WHERE cu.collection_id = ?
            ORDER BY cu.role DESC, cu.joined_at ASC
        `).all(collectionId) as any[];

        const result = members.map(m => ({
            ...m,
            user_email: m.user_email?.replace(/(.{2}).*(@.*)/, '$1****$2')
        }));

        res.json({ data: result });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/invitations/collections/:id/members/:userId - Remove member
router.delete('/collections/:collectionId/members/:memberId', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { collectionId, memberId } = req.params;

        const collection = db.prepare('SELECT * FROM quiz_collections WHERE id = ?').get(collectionId) as any;
        if (!collection || collection.owner_id !== userId) {
            return res.status(403).json({ error: 'Only owner can remove members' });
        }

        if (memberId === userId) {
            return res.status(400).json({ error: 'Cannot remove yourself' });
        }

        db.prepare('DELETE FROM collection_users WHERE collection_id = ? AND user_id = ?').run(collectionId, memberId);
        db.prepare('DELETE FROM collection_progress WHERE collection_id = ? AND user_id = ?').run(collectionId, memberId);
        db.prepare('UPDATE quiz_collections SET user_count = user_count - 1 WHERE id = ? AND user_count > 0').run(collectionId);

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
