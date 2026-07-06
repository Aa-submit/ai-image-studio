# AI Image Studio（GitHub + Vercel 版）

一个可直接部署到 Vercel 的 AI 文生图网站：

- React + Vite 前端，保留原有深色玻璃拟态界面。
- Vercel Functions 保护 `DASHSCOPE_API_KEY`，密钥不会进入浏览器代码。
- 前端与 API 使用同一域名 `/api`，手机或其他设备访问 Vercel 地址即可使用。
- 采用“提交异步任务 + 浏览器轮询”的方式，避免函数长时间等待生图结果。
- 最近生成记录保存在当前浏览器的 `localStorage`，不需要 MySQL。

## 项目结构

```text
ai-image-studio/
├─ api/
│  ├─ generate.js       # 创建万相生图任务
│  ├─ task.js           # 查询任务状态
│  └─ health.js         # 部署检查
├─ shared/wanx.js       # DashScope 调用和输入校验
├─ client/              # React + Vite 前端
├─ server/src/index.js  # 本地开发 API 服务
├─ vercel.json
├─ .env.example
└─ package.json
```

## 一、本地运行

要求：Node.js 20.19 或更高版本。

```bash
npm install
```

复制本地环境变量文件：

```bash
# Windows PowerShell
Copy-Item .env.example .env

# macOS / Linux
cp .env.example .env
```

打开 `.env`，填写：

```env
DASHSCOPE_API_KEY=你的阿里云百炼或 DashScope API Key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/api/v1
IMAGE_MODEL=wanx-v1
# RAM 子账号 API Key 需要填写所属业务空间 ID；主账号 Key 可不填
DASHSCOPE_WORKSPACE_ID=
PORT=4000
```

启动前端和本地 API：

```bash
npm run dev
```

电脑访问：`http://localhost:5173`

同一 Wi-Fi 下手机临时测试：在电脑终端执行 `ipconfig`（Windows）或 `ifconfig`（macOS/Linux），找到局域网 IPv4，然后手机访问：

```text
http://你的电脑局域网IP:5173
```

电脑防火墙需要允许 Node.js 访问专用网络。正式分享请使用 Vercel 地址，不需要保持电脑开机。

## 二、推送到 GitHub

先确认 `.env` 没有被提交：

```bash
git status
```

然后执行：

```bash
git init
git add .
git commit -m "Deploy AI image studio to Vercel"
git branch -M main
git remote add origin https://github.com/你的用户名/你的仓库名.git
git push -u origin main
```

如果当前目录已经绑定了旧仓库：

```bash
git remote -v
git remote set-url origin https://github.com/你的用户名/你的仓库名.git
git push -u origin main
```

## 三、部署到 Vercel

### 推荐：Vercel 网页部署

1. 登录 Vercel，选择 **Add New → Project**。
2. 导入刚才的 GitHub 仓库。
3. Root Directory 保持仓库根目录，不要选择 `client`。
4. 构建配置会读取 `vercel.json`：
   - Build Command：`npm run build`
   - Output Directory：`client/dist`
5. 在 **Settings → Environment Variables** 添加：

```text
DASHSCOPE_API_KEY = 你的真实 Key
DASHSCOPE_BASE_URL = https://dashscope.aliyuncs.com/api/v1
IMAGE_MODEL = wanx-v1
DASHSCOPE_WORKSPACE_ID = 可选，RAM 子账号 Key 通常需要
```

`DASHSCOPE_API_KEY` 至少勾选 **Production**；建议同时勾选 **Preview**。添加或修改环境变量后必须重新部署，旧部署不会自动获得新值。

### 使用 Vercel CLI

在项目根目录执行：

```bash
npx vercel login
npx vercel link
npx vercel env add DASHSCOPE_API_KEY production
npx vercel env add DASHSCOPE_API_KEY preview
npx vercel --prod
```

当 CLI 询问 `Store as sensitive?` 时，Production / Preview 可以选择 `yes`。不要把敏感变量添加到 Development；本地开发直接使用未提交的 `.env` 文件。

## 四、部署后检查

打开：

```text
https://你的项目域名.vercel.app/api/health
```

正常配置时应看到：

```json
{
  "ok": true,
  "provider": "DashScope Wanx",
  "configured": true
}
```

如果 `configured` 是 `false`：

1. 检查变量名必须完全是 `DASHSCOPE_API_KEY`。
2. 检查变量是否应用到当前部署环境（Production 或 Preview）。
3. 点击 **Deployments → Redeploy**，因为环境变量修改只对新部署生效。

随后用手机移动网络或其他设备打开 Vercel 首页，输入描述并生成图片。前端使用相对地址 `/api`，不会再访问手机自身的 `localhost:4000`。

## 五、常见问题

### 页面能打开，但提示没有配置 Key

不要在 `client/.env` 中填写 API Key。它必须放在 Vercel 项目的服务端环境变量 `DASHSCOPE_API_KEY` 中，然后重新部署。

### CLI 报错：Sensitive Environment Variables cannot be added to Development

这是因为敏感变量不应添加到 Development。分别添加到 Production 和 Preview：

```bash
npx vercel env add DASHSCOPE_API_KEY production
npx vercel env add DASHSCOPE_API_KEY preview
```

本地使用 `.env`。

### 手机端页面能打开，但无法生成

依次检查：

1. `/api/health` 的 `configured` 是否为 `true`。
2. Vercel 项目的 Runtime Logs 是否出现 DashScope 错误。
3. API Key 所属地域是否与 `DASHSCOPE_BASE_URL` 匹配。
4. 百炼账户是否有可用额度，模型是否有调用权限。

### 为什么不再使用 MySQL 和 server/uploads

Vercel Functions 是无状态运行环境，本地文件不能作为长期图库；仅为实现“任何设备打开网址即可生图”，数据库和本地图片存储会增加不必要的部署依赖。本版本将历史记录保存在各浏览器本机。图片服务返回的 URL 可能是临时地址，因此生成后应及时打开原图保存。

需要永久公共图库时，可继续接入 Vercel Blob / 阿里云 OSS，再将永久 URL 存入数据库。

## 六、检查命令

```bash
npm run check
```

该命令会检查服务端 JavaScript 语法并完成一次前端生产构建。
