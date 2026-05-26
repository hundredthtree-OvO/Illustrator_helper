# Illustrator Helper Debug Playbook

## 1. 文档目的

这份文档记录当前项目最常见故障的排查流程。
目标不是覆盖所有理论故障，而是让维护者能快速回答：

1. 面板为什么白屏或闪退  
2. 为什么连不上本地后端  
3. 为什么 host 通信失败  
4. 为什么公式 SVG 不能导入 Illustrator  
5. 为什么中文输入法异常

---

## 2. 通用基线

在排查任何问题前，先确认以下基线：

- 当前扩展目录是：
  - `%AppData%\Adobe\CEP\extensions\IllustratorHelper`
- 目录结构至少包含：
  - `CSXS/manifest.xml`
  - `host/illustrator_helper.jsx`
  - `ui/index.html`
- 当前主 UI 实际来自：
  - [cep/ui](E:\github_project\Illustrator_helper\cep\ui)
- 后端项目目录是：
  - [server](E:\github_project\Illustrator_helper\server)

如有修改：

- 修改 `cep/ui` 或 `cep/host` 后，要重新覆盖到 `%AppData%\Adobe\CEP\extensions\IllustratorHelper`
- 修改后端后，要重启 uvicorn

---

## 3. 白屏 / 首次闪退 / 面板无内容

## 3.1 症状

- `Window > Extensions (Legacy)` 能看到插件入口
- 第一次点开闪退
- 第二次点开白屏
- 或只有标题，没有正文内容

## 3.2 先查 `CSXS.12 PlayerDebugMode`

在 PowerShell 执行：

```powershell
reg add "HKCU\Software\Adobe\CSXS.12" /v PlayerDebugMode /t REG_SZ /d 1 /f
reg add "HKCU\Software\Adobe\CSXS.11" /v PlayerDebugMode /t REG_SZ /d 1 /f
reg add "HKCU\Software\Adobe\CSXS.10" /v PlayerDebugMode /t REG_SZ /d 1 /f
reg add "HKCU\Software\Adobe\CSXS.9" /v PlayerDebugMode /t REG_SZ /d 1 /f
```

已确认：

- Illustrator 29.x 这条线里，`CSXS.12` 很关键
- 只设 `11/10/9` 可能不够

执行后：

1. 彻底关闭 Illustrator
2. 重新打开
3. 再打开插件

## 3.3 查扩展目录层级

正确结构应是：

```text
%AppData%\Adobe\CEP\extensions\IllustratorHelper\
  CSXS\manifest.xml
  host\illustrator_helper.jsx
  ui\index.html
```

常见错误：

```text
...extensions\IllustratorHelper\cep\CSXS\manifest.xml
```

如果多包了一层 `cep\`，Illustrator 识别不到。

## 3.4 查 `ui` 产物是否真的存在

至少要有：

- `ui/index.html`
- `ui/styles.css`
- `ui/app.js`

如果 `ui` 为空，或者还是旧文件，先重新覆盖 `cep/` 到扩展目录。

## 3.5 如果仍然白屏

优先判断当前是否已经切回静态 `cep/ui` 主界面：

- 当前项目实际依赖的是静态 `cep/ui`
- 不要误以为 React 开发页自动会进 CEP

---

## 4. 后端不通 / `Failed to fetch`

## 4.1 症状

- 面板里发送问题时报 `Failed to fetch`
- `Request AI plan` 没结果
- `Formula Tool` 预览失败

## 4.2 先确认后端是否在运行

在 [server](E:\github_project\Illustrator_helper\server) 目录执行：

```powershell
cd E:\github_project\Illustrator_helper\server
uv run uvicorn illustrator_helper_server.main:app --app-dir src --reload
```

保持这个终端窗口不要关。

## 4.3 查健康检查

浏览器访问：

- [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)

正常应返回 `status: ok`。

如果打不开：

- uvicorn 没启动
- 端口被占用
- 当前终端已经退出

## 4.4 改过后端代码后必须重启

任何涉及以下文件的修改后，都要重启后端：

- `server/src/illustrator_helper_server/*.py`

特别是：

- 路由逻辑
- Formula Tool 渲染
- Codex provider
- action schema

## 4.5 CORS 问题

如果浏览器或 CEP 面板提示跨域问题：

- 先确认后端当前版本是否包含本地开发用 CORS 配置
- 如果 `/health` 可访问，但面板报 fetch 失败，优先查 `Network` 和错误日志

---

## 5. Host 通信失败

## 5.1 症状

- `Host bridge returned invalid JSON`
- `Could not parse host response`
- `JSON 未定义`
- 读取选区后只看到 mock 数据

## 5.2 先看错误信息属于哪一类

### 类型 A：`JSON 未定义`

说明：

- ExtendScript 环境不能用原生 `JSON.stringify`

当前正确状态：

- host 脚本应使用自定义 `serialize()` / `makeResult()`

处理：

- 确认扩展目录里的是最新 [illustrator_helper.jsx](E:\github_project\Illustrator_helper\cep\host\illustrator_helper.jsx)
- 重新覆盖 `%AppData%\Adobe\CEP\extensions\IllustratorHelper`

### 类型 B：拿到 mock 数据，而不是真实 Illustrator 数据

说明：

- 面板 fallback 逻辑在生效
- 真正的 host 脚本没加载或 evalScript 没打通

处理：

1. 确认扩展目录里的 `host/illustrator_helper.jsx` 是最新自包含脚本
2. 确认 CEP 安装目录没有旧版 host
3. 重启 Illustrator 后重试

### 类型 C：`No active Illustrator document`

说明：

- 当前没有打开文档

处理：

- 先在 Illustrator 中打开或新建文档，再测试

## 5.3 选区读不到但文档正常

先确认：

- 是否真的选中了对象
- 是否在隔离模式
- 是否目标图层被锁定或隐藏

---

## 6. SVG 导入失败

## 6.1 症状

- Formula Tool 预览正常
- 点 `Insert into Illustrator` 报：
  - “无法置入的格式”
  - 链接面板提示文件缺失或已更改

## 6.2 当前已确认的正确导入方式

不要使用：

- `placedItems.add()` 作为公式 SVG 的主导入路径

当前主路线是：

- `groupItems.createFromFile(file)`

原因：

- `placedItems.add()` 更像链接式置入
- 对 SVG 不稳定，容易触发“链接”问题

## 6.3 先查 SVG 文件是否真的存在

公式导入前的文件默认落在：

- [artifacts/formulas](E:\github_project\Illustrator_helper\artifacts\formulas)

检查：

- 点击插入后，目录里是否出现 `ih_formula_*.svg`

如果没有：

- host 写文件失败
- 路径权限问题

## 6.4 如果文件存在但仍导不进 Illustrator

优先排查：

1. 当前扩展目录里的 host 是否还是旧版
2. SVG 内容是否被破坏
3. Illustrator 是否对当前导入方式报宿主异常

必要时：

- 先手动用 Illustrator 打开该 SVG
- 判断是文件内容问题，还是 host 导入问题

---

## 7. 中文输入异常

## 7.1 典型症状

- 中文输入法候选框跑到窗口左上角
- 输入过程中突然无法继续输入中文
- 甚至英文也受影响
- 只能关闭重开面板

## 7.2 先明确现实约束

这类问题的根因主要在：

- CEP 宿主
- 旧 CEF
- Illustrator 与中文 IME 的交互

因此：

- 可以缓解
- 不保证彻底修复

## 7.3 当前项目的处理原则

- 继续使用原生 `textarea`
- 避免 `contenteditable`
- 避免自动焦点抢夺
- 保持输入区布局简单稳定
- 提供 `Reset input` 作为恢复手段

## 7.4 `Reset input` 当前用途

`Reset input` 的目标不是清空内容，而是：

- 尝试重建输入框状态
- 尝试让卡住的 IME 恢复

如果点了没有变化：

1. 确认扩展目录是否已更新
2. 彻底重启 Illustrator
3. 再次测试

## 7.5 候选框在左上角能不能彻底修好

当前结论：

- 很难保证彻底修好
- 只能通过更简单的输入区继续缓解

换句话说：

- 重点目标应放在“不闪烁”“不失焦”“不完全卡死”
- 而不是承诺候选框位置完全像现代浏览器一样

---

## 8. Action 执行异常

## 8.1 症状

- 提示动作支持，但执行结果不对
- 或动作执行成了错误方向

## 8.2 先查动作参数是否完整

当前前端和后端都要求：

- `align_selection` / `align_to_reference` 必须有 `align_mode`
- `distribute_selection` 必须有 `distribute_mode`
- `match_reference_size` 必须有 `match_mode`
- `match_reference_color` 必须有 `match_mode`

如果参数不完整：

- 当前设计应直接拦截，不执行

## 8.3 如果仍然执行错

排查顺序：

1. 查后端返回的 `proposed_action`
2. 看 `params` 是否正确
3. 看前端 `Last action`
4. 再看宿主执行函数是否按该参数执行

---

## 9. 参考对象相关问题

## 9.1 症状

- 提示需要参考对象
- 明明设置了 reference，但动作仍不执行

## 9.2 先查 reference 状态

在面板中看：

- `Reference pill`
- `Debug > Current context > referenceMetadata`

需要确认：

- `is_set: true`
- 几何信息是否存在
- 颜色信息是否存在

## 9.3 颜色匹配为什么失败

当前颜色匹配失败常见原因：

- 参考对象没有填充色
- 参考对象没有描边色
- 目标对象不支持填充或描边
- 颜色类型不在当前支持范围

---

## 10. 维护建议

每次排查前，先做这 3 步：

1. 确认改的是前端、后端还是 host
2. 只重启必要的那一层
3. 优先在 `Debug` 面板看：
   - `Runtime status`
   - `Current context`
   - `Last action`
   - `Error log`

通用重启规则：

- 改 `server/`：
  - 重启 uvicorn
- 改 `cep/ui/` 或 `cep/host/`：
  - 重新覆盖扩展目录
  - 重启 Illustrator

