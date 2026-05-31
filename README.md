<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1i5TODUIg-nzz8xsfCQ3gx9mUZqLBl8f7

## Run Locally

**Prerequisites:**  Node.js

> Netlify 部署环境统一到 Node.js 26 与 npm 11.12.1（参见 `netlify.toml` 与 `package.json` 的 `engines` 字段）。Node 26 当前仍是 Current 线，适合本演示版先统一到最新运行时；若后续要做生产长期维护，再按 Node 官方 LTS 节奏切换到对应 LTS。

> 仓库根目录提供了 [`.nvmrc`](.nvmrc)，执行 `nvm install && nvm use` 可快速切换到 Node 26，确保 CI/CD 与本地调试保持一致。


1. Install dependencies:
   `npm ci`
2. Set `OPENROUTER_API_KEY` in [.env.local](.env.local) to your OpenRouter key（默认示例使用 `openai/gpt-oss-120b`，并通过 `OPENROUTER_PRIMARY_PROVIDER`/`OPENROUTER_SECONDARY_PROVIDER` 依次尝试 `baseten/fp4` 与 `groq` 服务；如需覆盖，分别设置这两个环境变量）
   - `OPENROUTER_FALLBACK_MODEL` 默认同样指向 `openai/gpt-oss-120b`，但在第二次尝试时优先使用 `OPENROUTER_SECONDARY_PROVIDER`，可根据需要自由调整。
   - 若需使用代理访问，可额外设置 `OPENROUTER_PROXY_URL`（或通用的 `HTTPS_PROXY`/`HTTP_PROXY`/`ALL_PROXY`）。
   - 如部署在内网镜像或自建转发服务，可通过 `OPENROUTER_BASE_URL` 覆盖默认的 `https://openrouter.ai/api/v1`。
3. Run the app:
 `npm run dev`

## Continuous Deployment

- Netlify 会在每次推送到默认分支时自动执行 `netlify.toml` 中的构建命令。当前命令为 `npm run build`，依赖安装阶段会自动附加
  `NPM_FLAGS="--no-audit --no-fund"`，因此线上与本地一样不会执行安全审计或基金提示。

- 构建产物仍发布到 `dist/` 目录。若构建失败，可在 Netlify 仪表盘的 Deploy Logs 中确认是否为依赖下载或编译异常。

- 如需手动触发一次与线上同配置的构建，可运行：

  ```bash
  npm ci --no-audit --no-fund && npm run build
  ```

  成功后会生成最新的 `dist/` 内容，与 Netlify 自动部署得到的版本一致。

### Connectivity Check

在运行前可快速验证 OpenRouter 配置是否可用：

```
npm run test:openrouter
```

若输出 `✅ OpenRouter reachable`，说明密钥与模型连通正常。
