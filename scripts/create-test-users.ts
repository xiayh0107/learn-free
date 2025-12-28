/**
 * 创建测试用户脚本
 * 使用方法: npx tsx scripts/create-test-users.ts
 */

import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, '../data/labzoon.db');
const db = new Database(dbPath);

const TEST_PASSWORD = '88888888';

const TEST_USERS = [
    { email: 'alice@test.com', role: 'user' },
    { email: 'bob@test.com', role: 'user' },
    { email: 'charlie@test.com', role: 'user' },
    { email: 'david@test.com', role: 'user' },
    { email: 'emma@test.com', role: 'user' },
];

async function createTestUsers() {
    console.log('Creating test users...\n');

    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

    const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, password_hash, role, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

    for (const user of TEST_USERS) {
        const id = crypto.randomUUID();
        const now = Date.now();

        try {
            const result = insertStmt.run(id, user.email, passwordHash, user.role, now);
            if (result.changes > 0) {
                console.log(`✅ Created: ${user.email}`);
            } else {
                console.log(`⏭️  Exists: ${user.email}`);
            }
        } catch (error: any) {
            if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
                console.log(`⏭️  Exists: ${user.email}`);
            } else {
                console.error(`❌ Failed: ${user.email}`, error.message);
            }
        }
    }

    console.log('\n✨ Done! Test users created.');
    console.log(`\n密码统一为: ${TEST_PASSWORD}`);
    console.log('\n测试账户:');
    TEST_USERS.forEach(u => console.log(`  - ${u.email}`));

    db.close();
}

createTestUsers();
