const HISTORY_KEY = 'ai-image-studio-history-v2';
const MAX_HISTORY = 12;
const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 60;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function canUseLocalStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readHistory() {
  if (!canUseLocalStorage()) return [];

  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function writeHistory(items) {
  if (!canUseLocalStorage()) return;

  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // 忽略浏览器隐私模式、存储空间不足等本地缓存错误
  }
}

function saveGeneration(item) {
  if (!item) return;
  const nextItems = [item, ...readHistory().filter((current) => current.id !== item.id)].slice(0, MAX_HISTORY);
  writeHistory(nextItems);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || data?.raw?.message || '请求失败');
  }

  return data;
}

export function fetchGenerations() {
  return Promise.resolve({ items: readHistory() });
}

export async function fetchModelOptions() {
  try {
    return await request('/api/models');
  } catch {
    return {
      defaultModel: 'wanx-v1',
      models: [
        {
          value: 'wanx-v1',
          label: 'WanX V1（默认 / 免费额度优先）',
          description: '适合稳定体验，命中账号免费额度时自动抵扣。'
        },
        {
          value: 'wanx2.1-t2i-turbo',
          label: 'WanX 2.1 Turbo（更快）',
          description: '适合更快生成；具体免费额度和价格以百炼控制台为准。'
        }
      ]
    };
  }
}

async function createGenerationTask(payload) {
  return request('/api/generate', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

async function queryGenerationTask(taskId) {
  return request(`/api/task?taskId=${encodeURIComponent(taskId)}`);
}

export async function generateImage(payload) {
  const createData = await createGenerationTask(payload);
  const baseItem = createData.item || {
    id: createData.taskId,
    taskId: createData.taskId,
    prompt: payload.prompt,
    style: payload.style,
    size: payload.size,
    quality: payload.quality,
    model: payload.model || 'wanx-v1',
    status: 'processing',
    createdAt: new Date().toISOString()
  };

  const taskId = createData.taskId || baseItem.taskId;

  if (!taskId) {
    throw new Error('接口未返回 taskId。');
  }

  for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);

    const taskData = await queryGenerationTask(taskId);
    const status = taskData.status || taskData?.raw?.output?.task_status;

    if (status === 'SUCCEEDED') {
      const imageUrl = taskData.imageUrl || taskData?.raw?.output?.results?.[0]?.url;

      if (!imageUrl) {
        throw new Error('图片生成成功，但没有返回图片地址。');
      }

      const item = {
        ...baseItem,
        imageUrl,
        status: 'succeeded',
        completedAt: new Date().toISOString()
      };

      saveGeneration(item);
      return { item };
    }

    if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
      const message = taskData?.raw?.output?.message || taskData?.raw?.message || `图片生成失败：${status}`;
      throw new Error(message);
    }
  }

  throw new Error('图片生成超时，请稍后重试。');
}
