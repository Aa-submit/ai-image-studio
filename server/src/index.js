import 'dotenv/config';
import express from 'express';
import generateHandler from '../../api/generate.js';
import taskHandler from '../../api/task.js';
import healthHandler from '../../api/health.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.post('/api/generate', generateHandler);
app.get('/api/task', taskHandler);
app.get('/api/health', healthHandler);
app.use('/api', (req, res) => res.status(404).json({ message: '接口不存在。' }));

app.listen(port, '0.0.0.0', () => {
  console.log(`Local API server: http://localhost:${port}`);
});
