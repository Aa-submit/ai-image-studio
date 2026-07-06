const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/api/v1';
const DEFAULT_MODEL = 'wanx-v1';

const STYLE_PRESETS = {
  cinematic: 'cinematic lighting, rich details, dramatic composition, high-end concept art',
  anime: 'anime key visual, clean line art, vivid colors, expressive character design',
  product: 'premium product photography, clean background, realistic lighting, commercial poster quality',
  watercolor: 'soft watercolor illustration, paper texture, gentle colors, dreamy atmosphere',
  cyberpunk: 'cyberpunk city glow, neon lights, futuristic mood, high contrast',
  minimal: 'minimalist design, elegant composition, lots of negative space, clean modern aesthetic',
  chinese: 'modern Chinese illustration style, elegant oriental details, refined colors, poetic atmosphere'
};

const QUALITY_PROMPTS = {
  low: 'fast draft quality, clean composition',
  medium: 'balanced quality, polished details',
  high: 'high detail, premium finish, refined lighting',
  auto: 'best suitable quality for the scene'
};

const BUILT_IN_MODELS = [
  'wanx-v1',
  'wanx2.1-t2i-turbo'
];

function getAllowedModels() {
  const extraModels = String(process.env.WANX_EXTRA_MODELS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return new Set([...BUILT_IN_MODELS, ...extraModels]);
}

function normalizeWanxSize(size) {
  const sizeMap = {
    '1024x1024': '1024*1024',
    '1024*1024': '1024*1024',
    '1536x1024': '1280*720',
    '1280x720': '1280*720',
    '1280*720': '1280*720',
    '1024x1536': '720*1280',
    '720x1280': '720*1280',
    '720*1280': '720*1280',
    '768x1152': '768*1152',
    '768*1152': '768*1152'
  };

  return sizeMap[size] || '1024*1024';
}

function buildImagePrompt({ prompt, style, quality }) {
  const selectedStyle = STYLE_PRESETS[style] || STYLE_PRESETS.cinematic;
  const selectedQuality = QUALITY_PROMPTS[quality] || QUALITY_PROMPTS.medium;

  return [
    String(prompt || '').trim(),
    selectedStyle,
    selectedQuality,
    'clear subject, beautiful composition, polished final artwork, no watermark, no extra text unless requested'
  ].filter(Boolean).join(', ');
}

async function readJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`接口返回内容不是 JSON：${text}`);
  }
}

function toErrorMessage(data, fallback) {
  return data?.message || data?.code || data?.error?.message || fallback;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  try {
    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ message: '服务端尚未配置 DASHSCOPE_API_KEY。请在 Vercel 环境变量中添加。' });
    }

    const prompt = String(req.body?.prompt || '').trim();
    const style = String(req.body?.style || 'cinematic');
    const size = String(req.body?.size || '1024x1024');
    const quality = String(req.body?.quality || 'medium');
    const model = String(req.body?.model || process.env.WANX_MODEL || DEFAULT_MODEL).trim();

    if (prompt.length < 4) {
      return res.status(400).json({ message: '请输入至少 4 个字符的生图描述。' });
    }

    if (prompt.length > 1200) {
      return res.status(400).json({ message: '描述太长了，请控制在 1200 个字符以内。' });
    }

    if (!getAllowedModels().has(model)) {
      return res.status(400).json({ message: `当前模型 ${model} 未加入允许列表。` });
    }

    const baseUrl = (process.env.DASHSCOPE_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
    const fullPrompt = buildImagePrompt({ prompt, style, quality });

    const response = await fetch(`${baseUrl}/services/aigc/text2image/image-synthesis`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-DashScope-Async': 'enable'
      },
      body: JSON.stringify({
        model,
        input: { prompt: fullPrompt },
        parameters: {
          style: '<auto>',
          size: normalizeWanxSize(size),
          n: 1
        }
      })
    });

    const data = await readJsonResponse(response);

    if (!response.ok) {
      return res.status(response.status).json({
        message: toErrorMessage(data, `创建万相任务失败：${response.status}`),
        raw: data
      });
    }

    const taskId = data?.output?.task_id;
    if (!taskId) {
      return res.status(500).json({ message: '万相接口未返回 task_id。', raw: data });
    }

    return res.status(200).json({
      taskId,
      item: {
        id: taskId,
        taskId,
        prompt,
        fullPrompt,
        style,
        size,
        quality,
        model,
        status: 'processing',
        imageUrl: null,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    return res.status(500).json({ message: error?.message || '创建图片生成任务失败。' });
  }
}
