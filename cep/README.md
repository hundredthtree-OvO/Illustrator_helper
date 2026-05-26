# CEP Extension Shell

这个目录是 Illustrator Helper 最终给 Adobe Illustrator 加载的 CEP 扩展目录。

## 目录说明

- `CSXS/manifest.xml`: CEP 扩展清单
- `host/illustrator_helper.jsx`: 宿主脚本入口
- `ui/`: 面板前端产物

## 本地安装步骤

### 1. 构建 CEP 面板

在 [panel](E:/github_project/Illustrator_helper/panel) 下执行：

```powershell
npm install
npm run build:cep
```

构建后会生成：

- [panel/dist-cep](E:/github_project/Illustrator_helper/panel/dist-cep)

把里面的内容复制到：

- [cep/ui](E:/github_project/Illustrator_helper/cep/ui)

### 2. 复制整个 `cep/` 目录到 Adobe 扩展目录

目标路径示例：

```text
C:\Users\<你的用户名>\AppData\Roaming\Adobe\CEP\extensions\IllustratorHelper
```

注意这里复制的是整个 `cep/` 目录，而不只是 `ui/`。

### 3. 在 Illustrator 中打开

- 确保 CEP 调试模式已开启
- 打开 Illustrator
- 进入 `Window > Extensions (Legacy)`
- 打开 `Illustrator Helper`

## 说明

- `panel/dist-cep/` 是给 CEP 用的构建产物
- 普通网页预览使用的是 `panel/dist/` 或 `npm run dev`
- 如果没有把 `cep/` 放到 Adobe 的 CEP 扩展目录，Illustrator 不会识别这个插件
