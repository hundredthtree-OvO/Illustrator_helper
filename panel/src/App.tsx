import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent } from "react";
import { requestFormulaRender, requestPlan } from "./lib/api";
import {
  clearReference,
  executeProposedAction,
  getReference,
  inspectDocument,
  inspectSelection,
  insertFormulaSvg,
  setReferenceFromSelection,
} from "./lib/hostBridge";
import type {
  DocumentMetadata,
  FormulaRenderResponse,
  FormulaStyle,
  PlannerResponse,
  ProposedAction,
  ReferenceMetadata,
  ScreenshotInput,
  SelectionMetadata,
} from "./types";

type ToolMode = "general" | "shortcut";

type ChatAttachment = {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  text?: string;
  steps?: string[];
  route?: string;
  provider?: string;
  action?: ProposedAction | null;
  attachments?: ChatAttachment[];
};

const initialPrompt = "如何把两个矩形重叠部分的线去掉？";

const emptyReference: ReferenceMetadata = {
  is_set: false,
  typename: null,
  layer_name: null,
  width: null,
  height: null,
  is_straight_line: false,
  line_length: null,
  filled: null,
  stroked: null,
  fill_color: null,
  stroke_color: null,
  stroke_width: null,
  source_document_name: null,
};

const formulaStyleOptions: Array<{ value: FormulaStyle; label: string }> = [
  { value: "paper_serif", label: "Paper" },
  { value: "sans", label: "Sans" },
  { value: "compact", label: "Compact" },
];

function createId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatStreamRef = useRef<HTMLDivElement | null>(null);

  const [prompt, setPrompt] = useState(initialPrompt);
  const [toolMode, setToolMode] = useState<ToolMode>("general");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [selection, setSelection] = useState<SelectionMetadata | null>(null);
  const [documentMetadata, setDocumentMetadata] = useState<DocumentMetadata | null>(null);
  const [referenceMetadata, setReferenceMetadata] = useState<ReferenceMetadata>(emptyReference);
  const [status, setStatus] = useState<string>("正在连接 Illustrator 上下文…");
  const [error, setError] = useState<string | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [refreshingContext, setRefreshingContext] = useState(false);
  const [settingReference, setSettingReference] = useState(false);
  const [executingAction, setExecutingAction] = useState(false);
  const [isFormulaOpen, setIsFormulaOpen] = useState(false);
  const [formulaInput, setFormulaInput] = useState("\\frac{a}{b}");
  const [formulaStyle, setFormulaStyle] = useState<FormulaStyle>("paper_serif");
  const [formulaResult, setFormulaResult] = useState<FormulaRenderResponse | null>(null);
  const [renderingFormula, setRenderingFormula] = useState(false);
  const [insertingFormula, setInsertingFormula] = useState(false);

  useEffect(() => {
    void refreshContext();
  }, []);

  useEffect(() => {
    const container = chatStreamRef.current;
    if (!container) {
      return;
    }
    container.scrollTop = container.scrollHeight;
  }, [messages]);

  async function loadAttachments(files: File[]) {
    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    if (!imageFiles.length) {
      return;
    }

    const loaded = await Promise.all(
      imageFiles.map(async (file) => ({
        id: createId(),
        name: file.name || "image",
        mimeType: file.type || "image/png",
        dataUrl: await fileToDataUrl(file),
      })),
    );

    setPendingAttachments((current) => [...current, ...loaded]);
  }

  async function refreshContext() {
    setRefreshingContext(true);
    setError(null);
    try {
      const [selectionData, documentData, referenceData] = await Promise.all([
        inspectSelection(),
        inspectDocument(),
        getReference(),
      ]);
      setSelection(selectionData);
      setDocumentMetadata(documentData);
      setReferenceMetadata(referenceData);
      setStatus("上下文已更新");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh context.");
      setStatus("上下文刷新失败");
    } finally {
      setRefreshingContext(false);
    }
  }

  function handleNewConversation() {
    setMessages([]);
    setPrompt("");
    setPendingAttachments([]);
    setError(null);
    setToolMode("general");
    setStatus("已开启新对话");
  }

  async function syncContextForSend() {
    try {
      const [selectionData, documentData, referenceData] = await Promise.all([
        inspectSelection(),
        inspectDocument(),
        getReference(),
      ]);
      setSelection(selectionData);
      setDocumentMetadata(documentData);
      setReferenceMetadata(referenceData);
      setStatus("已自动同步当前上下文");
      return {
        selectionData,
        documentData,
        referenceData,
      };
    } catch (err) {
      setMessages((current) => [
        ...current,
        {
          id: createId(),
          role: "system",
          text: "这次发送前没有成功同步 Illustrator 上下文，已继续使用上次可用的上下文。",
        },
      ]);
      setStatus("上下文同步失败，已回退到上次上下文");
      if (err instanceof Error) {
        setError(err.message);
      }
      return {
        selectionData: selection,
        documentData: documentMetadata,
        referenceData: referenceMetadata,
      };
    }
  }

  async function handlePlan() {
    const trimmed = prompt.trim();
    if (!trimmed && !pendingAttachments.length) {
      setError("请先输入问题或粘贴一张图片。");
      return;
    }

    const submittedAttachments = [...pendingAttachments];
    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      text: trimmed,
      attachments: submittedAttachments,
    };

    setMessages((current) => [...current, userMessage]);
    setPrompt("");
    setPendingAttachments([]);
    setLoadingPlan(true);
    setError(null);
    setStatus("发送前正在同步 Illustrator 上下文…");

    try {
      const { selectionData, documentData, referenceData } = await syncContextForSend();
      setStatus(toolMode === "shortcut" ? "正在查询快捷键…" : "正在请求回答…");

      const data = await requestPlan({
        userPrompt: trimmed,
        toolMode: toolMode === "shortcut" ? "shortcut" : null,
        screenshots: submittedAttachments.map(
          (attachment): ScreenshotInput => ({
            type: "uploaded",
            name: attachment.name,
            mime_type: attachment.mimeType,
            data: attachment.dataUrl,
          }),
        ),
        selectionMetadata: selectionData,
        documentMetadata: documentData,
        referenceMetadata: referenceData,
      });

      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        text: data.explanation_steps[0],
        steps: data.explanation_steps,
        route: data.route,
        provider: data.provider,
        action: data.proposed_action,
      };

      setMessages((current) => [...current, assistantMessage]);
      setStatus("已返回结果");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to request plan.";
      setError(message);
      setMessages((current) => [
        ...current,
        {
          id: createId(),
          role: "system",
          text: message,
        },
      ]);
      setStatus("请求失败");
    } finally {
      setLoadingPlan(false);
    }
  }

  async function handleSetReference() {
    setSettingReference(true);
    setError(null);
    try {
      const reference = await setReferenceFromSelection();
      setReferenceMetadata(reference);
      setStatus("参考对象已设置");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set reference.");
      setStatus("设置参考对象失败");
    } finally {
      setSettingReference(false);
    }
  }

  async function handleClearReference() {
    setSettingReference(true);
    setError(null);
    try {
      const reference = await clearReference();
      setReferenceMetadata({ ...emptyReference, ...reference });
      setStatus("参考对象已清除");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear reference.");
      setStatus("清除参考对象失败");
    } finally {
      setSettingReference(false);
    }
  }

  async function handleExecuteAction(action: ProposedAction) {
    setExecutingAction(true);
    setError(null);
    setStatus("正在执行 Illustrator 动作…");
    try {
      await executeProposedAction(action);
      await refreshContext();
      setMessages((current) => [
        ...current,
        {
          id: createId(),
          role: "system",
          text: `已执行动作：${action.action_type}`,
        },
      ]);
      setStatus("动作执行完成");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to execute action.");
      setStatus("动作执行失败");
    } finally {
      setExecutingAction(false);
    }
  }

  async function handleRenderFormula() {
    const latex = formulaInput.trim();
    if (!latex) {
      setError("请先输入 LaTeX 公式。");
      return;
    }

    setRenderingFormula(true);
    setError(null);
    setStatus("正在渲染公式…");
    try {
      const result = await requestFormulaRender({
        latex,
        style: formulaStyle,
      });
      setFormulaResult(result);
      setStatus("公式已渲染");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to render formula.");
      setStatus("公式渲染失败");
    } finally {
      setRenderingFormula(false);
    }
  }

  async function handleInsertFormula() {
    if (!formulaResult) {
      setError("请先渲染公式。");
      return;
    }

    setInsertingFormula(true);
    setError(null);
    setStatus("正在插入 Illustrator…");
    try {
      await insertFormulaSvg(formulaResult.svg, formulaResult.latex);
      setMessages((current) => [
        ...current,
        {
          id: createId(),
          role: "system",
          text: "公式已插入 Illustrator。",
        },
      ]);
      setStatus("公式已插入 Illustrator");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to insert formula.");
      setStatus("插入公式失败");
    } finally {
      setInsertingFormula(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (!files.length) {
      return;
    }
    try {
      await loadAttachments(files);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load images.");
    } finally {
      event.target.value = "";
    }
  }

  async function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const imageItems = Array.from(event.clipboardData.items).filter((item) => item.type.startsWith("image/"));
    if (!imageItems.length) {
      return;
    }

    event.preventDefault();

    const files = imageItems
      .map((item) => item.getAsFile())
      .filter((file): file is File => file instanceof File);

    if (!files.length) {
      return;
    }

    try {
      await loadAttachments(files);
      setStatus("已添加图片附件");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to paste image.");
    }
  }

  function removePendingAttachment(id: string) {
    setPendingAttachments((current) => current.filter((attachment) => attachment.id !== id));
  }

  const selectionCount = selection?.items?.length ?? (selection?.has_selection ? 1 : 0);
  const referenceLabel = referenceMetadata.is_set
    ? `参考: ${referenceMetadata.typename || "对象"}`
    : "参考未设置";

  return (
    <main className="app-shell">
      <section className="workspace-shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Illustrator Helper</p>
            <h1 className="panel-title">对话面板</h1>
          </div>
          <div className="topbar-actions">
            <button type="button" className="ghost-button" onClick={() => setIsFormulaOpen((value) => !value)}>
              {isFormulaOpen ? "收起公式" : "公式"}
            </button>
            <button type="button" className="ghost-button" onClick={handleNewConversation}>
              新对话
            </button>
            <button type="button" className="ghost-button" onClick={handleSetReference} disabled={settingReference}>
              设为参考
            </button>
            <button type="button" className="ghost-button" onClick={handleClearReference} disabled={settingReference}>
              清除参考
            </button>
          </div>
        </header>

        <div className="status-bar">
          <div className="mode-switcher" role="tablist" aria-label="工具模式">
            <button
              type="button"
              className={toolMode === "general" ? "mode-toggle is-active" : "mode-toggle"}
              onClick={() => setToolMode("general")}
            >
              普通
            </button>
            <button
              type="button"
              className={toolMode === "shortcut" ? "mode-toggle is-active" : "mode-toggle"}
              onClick={() => setToolMode("shortcut")}
            >
              快捷键
            </button>
          </div>
          <div className="pill-row">
            <span className="info-pill">{selectionCount > 0 ? `已选 ${selectionCount} 个对象` : "当前无选区"}</span>
            <span className={referenceMetadata.is_set ? "info-pill is-active" : "info-pill"}>{referenceLabel}</span>
            <span className="info-pill muted-pill">发送时自动同步上下文</span>
          </div>
        </div>

        <section className="chat-card">
          <div ref={chatStreamRef} className="chat-stream">
            {!messages.length ? (
              <article className="message-row is-system">
                <div className="message-bubble is-soft">
                  <div className="message-meta">系统</div>
                  <p>支持直接提问、粘贴截图到输入框，或用上传按钮添加图片。历史消息会保留在当前会话中。</p>
                </div>
              </article>
            ) : null}

            {messages.map((message) => (
              <article
                key={message.id}
                className={
                  message.role === "user"
                    ? "message-row is-user"
                    : message.role === "assistant"
                      ? "message-row is-assistant"
                      : "message-row is-system"
                }
              >
                <div className={message.role === "system" ? "message-bubble is-soft" : "message-bubble"}>
                  <div className="message-meta">
                    {message.role === "user" ? "你" : message.role === "assistant" ? "Codex" : "系统"}
                    {message.route ? <span className="bubble-tag">{message.route}</span> : null}
                  </div>

                  {message.text ? <p>{message.text}</p> : null}

                  {message.attachments?.length ? (
                    <div className="attachment-grid">
                      {message.attachments.map((attachment) => (
                        <figure key={attachment.id} className="attachment-card">
                          <img src={attachment.dataUrl} alt={attachment.name} />
                        </figure>
                      ))}
                    </div>
                  ) : null}

                  {message.steps?.length ? (
                    <ol className="steps">
                      {message.steps.map((step, index) => (
                        <li key={`${message.id}-${index}`}>{step}</li>
                      ))}
                    </ol>
                  ) : null}

                  {message.provider ? <p className="assistant-provider">来源：{message.provider}</p> : null}

                  {message.action ? (
                    <div className="action-card">
                      <p className="action-title">建议动作</p>
                      <p className="action-reason">{message.action.reason}</p>
                      <pre>{JSON.stringify(message.action.params, null, 2)}</pre>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => void handleExecuteAction(message.action as ProposedAction)}
                        disabled={executingAction}
                      >
                        {executingAction ? "执行中…" : "确认并执行"}
                      </button>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}

            {error ? (
              <article className="message-row is-system">
                <div className="message-bubble is-error">
                  <div className="message-meta">错误</div>
                  <p>{error}</p>
                </div>
              </article>
            ) : null}
          </div>

          {isFormulaOpen ? (
            <section className="formula-drawer">
              <div className="formula-header">
                <div>
                  <h2>公式工具</h2>
                  <p className="muted">渲染 LaTeX 预览后，可直接插入到 Illustrator 当前画板。</p>
                </div>
              </div>
              <textarea
                className="formula-input"
                value={formulaInput}
                onChange={(event) => setFormulaInput(event.target.value)}
                placeholder="输入 LaTeX，例如 \frac{a}{b}"
              />
              <div className="formula-style-row">
                {formulaStyleOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={formulaStyle === option.value ? "formula-style-chip is-active" : "formula-style-chip"}
                    onClick={() => setFormulaStyle(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="formula-actions">
                <button type="button" className="ghost-button" onClick={handleRenderFormula} disabled={renderingFormula}>
                  {renderingFormula ? "渲染中…" : "渲染预览"}
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleInsertFormula}
                  disabled={!formulaResult || insertingFormula}
                >
                  {insertingFormula ? "插入中…" : "插入 Illustrator"}
                </button>
              </div>
              <div className="formula-preview-box">
                {formulaResult ? (
                  <img className="formula-preview-image" src={formulaResult.preview_data_url} alt="公式预览" />
                ) : (
                  <p className="muted">渲染后这里会显示公式预览。</p>
                )}
              </div>
            </section>
          ) : null}

          <div className="composer">
            {pendingAttachments.length ? (
              <div className="pending-attachments">
                {pendingAttachments.map((attachment) => (
                  <div key={attachment.id} className="pending-attachment">
                    <img src={attachment.dataUrl} alt={attachment.name} />
                    <button type="button" className="attachment-remove" onClick={() => removePendingAttachment(attachment.id)}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <textarea
              className="composer-input"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onPaste={(event) => void handlePaste(event)}
              placeholder={toolMode === "shortcut" ? "例如：矩形工具的快捷键是什么？" : "输入你的 Illustrator 问题，或直接 Ctrl+V 粘贴截图"}
            />

            <div className="composer-actions">
              <div className="composer-side-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(event) => void handleFileChange(event)}
                />
                <button type="button" className="ghost-button" onClick={() => fileInputRef.current?.click()}>
                  添加图片
                </button>
                <span className="composer-hint">{status}</span>
              </div>

              <button type="button" className="primary-button" onClick={() => void handlePlan()} disabled={loadingPlan}>
                {loadingPlan ? "发送中…" : "发送"}
              </button>
            </div>
          </div>
        </section>

        <details className="context-panel">
          <summary>上下文详情</summary>
          <div className="context-grid">
            <div className="context-block">
              <h3>Selection</h3>
              <pre>{JSON.stringify(selection, null, 2)}</pre>
            </div>
            <div className="context-block">
              <h3>Document</h3>
              <pre>{JSON.stringify(documentMetadata, null, 2)}</pre>
            </div>
            <div className="context-block">
              <h3>Reference</h3>
              <pre>{JSON.stringify(referenceMetadata, null, 2)}</pre>
            </div>
          </div>
        </details>
      </section>
    </main>
  );
}
