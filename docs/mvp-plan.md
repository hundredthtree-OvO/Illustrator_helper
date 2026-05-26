# Illustrator Helper 路线文档

## 1. 文档目的

这份文档不再只是 MVP 立项说明，而是后续一段时间的主实施路线。

它回答 4 个问题：

1. 这个项目最终要做成什么样。
2. 当前已经验证了什么，下一步该把哪些实验收束成正式能力。
3. `Shortcut / Inspect / Edit / Diagram SVG` 四个能力域分别怎么落地。
4. 接下来按什么顺序推进，避免同时开太多战线。

---

## 2. 产品定位

### 2.1 一句话定位

Illustrator Helper 是一个运行在 Adobe Illustrator 内部的 AI 可视化操作助手：用户通过自然语言、截图和当前文档上下文提问，系统自动判断问题类型，优先给出简洁、可执行、可学习的操作答案，并在安全场景下提供可确认的自动化编辑动作。

### 2.2 顶层形态

产品顶层采用：

- 单聊天入口
- 内部自动 Router
- 尽量不要求用户手动切模式

`Shortcut Tool / Inspect Tool / Edit Tool / Diagram SVG Tool` 是内部能力域，不是默认强制展示给用户的 4 个标签页。

但 `Diagram SVG Tool` 例外：它适合作为一个显式可见的专项入口或选项，放在主聊天界面附近，而不是完全隐在自动 Router 里。原因是它的任务形态、输入材料和输出结果都与普通问答明显不同，更适合让用户明确知道自己正在进入“图转 SVG”工作流。

用户默认体验应该是：

1. 粘贴截图、上传图片或直接提问。
2. 系统自动读取当前 `selection + document metadata`。
3. 系统内部判断应该走哪条能力链路。
4. 界面直接显示最合适的回答格式：
   - 直接快捷键
   - 快捷键优先步骤
   - 简短诊断
   - 待确认动作
   - Diagram 预览结果

### 2.3 核心原则

1. 不让用户频繁切模式。
2. 能本地确定回答的，不优先走模型。
3. 输出优先短、准、可执行，而不是长篇解释。
4. 自动化动作必须白名单化、结构化、可确认。
5. Diagram SVG 必须走确定性渲染，不让模型直接吐最终 SVG。

---

## 3. 当前项目状态

目前项目已经完成了一条可运行的实验链路：

- CEP Panel 可以在 Illustrator 2025 中打开。
- 宿主脚本可以读取当前选区与文档元数据。
- 面板支持文本输入、图片上传、剪贴板图片粘贴。
- 面板会在发送前自动刷新当前 Illustrator 上下文。
- 本地 FastAPI 服务可以接收请求。
- `CodexProvider` 已能处理“文本 + 图片 + 选区/文档上下文”的请求。
- 聊天界面已支持发送后的 `thinking` 占位提示。

这意味着底层验证已经够了，下一阶段不应再把重点放在“能不能接通”，而要放在“如何把它收束成正确的产品能力”。

当前已实现的实验能力，本质上属于：

- `Shortcut Tool`
- `Inspect Tool`

---

## 4. 总体能力域

## 4.1 Shortcut Tool

用途：

- 查快捷键
- 查菜单路径
- 给出快捷键优先的简短操作

目标体验：

- 对简单问题直接答快捷键
- 对复杂问题答“快捷键优先步骤”
- 对截图类问题结合图片理解后再给步骤
- 对无法通过快捷键解决的问题明确说明，并给替代路径

## 4.2 Inspect Tool

用途：

- 读取当前选区
- 读取画板信息
- 读取对象基础属性
- 支撑解释、诊断与后续编辑

目标体验：

- 用户无需懂 Illustrator DOM
- 系统能把当前上下文变成对用户有意义的信息
- 同时给 Router 和 Edit Tool 提供可靠输入

## 4.3 Edit Tool

用途：

- 修改选区大小
- 修改位置
- 做基础对齐
- 在安全场景下执行高频动作

v1 范围固定为：

- `resize_selection`
- `move_selection`
- `align_selection`
- `fit_artboard_to_selection`

颜色修改放到后续，不进入第一阶段。

## 4.4 Diagram SVG Tool

用途：

- 把论文模型图、流程图、系统架构图这类 PNG 图转成结构化 SVG

目标不是“像素还原”，而是：

- 矩形仍然是矩形
- 箭头仍然是箭头
- 文字仍然是可编辑文字
- 模块之间保留结构关系

---

## 5. Router 设计

## 5.1 为什么需要 Router

当前实验链路更像“一个 prompt 包打天下”。

后续如果不加 Router，会出现这些问题：

1. 简单快捷键问题也走重模型，慢且不稳定。
2. 本该直接给结果的问题会被回答得过长。
3. 诊断、快捷键、动作执行、Diagram 识别会混成一类请求。
4. 难以控制是否需要图片、是否需要本地规则库、是否允许提出动作。

因此，后端需要显式增加一个 Router 层。

## 5.2 Router 的最小输出

Router 至少输出：

```json
{
  "route": "shortcut",
  "answer_style": "direct_shortcut",
  "needs_vision": false,
  "can_use_local_knowledge": true
}
```

字段含义：

- `route`
  - `shortcut`
  - `inspect`
  - `edit`
  - `diagram`
- `answer_style`
  - `direct_shortcut`
  - `shortcut_steps`
  - `diagnosis`
  - `action_confirmation`
  - `diagram_preview`
- `needs_vision`
  - 是否必须结合截图
- `can_use_local_knowledge`
  - 是否可直接查本地规则库

## 5.3 路由优先原则

优先级应当是：

1. 能本地规则库回答的快捷键问题，先本地回答。
2. 需要当前选区或对象属性判断的，走 Inspect。
3. 需要执行动作的，走 Edit，并进入确认流。
4. 需要识别图中结构的，走 Diagram。
5. 只有图片理解或复杂解释不可避免时，才显式进入 Vision/Codex 深推理。

## 5.4 Shortcut 路由策略

建议按下面逻辑理解：

| 用户问题类型 | 处理方式 |
| --- | --- |
| “增加画板快捷键是什么？” | 查本地规则库，直接输出 |
| “怎么复制一个矩形？” | 输出快捷键 + 简短步骤 |
| “如何画出这个类似的矩形？” + 截图 | Codex/Vision 分析，输出快捷键优先步骤 |
| “为什么这个对象选不中？” | 输出简短诊断，必要时路由到 Inspect |
| “帮我自动调整画板大小” | 路由到 Edit，给出待确认动作 |

---

## 6. Shortcut Tool 详细方案

## 6.1 目标

Shortcut Tool 要解决的不是“知识问答”，而是“快速告诉用户最短操作路径”。

因此输出必须更简练、更直接、更结构化。

## 6.2 输出原则

### 简单问题

直接输出：

- 快捷键
- 作用
- 必要时给菜单路径

例如：

```text
快捷键：
Shift + O

作用：
切换到画板工具。

菜单路径：
工具栏 > 画板工具
```

### 复杂问题

输出：

- 一组快捷键优先步骤
- 相关快捷键列表
- 不写冗长背景解释

例如：

```text
这个问题不是单一快捷键，建议按下面步骤做：

步骤：
1. 按 M 选择矩形工具
2. 拖出矩形
3. 按 V 切回选择工具
4. 调整填充、描边和圆角
5. 按 I 使用吸管工具吸取参考图样式

相关快捷键：
M：矩形工具
V：选择工具
I：吸管工具
Shift：约束比例
```

### 无法用快捷键解决

必须明确说：

- 这不是单一快捷键问题
- 可以改用菜单路径、选区检查、或进入 Edit 动作确认

## 6.3 响应结构升级

当前只靠 `explanation_steps[]` 不够承载 Shortcut Tool。

统一响应需要升级为可容纳以下字段：

```json
{
  "route": "shortcut",
  "answer_style": "direct_shortcut",
  "shortcut_result": {
    "command_name": "Artboard Tool",
    "keys": "Shift + O",
    "menu_path": "Toolbar > Artboard Tool",
    "available": true,
    "note": null
  },
  "related_shortcuts": [],
  "steps": [],
  "proposed_action": null
}
```

说明：

- `shortcut_result` 用于单命令直答
- `related_shortcuts[]` 用于复杂问题补充
- `steps[]` 用于多步问题
- `proposed_action` 仅在需要进入 Edit 时出现

`PlannerResponse` 可以继续保留，但需要升级，不再只服务旧的 `explanation_steps[]`。

## 6.4 快捷键技术路线

### 推荐结论

快捷键能力不应完全依赖模型临场回答。

推荐采用“三层来源，统一归一化”的方案：

1. 项目内置默认快捷键库
2. 读取用户当前 Illustrator 2025 的 `.kys` 自定义快捷键文件作为覆盖层
3. 用户导入快捷键文本作为手动补充入口

查询优先级固定为：

`用户当前 .kys 覆盖 > 项目内置默认库 > Vision/Codex 补充解释`

### 为什么这样做

因为这类问题本质上是“规则查询”，不是“开放生成”。

如果全交给模型，会带来：

- 回答不简练
- 可能答错快捷键
- 无法准确反映用户自己的自定义快捷键

### `.kys` 路线判断

推荐主路线是：

1. 建一个统一命令标识层，例如 `command_id / display_name / aliases`
2. 内置一份默认快捷键知识库
3. 启动时尝试定位当前 Illustrator 的 `.kys` 文件
4. 把 `.kys` 解析或转换为同一套结构化命令映射
5. 查询时优先使用 `.kys` 覆盖值

### 文本导入路线判断

用户导入快捷键文本不是首选主路线，但值得保留，原因是：

- 它可作为手动补充和调试入口
- 在 `.kys` 解析不稳定或跨版本差异较大时，文本导入是可靠 fallback

因此建议定位为：

- 不是首选运行时来源
- 是辅助导入/校验工具

### 官方依据

- 默认快捷键清单：[Adobe Keyboard Shortcuts](https://helpx.adobe.com/au/illustrator/using/default-keyboard-shortcuts.html)
- 自定义快捷键文件位置说明：[Find custom keyboard shortcut files](https://helpx.adobe.com/ie/illustrator/desktop/get-started/preferences-and-settings/find-custom-keyboard-shortcut-files.html)

---

## 7. Inspect Tool 详细方案

## 7.1 目标

Inspect Tool 不是单纯把 Illustrator 原始 DOM dump 给用户看，而是成为产品级上下文服务。

它要同时服务：

- Router
- Shortcut
- Edit
- 后续诊断类问题

## 7.2 当前阶段策略

当前阶段不强求复杂摘要压缩，但也不应只返回原始数组。

建议同时保留两层：

1. 原始数据
2. 最小摘要

### 原始数据

继续保留：

- `selection.items`
- `document_metadata.artboards`

### 最小摘要

新增：

- 是否有选区
- 对象数量
- 顶层对象类型
- 当前活动画板信息

示意：

```json
{
  "selection_summary": {
    "has_selection": true,
    "item_count": 3,
    "top_level_types": ["GroupItem", "PathItem"]
  }
}
```

## 7.3 当前宿主层基础

当前宿主脚本已经具备：

- `inspectSelectionJSON()`
- `inspectDocumentJSON()`
- `fitArtboardToSelectionJSON()`

因此下一步不需要重做宿主通信，而是在此基础上补齐：

- 更稳定的摘要层
- 后续 Edit 动作需要的结构化参数

---

## 8. Edit Tool 详细方案

## 8.1 目标

Edit Tool 的定位不是开放式 AI 自动化，而是少量确定性、安全、可确认的编辑动作。

这一层要优先解决的，不是“我手动一秒钟也能做掉的微调”，而是：

- 手动做起来重复、繁琐，但规则明确的动作
- 需要参考对象、画板或对齐基准的动作
- 用户能清楚表达目标，但宿主脚本执行比手动更稳、更快的动作

## 8.2 v1 动作白名单

第一阶段只支持：

- `resize_selection`
- `move_selection`
- `align_selection`
- `fit_artboard_to_selection`

但在产品优先级上，四者不应等权看待。

### 更高价值的 v1 场景

优先顺序建议为：

1. `fit_artboard_to_selection`
2. `align_selection`
3. “与参考对象一致”的尺寸调整
4. 一般性的 `move_selection`
5. 一般性的 `resize_selection`

原因是：

- `改小一点 / 放大一点` 这类动作，用户往往手动更快
- `对齐到画板 / 对齐到关键对象 / 与参考对象同宽同高` 这类动作更符合插件价值
- 这类动作更适合被做成确定性 Tool，而不是开放式自然语言微调

### 暂不主打的低价值动作

以下动作可以保留实现，但不应作为 Edit Tool 的核心卖点：

- “改小一点”
- “放大一点”
- “左移一点”
- “颜色浅一点”

它们的问题是：

- 用户自己直接拖拽通常更快
- “一点”这类描述过于模糊
- 很容易进入开放式解释和参数猜测

### 不进入 v1 的内容

- 任意 JSX 执行
- 颜色修改
- 图层重组
- 批量复杂编辑

## 8.3 执行原则

所有动作必须满足：

1. 参数结构化
2. 宿主层二次校验
3. 用户显式确认
4. 执行结果回显到聊天界面

除此之外，Edit Tool 还应遵循 2 个产品原则：

1. 不猜“哪个对象是目标、哪个对象是参考对象”
2. 不把含糊自然语言直接翻成不可逆编辑动作

例如：

```json
{
  "proposed_action": {
    "action_type": "fit_artboard_to_selection",
    "confirm_required": true,
    "reason": "用户要求自动调整画板大小，且当前存在有效选区。",
    "params": {
      "target": "active_selection"
    }
  }
}
```

## 8.4 参考对象机制

这是 Edit Tool 后续设计里的关键机制。

### 为什么需要参考对象机制

很多真正有价值的编辑需求，并不是“单对象自由缩放”，而是：

- 把这个矩形改成和另一个矩形一样宽
- 把这个对象改成和另一个对象一样高
- 把几个对象按某个对象左对齐
- 把这些对象以某个对象为关键对象进行分布

这类请求的共同问题是：

- 用户通常会同时选中多个对象
- 但系统无法安全地从当前选区自动猜出“谁是目标、谁是参考”

因此，不能依赖：

- `selection` 数组顺序
- 最后选中的对象猜测
- 截图里看起来更像主对象的那个

### 推荐方案

推荐增加显式 `reference object` 机制。

交互形态建议为：

1. 用户先选中某个对象
2. 在插件里执行一次“设为参考对象”
3. 插件保存当前参考对象 ID 和基础摘要
4. 用户再选中需要修改的目标对象
5. 再通过聊天发出相对参考对象的编辑请求

例如：

- “把这个矩形改成和参考对象一样高”
- “把这些对象和参考对象左对齐”
- “让当前对象和参考对象一样宽”

### 不推荐的方案

当前阶段不推荐：

- 靠截图猜主对象和参考对象后直接执行
- 靠 `selection` 数组顺序决定目标对象
- 在多对象场景下静默执行编辑

### 参考对象状态

插件内部后续建议维护一份轻量状态：

```json
{
  "reference_object": {
    "id": "uuid-1",
    "typename": "PathItem",
    "bounds": [100, 200, 300, 120],
    "label": "参考对象"
  }
}
```

该状态用于：

- Edit Tool 参数补全
- Router 判断这是“相对参考对象编辑”
- 面板上向用户显示当前是否存在参考对象

## 8.5 后续高价值 Edit 场景

在 `fit_artboard_to_selection` 之后，更值得优先实现的不是更多模糊缩放，而是：

- 对齐到画板中心
- 多对象左/右/上/下对齐
- 多对象水平/垂直分布
- 与参考对象同宽
- 与参考对象同高
- 与参考对象同尺寸

这些动作的共同特点是：

- 价值高
- 歧义少
- 容易做成结构化参数
- 更像插件能力，而不是鼠标替代器

## 8.6 Edit Tool 动作模型

为了避免把所有多对象编辑都错误地设计成“必须参考对象”，Edit Tool 后续应把动作分成 3 种目标模式：

1. `selection_group`
2. `active_artboard`
3. `reference_object`

### `selection_group`

适用于：

- 当前多选对象整体左对齐
- 当前多选对象整体右对齐
- 当前多选对象整体顶对齐
- 当前多选对象整体底对齐
- 当前多选对象水平分布
- 当前多选对象垂直分布

特点：

- 只依赖当前选区
- 不需要额外参考对象
- 最适合作为多对象编辑的默认模式

示意：

```json
{
  "action_type": "align_selection",
  "params": {
    "target": "selection_group",
    "align_mode": "left"
  }
}
```

### `active_artboard`

适用于：

- 对齐到当前画板中心
- 水平居中到当前画板
- 垂直居中到当前画板
- 贴齐当前画板上边/下边/左边/右边

特点：

- 基准不是某个对象，而是当前画板
- 不需要 reference object
- 很适合单对象或多对象整体定位

示意：

```json
{
  "action_type": "align_selection",
  "params": {
    "target": "active_artboard",
    "align_mode": "center"
  }
}
```

### `reference_object`

适用于：

- 让当前对象和参考对象同宽
- 让当前对象和参考对象同高
- 让当前对象和参考对象同尺寸
- 让一组对象相对参考对象左对齐
- 让一组对象以参考对象为关键对象做分布

特点：

- 必须显式指定参考对象
- 不能靠当前选区顺序猜测
- 是后续高价值复杂编辑的关键机制

示意：

```json
{
  "action_type": "match_reference_size",
  "params": {
    "target": "reference_object",
    "reference_id": "uuid-1",
    "match_mode": "width"
  }
}
```

## 8.7 推荐优先级

从实现顺序上，Edit Tool 后续建议按下面优先级推进：

1. `selection_group`
2. `active_artboard`
3. `reference_object`

原因是：

- `selection_group` 最容易落地，也最常用
- `active_artboard` 次之，且规则明确
- `reference_object` 价值很高，但需要额外状态管理和交互设计

这意味着后续最合理的顺序不是先堆更多自由缩放，而是：

1. 多对象对齐
2. 多对象分布
3. 对齐到画板
4. 引入 reference object
5. 再做相对参考对象的同宽/同高/同尺寸

---

## 9. Diagram SVG Tool 详细方案

## 9.1 可行性判断

这条路线可行，但前提是把模型放在“识别结构”的位置，而不是“直接生成 SVG”的位置。

正确链路是：

```text
PNG 架构图
-> Vision/Codex 识别图中结构
-> 输出 Diagram JSON
-> 固定 SVG Renderer 生成 SVG
-> 预览或导出
```

### 为什么可行

因为你的目标不是艺术化重绘，而是结构化转写。

对论文模型图、流程图、系统架构图来说，最有价值的是保留：

- 节点
- 箭头
- 文字
- 相对布局
- 结构关系

这些内容都可以先变成中间层 JSON，再交给确定性渲染器。

## 9.2 v1 范围

第一阶段只做到：

- PNG -> Diagram JSON
- Diagram JSON -> SVG
- SVG 预览与导出

不做：

- 自动导回 Illustrator
- 任意复杂曲线还原
- 各类视觉特效一比一重建

## 9.3 支持目标

v1 重点支持：

- 轴对齐矩形
- 直线/折线箭头
- 可编辑文字
- 模块分组
- 基本布局关系

适用场景：

- 论文模型图
- 流程图
- 系统架构图

## 9.4 Diagram JSON 接口

Diagram JSON 必须是一个正式接口，而不是 prompt 临时约定。

最小结构建议：

```json
{
  "canvas": {
    "width": 1200,
    "height": 800,
    "coordinate_system": "top-left"
  },
  "nodes": [
    {
      "id": "node-1",
      "type": "rect",
      "text": "Encoder",
      "bounds": [100, 120, 220, 70],
      "style": {
        "fill": "#ffffff",
        "stroke": "#222222",
        "stroke_width": 2
      }
    }
  ],
  "edges": [
    {
      "id": "edge-1",
      "from": "node-1",
      "to": "node-2",
      "path_type": "polyline",
      "label": null,
      "arrow_head": "triangle"
    }
  ],
  "groups": []
}
```

说明：

- `nodes[]` 表示模块、文本框、图元
- `edges[]` 表示连接关系
- `groups[]` 表示容器或逻辑分组
- `canvas` 统一坐标系

## 9.5 实现原则

模型只负责：

- 识别图中元素
- 建立关系
- 输出受 schema 约束的 JSON

渲染器负责：

- 生成稳定 SVG
- 保证文字仍为文字
- 保证矩形和箭头仍为基础图元

---

## 10. 系统架构调整

## 10.1 前端

主界面固定为：

- 聊天记录区
- 文本输入框
- 图片粘贴/上传区
- 发送按钮
- `thinking` 状态
- 必要时出现的确认卡片
- 一个显式但不抢主位的 `Diagram SVG` 入口，用于切入专项图转 SVG 工作流

默认不在主界面暴露：

- `Current context`
- 原始 JSON
- Debug 诊断细节

这些留在开发态 `Debug` 中。

## 10.2 宿主层

宿主层继续负责：

- 读取 Illustrator 上下文
- 执行白名单动作
- 返回结构化结果

不负责：

- 路由决策
- 模型推理
- 快捷键知识判断

## 10.3 后端

后端继续保留本地 FastAPI 服务层。

原因：

- 便于封装 Router
- 便于管理本地知识库与 `.kys` 覆盖层
- 便于统一 Codex/Vision 调用
- 便于后续扩成自动拉起本地服务

后续主要新增模块方向：

- Router
- Shortcut 知识库服务
- `.kys` 读取与归一化
- Inspect 上下文整形
- Edit 动作 schema 与验证
- Diagram JSON schema 与 SVG Renderer

---

## 11. 分阶段实施路线

## 阶段一：Shortcut + Inspect 稳定化

目标：

- 把现有实验正式收束成第一批可交付能力

要做的事：

1. 重写响应结构，支持 `shortcut_result / related_shortcuts / steps / proposed_action`
2. 增加 Router
3. 建立默认快捷键知识库
4. 增加 `.kys` 覆盖读取方案
5. 让简单快捷键问题本地直答
6. 给 Inspect 补最小摘要层
7. 优化聊天输出，让结果更短、更工具化

阶段验收：

- 能稳定回答简单快捷键问题
- 能区分“直接快捷键”和“步骤型回答”
- 能读取真实选区与文档信息
- 能对明显诊断类问题避免硬答快捷键

## 阶段二：Edit Tool 闭环

目标：

- 从“会解释”推进到“会解释 + 会安全执行少量动作”

要做的事：

1. 定义 Edit 动作 schema
2. 补 `resize / move / align / fit_artboard` 的宿主能力
3. 增加用户确认卡片
4. 执行后回显结果

阶段验收：

- 用户能收到结构化建议动作
- 用户确认后动作可执行
- 失败时能回显原因

## 阶段三：Diagram JSON + SVG Renderer

目标：

- 做出第一条确定性的图转结构链路

要做的事：

1. 定义 Diagram JSON schema
2. 设计 Vision 提示词与校验流程
3. 实现固定 SVG Renderer
4. 提供 SVG 预览与导出

阶段验收：

- 论文模型图、流程图、系统架构图可生成合法 JSON
- Renderer 产出的 SVG 保留结构图元语义

---

## 12. 测试与验收标准

## 12.1 Shortcut Tool

- 问“增加画板快捷键是什么？”时：
  - 直接走本地规则库
  - 输出 `快捷键 + 作用 + 菜单路径`
  - 不调用 Vision
- 问“怎么复制一个矩形？”时：
  - 输出快捷键优先的简短步骤
  - 列出相关快捷键
- 问“为什么这个对象选不中？”时：
  - 不强行返回快捷键
  - 改为诊断型回答或路由到 Inspect
- 当 `.kys` 中的自定义快捷键覆盖默认值时：
  - 返回结果必须以 `.kys` 为准

## 12.2 Inspect Tool

- 无选区时能稳定返回 `has_selection: false`
- 有选区时能返回真实对象和画板信息
- 最小摘要可被 Router 和 Shortcut 共用

## 12.3 Edit Tool

- 对“帮我自动调整画板大小”这类请求：
  - 返回 `proposed_action`
  - 不静默执行
- 执行动作前：
  - 必须通过参数校验
  - 必须经过用户确认

## 12.4 Diagram SVG Tool

- 输入论文模型图或系统架构图 PNG：
  - 输出合法 `Diagram JSON`
- 用固定 Renderer 生成 SVG 时：
  - 矩形仍是矩形
  - 箭头仍是箭头
  - 文字仍是文字
  - 不是把所有东西都变成单一路径
- 第一阶段只要求 SVG 预览/导出正确
  - 不要求自动导入 Illustrator

---

## 13. 当前默认决策

本路线文档默认以下决策已锁定：

1. 主界面采用单聊天路由，不做默认四模式切换。
2. `Edit Tool` 第一阶段只做尺寸、位置、对齐。
3. `Diagram SVG Tool` 第一阶段只做到 `JSON + SVG 预览/导出`。
4. 现有本地 FastAPI 服务层继续保留。
5. 快捷键能力默认采用“本地知识库 + `.kys` 覆盖 + Vision/Codex 补充解释”。

这些默认值在没有新的高优先级需求前，不再重复讨论。

---

## 14. 参考资料

- [Adobe Keyboard Shortcuts](https://helpx.adobe.com/au/illustrator/using/default-keyboard-shortcuts.html)
- [Find custom keyboard shortcut files](https://helpx.adobe.com/ie/illustrator/desktop/get-started/preferences-and-settings/find-custom-keyboard-shortcut-files.html)
- [Adobe Illustrator Developer](https://developer.adobe.com/illustrator/)
- [Illustrator Scripting Guide / Document](https://ai-scripting.docsforadobe.dev/jsobjref/Document/)
