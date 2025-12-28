
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from './db.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-me';

// --- Types ---
interface User {
    id: string;
    email: string;
    password_hash: string;
    role: string;
    created_at: number;
}

// --- Helpers ---
const generateToken = (user: { id: string; email: string; role: string }) => {
    return jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
};

// --- Routes ---

// 1. POST /signup
router.post('/signup', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const normalizedEmail = email.toLowerCase().trim();

        // Check if user exists
        const getUser = db.prepare('SELECT id FROM users WHERE email = ?');
        const existing = getUser.get(normalizedEmail);

        if (existing) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(password, salt);

        // Determine role (simple check for admin email)
        const role = normalizedEmail === 'admin@labzoon.com' ? 'admin' : 'user';
        const id = crypto.randomUUID();

        // Insert user
        const insertUser = db.prepare(`
      INSERT INTO users (id, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `);

        insertUser.run(id, normalizedEmail, hash, role);

        // Create session (return token)
        const token = generateToken({ id, email: normalizedEmail, role });

        // Initialize user progress
        try {
            const initProgress = db.prepare(`
            INSERT INTO user_progress (user_id, data) VALUES (?, ?)
        `);
            initProgress.run(id, JSON.stringify({
                hearts: 5,
                xp: 0,
                streak: 1,
                completedLessonIds: [],
                email: normalizedEmail
            }));
        } catch (e) {
            console.warn("Failed to init progress during signup:", e);
        }

        res.json({
            user: { id, email: normalizedEmail, role },
            session: { access_token: token }
        });
    } catch (error: any) {
        console.error('Signup error:', error);
        res.status(500).json({ error: 'Signup failed' });
    }
});

// 2. POST /login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const normalizedEmail = email.toLowerCase().trim();

        // Get user
        const getUser = db.prepare('SELECT * FROM users WHERE email = ?');
        const user = getUser.get(normalizedEmail) as User | undefined;

        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // Verify password
        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // Create session
        const token = generateToken({ id: user.id, email: user.email, role: user.role });

        res.json({
            user: { id: user.id, email: user.email, role: user.role },
            session: { access_token: token }
        });

    } catch (error: any) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// 3. GET /me (Verify token)
router.get('/me', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        const getUser = db.prepare('SELECT id, email, role FROM users WHERE id = ?');
        const user = getUser.get(decoded.id);

        if (!user) {
            return res.status(401).json({ error: 'User not found' });
        }

        res.json({ user });
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
});

export default router;
