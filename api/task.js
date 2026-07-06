import { methodNotAllowed, sendJson } from '../shared/http.js';
import { friendlyProviderMessage, queryWanxTask } from '../shared/wanx.js';

const TASK_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET');

  const taskId = String(req.query?.id || '').trim();
  if (!TASK_ID_PATTERN.test(taskId)) {
    return sendJson(res, 400, { message: '无效的任务编号。' });
  }

  try {
    const task = await queryWanxTask(taskId);

    if (['FAILED', 'CANCELED', 'UNKNOWN'].includes(task.status)) {
      return sendJson(res, 200, {
        ...task,
        message: task.message || '图片生成失败，请调整描述后重试。'
      });
    }

    return sendJson(res, 200, task);
  } catch (error) {
    console.error('query image task failed:', error);
    return sendJson(res, error?.statusCode || 500, {
      message: friendlyProviderMessage(error)
    });
  }
}
