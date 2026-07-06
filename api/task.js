const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/api/v1';

async function readJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`接口返回内容不是 JSON：${text}`);
  }
}

function normalizeWanxResult(data) {
  const output = data?.output || {};
  const status = output?.task_status || 'UNKNOWN';
  const imageUrl = output?.results?.find((item) => item?.url)?.url || null;

  return {
    status,
    imageUrl,
    raw: data
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  try {
    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ message: '服务端尚未配置 DASHSCOPE_API_KEY。请在 Vercel 环境变量中添加。' });
    }

    const taskId = String(req.query?.taskId || '').trim();
    if (!taskId) {
      return res.status(400).json({ message: '缺少 taskId 参数。' });
    }

    const baseUrl = (process.env.DASHSCOPE_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    });

    const data = await readJsonResponse(response);

    if (!response.ok) {
      return res.status(response.status).json({
        message: data?.message || data?.code || `查询万相任务失败：${response.status}`,
        raw: data
      });
    }

    return res.status(200).json(normalizeWanxResult(data));
  } catch (error) {
    return res.status(500).json({ message: error?.message || '查询图片生成任务失败。' });
  }
}
