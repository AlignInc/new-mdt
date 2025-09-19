<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1i5TODUIg-nzz8xsfCQ3gx9mUZqLBl8f7

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set `OPENROUTER_API_KEY` in [.env.local](.env.local) to your OpenRouter key (默认示例使用 `openai/gpt-5`，必要时会自动回退至 `OPENROUTER_FALLBACK_MODEL`)
3. For browser部署（Netlify），API 请求通过 `/.netlify/functions/openrouter-proxy` 代理，确保在 Netlify 环境变量中同时设置 `OPENROUTER_PROXY_URL`（默认值 `/.netlify/functions/openrouter-proxy` 可不配置）
3. Run the app:
 `npm run dev`

### Connectivity Check

在运行前可快速验证 OpenRouter 配置是否可用：

```
npm run test:openrouter
```

若输出 `✅ OpenRouter reachable`，说明密钥与模型连通正常。
