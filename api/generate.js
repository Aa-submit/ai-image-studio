import { methodNotAllowed, parseRequestBody, sendJson } from '../shared/http.js';
import {
  buildImagePrompt,
  createWanxTask,
  friendlyProviderMessage,
  validateGenerationInput
} from '../shared/wanx.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, 'POST');

  const validation = validateGenerationInput(parseRequestBody(req));
  if (validation.error) return sendJson(res, 400, { message: validation.error });

  try {
    const input = validation.value;
    const fullPrompt = buildImagePrompt(input);
    const task = await createWanxTask({ prompt: fullPrompt, size: input.size });

    return sendJson(res, 202, {
      taskId: task.taskId,
      status: 'PENDING',
      model: task.model,
      requestId: task.requestId
    });
  } catch (error) {
    console.error('create image task failed:', error);
    return sendJson(res, error?.statusCode || 500, {
      message: friendlyProviderMessage(error)
    });
  }
}
