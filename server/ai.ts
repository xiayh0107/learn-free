
import express from 'express';
import { createOpenAI } from '@ai-sdk/openai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText, streamText } from 'ai';
import { z } from 'zod';
import { taskManager, Task } from './tasks.js';

const router = express.Router();

// --- Types ---
interface AIConfig {
  provider: 'google' | 'openai';
  apiKey: string;
  baseUrl?: string;
  textModel: string;
  imageModel?: string;
  temperature?: number;
  topP?: number;
  topK?: number;
  maxOutputTokens?: number;
}

// --- Helper: Get server-side default config from environment variables ---
const getServerConfig = (): Partial<AIConfig> => ({
  provider: (process.env.VITE_AI_PROVIDER as 'google' | 'openai') || 'openai',
  apiKey: process.env.VITE_AI_PROVIDER === 'google'
    ? process.env.VITE_GEMINI_API_KEY || ''
    : process.env.VITE_OPENAI_API_KEY || '',
  baseUrl: process.env.VITE_AI_BASE_URL || '',
  textModel: process.env.VITE_AI_TEXT_MODEL || 'gpt-4',
  imageModel: process.env.VITE_AI_IMAGE_MODEL || '',
  temperature: parseFloat(process.env.VITE_AI_TEMPERATURE || '0.3'),
  topP: parseFloat(process.env.VITE_AI_TOP_P || '0.95'),
  topK: parseInt(process.env.VITE_AI_TOP_K || '40'),
  maxOutputTokens: parseInt(process.env.VITE_AI_MAX_OUTPUT_TOKENS || '32000'),
});

// --- Helper: Merge client config with server defaults (server takes precedence for sensitive fields) ---
const mergeWithServerConfig = (clientConfig: AIConfig): AIConfig => {
  const serverConfig = getServerConfig();

  // Use server API key if client's is empty or missing
  const apiKey = clientConfig.apiKey?.trim() || serverConfig.apiKey || '';

  return {
    provider: clientConfig.provider || serverConfig.provider || 'openai',
    apiKey,
    baseUrl: clientConfig.baseUrl?.trim() || serverConfig.baseUrl || '',
    textModel: clientConfig.textModel || serverConfig.textModel || 'gpt-4',
    imageModel: clientConfig.imageModel || serverConfig.imageModel,
    temperature: clientConfig.temperature ?? serverConfig.temperature ?? 0.3,
    topP: clientConfig.topP ?? serverConfig.topP ?? 0.95,
    topK: clientConfig.topK ?? serverConfig.topK ?? 40,
    maxOutputTokens: clientConfig.maxOutputTokens ?? serverConfig.maxOutputTokens ?? 32000,
  };
};

// --- Helper: Create AI Provider Instance ---
const createProvider = (config: AIConfig) => {
  if (config.provider === 'openai') {
    const openai = createOpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl || undefined,
    });
    return (modelId: string) => openai.chat(modelId);
  } else {
    return createGoogleGenerativeAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl || undefined,
    });
  }
};

// --- Helper: Clean JSON Output ---
const cleanJsonOutput = (text: string): string => {
  if (!text) return "";
  let cleaned = text.trim();

  // Try to find JSON block in markdown
  const jsonBlockMatch = cleaned.match(/```json\s*([\s\S]*?)\s*```/i);
  if (jsonBlockMatch) return jsonBlockMatch[1];

  // Try to find generic code block
  const codeBlockMatch = cleaned.match(/```\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch) return codeBlockMatch[1];

  // Fallback: Find outermost array or object
  const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
  if (arrayMatch) return arrayMatch[0];

  const objectMatch = cleaned.match(/\{[\s\S]*\}/);
  if (objectMatch) return objectMatch[0];

  return cleaned;
};

// --- Helper: Safe JSON Parse with Item Isolation ---
const safeJsonParseWithIsolation = (jsonText: string, itemType: 'questions' | 'units' = 'questions'): { validItems: any[], invalidItems: any[], error?: string } => {
  const validItems: any[] = [];
  const invalidItems: any[] = [];
  let parseError: string | undefined;

  // 1. Try global parse first
  try {
    // Attempt to fix common JSON errors before parsing
    const fixedJson = jsonText
      .replace(/,\s*([\]}])/g, '$1') // Remove trailing commas
      .replace(/\n/g, ' '); // Remove newlines for safety

    const parsed = JSON.parse(fixedJson);
    if (Array.isArray(parsed)) {
      return { validItems: parsed, invalidItems: [] };
    } else if (typeof parsed === 'object' && parsed !== null) {
      // If single object, wrap in array
      if (itemType === 'units' && parsed.units && Array.isArray(parsed.units)) {
        return { validItems: parsed.units, invalidItems: [] };
      }
      return { validItems: [parsed], invalidItems: [] };
    }
  } catch (error: any) {
    parseError = error.message;
    // Don't log error yet, try fallback first
  }

  // 2. Fallback: Robust Object Extraction using Brace Balancing
  // This allows extracting valid objects even if the surrounding array is broken
  let startIndex = 0;
  while (true) {
    const openBrace = jsonText.indexOf('{', startIndex);
    if (openBrace === -1) break;

    let balance = 1;
    let i = openBrace + 1;
    let inString = false;
    let escape = false;

    while (i < jsonText.length && balance > 0) {
      const char = jsonText[i];
      if (escape) {
        escape = false;
      } else {
        if (char === '\\') {
          escape = true;
        } else if (char === '"') {
          inString = !inString;
        } else if (!inString) {
          if (char === '{') balance++;
          else if (char === '}') balance--;
        }
      }
      i++;
    }

    if (balance === 0) {
      const candidate = jsonText.substring(openBrace, i);
      let parsedSuccess = false;

      try {
        // Try to clean the candidate before parsing
        const fixedCandidate = candidate
          .replace(/,\s*([\]}])/g, '$1')
          .replace(/\n/g, ' ');

        const obj = JSON.parse(fixedCandidate);
        parsedSuccess = true;

        let isValid = false;
        if (itemType === 'questions') {
          if (obj.question && (obj.options || obj.type)) isValid = true;
        } else if (itemType === 'units') {
          if (obj.title && (Array.isArray(obj.lessons) || obj.lessons === undefined)) isValid = true;
        }

        if (isValid) {
          if (!obj.id) obj.id = `rescued-${Date.now()}-${validItems.length}`;
          validItems.push(obj);
          startIndex = i; // Consumed this block, move past it
          continue;
        }

        // If valid JSON but not a valid item (e.g. wrapper object), we fall through to recurse

      } catch (e) {
        // Parse failed, will recurse
      }

      // If we reached here, either parse failed OR it wasn't a valid item.
      // We advance start index by just 1 to search INSIDE this block for children
      startIndex = openBrace + 1;
    } else {
      // Unbalanced, reached end of string
      break;
    }
  }

  // If we found nothing, try the loose regex as a last resort (only for simple questions)
  if (validItems.length === 0 && itemType === 'questions') {
    const looseMatches = jsonText.match(/\{[^{}]*"question"[^{}]*\}/g);
    if (looseMatches) {
      looseMatches.forEach((m, idx) => {
        try {
          const obj = JSON.parse(m);
          if (obj.question) validItems.push({ ...obj, id: `loose-${Date.now()}-${idx}` });
        } catch { }
      });
    }
  }

  return {
    validItems,
    invalidItems,
    error: validItems.length === 0 ? parseError : undefined
  };
};

// --- Helper: Normalize Questions ---
const normalizeQuestions = (data: any[]): any[] => {
  return data.map((q: any, idx: number) => {
    let options = q.options;

    if (!q.type || !['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK'].includes(q.type)) {
      q.type = 'SINGLE_CHOICE';
    }

    if (q.type === 'TRUE_FALSE' && (!options || options.length !== 2)) {
      options = [
        { id: "A", text: "正确" },
        { id: "B", text: "错误" }
      ];
    } else if ((q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && !options) {
      options = [
        { id: "A", text: "选项A" },
        { id: "B", text: "选项B" },
        { id: "C", text: "选项C" },
        { id: "D", text: "选项D" }
      ];
    }

    if (Array.isArray(options) && typeof options[0] === 'string') {
      options = options.map((optText: string, optIdx: number) => ({
        id: String.fromCharCode(65 + optIdx),
        text: optText
      }));
    }

    return {
      ...q,
      type: q.type,
      options: options,
      id: q.id || `gen-${Date.now()}-${idx}`
    };
  });
};

// --- Route: POST /api/ai/generate ---
router.post('/generate', async (req, res) => {
  try {
    const { content, systemPrompt, config: clientConfig, userId, useTask = false, title } = req.body as {
      content: string;
      systemPrompt: string;
      config: AIConfig;
      userId?: string;
      useTask?: boolean;
      title?: string;
    };

    const config = mergeWithServerConfig(clientConfig || {} as AIConfig);

    if (!content || !config.apiKey) {
      return res.status(400).json({ error: 'Missing required fields (content or API key)' });
    }

    if (useTask && userId) {
      const inputSummary = content.length > 100 ? content.slice(0, 100) + '...' : content;
      const task = await taskManager.createTask(
        userId,
        'generate_questions',
        title || '生成题目',
        inputSummary
      );

      (async () => {
        try {
          await taskManager.updateTask(task.id, { status: 'running', progress: 10 });

          const provider = createProvider(config);
          const model = provider(config.textModel);

          await taskManager.updateTask(task.id, { progress: 30 });

          const result = await generateText({
            model,
            system: systemPrompt,
            prompt: content,
            temperature: config.temperature ?? 0.3,
            topP: config.topP ?? 0.95,
            maxOutputTokens: config.maxOutputTokens ?? 40000,
          });

          await taskManager.updateTask(task.id, { progress: 80 });

          const cleanedJson = cleanJsonOutput(result.text);
          const { validItems, invalidItems } = safeJsonParseWithIsolation(cleanedJson, 'questions');

          const normalized = normalizeQuestions(validItems);

          await taskManager.updateTask(task.id, {
            status: 'completed',
            progress: 100,
            result: {
              questions: normalized,
              rescuedCount: validItems.length,
              invalidCount: invalidItems.length,
              invalidItems: invalidItems.slice(0, 5)
            }
          });
        } catch (error: any) {
          console.error('Background generate error:', error);
          await taskManager.updateTask(task.id, {
            status: 'failed',
            error: error.message || 'Generation failed'
          });
        }
      })();

      return res.json({
        success: true,
        taskId: task.id,
        message: 'Task created, generation started in background'
      });
    }

    const provider = createProvider(config);
    const model = provider(config.textModel);

    const result = await generateText({
      model,
      system: systemPrompt,
      prompt: content,
      temperature: config.temperature ?? 0.3,
      topP: config.topP ?? 0.95,
      maxOutputTokens: config.maxOutputTokens ?? 40000,
    });

    const cleanedJson = cleanJsonOutput(result.text);
    const { validItems, invalidItems, error } = safeJsonParseWithIsolation(cleanedJson, 'questions');
    const normalized = normalizeQuestions(validItems);

    res.json({
      success: true,
      data: normalized,
      rescuedCount: validItems.length,
      invalidCount: invalidItems.length,
      invalidItems: invalidItems.slice(0, 5),
      parseError: error ? error : undefined,
      usage: result.usage
    });

  } catch (error: any) {
    console.error('AI Generate Error:', error);
    res.status(500).json({
      error: error.message || 'AI generation failed',
      details: error.cause?.message
    });
  }
});

// --- Route: POST /api/ai/generate-structure ---
router.post('/generate-structure', async (req, res) => {
  const { content, systemPrompt, config: clientConfig, taskId, userId, useTask = false, title, metadata } = req.body as {
    content: string;
    systemPrompt: string;
    config: AIConfig;
    taskId?: string;
    userId?: string;
    useTask?: boolean;
    title?: string;
    metadata?: any;
  };

  const config = mergeWithServerConfig(clientConfig || {} as AIConfig);

  if (!content || !config.apiKey) {
    return res.status(400).json({ error: 'Missing required fields (content or API key)' });
  }

  if (useTask && userId) {
    const inputSummary = content.length > 100 ? content.slice(0, 100) + '...' : content;
    const task = await taskManager.createTask(
      userId,
      'generate_structure',
      title || '生成课程结构',
      inputSummary,
      metadata
    );

    (async () => {
      try {
        await taskManager.updateTask(task.id, { status: 'running', progress: 10 });

        const provider = createProvider(config);
        const model = provider(config.textModel);

        await taskManager.updateTask(task.id, { progress: 30 });

        const result = await generateText({
          model,
          system: systemPrompt,
          prompt: content,
          temperature: config.temperature ?? 0.3,
          topP: config.topP ?? 0.95,
          maxOutputTokens: config.maxOutputTokens ?? 40000,
        });

        await taskManager.updateTask(task.id, { progress: 70 });

        const cleanedJson = cleanJsonOutput(result.text);
        const { validItems, invalidItems } = safeJsonParseWithIsolation(cleanedJson, 'units');

        const normalizedUnits = validItems.map((unit: any, unitIdx: number) => ({
          ...unit,
          id: unit.id || `unit-gen-${Date.now()}-${unitIdx}`,
          lessons: (unit.lessons || []).map((lesson: any, lessonIdx: number) => ({
            ...lesson,
            id: lesson.id || `lesson-gen-${Date.now()}-${unitIdx}-${lessonIdx}`,
            completed: false,
            locked: lessonIdx > 0,
            stars: 0,
            challenges: normalizeQuestions(lesson.challenges || [])
          }))
        }));

        await taskManager.updateTask(task.id, {
          status: 'completed',
          progress: 100,
          result: {
            units: normalizedUnits,
            rescuedCount: validItems.length,
            invalidCount: invalidItems.length
          }
        });
      } catch (error: any) {
        console.error('Background generate-structure error:', error);
        await taskManager.updateTask(task.id, {
          status: 'failed',
          error: error.message || 'Structure generation failed'
        });
      }
    })();

    return res.json({
      success: true,
      taskId: task.id,
      message: 'Task created, generation started in background'
    });
  }

  // --- Synchronous execution (original behavior) ---
  const updateTask = async (status: string, output?: any, error?: string) => {
    if (!taskId || !userId) return;
    try {
      // Use updated taskManager
      const updates: any = { status };
      if (output) updates.result = output; // Assuming output maps to result in taskManager
      if (error) updates.error = error;
      await taskManager.updateTask(taskId, updates);
    } catch (e) {
      console.error('Failed to update task:', e);
    }
  };

  try {
    if (!content || !config?.apiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    await updateTask('running');

    const provider = createProvider(config);
    const model = provider(config.textModel);

    const result = await generateText({
      model,
      system: systemPrompt,
      prompt: content,
      temperature: config.temperature ?? 0.3,
      topP: config.topP ?? 0.95,
      maxOutputTokens: config.maxOutputTokens ?? 40000,
    });

    const cleanedJson = cleanJsonOutput(result.text);
    const { validItems, invalidItems, error } = safeJsonParseWithIsolation(cleanedJson, 'units');

    const normalizedUnits = validItems.map((unit: any, unitIdx: number) => ({
      ...unit,
      id: unit.id || `unit-gen-${Date.now()}-${unitIdx}`,
      lessons: (unit.lessons || []).map((lesson: any, lessonIdx: number) => ({
        ...lesson,
        id: lesson.id || `lesson-gen-${Date.now()}-${unitIdx}-${lessonIdx}`,
        completed: false,
        locked: lessonIdx > 0,
        stars: 0,
        challenges: normalizeQuestions(lesson.challenges || [])
      }))
    }));

    await updateTask('completed', { // Mapping output to result
      units: normalizedUnits, // NOTE: Original code sent specific fields, but here we might want to be consistent
      unitsCount: normalizedUnits.length,
      rescuedCount: validItems.length,
      invalidCount: invalidItems.length,
      usage: result.usage
    });

    res.json({
      success: true,
      data: normalizedUnits,
      rescuedCount: validItems.length,
      invalidCount: invalidItems.length,
      invalidItems: invalidItems.slice(0, 3),
      parseError: error ? error : undefined,
      usage: result.usage
    });

  } catch (error: any) {
    console.error('AI Generate Structure Error:', error);
    await updateTask('failed', null, error.message);
    res.status(500).json({
      error: error.message || 'Structure generation failed',
      details: error.cause?.message
    });
  }
});

// --- Route: POST /api/ai/stream ---
router.post('/stream', async (req, res) => {
  try {
    const { prompt, systemPrompt, config: clientConfig } = req.body as {
      prompt: string;
      systemPrompt?: string;
      config: AIConfig;
    };

    const config = mergeWithServerConfig(clientConfig || {} as AIConfig);

    if (!prompt || !config.apiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const provider = createProvider(config);
    const model = provider(config.textModel);

    const result = streamText({
      model,
      system: systemPrompt,
      prompt,
      temperature: config.temperature ?? 0.7,
      maxOutputTokens: config.maxOutputTokens ?? 4000,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    for await (const chunk of result.textStream) {
      res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
    }

    res.write('data: [DONE]\n\n');
    res.end();

  } catch (error: any) {
    console.error('AI Stream Error:', error);
    res.status(500).json({
      error: error.message || 'Streaming failed'
    });
  }
});

// --- Route: POST /api/ai/test ---
router.post('/test', async (req, res) => {
  try {
    const { config: clientConfig } = req.body as { config: AIConfig };

    const config = mergeWithServerConfig(clientConfig || {} as AIConfig);

    if (!config.apiKey) {
      return res.status(400).json({ error: 'Missing API key' });
    }

    const provider = createProvider(config);
    const model = provider(config.textModel);

    const result = await generateText({
      model,
      prompt: 'Hello, respond with just "OK"',
      maxOutputTokens: 10,
    });

    res.json({
      success: true,
      message: 'Connection successful',
      response: result.text.trim()
    });

  } catch (error: any) {
    console.error('AI Test Error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Connection test failed'
    });
  }
});

// --- Route: POST /api/ai/generate-options ---
router.post('/generate-options', async (req, res) => {
  try {
    const { question, correctAnswer, count, config: clientConfig, systemPrompt } = req.body as {
      question: string;
      correctAnswer: string;
      count: number;
      config: AIConfig;
      systemPrompt?: string;
    };

    const config = mergeWithServerConfig(clientConfig || {} as AIConfig);

    if (!question || !correctAnswer || !config.apiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const provider = createProvider(config);
    const model = provider(config.textModel);

    const prompt = `问题: "${question}"
正确答案: "${correctAnswer}"

请为这道选择题生成 ${count || 3} 个具有迷惑性但错误的干扰选项。
要求：
1. 干扰项必须与正确答案在同一领域/类别
2. 干扰项必须看起来合理但实际错误
3. 输出格式必须是纯 JSON 数组：[{"id": "A", "text": "选项1"}, {"id": "B", "text": "选项2"}]。
4. 不要包含任何其他文字。`;

    const result = await generateText({
      model,
      system: systemPrompt || '你是一位医学实验动物学专家，擅长设计具有迷惑性的选择题干扰项。',
      prompt,
      temperature: 0.7,
      maxOutputTokens: 1000,
    });

    const cleanedJson = cleanJsonOutput(result.text);
    const options = JSON.parse(cleanedJson);

    res.json({
      success: true,
      data: Array.isArray(options) ? options : []
    });

  } catch (error: any) {
    console.error('AI Generate Options Error:', error);
    res.status(500).json({
      error: error.message || 'Options generation failed'
    });
  }
});

export default router;
