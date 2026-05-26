# Host

这里放 Illustrator 宿主脚本，也就是通过 `CSInterface.evalScript()` 被面板调用的 `JSX / ExtendScript` 文件。

当前优先级：

1. `inspectSelectionJSON()`
2. `captureCanvasJSON()`
3. `fitArtboardToSelectionJSON()`

约束：

- 所有对外暴露的方法统一返回 JSON 字符串
- 面板不直接执行脚本片段，只调用固定函数名
- 执行层保持白名单，不接受 AI 生成代码

