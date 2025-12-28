
import express from 'express';
import db from './db.js';

const router = express.Router();

// Task status types
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface Task {
  id: string;
  user_id: string;
  type: 'generate_questions' | 'generate_structure' | 'generate_image' | 'batch_generate';
  status: TaskStatus;
  title: string;
  progress: number; // 0-100
  result?: any;
  error?: string;
  input_summary?: string; // Brief description of input
  created_at: number;
  started_at?: number;
  completed_at?: number;
  metadata?: Record<string, any>;
}

// In-memory task storage (for running tasks)
// We keep this for fast access during generation, but sync to DB
const runningTasks = new Map<string, Task>();

// --- Helper: Generate Task ID ---
const generateTaskId = () => {
  return `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
};

// --- Helper: Save task to database ---
const saveTaskToDb = (task: Task) => {
  try {
    const upsert = db.prepare(`
      INSERT INTO ai_tasks (
        id, user_id, type, status, title, progress, result, error, 
        input_summary, created_at, started_at, completed_at, metadata
      ) VALUES (
        @id, @user_id, @type, @status, @title, @progress, @result, @error,
        @input_summary, @created_at, @started_at, @completed_at, @metadata
      )
      ON CONFLICT(id) DO UPDATE SET
        status = @status,
        progress = @progress,
        result = @result,
        error = @error,
        started_at = @started_at,
        completed_at = @completed_at
    `);

    upsert.run({
      id: task.id,
      user_id: task.user_id,
      type: task.type,
      status: task.status,
      title: task.title,
      progress: task.progress,
      result: task.result ? JSON.stringify(task.result) : null,
      error: task.error ?? null,
      input_summary: task.input_summary ?? null,
      created_at: task.created_at,
      started_at: task.started_at ?? null,
      completed_at: task.completed_at ?? null,
      metadata: task.metadata ? JSON.stringify(task.metadata) : null
    });

  } catch (e) {
    console.error('Error saving task:', e);
  }
};

// --- Route: POST /api/tasks - Create a new task ---
router.post('/', async (req, res) => {
  try {
    const { type, title, input_summary, metadata, user_id } = req.body;

    if (!type || !title || !user_id) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const task: Task = {
      id: generateTaskId(),
      user_id,
      type,
      status: 'pending',
      title,
      progress: 0,
      input_summary,
      created_at: Date.now(),
      metadata
    };

    // Store in memory
    runningTasks.set(task.id, task);

    // Save to database
    saveTaskToDb(task);

    res.json({ success: true, task });
  } catch (error: any) {
    console.error('Create task error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- Route: GET /api/tasks - List tasks for a user ---
router.get('/', async (req, res) => {
  try {
    const { user_id, status, limit = 20 } = req.query;

    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }

    let query = 'SELECT * FROM ai_tasks WHERE user_id = ?';
    const params: any[] = [user_id];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);

    const stmt = db.prepare(query);
    const rows = stmt.all(...params) as any[];

    // Parse JSON fields
    const tasksFromDb = rows.map(row => ({
      ...row,
      result: row.result ? JSON.parse(row.result) : undefined,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined
    }));

    // Merge with running tasks
    const runningTasksList = Array.from(runningTasks.values())
      .filter(t => t.user_id === user_id);

    // Merge and dedupe
    const taskMap = new Map<string, Task>();
    tasksFromDb.forEach(t => taskMap.set(t.id, t));
    runningTasksList.forEach(t => taskMap.set(t.id, t)); // Running tasks take priority

    const mergedTasks = Array.from(taskMap.values())
      .sort((a, b) => b.created_at - a.created_at);

    res.json({ data: mergedTasks });
  } catch (error: any) {
    console.error('List tasks error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- Route: GET /api/tasks/:id - Get a specific task ---
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Check in-memory first
    if (runningTasks.has(id)) {
      return res.json({ data: runningTasks.get(id) });
    }

    // Check database
    const stmt = db.prepare('SELECT * FROM ai_tasks WHERE id = ?');
    const row = stmt.get(id) as any;

    if (!row) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const task = {
      ...row,
      result: row.result ? JSON.parse(row.result) : undefined,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined
    };

    res.json({ data: task });
  } catch (error: any) {
    console.error('Get task error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- Route: PATCH /api/tasks/:id - Update task status ---
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, progress, result, error: taskError } = req.body;

    // Get existing task
    let task = runningTasks.get(id);

    if (!task) {
      // Try to get from database
      const stmt = db.prepare('SELECT * FROM ai_tasks WHERE id = ?');
      const row = stmt.get(id) as any;

      if (row) {
        task = {
          ...row,
          result: row.result ? JSON.parse(row.result) : undefined,
          metadata: row.metadata ? JSON.parse(row.metadata) : undefined
        } as Task;
        runningTasks.set(id, task);
      }
    }

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Update task
    if (status) task.status = status;
    if (progress !== undefined) task.progress = progress;
    if (result !== undefined) task.result = result;
    if (taskError !== undefined) task.error = taskError;

    // Set timestamps
    if (status === 'running' && !task.started_at) {
      task.started_at = Date.now();
    }
    if (status === 'completed' || status === 'failed' || status === 'cancelled') {
      task.completed_at = Date.now();
      // Remove from running tasks after a delay
      setTimeout(() => runningTasks.delete(id), 60000);
    }

    // Update in memory
    runningTasks.set(id, task);

    // Save to database
    saveTaskToDb(task);

    res.json({ success: true, task });
  } catch (error: any) {
    console.error('Update task error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- Route: DELETE /api/tasks/:id - Cancel a task ---
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const task = runningTasks.get(id);

    if (task) {
      task.status = 'cancelled';
      task.completed_at = Date.now();
      runningTasks.delete(id);
      saveTaskToDb(task);
    } else {
      // Update in database directly
      const stmt = db.prepare('UPDATE ai_tasks SET status = ?, completed_at = ? WHERE id = ?');
      stmt.run('cancelled', Date.now(), id);
    }

    res.json({ success: true });
  } catch (error: any) {
    console.error('Cancel task error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- Route: GET /api/tasks/running/count - Get running task count ---
router.get('/running/count', async (req, res) => {
  try {
    const { user_id } = req.query;

    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }

    const count = Array.from(runningTasks.values())
      .filter(t => t.user_id === user_id && (t.status === 'pending' || t.status === 'running'))
      .length;

    res.json({ count });
  } catch (error: any) {
    console.error('Get running count error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- Export helpers for AI routes to use ---
export const taskManager = {
  createTask: async (userId: string, type: Task['type'], title: string, inputSummary?: string, metadata?: any): Promise<Task> => {
    const task: Task = {
      id: generateTaskId(),
      user_id: userId,
      type,
      status: 'pending',
      title,
      progress: 0,
      input_summary: inputSummary,
      created_at: Date.now(),
      metadata
    };

    runningTasks.set(task.id, task);
    saveTaskToDb(task);
    return task;
  },

  updateTask: async (taskId: string, updates: Partial<Task>) => {
    const task = runningTasks.get(taskId);
    if (!task) return null;

    Object.assign(task, updates);

    if (updates.status === 'running' && !task.started_at) {
      task.started_at = Date.now();
    }
    if (updates.status === 'completed' || updates.status === 'failed') {
      task.completed_at = Date.now();
    }

    runningTasks.set(taskId, task);
    saveTaskToDb(task);
    return task;
  },

  getTask: (taskId: string) => runningTasks.get(taskId),

  isTaskCancelled: (taskId: string) => {
    const task = runningTasks.get(taskId);
    return task?.status === 'cancelled';
  }
};

export default router;
