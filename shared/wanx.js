const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/api/v1';
const DEFAULT_MODEL = 'wanx-v1';

export const STYLE_PRESETS = {
  cinematic: 'cinematic lighting, rich details, dramatic composition, high-end concept art',
  anime: 'anime key visual, clean line art, vivid colors, expressive character design',
  product: 'premium product photography, clean background, realistic lighting, commercial poster quality',
  watercolor: 'soft watercolor illustration, paper texture, gentle colors, dreamy atmosphere',
  cyberpunk: 'cyberpunk city glow, neon lights, futuristic mood, high contrast',
  minimal: 'minimalist design, elegant composition, lots of negative space, clean modern aesthetic',
  chinese: 'modern Chinese illustration style, elegant oriental details, refined colors, poetic atmosphere'
};

const QUALITY_PRESETS = {
  low: 'clean composition, concise details',
  medium: 'rich details, polished composition',
  high: 'highly detailed, refined textures, premium finish',
  auto: 'balanced details and composition'
};

export const MAX_PROMPT_LENGTH = 600;
export const ALLOWED_SIZES = new Set(['1024x1024', '1536x1024', '1024x1536']);
export const ALLOWED_QUALITIES = new Set(Object.keys(QUALITY_PRESETS));
export const ALLOWED_STYLES = new Set(Object.keys(STYLE_PRESETS));

export function buildImagePrompt({ prompt, style, quality }) {
  const selectedStyle = STYLE_PRESETS[style] || STYLE_PRESETS.cinematic;
  const selectedQuality = QUALITY_PRESETS[quality] || QUALITY_PRESETS.medium;

  return [
    prompt.trim(),
    selectedStyle,
    selectedQuality,
    'clear subject, beautiful composition, polished final artwork, no watermark, no extra text unless requested'
  ].join(', ');
}

export function normalizeWanxSize(size) {
  const sizeMap = {
    '1024x1024': '1024*1024',
    '1536x1024': '1280*720',
    '1024x1536': '720*1280'
  };

  return sizeMap[size] || '1024*1024';
}

export function getDashScopeConfig() {
  const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
  const baseUrl = (process.env.DASHSCOPE_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
  const model = process.env.IMAGE_MODEL || DEFAULT_MODEL;
  const requestTimeoutMs = Number(process.env.DASHSCOPE_REQUEST_TIMEOUT_MS || 20000);
  const workspaceId = process.env.DASHSCOPE_WORKSPACE_ID?.trim() || null;

  if (!apiKey) {
    const error = new Error('服务端尚未配置 DASHSCOPE_API_KEY。请在 Vercel 项目环境变量中添加后重新部署。');
    error.statusCode = 503;
    throw error;
  }

  return { apiKey, baseUrl, model, workspaceId, requestTimeoutMs };
}

async function readJsonResponse(response) {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : {};
  } catch {
    const error = new Error('图片服务返回了无法解析的数据。');
    error.statusCode = 502;
    throw error;
  }
}

function providerError(data, fallback, statusCode = 502) {
  const error = new Error(data?.message || data?.code || fallback);
  error.statusCode = statusCode;
  error.providerCode = data?.code;
  return error;
}

export async function createWanxTask({ prompt, size }) {
  const { apiKey, baseUrl, model, workspaceId, requestTimeoutMs } = getDashScopeConfig();
  const response = await fetch(`${baseUrl}/services/aigc/text2image/image-synthesis`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-DashScope-Async': 'enable',
      ...(workspaceId ? { 'X-DashScope-WorkSpace': workspaceId } : {})
    },
    signal: AbortSignal.timeout(requestTimeoutMs),
    body: JSON.stringify({
      model,
      input: { prompt },
      parameters: {
        style: '<auto>',
        size: normalizeWanxSize(size),
        n: 1
      }
    })
  });

  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw providerError(data, `创建生图任务失败（${response.status}）。`, response.status === 429 ? 429 : 502);
  }

  const taskId = data?.output?.task_id;
  if (!taskId) {
    throw providerError(data, '图片服务没有返回任务编号。');
  }

  return {
    taskId,
    requestId: data?.request_id || null,
    model
  };
}

export async function queryWanxTask(taskId) {
  const { apiKey, baseUrl, model, workspaceId, requestTimeoutMs } = getDashScopeConfig();
  const response = await fetch(`${baseUrl}/tasks/${encodeURIComponent(taskId)}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(workspaceId ? { 'X-DashScope-WorkSpace': workspaceId } : {})
    },
    signal: AbortSignal.timeout(requestTimeoutMs)
  });

  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw providerError(data, `查询生图任务失败（${response.status}）。`, response.status === 429 ? 429 : 502);
  }

  const output = data?.output || {};
  const status = output.task_status || 'UNKNOWN';
  const imageUrl = output?.results?.find((item) => item?.url)?.url || null;

  return {
    taskId,
    status,
    imageUrl,
    model,
    requestId: data?.request_id || null,
    message: output?.message || output?.code || null
  };
}

export function validateGenerationInput(input = {}) {
  const prompt = String(input.prompt || '').trim();
  const style = String(input.style || 'cinematic');
  const size = String(input.size || '1024x1024');
  const quality = String(input.quality || 'medium');

  if (prompt.length < 4) return { error: '请输入至少 4 个字符的生图描述。' };
  if (prompt.length > MAX_PROMPT_LENGTH) return { error: `描述太长了，请控制在 ${MAX_PROMPT_LENGTH} 个字符以内。` };
  if (!ALLOWED_STYLES.has(style)) return { error: '不支持的图片风格。' };
  if (!ALLOWED_SIZES.has(size)) return { error: '不支持的图片尺寸。' };
  if (!ALLOWED_QUALITIES.has(quality)) return { error: '不支持的图片质量。' };

  return { value: { prompt, style, size, quality } };
}

export function friendlyProviderMessage(error) {
  const code = String(error?.providerCode || '').toLowerCase();
  const message = String(error?.message || '');

  if (code.includes('datainspection') || code.includes('inappropriate') || message.toLowerCase().includes('inappropriate')) {
    return '该描述未通过图片生成安全审核，请调整内容后重试。';
  }
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return '连接图片服务超时，请稍后重试。';
  }
  if (error?.statusCode === 429) {
    return '当前生成请求较多，请稍等片刻后重试。';
  }
  return message || '图片生成服务暂时不可用，请稍后重试。';
}
