const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/api/v1';
const DEFAULT_MODEL = 'wanx-v1';

function getConfig() {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  const baseUrl = process.env.DASHSCOPE_BASE_URL || DEFAULT_BASE_URL;
  const model = process.env.IMAGE_MODEL || DEFAULT_MODEL;

  if (!apiKey) {
    throw new Error('后端尚未配置 DASHSCOPE_API_KEY。');
  }

  return {
    apiKey,
    baseUrl: baseUrl.replace(/\/$/, ''),
    model
  };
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
  const { apiKey, baseUrl, model } = getConfig();
  const url = `${baseUrl}/services/aigc/text2image/image-synthesis`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-DashScope-Async': 'enable'
    },
    body: JSON.stringify({
      model,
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
  const { apiKey, baseUrl } = getConfig();
  const url = `${baseUrl}/tasks/${taskId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`
    }
  });

  const data = await readJsonResponse(response);

  if (!response.ok) {
    throw new Error(data?.message || data?.code || `查询万相任务失败：${response.status}`);
  }

  return data;
}

async function waitForWanxImage(taskId) {
  const maxAttempts = Number(process.env.WANX_MAX_ATTEMPTS || 40);
  const delayMs = Number(process.env.WANX_POLL_INTERVAL_MS || 3000);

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

export async function generateWanxImageBuffer({ prompt, size }) {
  const taskId = await createWanxTask({ prompt, size });
  const imageUrl = await waitForWanxImage(taskId);
  const imageBuffer = await downloadImageToBuffer(imageUrl);

  return {
    taskId,
    imageUrl,
    imageBuffer
  };
}

export {
  createWanxTask,
  queryWanxTask,
  waitForWanxImage,
  downloadImageToBuffer,
  normalizeWanxSize
};
