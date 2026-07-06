# AI Image Studio

一个作品集级「文字生成 AI 图片」网站，已改造成 **Vercel 全栈部署版本**：

- 前端：React + Vite，深色玻璃拟态界面，适配手机端访问。
- 后端：Vercel Serverless API，不需要额外部署 Express 服务。
- AI 生图：阿里云百炼 / 通义万相，默认模型 `wanx-v1`，命中账号免费额度时自动优先抵扣。
- 模型选择：前端可选择 `wanx-v1`、`wanx2.1-t2i-turbo`，也可通过环境变量继续扩展。
- 历史图库：使用浏览器 localStorage 保存最近生成记录，避免 Vercel 无持久磁盘导致历史丢失。

## 目录结构

```txt
ai-image-studio/
├─ api/                 # Vercel Root Directory 为项目根目录时使用
├─ client/
│  ├─ api/              # Vercel Root Directory 为 client 时使用
│  ├─ src/              # React 前端
│  ├─ vercel.json
│  └─ package.json
├─ server/              # 旧 Express 后端，保留作本地/二次开发参考，Vercel 部署不依赖它
├─ sql/                 # 旧 MySQL 表结构，Vercel 版本不依赖它
├─ vercel.json          # 根目录部署配置
└─ package.json
```

## 推荐部署方式：Vercel

### 方案 A：Root Directory 选择 `client`

Vercel 导入 GitHub 仓库后填写：

```txt
Root Directory: client
Framework Preset: Vite
Build Command: npm run build
Output Directory: dist
```

这种方式会使用：

```txt
client/api/generate.js
client/api/task.js
client/api/models.js
```

### 方案 B：Root Directory 选择项目根目录

如果你不想改 Root Directory，也可以使用根目录部署。项目已提供根目录 `vercel.json`，会自动构建 `client/dist`，并使用：

```txt
api/generate.js
api/task.js
api/models.js
```

## 必填环境变量

进入：

```txt
Vercel Project → Settings → Environment Variables
```

添加：

```txt
DASHSCOPE_API_KEY=你的阿里云百炼 API Key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/api/v1
WANX_MODEL=wanx-v1
```

可选：

```txt
WANX_EXTRA_MODELS=模型名1,模型名2
```

如果你要让前端出现更多模型，需要同时修改 `api/models.js` 和 `client/api/models.js` 中的模型列表。

## 本地运行前端

```bash
cd client
npm install
npm run dev
```

访问：

```txt
http://localhost:5173
```

本地直接运行 Vite 时，`/api` 不会自动启动 Vercel Functions。完整联调建议使用 Vercel CLI：

```bash
npm i -g vercel
vercel dev
```

## API 说明

### 创建生图任务

```http
POST /api/generate
Content-Type: application/json

{
  "prompt": "一只戴着宇航头盔的橘猫，漂浮在月球基地窗边",
  "style": "cinematic",
  "size": "1024x1024",
  "quality": "medium",
  "model": "wanx-v1"
}
```

返回：

```json
{
  "taskId": "xxx",
  "item": {
    "id": "xxx",
    "prompt": "...",
    "model": "wanx-v1",
    "status": "processing"
  }
}
```

### 查询任务结果

```http
GET /api/task?taskId=xxx
```

成功后返回：

```json
{
  "status": "SUCCEEDED",
  "imageUrl": "https://...",
  "raw": {}
}
```

### 获取模型列表

```http
GET /api/models
```

## 部署后测试

部署完成后先打开：

```txt
https://你的域名.vercel.app/api/models
```

能看到模型列表，说明 Vercel API 已生效。

再打开：

```txt
https://你的域名.vercel.app/
```

手机端、电脑端都可以直接访问。

## 注意事项

- `DASHSCOPE_API_KEY` 只能放在 Vercel 环境变量，不能写进前端代码。
- `.env` 文件已从项目中移除，避免密钥泄露。
- `wanx-v1` 的免费额度由阿里云百炼账号自动抵扣，不需要在代码里写 `free: true`。
- 建议在阿里云百炼控制台开启“免费额度用完即停”，避免额度耗尽后继续扣费。
- Vercel 默认域名 `*.vercel.app` 在部分手机网络下可能访问不稳定，如需长期展示作品集，建议绑定自定义域名。
# ai-image-studio
