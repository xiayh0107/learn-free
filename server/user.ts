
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

// ============================================
// USER PROGRESS
// ============================================

router.get('/progress', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const row = db.prepare('SELECT data FROM user_progress WHERE user_id = ?').get(userId) as any;
        res.json({ data: row ? JSON.parse(row.data) : null });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/progress', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const userEmail = (req as any).user.email;
        const { progress } = req.body;

        const progressToSave = {
            ...progress,
            email: userEmail,
            lastActive: Date.now()
        };

        db.prepare(`
            INSERT INTO user_progress (user_id, data) VALUES (?, ?)
            ON CONFLICT(user_id) DO UPDATE SET data = ?
        `).run(userId, JSON.stringify(progressToSave), JSON.stringify(progressToSave));

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// AI SETTINGS
// ============================================

router.get('/ai-settings', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const row = db.prepare('SELECT * FROM user_ai_settings WHERE user_id = ?').get(userId) as any;
        if (row) {
            // Mask API key for security (stored only in localStorage)
            if (row.api_key) row.api_key = '********';
        }
        res.json({ data: row || null });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/ai-settings', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const {
            provider, api_key, base_url, text_model, image_model,
            temperature, top_p, top_k, max_output_tokens,
            system_prompt_text, system_prompt_image, system_prompt_structure
        } = req.body;

        db.prepare(`
            INSERT INTO user_ai_settings (
                user_id, provider, base_url, text_model, image_model,
                temperature, top_p, top_k, max_output_tokens,
                system_prompt_text, system_prompt_image, system_prompt_structure, updated_at
            ) VALUES (
                @user_id, @provider, @base_url, @text_model, @image_model,
                @temperature, @top_p, @top_k, @max_output_tokens,
                @system_prompt_text, @system_prompt_image, @system_prompt_structure, @now
            )
            ON CONFLICT(user_id) DO UPDATE SET
                provider = COALESCE(@provider, provider),
                base_url = COALESCE(@base_url, base_url),
                text_model = COALESCE(@text_model, text_model),
                image_model = COALESCE(@image_model, image_model),
                temperature = COALESCE(@temperature, temperature),
                top_p = COALESCE(@top_p, top_p),
                top_k = COALESCE(@top_k, top_k),
                max_output_tokens = COALESCE(@max_output_tokens, max_output_tokens),
                system_prompt_text = COALESCE(@system_prompt_text, system_prompt_text),
                system_prompt_image = COALESCE(@system_prompt_image, system_prompt_image),
                system_prompt_structure = COALESCE(@system_prompt_structure, system_prompt_structure),
                updated_at = @now
        `).run({
            user_id: userId, provider, base_url, text_model, image_model,
            temperature, top_p, top_k, max_output_tokens,
            system_prompt_text, system_prompt_image, system_prompt_structure,
            now: Date.now()
        });

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// USER KNOWLEDGE BASE
// ============================================

router.get('/knowledge-base', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const rows = db.prepare('SELECT * FROM user_knowledge_base WHERE user_id = ? ORDER BY created_at DESC').all(userId);
        res.json({ data: rows });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/knowledge-base', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id, title, content, type, imageData } = req.body;

        db.prepare(`
            INSERT INTO user_knowledge_base (id, user_id, title, content, type, image_data, created_at)
            VALUES (@id, @user_id, @title, @content, @type, @imageData, @createdAt)
        `).run({ id, user_id: userId, title, content, type, imageData, createdAt: Date.now() });

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/knowledge-base/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;
        db.prepare('DELETE FROM user_knowledge_base WHERE id = ? AND user_id = ?').run(id, userId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/ai-settings', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const row = db.prepare('SELECT * FROM user_ai_settings WHERE user_id = ?').get(userId) as any;
        if (row) {
            // Mask API key for security (stored only in localStorage)
            if (row.api_key) row.api_key = '********';
        }
        res.json({ data: row || null });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/ai-settings', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const {
            provider, api_key, base_url, text_model, image_model,
            temperature, top_p, top_k, max_output_tokens,
            system_prompt_text, system_prompt_image, system_prompt_structure
        } = req.body;

        db.prepare(`
            INSERT INTO user_ai_settings (
                user_id, provider, base_url, text_model, image_model,
                temperature, top_p, top_k, max_output_tokens,
                system_prompt_text, system_prompt_image, system_prompt_structure, updated_at
            ) VALUES (
                @user_id, @provider, @base_url, @text_model, @image_model,
                @temperature, @top_p, @top_k, @max_output_tokens,
                @system_prompt_text, @system_prompt_image, @system_prompt_structure, @now
            )
            ON CONFLICT(user_id) DO UPDATE SET
                provider = COALESCE(@provider, provider),
                base_url = COALESCE(@base_url, base_url),
                text_model = COALESCE(@text_model, text_model),
                image_model = COALESCE(@image_model, image_model),
                temperature = COALESCE(@temperature, temperature),
                top_p = COALESCE(@top_p, top_p),
                top_k = COALESCE(@top_k, top_k),
                max_output_tokens = COALESCE(@max_output_tokens, max_output_tokens),
                system_prompt_text = COALESCE(@system_prompt_text, system_prompt_text),
                system_prompt_image = COALESCE(@system_prompt_image, system_prompt_image),
                system_prompt_structure = COALESCE(@system_prompt_structure, system_prompt_structure),
                updated_at = @now
        `).run({
            user_id: userId, provider, base_url, text_model, image_model,
            temperature, top_p, top_k, max_output_tokens,
            system_prompt_text, system_prompt_image, system_prompt_structure,
            now: Date.now()
        });

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// QUESTION BANKS
// ============================================

router.get('/banks', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const banks = db.prepare('SELECT * FROM user_question_banks WHERE user_id = ? ORDER BY order_index').all(userId) as any[];

        const result = banks.map(bank => {
            const sections = db.prepare('SELECT * FROM user_bank_sections WHERE bank_id = ? ORDER BY order_index').all(bank.id) as any[];
            const sectionsWithCounts = sections.map(s => {
                const count = db.prepare('SELECT COUNT(*) as c FROM user_bank_challenges WHERE section_id = ?').get(s.id) as any;
                return { ...s, challengeCount: count.c };
            });
            const totalChallenges = sectionsWithCounts.reduce((sum, s) => sum + s.challengeCount, 0);
            return { ...bank, sections: sectionsWithCounts, totalChallenges };
        });

        res.json({ data: result });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/banks', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id, title, description, color, icon } = req.body;
        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM user_question_banks WHERE user_id = ?').get(userId) as any;

        const bank = {
            id: id || `bank-${Date.now()}`,
            user_id: userId,
            title,
            description,
            color: color || 'blue',
            icon: icon || '📚',
            order_index: (maxOrder?.m || 0) + 1,
            created_at: Date.now(),
            updated_at: Date.now()
        };

        db.prepare(`
            INSERT INTO user_question_banks (id, user_id, title, description, color, icon, order_index, created_at, updated_at)
            VALUES (@id, @user_id, @title, @description, @color, @icon, @order_index, @created_at, @updated_at)
        `).run(bank);

        res.json({ data: bank });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/banks/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;
        const { title, description, color, icon, order_index } = req.body;

        db.prepare(`
            UPDATE user_question_banks 
            SET title = COALESCE(@title, title),
                description = COALESCE(@description, description),
                color = COALESCE(@color, color),
                icon = COALESCE(@icon, icon),
                order_index = COALESCE(@order_index, order_index),
                updated_at = @now
            WHERE id = @id AND user_id = @user_id
        `).run({ title, description, color, icon, order_index, now: Date.now(), id, user_id: userId });

        const updated = db.prepare('SELECT * FROM user_question_banks WHERE id = ?').get(id);
        res.json({ data: updated });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/banks/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;
        db.prepare('DELETE FROM user_question_banks WHERE id = ? AND user_id = ?').run(id, userId);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// SECTIONS
// ============================================

router.post('/banks/:bankId/sections', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { bankId } = req.params;
        const { id, title } = req.body;

        const bank = db.prepare('SELECT id FROM user_question_banks WHERE id = ? AND user_id = ?').get(bankId, userId);
        if (!bank) return res.status(403).json({ error: 'Access denied' });

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM user_bank_sections WHERE bank_id = ?').get(bankId) as any;
        const section = {
            id: id || `section-${Date.now()}`,
            bank_id: bankId,
            title,
            order_index: (maxOrder?.m || 0) + 1,
            created_at: Date.now(),
            updated_at: Date.now()
        };

        db.prepare(`
            INSERT INTO user_bank_sections (id, bank_id, title, order_index, created_at, updated_at)
            VALUES (@id, @bank_id, @title, @order_index, @created_at, @updated_at)
        `).run(section);

        res.json({ data: section });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/sections/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;
        const { title, order_index } = req.body;

        const section = db.prepare(`
            SELECT s.* FROM user_bank_sections s
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE s.id = ? AND b.user_id = ?
        `).get(id, userId);
        if (!section) return res.status(403).json({ error: 'Access denied' });

        db.prepare(`
            UPDATE user_bank_sections 
            SET title = COALESCE(?, title), order_index = COALESCE(?, order_index), updated_at = ?
            WHERE id = ?
        `).run(title, order_index, Date.now(), id);

        const updated = db.prepare('SELECT * FROM user_bank_sections WHERE id = ?').get(id);
        res.json({ data: updated });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/sections/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const section = db.prepare(`
            SELECT s.* FROM user_bank_sections s
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE s.id = ? AND b.user_id = ?
        `).get(id, userId);
        if (!section) return res.status(403).json({ error: 'Access denied' });

        db.prepare('DELETE FROM user_bank_sections WHERE id = ?').run(id);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// CHALLENGES
// ============================================

router.get('/sections/:sectionId/challenges', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { sectionId } = req.params;

        const section = db.prepare(`
            SELECT s.* FROM user_bank_sections s
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE s.id = ? AND b.user_id = ?
        `).get(sectionId, userId);
        if (!section) return res.status(403).json({ error: 'Access denied' });

        const rows = db.prepare('SELECT * FROM user_bank_challenges WHERE section_id = ? ORDER BY order_index').all(sectionId) as any[];
        const challenges = rows.map(r => ({
            ...r,
            options: r.options ? JSON.parse(r.options) : []
        }));

        res.json({ data: challenges });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/sections/:sectionId/challenges', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { sectionId } = req.params;
        const { type, question, correct_answer, options, explanation, image_url } = req.body;

        const section = db.prepare(`
            SELECT s.* FROM user_bank_sections s
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE s.id = ? AND b.user_id = ?
        `).get(sectionId, userId);
        if (!section) return res.status(403).json({ error: 'Access denied' });

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM user_bank_challenges WHERE section_id = ?').get(sectionId) as any;
        const id = `challenge-${Date.now()}`;
        const now = Date.now();

        db.prepare(`
            INSERT INTO user_bank_challenges (id, section_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, sectionId, type, question, correct_answer, options ? JSON.stringify(options) : null, explanation, image_url, (maxOrder?.m || 0) + 1, now, now);

        const challenge = db.prepare('SELECT * FROM user_bank_challenges WHERE id = ?').get(id) as any;
        res.json({ data: { ...challenge, options: challenge.options ? JSON.parse(challenge.options) : [] } });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/sections/:sectionId/challenges/batch', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { sectionId } = req.params;
        const { challenges } = req.body;

        const section = db.prepare(`
            SELECT s.* FROM user_bank_sections s
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE s.id = ? AND b.user_id = ?
        `).get(sectionId, userId);
        if (!section) return res.status(403).json({ error: 'Access denied' });

        const maxOrder = db.prepare('SELECT MAX(order_index) as m FROM user_bank_challenges WHERE section_id = ?').get(sectionId) as any;
        let orderIndex = (maxOrder?.m || 0) + 1;
        const now = Date.now();

        const insertStmt = db.prepare(`
            INSERT INTO user_bank_challenges (id, section_id, type, question, correct_answer, options, explanation, image_url, order_index, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        db.transaction(() => {
            for (const ch of challenges) {
                const id = ch.id || `challenge-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
                insertStmt.run(id, sectionId, ch.type, ch.question, ch.correct_answer, ch.options ? JSON.stringify(ch.options) : null, ch.explanation, ch.image_url, orderIndex++, now, now);
            }
        })();

        res.json({ success: true, count: challenges.length });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/challenges/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;
        const updates = req.body;

        const challenge = db.prepare(`
            SELECT c.* FROM user_bank_challenges c
            JOIN user_bank_sections s ON c.section_id = s.id
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE c.id = ? AND b.user_id = ?
        `).get(id, userId);
        if (!challenge) return res.status(403).json({ error: 'Access denied' });

        const { type, question, correct_answer, options, explanation, image_url, order_index } = updates;

        db.prepare(`
            UPDATE user_bank_challenges 
            SET type = COALESCE(?, type), question = COALESCE(?, question), correct_answer = COALESCE(?, correct_answer),
                options = COALESCE(?, options), explanation = COALESCE(?, explanation), image_url = COALESCE(?, image_url),
                order_index = COALESCE(?, order_index), updated_at = ?
            WHERE id = ?
        `).run(type, question, correct_answer, options ? JSON.stringify(options) : null, explanation, image_url, order_index, Date.now(), id);

        const updated = db.prepare('SELECT * FROM user_bank_challenges WHERE id = ?').get(id) as any;
        res.json({ data: { ...updated, options: updated.options ? JSON.parse(updated.options) : [] } });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/challenges/:id', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { id } = req.params;

        const challenge = db.prepare(`
            SELECT c.* FROM user_bank_challenges c
            JOIN user_bank_sections s ON c.section_id = s.id
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE c.id = ? AND b.user_id = ?
        `).get(id, userId);
        if (!challenge) return res.status(403).json({ error: 'Access denied' });

        db.prepare('DELETE FROM user_bank_challenges WHERE id = ?').run(id);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/challenges/batch-delete', verifyToken, async (req, res) => {
    try {
        const userId = (req as any).user.id;
        const { ids } = req.body;

        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ error: 'IDs array is required' });
        }

        const placeholders = ids.map(() => '?').join(',');
        const checkCount = db.prepare(`
            SELECT COUNT(*) as count FROM user_bank_challenges c
            JOIN user_bank_sections s ON c.section_id = s.id
            JOIN user_question_banks b ON s.bank_id = b.id
            WHERE c.id IN (${placeholders}) AND b.user_id = ?
        `).get(...ids, userId) as any;

        if (checkCount.count !== ids.length) {
            return res.status(403).json({ error: 'Some items do not belong to you or do not exist' });
        }

        db.prepare(`DELETE FROM user_bank_challenges WHERE id IN (${placeholders})`).run(...ids);
        res.json({ success: true, deleted: ids.length });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
