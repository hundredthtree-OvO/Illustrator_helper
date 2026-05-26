# Illustrator Helper

Illustrator Helper 是一个运行在 Adobe Illustrator 内部的 CEP 插件原型。  
它把“聊天提问 + Illustrator 当前上下文 + 可确认执行的动作”放到同一个面板里，目标是让用户在画图时直接用自然语言获得帮助，而不是在菜单、面板和搜索里来回切换。

目前仓库包含 3 层：

- `panel/`: 面板前端，负责聊天 UI、图片输入、公式工具等交互
- `host/`: Illustrator JSX 宿主脚本，负责读取选区、参考对象和执行白名单动作
- `server/`: AI 规划后端，负责路由、快捷键知识、编辑意图判断和公式渲染

## 当前能做什么

### 1. 聊天式提问

你可以直接在插件里提问，例如：

- “如何把两个矩形重叠部分的线去掉？”
- “怎么画一个正圆？”
- “为什么我选不中这个对象？”

默认是普通问答模式，优先回答“做法”“步骤”“原因判断”。

### 2. 快捷键查询

面板里可以切换到 `快捷键` 模式，专门查询 Illustrator 的工具或命令快捷键，例如：

- “矩形工具的快捷键是什么？”
- “对齐面板的快捷键是什么？”

### 3. 图片辅助提问

支持在聊天输入区：

- 直接 `Ctrl + V` 粘贴截图
- 点击“添加图片”上传截图

图片会和当前问题一起发给后端，用于辅助判断图形问题。

### 4. 自动同步 Illustrator 上下文

发送问题时，插件会自动读取当前 Illustrator 状态，包括：

- 当前选区
- 当前文档 / 画板
- 当前参考对象

这样像“和参考对象同宽”“对齐到参考对象”“适配画板到当前选区”这类问题，面板才能给出可执行动作。

### 5. 可确认执行的编辑动作

对于一部分确定性较强的操作，系统会返回“建议动作”，你确认后可以直接在 Illustrator 中执行，例如：

- 对齐当前选区
- 相对参考对象对齐
- 参考对象同宽 / 同高 / 同尺寸
- 参考对象同长度
- 参考对象同填充色 / 同描边色
- 适配画板到当前选区

### 6. 公式工具

面板内置公式工具，可以：

- 输入 LaTeX
- 生成预览
- 直接插入 Illustrator 当前画板

这部分通过后端的公式渲染接口和宿主脚本完成。

## 面板使用方式

当前面板的推荐使用方式是：

1. 在 Illustrator 中选中对象，或者先设置参考对象
2. 在聊天区直接输入问题
3. 如有需要，粘贴一张截图
4. 查看返回的步骤说明
5. 如果返回了“建议动作”，再手动确认执行

快捷键问题建议显式切到 `快捷键` 模式；普通图形处理问题则保持默认模式即可。

## 目录结构

```text
Illustrator_helper/
  cep/      # 最终给 Illustrator 加载的 CEP 扩展目录
  docs/
  host/
  panel/
  server/
```

## 运行前提

- Windows
- 已安装 Adobe Illustrator
- Node.js 18+
- Python 3.11+
- `uv`

## 快速开始

### 1. 启动后端

在 [server](E:/github_project/Illustrator_helper/server) 下执行：

```powershell
uv sync
uv run uvicorn illustrator_helper_server.main:app --app-dir src --reload
```

默认地址：

- `http://127.0.0.1:8000`

健康检查：

- [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)

### 1.1 Codex 配置说明

当前 `codex` 不是完全写死的，而是：

- 默认 provider: `auto`
- 默认模型: `gpt-5.5`
- 默认接口地址: `https://chatgpt.com/backend-api/codex/responses`
- 默认认证文件: `~/.codex/auth.json`

其中 `auto` 的含义是：

- 如果本机存在可用的 Codex 认证，后端会自动使用 `codex`
- 如果认证不存在或不可用，后端会自动回退到 `stub`

可以通过环境变量覆盖这些默认值：

```powershell
$env:ILLUSTRATOR_HELPER_AI_PROVIDER="codex"
$env:ILLUSTRATOR_HELPER_CODEX_MODEL="gpt-5.5"
$env:ILLUSTRATOR_HELPER_CODEX_API_URL="https://chatgpt.com/backend-api/codex/responses"
$env:ILLUSTRATOR_HELPER_CODEX_AUTH_PATH="C:\Users\<你的用户名>\.codex\auth.json"
$env:ILLUSTRATOR_HELPER_CODEX_TIMEOUT_SECONDS="120"
```

支持的 provider：

- `auto`
- `stub`
- `codex`

如果你只是想先体验面板交互，又还没有准备好 Codex 认证，可以先用：

```powershell
$env:ILLUSTRATOR_HELPER_AI_PROVIDER="stub"
```

### 2. 构建 CEP 面板

在 [panel](E:/github_project/Illustrator_helper/panel) 下执行：

```powershell
npm install
npm run build:cep
```

构建结果会输出到：

- [panel/dist-cep](E:/github_project/Illustrator_helper/panel/dist-cep)

然后同步到：

- [cep/ui](E:/github_project/Illustrator_helper/cep/ui)

### 3. 安装到 Illustrator

如果你想让 Illustrator 真正加载这个插件，当前需要把整个 [cep](E:/github_project/Illustrator_helper/cep) 目录放到 Adobe CEP 扩展目录下。推荐目标路径：

```text
C:\Users\<你的用户名>\AppData\Roaming\Adobe\CEP\extensions\IllustratorHelper
```

注意：

- 只调试 `panel` 或 `server` 时，不一定要复制整个 `cep/`
- 想让 Illustrator 识别并加载插件时，需要复制整个 `cep/`
- 当前仓库还没有自动部署到 Adobe CEP 扩展目录的脚本

### 4. 在 Illustrator 中打开

- 确保已启用 CEP 调试模式
- 打开 Illustrator
- 进入 `Window > Extensions (Legacy)`
- 打开 `Illustrator Helper`

## 开发说明

### 仅预览前端

如果只是调试前端页面，可以在 [panel](E:/github_project/Illustrator_helper/panel) 下执行：

```powershell
npm run dev
```

但这只是普通浏览器预览，不等同于 CEP 运行环境。

### 相关文档

- 总体方案：[docs/mvp-plan.md](E:/github_project/Illustrator_helper/docs/mvp-plan.md)
- CEP 目录说明：[cep/README.md](E:/github_project/Illustrator_helper/cep/README.md)
- 后端说明：[server/README.md](E:/github_project/Illustrator_helper/server/README.md)

## 当前已知限制

这个项目还处于原型阶段，目前有一些已知限制：

- 仍需要手动把 `cep/` 复制到 Adobe CEP 扩展目录
- 中文输入法在 CEP 面板里偶发不稳定，后续还需要专项修复
- 当前是白名单动作执行，不是任意自然语言都能直接自动操作 Illustrator
- 功能重点仍在“聊天辅助 + 安全动作执行”，不是完整的 Illustrator 全量控制
