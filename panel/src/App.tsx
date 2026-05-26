import { useState } from "react";
import { requestPlan } from "./lib/api";
import { inspectSelection } from "./lib/hostBridge";
import type { DocumentMetadata, PlannerResponse, SelectionMetadata } from "./types";

const initialPrompt = "这个框怎么用快捷键拉伸？";

const mockDocument: DocumentMetadata = {
  document_name: "demo.ai",
  active_artboard_index: 0,
  artboards: [{ index: 0, rect: [0, 800, 1200, 0] }],
};

export default function App() {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [selection, setSelection] = useState<SelectionMetadata | null>(null);
  const [documentMetadata] = useState<DocumentMetadata | null>(mockDocument);
  const [response, setResponse] = useState<PlannerResponse | null>(null);
  const [loadingSelection, setLoadingSelection] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleInspectSelection() {
    setLoadingSelection(true);
    setError(null);
    try {
      const data = await inspectSelection();
      setSelection(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to inspect selection.");
    } finally {
      setLoadingSelection(false);
    }
  }

  async function handlePlan() {
    setLoadingPlan(true);
    setError(null);
    try {
      const data = await requestPlan({
        userPrompt: prompt,
        selectionMetadata: selection,
        documentMetadata,
      });
      setResponse(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to request plan.");
    } finally {
      setLoadingPlan(false);
    }
  }

  return (
    <main className="app-shell">
      <section className="hero">
        <p className="eyebrow">Illustrator Helper</p>
        <h1>先跑通“提问 {"->"} 读取上下文 {"->"} AI 步骤建议”这条主链路</h1>
        <p className="hero-copy">
          当前面板先聚焦最小联调闭环，不急着做复杂执行。先让它能提问、读选区、回步骤，后面再补截图与白名单动作。
        </p>
      </section>

      <section className="card-grid">
        <section className="card">
          <h2>用户问题</h2>
          <textarea
            className="prompt-input"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
          />
          <div className="actions">
            <button onClick={handleInspectSelection} disabled={loadingSelection}>
              {loadingSelection ? "读取中..." : "读取当前选区"}
            </button>
            <button onClick={handlePlan} disabled={loadingPlan}>
              {loadingPlan ? "规划中..." : "请求 AI 规划"}
            </button>
          </div>
        </section>

        <section className="card">
          <h2>当前上下文</h2>
          <p className="muted">没有 CEP 宿主环境时，这里会自动回退到 mock 数据，方便先调 UI 和后端。</p>
          <pre>{JSON.stringify({ selection, documentMetadata }, null, 2)}</pre>
        </section>
      </section>

      <section className="card result-card">
        <h2>AI 返回结果</h2>
        {error ? <p className="error">{error}</p> : null}
        {!response ? <p className="muted">还没有返回结果，先读取选区或直接请求规划。</p> : null}
        {response ? (
          <>
            <p className="provider-tag">Provider: {response.provider}</p>
            <ol className="steps">
              {response.explanation_steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <h3>建议动作</h3>
            <pre>{JSON.stringify(response.proposed_action, null, 2)}</pre>
          </>
        ) : null}
      </section>
    </main>
  );
}
