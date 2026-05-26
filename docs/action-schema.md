# Illustrator Helper Action Schema

## 1. 文档目的

这份文档记录当前项目中所有“可执行动作”的结构、参数、前置条件、失败行为和安全规则。
它只覆盖**会对 Illustrator 文档产生影响**的动作，不覆盖普通聊天回答、快捷键查询或纯诊断回答。

当前动作分两类：

- `planner action`
  - 从后端 `PlannerResponse.proposed_action` 返回
  - 在聊天里需要用户点击 `确认执行`
- `tool utility`
  - 由显式工具或按钮触发
  - 不通过聊天 action schema，但同样会修改或读取宿主状态

---

## 2. 总体安全规则

所有 `planner action` 必须满足：

1. `action_type` 在白名单中
2. 需要的参数完整
3. 前置条件满足
4. 前端显示确认按钮
5. 用户显式点击确认后才执行

当前白名单动作：

- `fit_artboard_to_selection`
- `resize_selection`
- `align_selection`
- `align_to_reference`
- `distribute_selection`
- `match_reference_size`
- `match_reference_length`
- `match_reference_color`

保留但当前不执行的动作：

- `move_selection`
  - 模型 schema 中保留
  - 当前 CEP 前端执行分发未接入

统一失败策略：

- 参数缺失或非法：不执行
- 宿主返回 `ok: false`：不执行，并回显错误
- 前置条件不满足：路由层优先返回诊断，不应该生成可执行动作

---

## 3. 响应结构

当前统一动作结构：

```json
{
  "action_type": "align_selection",
  "confirm_required": true,
  "reason": "检测到你想让当前多选对象做整组对齐。",
  "params": {
    "target": "selection_group",
    "align_mode": "left"
  }
}
```

字段说明：

- `action_type`
  - 固定动作类型
- `confirm_required`
  - 当前项目中应始终为 `true`
- `reason`
  - 面向用户的简短解释
- `params`
  - 动作参数
  - 前端和宿主层都依赖它

---

## 4. Planner Actions

## 4.1 `fit_artboard_to_selection`

### 用途

- 把当前活动画板适配到当前选区

### 参数

```json
{
  "target": "active_selection"
}
```

### 前置条件

- Illustrator 中存在活动文档
- 当前存在有效选区

### 宿主入口

- [fitArtboardToSelectionJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 调用 `doc.fitArtboardToSelectedArt(activeIndex)`
- 返回：
  - `success`

### 失败行为

- 无活动文档
- 无选区
- 宿主 API 报错

### 安全规则

- 仅作用于当前活动画板
- 不允许静默执行

---

## 4.2 `resize_selection`

### 用途

- 对当前选区整体缩放

### 参数

```json
{
  "scale_percent": 90
}
```

前端兼容的别名参数：

- `scale_percent`
- `percent`
- `scale_factor`
- `ratio`

最终都归一到百分比。

### 前置条件

- 当前存在选区
- 缩放比例大于 0

### 宿主入口

- [resizeSelectionJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 以 `Transformation.CENTER` 为基准整体缩放

### 失败行为

- 无选区
- 比例非法

### 安全规则

- 当前只做整体缩放
- 不做基于自然语言模糊推断的复杂变形

---

## 4.3 `align_selection`

### 用途

- 对当前多选对象做整组对齐

### 参数

```json
{
  "target": "selection_group",
  "align_mode": "left"
}
```

### `align_mode` 允许值

- `left`
- `right`
- `top`
- `bottom`
- `hcenter`
- `vcenter`

### 前置条件

- 当前至少选中 2 个对象
- `align_mode` 必须存在且合法

### 宿主入口

- [alignSelectionJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 读取选区外接范围
- 统一按对应边缘或中心对齐

### 失败行为

- 无选区
- 选中对象少于 2 个
- `align_mode` 缺失或非法

### 安全规则

- 前端不再对缺失 `align_mode` 默认回退成 `left`
- 缺参时动作必须被拦截

---

## 4.4 `align_to_reference`

### 用途

- 让当前选区相对参考对象对齐

### 参数

```json
{
  "target": "reference_object",
  "align_mode": "right"
}
```

### `align_mode` 允许值

- `left`
- `right`
- `top`
- `bottom`
- `hcenter`
- `vcenter`
- `center`

### 前置条件

- 已设置参考对象
- 当前至少选中 1 个目标对象
- `align_mode` 合法

### 宿主入口

- [alignSelectionToReferenceJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 根据参考对象的：
  - `left`
  - `right`
  - `top`
  - `bottom`
  - `centerX`
  - `centerY`
  对目标对象重新定位

### 失败行为

- 未设置参考对象
- 没有选中目标对象
- 参数非法

### 安全规则

- 不允许靠 selection 顺序猜参考对象
- 只能使用显式 `Set reference`

---

## 4.5 `distribute_selection`

### 用途

- 对当前多选对象做等间隔分布

### 参数

```json
{
  "target": "selection_group",
  "distribute_mode": "horizontal_gap"
}
```

### `distribute_mode` 允许值

- `horizontal_gap`
- `vertical_gap`

### 前置条件

- 当前至少选中 3 个对象
- `distribute_mode` 合法

### 宿主入口

- [distributeSelectionJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 保持对象顺序
- 在当前整体范围内重新计算间隔

### 失败行为

- 无选区
- 选区对象少于 3 个
- 参数非法

### 安全规则

- 仅支持基于当前选区整体的水平/垂直等间隔
- 当前不支持“相对参考对象分布”

---

## 4.6 `match_reference_size`

### 用途

- 让当前选区匹配参考对象的外接框尺寸

### 参数

```json
{
  "target": "reference_object",
  "match_mode": "both"
}
```

### `match_mode` 允许值

- `width`
- `height`
- `both`

### 前置条件

- 已设置参考对象
- 当前至少选中 1 个目标对象
- 参考对象不是“简单直线 reference”
- `match_mode` 合法

### 宿主入口

- [matchSelectionToReferenceJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 读取目标对象外接框
- 计算与参考对象宽/高的比例
- 以中心为基准缩放

### 失败行为

- 未设置参考对象
- 没有目标对象
- 参考对象是简单直线
- 宽高为 0 或参数非法

### 安全规则

- 这只是外接框尺寸匹配
- 不是通用“形状几何一致”
- 对直线应改走 `match_reference_length`

---

## 4.7 `match_reference_length`

### 用途

- 让当前直线匹配参考直线的真实长度

### 参数

```json
{
  "target": "reference_object",
  "match_mode": "line_length"
}
```

### 前置条件

- 已设置参考对象
- 参考对象是简单直线
- 目标对象也是简单直线
- 当前至少选中 1 个目标对象

### 简单直线定义

- `PathItem`
- 恰好两个端点
- 两个端点都没有曲线控制柄偏移

### 宿主入口

- [matchSelectionLengthToReferenceJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 成功行为

- 计算参考线真实欧氏长度
- 计算目标线当前长度
- 按比例缩放目标线
- 保持目标线当前方向

### 失败行为

- 未设置参考对象
- 参考对象不是简单直线
- 目标对象不是简单直线
- 长度非法

### 安全规则

- 不支持复杂路径、曲线或普通组对象的“同长度”

---

## 4.8 `match_reference_color`

### 用途

- 让当前选区匹配参考对象的颜色

### 参数

```json
{
  "target": "reference_object",
  "match_mode": "both"
}
```

### `match_mode` 允许值

- `fill`
- `stroke`
- `both`

### 前置条件

- 已设置参考对象
- 当前至少选中 1 个目标对象
- 目标对象支持相应填充或描边属性
- 参考对象具备对应颜色信息

### 宿主入口

- [matchSelectionColorToReferenceJSON](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)

### 当前支持的颜色类型

- `RGBColor`
- `CMYKColor`
- `GrayColor`
- `SpotColor`
- `NoColor`

### 当前不稳定或未专门支持

- 渐变
- 图案
- 更复杂外观样式

### 成功行为

- 参考对象样式信息保存在 `referenceState`
- 将参考对象的：
  - 填充色
  - 描边色
  复制到目标对象

### 失败行为

- 未设置参考对象
- 没有目标对象
- 参考对象没有对应填充或描边
- 颜色类型不支持
- 目标对象不支持填充/描边

### 安全规则

- 当前只匹配颜色，不匹配完整 appearance
- 描边宽度当前只读取，不自动同步

---

## 5. Tool Utility Actions

这些不是聊天里的 `proposed_action`，但同样属于会影响状态或文档的可调用工具。

## 5.1 `setReferenceFromSelectionJSON`

### 用途

- 把当前单选对象设为参考对象

### 前置条件

- 必须且只能选中 1 个对象

### 输出

- `ReferenceMetadata`
  - 几何摘要
  - 直线摘要
  - 填充/描边摘要

### 失败行为

- 多选
- 无选区

---

## 5.2 `clearReferenceJSON`

### 用途

- 清空当前参考对象状态

### 失败行为

- 理论上极少失败

---

## 5.3 `placeFormulaSvgJSON`

### 用途

- 将 Formula Tool 生成的 SVG 写入磁盘并导入 Illustrator

### 输入

- `svgContent`
- `nameHint`

### 行为

- 保存到 [artifacts/formulas](E:\github_project\Illustrator_helper\artifacts\formulas)
- 使用 `groupItems.createFromFile()` 导入
- 放置到当前活动画板附近

### 失败行为

- 文档不存在
- SVG 写入失败
- Illustrator 无法导入该 SVG

### 安全规则

- 仅导入本项目自己生成的公式 SVG

---

## 6. 前端执行规则

前端执行层在 [app.js](E:\github_project\Illustrator_helper\cep\ui\app.js) 中有额外校验：

- `align_selection` / `align_to_reference`
  - 必须有合法 `align_mode`
- `distribute_selection`
  - 必须有合法 `distribute_mode`
- `match_reference_size`
  - 必须有合法 `match_mode`
- `match_reference_color`
  - 必须有合法 `match_mode`

如果缺参：

- 不显示可执行按钮，或
- 点击后直接提示参数不完整，不执行

这条规则的目的，是防止“缺参动作默认回退成左对齐”这类误执行。

