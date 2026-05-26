# Illustrator Helper

Illustrator Helper 是一个运行在 Adobe Illustrator 内部的 AI 可视化操作助手：用户通过自然语言、截图和当前文档上下文提问，系统自动判断问题类型，优先给出简洁、可执行、可学习的操作答案，并在安全场景下提供可确认的自动化编辑动作。

它是一个面向 Adobe Illustrator 的 CEP 插件原型，包含 3 层：

- `panel/`: React 面板前端
- `host/`: Illustrator JSX 宿主脚本
- `server/`: AI 规划后端

## 目录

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

### 2. 构建 CEP 面板

在 [panel](E:/github_project/Illustrator_helper/panel) 下执行：

```powershell
npm install
npm run build:cep
```

这一步会生成：

- [panel/dist-cep](E:/github_project/Illustrator_helper/panel/dist-cep)

然后把 `panel/dist-cep/` 里的内容复制到：

- [cep/ui](E:/github_project/Illustrator_helper/cep/ui)

### 3. 安装到 Illustrator

如果你想在 Illustrator 里真正打开这个插件，当前需要把整个 [cep](E:/github_project/Illustrator_helper/cep) 目录放到 Adobe CEP 扩展目录下。推荐目标路径：

```text
C:\Users\<你的用户名>\AppData\Roaming\Adobe\CEP\extensions\IllustratorHelper
```

也就是说：

- 只想开发 `server` 或 `panel` 时，不一定要复制 `cep/`
- 想让 Illustrator 识别并加载插件时，需要复制 `cep/` 到上面的扩展目录

### 4. 在 Illustrator 中打开

- 确保已启用 CEP 调试模式
- 打开 Illustrator
- 进入 `Window > Extensions (Legacy)`
- 找到 `Illustrator Helper`

## 开发说明

### Web 预览

如果只调前端页面，可在 [panel](E:/github_project/Illustrator_helper/panel) 下执行：

```powershell
npm run dev
```

但这只是普通浏览器预览，不等同于 CEP 运行环境。

### 当前部署方式

当前仓库还没有“自动复制到 Adobe CEP 扩展目录”的脚本，所以安装到 Illustrator 这一步仍需要你手动复制，或者自己创建目录链接。

### 相关文档

- 总体方案：[docs/mvp-plan.md](E:/github_project/Illustrator_helper/docs/mvp-plan.md)
- CEP 壳说明：[cep/README.md](E:/github_project/Illustrator_helper/cep/README.md)
- 后端说明：[server/README.md](E:/github_project/Illustrator_helper/server/README.md)
