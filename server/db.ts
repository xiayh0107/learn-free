
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure data directory exists
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'labzoon.db');
const db = new Database(dbPath);

// Initialize Database Schema
export const initDb = () => {
  const initScript = `
    -- 1. Users (Replaces Supabase Auth)
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, -- UUID
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'user', -- 'user' or 'admin'
      created_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 2. Units (Curriculum)
    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      color TEXT DEFAULT 'blue',
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 3. Lessons
    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 4. Challenges
    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      question TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      options TEXT, -- JSON string
      explanation TEXT,
      image_url TEXT,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 5. User Progress (Aggregated)
    CREATE TABLE IF NOT EXISTS user_progress (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      data TEXT DEFAULT '{}' -- JSON string containing hearts, xp, streak, etc.
    );

    -- 6. User Lesson Progress (Per lesson status)
    CREATE TABLE IF NOT EXISTS user_lesson_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      completed BOOLEAN DEFAULT 0,
      stars INTEGER DEFAULT 0,
      completed_at INTEGER,
      UNIQUE(user_id, lesson_id)
    );

    -- 7. Knowledge Base
    CREATE TABLE IF NOT EXISTS knowledge_base (
      id TEXT PRIMARY KEY,
      title TEXT,
      content TEXT,
      type TEXT,
      image_data TEXT,
      created_at INTEGER DEFAULT (unixepoch() * 1000)
    );
    
    -- 8. User Question Banks
    CREATE TABLE IF NOT EXISTS user_question_banks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      color TEXT DEFAULT 'blue',
      icon TEXT DEFAULT '📚',
      is_public BOOLEAN DEFAULT 0,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 9. User Bank Sections
    CREATE TABLE IF NOT EXISTS user_bank_sections (
      id TEXT PRIMARY KEY,
      bank_id TEXT NOT NULL REFERENCES user_question_banks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 10. User Bank Challenges
    CREATE TABLE IF NOT EXISTS user_bank_challenges (
      id TEXT PRIMARY KEY,
      section_id TEXT NOT NULL REFERENCES user_bank_sections(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      question TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      options TEXT, -- JSON string
      explanation TEXT,
      image_url TEXT,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );
    
    -- 11. User Bank Progress
    CREATE TABLE IF NOT EXISTS user_bank_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      bank_id TEXT NOT NULL REFERENCES user_question_banks(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES user_bank_sections(id) ON DELETE CASCADE,
      completed BOOLEAN DEFAULT 0,
      stars INTEGER DEFAULT 0,
      correct_count INTEGER DEFAULT 0,
      total_count INTEGER DEFAULT 0,
      completed_at INTEGER,
      UNIQUE(user_id, section_id)
    );
    
    -- 12. App Admins (Simplified, just checking email in users table with role='admin')
    -- But keeping table if needed for legacy compatibility or specific whitelist
    CREATE TABLE IF NOT EXISTS app_admins (
       email TEXT PRIMARY KEY,
       created_at INTEGER DEFAULT (unixepoch() * 1000)
    );
    
    INSERT OR IGNORE INTO app_admins (email) VALUES ('admin@labzoon.com');

    -- 13. AI Tasks
    CREATE TABLE IF NOT EXISTS ai_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      status TEXT NOT NULL,
      title TEXT,
      progress INTEGER DEFAULT 0,
      result TEXT, -- JSON string
      error TEXT,
      input_summary TEXT,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      started_at INTEGER,
      completed_at INTEGER,
      metadata TEXT -- JSON string
    );

    -- 14. User AI Settings
    CREATE TABLE IF NOT EXISTS user_ai_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT,
      api_key TEXT,
      base_url TEXT,
      text_model TEXT,
      image_model TEXT,
      temperature REAL,
      top_p REAL,
      top_k INTEGER,
      max_output_tokens INTEGER,
      system_prompt_text TEXT,
      system_prompt_image TEXT,
      system_prompt_structure TEXT,
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 15. User Knowledge Base (Personal)
    CREATE TABLE IF NOT EXISTS user_knowledge_base (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT,
      content TEXT,
      type TEXT,
      image_data TEXT,
      created_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- =============================================
    -- QUIZ MARKETPLACE TABLES (New Architecture)
    -- =============================================

    -- 14. Quiz Collections (replaces global curriculum concept)
    CREATE TABLE IF NOT EXISTS quiz_collections (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      cover_image TEXT,
      color TEXT DEFAULT 'blue',
      icon TEXT DEFAULT '📚',
      
      -- Publishing
      is_published BOOLEAN DEFAULT 0,
      publish_status TEXT DEFAULT 'draft', -- 'draft', 'published', 'hidden'
      published_at INTEGER,
      
      -- Forking
      forked_from TEXT REFERENCES quiz_collections(id) ON DELETE SET NULL,
      fork_count INTEGER DEFAULT 0,
      
      -- Stats
      user_count INTEGER DEFAULT 0,
      
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 15. Collection Units (sections within a collection)
    CREATE TABLE IF NOT EXISTS collection_units (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES quiz_collections(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      color TEXT DEFAULT 'blue',
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 16. Collection Lessons (within units)
    CREATE TABLE IF NOT EXISTS collection_lessons (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL REFERENCES collection_units(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 17. Collection Challenges (within lessons)
    CREATE TABLE IF NOT EXISTS collection_challenges (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL REFERENCES collection_lessons(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      question TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      options TEXT, -- JSON
      explanation TEXT,
      image_url TEXT,
      order_index INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch() * 1000),
      updated_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 18. Collection Users (who is using which collection)
    CREATE TABLE IF NOT EXISTS collection_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id TEXT NOT NULL REFERENCES quiz_collections(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT DEFAULT 'user', -- 'owner', 'collaborator', 'user'
      joined_at INTEGER DEFAULT (unixepoch() * 1000),
      UNIQUE(collection_id, user_id)
    );

    -- 19. Collection Invitations
    CREATE TABLE IF NOT EXISTS collection_invitations (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES quiz_collections(id) ON DELETE CASCADE,
      invite_code TEXT UNIQUE,
      invited_email TEXT,  -- null = open invite link
      expires_at INTEGER,
      max_uses INTEGER DEFAULT 1,
      used_count INTEGER DEFAULT 0,
      role TEXT DEFAULT 'user', -- 'collaborator', 'user'
      created_by TEXT REFERENCES users(id),
      created_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- 20. Collection Progress (per-user, per-collection)
    CREATE TABLE IF NOT EXISTS collection_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id TEXT NOT NULL REFERENCES quiz_collections(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      xp INTEGER DEFAULT 0,
      hearts INTEGER DEFAULT 5,
      streak INTEGER DEFAULT 0,
      completed_lesson_ids TEXT DEFAULT '[]', -- JSON array
      last_active INTEGER,
      UNIQUE(collection_id, user_id)
    );

    -- 21. Collection Lesson Progress (per-user, per-lesson within collection)
    CREATE TABLE IF NOT EXISTS collection_lesson_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id TEXT NOT NULL REFERENCES quiz_collections(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES collection_lessons(id) ON DELETE CASCADE,
      completed BOOLEAN DEFAULT 0,
      stars INTEGER DEFAULT 0,
      completed_at INTEGER,
      UNIQUE(user_id, lesson_id)
    );

    -- 22. Super Admins (for marketplace moderation)
    CREATE TABLE IF NOT EXISTS super_admins (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER DEFAULT (unixepoch() * 1000)
    );

    -- Create indexes for performance
    CREATE INDEX IF NOT EXISTS idx_quiz_collections_owner ON quiz_collections(owner_id);
    CREATE INDEX IF NOT EXISTS idx_quiz_collections_published ON quiz_collections(is_published, publish_status);
    CREATE INDEX IF NOT EXISTS idx_collection_units_collection ON collection_units(collection_id);
    CREATE INDEX IF NOT EXISTS idx_collection_lessons_unit ON collection_lessons(unit_id);
    CREATE INDEX IF NOT EXISTS idx_collection_challenges_lesson ON collection_challenges(lesson_id);
    CREATE INDEX IF NOT EXISTS idx_collection_users_collection ON collection_users(collection_id);
    CREATE INDEX IF NOT EXISTS idx_collection_users_user ON collection_users(user_id);
    CREATE INDEX IF NOT EXISTS idx_collection_progress_collection ON collection_progress(collection_id);
    CREATE INDEX IF NOT EXISTS idx_collection_progress_user ON collection_progress(user_id);
  `;

  db.exec(initScript);
};

export default db;
