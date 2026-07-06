import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

import { ensureSchema, pool } from './db.js';
import { STYLE_PRESETS, buildImagePrompt } from './promptPresets.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../uploads');
const clientDistDir = path.resolve(__dirname, '../../client/dist');

const app = express();
const port = Number(process.env.PORT || 4000);
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const dashscopeApiKey = process.env.DASHSCOPE_API_KEY;
const dashscopeBaseUrl = process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/api/v1';
const imageModel = process.env.IMAGE_MODEL || 'wanx-v1';

app.use(cors({ origin: clientOrigin === '*' ? true : clientOrigin }));
app.use(express.json({ limit: '1mb' }));
app.use('/images', express.static(uploadDir));

const allowedSizes = new Set(['1024x1024', '1536x1024', '1024x1536']);
const allowedQualities = new Set(['low', 'medium', 'high', 'auto']);

function publicImageUrl(req, imagePath) {
  if (!imagePath) return null;
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  return `${baseUrl}${imagePath}`;
}

function normalizeWanxSize(size) {
  const sizeMap = {
    '1024x1024': '1024*1024',
    '1024*1024': '1024*1024',
    '1792x1024': '1280*720',
    '1280x720': '1280*720',
    '1280*720': '1280*720',
    '1024x1792': '720*1280',
    '720x1280': '720*1280',
    '720*1280': '720*1280',
    '768x1152': '768*1152',
    '768*1152': '768*1152'
  };

  return sizeMap[size] || '1024*1024';
}

async function readJsonResponse(response) {
  const text = await response.text();

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`接口返回内容不是 JSON：${text}`);
  }
}

async function createWanxTask({ prompt, size }) {
  const url = `${dashscopeBaseUrl.replace(/\/$/, '')}/services/aigc/text2image/image-synthesis`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${dashscopeApiKey}`,
      'Content-Type': 'application/json',
      'X-DashScope-Async': 'enable'
    },
    body: JSON.stringify({
      model: imageModel,
      input: {
        prompt
      },
      parameters: {
        style: '<auto>',
        size: normalizeWanxSize(size),
        n: 1
      }
    })
  });

  const data = await readJsonResponse(response);

  if (!response.ok) {
    throw new Error(data?.message || data?.code || `创建万相任务失败：${response.status}`);
  }

  const taskId = data?.output?.task_id;

  if (!taskId) {
    throw new Error(`万相接口未返回 task_id：${JSON.stringify(data)}`);
  }

  return taskId;
}

async function queryWanxTask(taskId) {
  const url = `${dashscopeBaseUrl.replace(/\/$/, '')}/tasks/${taskId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${dashscopeApiKey}`
    }
  });

  const data = await readJsonResponse(response);

  if (!response.ok) {
    throw new Error(data?.message || data?.code || `查询万相任务失败：${response.status}`);
  }

  return data;
}

async function waitForWanxImage(taskId) {
  const maxAttempts = 40;
  const delayMs = 3000;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const data = await queryWanxTask(taskId);
    const output = data?.output;
    const status = output?.task_status;

    if (status === 'SUCCEEDED') {
      const imageUrl = output?.results?.find((item) => item?.url)?.url;

      if (!imageUrl) {
        throw new Error(`万相任务成功，但没有返回图片 URL：${JSON.stringify(data)}`);
      }

      return imageUrl;
    }

    if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
      throw new Error(output?.message || output?.code || `万相任务失败：${status}`);
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  throw new Error('万相生图超时，请稍后重试。');
}

async function downloadImageToBuffer(imageUrl) {
  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error(`下载万相图片失败：${response.status}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

function normalizeGeneration(row, req) {
  return {
    id: row.id,
    prompt: row.prompt,
    fullPrompt: row.full_prompt,
    style: row.style,
    size: row.size,
    quality: row.quality,
    model: row.model,
    status: row.status,
    errorMessage: row.error_message,
    imageUrl: publicImageUrl(req, row.image_path),
    createdAt: row.created_at
  };
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    res.status(500).json({ ok: false, message: 'Database is not connected.' });
  }
});

app.get('/api/styles', (req, res) => {
  res.json({ styles: Object.keys(STYLE_PRESETS) });
});

app.get('/api/generations', async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 12), 50);
  const [rows] = await pool.query(
    'SELECT * FROM image_generations ORDER BY created_at DESC LIMIT ?',
    [limit]
  );
  res.json({ items: rows.map((row) => normalizeGeneration(row, req)) });
});

app.get('/api/generations/:id', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM image_generations WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ message: 'Generation not found.' });
  res.json({ item: normalizeGeneration(rows[0], req) });
});

app.post('/api/generate', async (req, res) => {
  const prompt = String(req.body.prompt || '').trim();
  const style = String(req.body.style || 'cinematic');
  const size = String(req.body.size || '1024x1024');
  const quality = String(req.body.quality || 'medium');

  if (!prompt || prompt.length < 4) {
    return res.status(400).json({ message: '请输入至少 4 个字符的生图描述。' });
  }
  if (prompt.length > 1200) {
    return res.status(400).json({ message: '描述太长了，请控制在 1200 个字符以内。' });
  }
  if (!allowedSizes.has(size)) {
    return res.status(400).json({ message: '不支持的图片尺寸。' });
  }
  if (!allowedQualities.has(quality)) {
    return res.status(400).json({ message: '不支持的图片质量。' });
  }
  if (!dashscopeApiKey) {
    return res.status(500).json({ message: '后端尚未配置 DASHSCOPE_API_KEY。' });
  }

  const id = randomUUID();
  const fullPrompt = buildImagePrompt({ prompt, style });

  await pool.query(
    `INSERT INTO image_generations
     (id, prompt, full_prompt, style, size, quality, model, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'processing')`,
    [id, prompt, fullPrompt, style, size, quality, imageModel]
  );

  try {
    const taskId = await createWanxTask({
      prompt: fullPrompt,
      size
    });

    const imageUrl = await waitForWanxImage(taskId);

    await mkdir(uploadDir, { recursive: true });

    const filename = `${id}.png`;
    const relativePath = `/images/${filename}`;
    const imageBuffer = await downloadImageToBuffer(imageUrl);

    await writeFile(path.join(uploadDir, filename), imageBuffer);

    await pool.query(
      `UPDATE image_generations
       SET image_path = ?, status = 'succeeded', error_message = NULL
       WHERE id = ?`,
      [relativePath, id]
    );

    const [rows] = await pool.query('SELECT * FROM image_generations WHERE id = ?', [id]);
    res.status(201).json({ item: normalizeGeneration(rows[0], req) });
  } catch (error) {
    const friendlyMessage = error?.code === 'moderation_blocked'
      ? '该描述未通过图片生成安全审核，请换一种表达。'
      : (error?.message || '图片生成失败，请稍后重试。');

    await pool.query(
      `UPDATE image_generations
       SET status = 'failed', error_message = ?
       WHERE id = ?`,
      [friendlyMessage, id]
    );

    res.status(500).json({ message: friendlyMessage, id });
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ message: '接口不存在。' });
});

try {
  await access(clientDistDir);
  app.use(express.static(clientDistDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
} catch {
  app.use((req, res) => {
    res.status(404).json({ message: '前端尚未构建，请先在 client 目录运行 npm run build。' });
  });
}

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ message: '服务器内部错误。' });
});

await mkdir(uploadDir, { recursive: true });
await ensureSchema();
app.listen(port, () => {
  console.log(`AI Image Studio server is running at http://localhost:${port}`);
});
