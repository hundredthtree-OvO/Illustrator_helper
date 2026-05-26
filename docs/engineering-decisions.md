# Illustrator Helper Engineering Decisions

## 1. 文档目的

这份文档记录当前项目已经确认、并且后续开发默认遵守的工程决策。
它回答的不是“理论上还能怎么做”，而是“目前项目为什么这样做，以及哪些事情暂时不做”。

---

## 2. 宿主与插件路线

### 2.1 选择 CEP，而不是 UXP

当前主路线是：

- Illustrator `CEP Panel`
- `CSInterface`
- `ExtendScript / JSX`
- 本地或远端 AI 服务

已确认原因：

- 当前 Illustrator 第三方插件开发，CEP 路线更稳、更可验证。
- 现阶段目标是做一个可运行的内嵌面板，而不是押注尚不稳定的宿主新能力。
- 现有宿主通信、选区读取、画板操作、SVG 导入都已经在 CEP 路线上打通。

结论：

- MVP 和当前产品演进继续基于 CEP。
- `UXP` 暂不作为主路线，也不作为当前重构目标。

### 2.2 CEP 调试模式是必需前置条件

Illustrator 29.x 当前已知需要启用：

- `HKCU\Software\Adobe\CSXS.12\PlayerDebugMode = 1`

项目中已经验证过：

- 只设 `CSXS.11/10/9` 不够。
- 补上 `CSXS.12` 后，面板才能从“第一次闪退、第二次白屏”变成可正常显示。

结论：

- `CSXS.12 PlayerDebugMode` 是当前开发环境必备配置。
- 这不是可选优化项，而是排障基线。

---

## 3. 前端交付形态

### 3.1 CEP 运行中的主 UI 采用静态 `cep/ui`

当前真正跑在 Illustrator 里的主界面是：

- [cep/ui/index.html](E:\github_project\Illustrator_helper\cep\ui\index.html)
- [cep/ui/styles.css](E:\github_project\Illustrator_helper\cep\ui\styles.css)
- [cep/ui/app.js](E:\github_project\Illustrator_helper\cep\ui\app.js)

不是当前 React/Vite 开发页面直接进 CEP。

原因：

- CEP 宿主环境偏旧，对现代模块脚本和构建产物兼容性差。
- 早期已经验证过，直接使用现代模块风格容易白屏或闪退。
- 静态 `cep/ui` 这条线是当前已稳定跑通的产品主界面。

结论：

- 当前 CEP 主面板以静态页面为准。
- `panel/` 可以继续用于开发和实验，但 CEP 交付物以 `cep/ui` 为准。

### 3.2 不把 CEP 当现代浏览器环境对待

已经确认的现实：

- 它不是现代 Chrome。
- 它对输入法、焦点、模块脚本、复杂前端行为都更脆弱。
- 不能指望通过“升级前端框架”直接获得现代 WebView 体验。

结论：

- 输入区、工具面板、调试面板都优先采用保守实现。
- 少动态布局、少自动焦点切换、少复杂富文本行为。

---

## 4. 宿主脚本决策

### 4.1 ExtendScript 侧不能依赖原生 JSON

项目里已经验证过：

- 某些 ExtendScript 环境里 `JSON.stringify` 不可用。
- 早期曾出现 `JSON 未定义`，导致 host 返回无法解析。

当前做法：

- 在 [illustrator_helper.jsx](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx) 中使用手写 `serialize()` / `makeResult()` 返回 JSON 字符串。

结论：

- 宿主层返回值必须继续走自定义 JSON 序列化。
- 不要把宿主脚本改回直接依赖 `JSON.stringify`。

### 4.2 CEP 安装目录中的 host 必须是自包含脚本

已经踩过的坑：

- 安装到 `%AppData%\Adobe\CEP\extensions\...` 后，相对 `#include` 容易失效。
- 失效后会出现 panel 看起来正常，但 host API 实际没加载。

当前做法：

- [cep/host/illustrator_helper.jsx](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx) 采用自包含脚本。
- 同步复制到 [host/illustrator_helper.jsx](E:\github_project\Illustrator_helper\host\illustrator_helper.jsx) 作为工作区镜像。

结论：

- CEP 安装版 host 脚本必须保持自包含。
- 不再依赖安装后路径下的相对 include。

---

## 5. AI 与服务层决策

### 5.1 保留本地 FastAPI 服务层

当前架构：

- CEP 面板不直接调用模型。
- CEP 面板请求本地 FastAPI。
- FastAPI 再走 `CodexProvider` 或本地规则层。

原因：

- 更容易控制鉴权。
- 更容易做 Router、本地规则、白名单动作、结构化输出。
- 更容易处理截图、多模态和后续工具扩展。

结论：

- 当前不做“前端直连模型”的主路线切换。
- 本地服务层继续保留。

### 5.2 Codex 的职责是“理解并归一化”，不是直接执行

当前确认的分工：

- 本地规则优先处理高确定性问题。
- Codex 用于：
  - 开放式解释
  - 图片理解
  - 自然语言泛化到固定动作参数
- 真正执行仍然只能走本地白名单动作。

结论：

- 不允许模型直接生成任意 JSX 执行。
- 模型最多输出固定 `action_type + params`。

### 5.3 本地规则库优先于 Codex 回答快捷键

当前 Shortcut Tool 路线：

- 本地快捷键知识库优先
- alias 归一化
- 动作词 + 对象词组合匹配
- 命不中才考虑 Codex fallback

结论：

- 快捷键问题本质是规则查询，不是开放生成。
- 后续补库优先于让模型兜底。

---

## 6. 路由与动作决策

### 6.1 顶层产品模型是“单聊天入口 + 内部 Router”

当前已经确定：

- 主界面不默认做四模式切换。
- `Shortcut / Inspect / Edit / Diagram SVG` 是内部能力域。
- `Formula Tool`、`Shortcut Tool`、后续 `Diagram SVG Tool` 可以作为显式入口挂在 `+` 菜单下。

结论：

- 默认用户体验仍然是聊天式。
- 只有专项工具才显式露出面板。

### 6.2 Edit Tool 必须白名单化

当前可执行编辑动作都要满足：

- `action_type` 在白名单内
- 参数完整
- 前置条件满足
- 用户手动确认

已经确认的安全规则：

- 缺少 `align_mode / distribute_mode / match_mode` 的动作不执行。
- 不再允许前端把缺参动作默认回退成 `left`。

结论：

- “猜测后执行”是禁止的。
- 参数不完整优先停住，而不是尝试容错执行。

### 6.3 Reference Object 是 Edit Tool 的核心机制之一

当前已经确认：

- 多对象编辑不总是需要 reference object。
- 但相对另一个对象的：
  - 同宽
  - 同高
  - 同尺寸
  - 同长度
  - 同颜色
  - 相对对齐
  都必须建立 reference object 机制。

结论：

- 不允许靠 selection 顺序去猜哪个是参考对象。
- 参考对象必须显式设置。

---

## 7. Formula Tool 决策

### 7.1 Formula Tool 是显式工具，不是聊天隐式能力

当前产品设计：

- `Formula Tool` 挂在 `+` 菜单里
- 工作流是：
  - 输入 LaTeX
  - 选择样式
  - 预览
  - 插入 Illustrator

结论：

- Formula Tool 继续保持显式工具入口。

### 7.2 Phase 1 路线是 `LaTeX -> SVG -> Illustrator`

当前已经确认：

- 不尝试把 LaTeX 公式变成 Illustrator 原生可编辑数学文本。
- 当前可行且稳定的路线是：
  - `matplotlib mathtext`
  - 输出 SVG
  - 再导入 Illustrator

结论：

- 这是视觉正确优先的方案。
- 暂不追求原生数学对象编辑。

### 7.3 公式文件插入时保存到项目目录

当前导入前的 SVG 产物会保存到：

- [artifacts/formulas](E:\github_project\Illustrator_helper\artifacts\formulas)

不是系统临时目录。

原因：

- 便于追踪、复用、调试和导出。

### 7.4 公式 SVG 导入方式采用 `createFromFile`

已经确认：

- `placedItems.add()` 走链接式置入时，SVG 容易报“无法置入的格式”或触发链接面板问题。
- 当前改用 `groupItems.createFromFile()` 导入更稳。

结论：

- Formula Tool 插入 Illustrator 时继续使用 `createFromFile()`。

---

## 8. 输入体验决策

### 8.1 继续使用原生 `textarea`

已经验证过：

- `contenteditable` 更容易和中文输入法冲突。
- `textarea` 更稳，虽然仍受 CEP/IME 环境限制。

结论：

- 主聊天输入框继续使用原生 `textarea`。

### 8.2 中文输入问题只能缓解，不能承诺根治

当前已知现实：

- 候选框跑到左上角是 CEP/旧 CEF + IME 的典型现象。
- 这不完全受业务代码控制。

当前策略：

- 保持输入区尽量简单
- 避免自动抢焦点
- 提供 `Reset input` 作为恢复手段

结论：

- 输入法问题按“宿主兼容性缓解”处理。
- 不承诺通过项目代码完全修复候选框位置。

---

## 9. 未来暂不做的事项

当前明确不作为主线的方向：

- 迁移到 UXP 主路线
- 让模型直接生成并执行任意 JSX
- 依赖现代浏览器特性重做 CEP 主面板
- 公式原生可编辑数学对象
- Diagram SVG 直接让模型吐最终 SVG
- 通过无限扩充规则词表解决所有自然语言泛化

---

## 10. 维护原则

后续新增功能时，优先检查是否违反下列约束：

1. 是否仍然运行在 CEP 的保守兼容前提下  
2. 是否仍然通过本地白名单动作执行  
3. 是否把 Codex 限定在“理解/归一化”而不是“直接执行”  
4. 是否保证参数不完整时不执行  
5. 是否优先复用已有静态 `cep/ui` 主界面，而不是重新引入不稳定构建路径

