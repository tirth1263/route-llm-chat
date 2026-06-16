"use client";

import { useMemo, useState } from "react";

const DEFAULT_STRONG_MODEL = "gpt-4o-mini";
const DEFAULT_WEAK_MODEL = "nebius/meta-llama/Meta-Llama-3.1-70B-Instruct";
const DEFAULT_THRESHOLD = 0.11593;

const EXAMPLES = [
  "What is the capital of France?",
  "Explain photosynthesis in one sentence.",
  "Write a detailed analysis comparing Python and JavaScript for web development."
];

function ModelBadge({ message }) {
  if (!message.model) {
    return null;
  }

  const isStrong = message.provider === "openai";
  const label = `${isStrong ? "Strong" : "Weak"} - ${message.model}`;

  return <span className={`model-badge ${isStrong ? "badge-strong" : "badge-weak"}`}>{label}</span>;
}

function StatCard({ label, value }) {
  return (
    <article className="stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function Home() {
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [nebiusApiKey, setNebiusApiKey] = useState("");
  const [draftOpenaiKey, setDraftOpenaiKey] = useState("");
  const [draftNebiusKey, setDraftNebiusKey] = useState("");
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [showNebiusKey, setShowNebiusKey] = useState(false);
  const [strongModel, setStrongModel] = useState(DEFAULT_STRONG_MODEL);
  const [weakModel, setWeakModel] = useState(DEFAULT_WEAK_MODEL);
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [temperature, setTemperature] = useState(0.2);
  const [maxTokens, setMaxTokens] = useState(800);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [modelCounts, setModelCounts] = useState({});

  const routerLabel = useMemo(() => `MF - ${Number(threshold).toFixed(5)}`, [threshold]);
  const keysReady = openaiApiKey && nebiusApiKey;

  function saveKeys() {
    setOpenaiApiKey(draftOpenaiKey.trim());
    setNebiusApiKey(draftNebiusKey.trim());
    setStatus("API keys saved for this session.");
    setError("");
  }

  function clearChat() {
    setMessages([]);
    setModelCounts({});
    setError("");
    setStatus("");
  }

  async function submitPrompt(promptText) {
    const prompt = promptText.trim();
    if (!prompt) {
      return;
    }

    setInput("");
    setError("");

    if (!keysReady) {
      setError("Please add and save both API keys before chatting.");
      return;
    }

    const nextMessages = [...messages, { role: "user", content: prompt }];
    setMessages(nextMessages);
    setStatus("RouteLLM is choosing the best model for this prompt...");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openaiApiKey,
          nebiusApiKey,
          strongModel,
          weakModel,
          threshold,
          temperature,
          maxTokens,
          messages: nextMessages
        })
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "RouteLLM request failed.");
      }

      const assistantMessage = {
        role: "assistant",
        content: payload.content,
        model: payload.model || payload.routedModel,
        provider: payload.provider,
        winRate: payload.strongWinRate
      };

      setMessages([...nextMessages, assistantMessage]);
      setModelCounts((current) => ({
        ...current,
        [assistantMessage.model]: (current[assistantMessage.model] || 0) + 1
      }));
      setStatus(
        `Routed to ${assistantMessage.model} with strong-model win rate ${(
          payload.strongWinRate * 100
        ).toFixed(2)}%.`
      );
    } catch (requestError) {
      setError(requestError.message);
      setStatus("");
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitPrompt(input);
  }

  return (
    <main className="app-frame">
      <aside className="sidebar">
        <section className="sidebar-section">
          <h2>Configuration</h2>
          <p>Keys stay in browser memory for this session and are sent only for model calls.</p>

          <Field label="OpenAI API key">
            <div className="password-row">
              <input
                value={draftOpenaiKey}
                onChange={(event) => setDraftOpenaiKey(event.target.value)}
                type={showOpenaiKey ? "text" : "password"}
                placeholder="sk-..."
              />
              <button type="button" onClick={() => setShowOpenaiKey((value) => !value)} aria-label="Toggle OpenAI key visibility">
                {showOpenaiKey ? "Hide" : "Show"}
              </button>
            </div>
          </Field>

          <Field label="Nebius API key">
            <div className="password-row">
              <input
                value={draftNebiusKey}
                onChange={(event) => setDraftNebiusKey(event.target.value)}
                type={showNebiusKey ? "text" : "password"}
                placeholder="nebius token"
              />
              <button type="button" onClick={() => setShowNebiusKey((value) => !value)} aria-label="Toggle Nebius key visibility">
                {showNebiusKey ? "Hide" : "Show"}
              </button>
            </div>
          </Field>

          <button className="primary-action" type="button" onClick={saveKeys}>
            Save API Keys
          </button>
        </section>

        <section className="sidebar-section">
          <h2>Routing</h2>
          <Field label="Strong model">
            <input value={strongModel} onChange={(event) => setStrongModel(event.target.value)} />
          </Field>
          <Field label="Weak model">
            <input value={weakModel} onChange={(event) => setWeakModel(event.target.value)} />
          </Field>
          <Field label="MF router threshold">
            <output>{Number(threshold).toFixed(5)}</output>
            <input
              className="range"
              min="0"
              max="1"
              step="0.00001"
              type="range"
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
            />
          </Field>
        </section>

        <section className="sidebar-section">
          <h2>Generation</h2>
          <Field label="Temperature">
            <output>{Number(temperature).toFixed(2)}</output>
            <input
              className="range"
              min="0"
              max="1.5"
              step="0.1"
              type="range"
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
            />
          </Field>
          <Field label="Max tokens">
            <output>{maxTokens}</output>
            <input
              className="range"
              min="128"
              max="4096"
              step="64"
              type="range"
              value={maxTokens}
              onChange={(event) => setMaxTokens(Number(event.target.value))}
            />
          </Field>
          <button className="secondary-action" type="button" onClick={clearChat}>
            Clear Chat
          </button>
          {Object.keys(modelCounts).length > 0 ? (
            <div className="session-routing">
              <span>Session routing</span>
              {Object.entries(modelCounts).map(([model, count]) => (
                <p key={model}>
                  {model}: {count}
                </p>
              ))}
            </div>
          ) : null}
        </section>
      </aside>

      <section className="workspace">
        <div className="deploy-bar">
          <span>Deploy</span>
          <span aria-hidden="true">...</span>
        </div>

        <div className="content-shell">
          <header className="hero-panel">
            <h1>RouteLLM Chat</h1>
            <p>
              A Streamlit-style chat interface that uses RouteLLM's Model Forwarding router
              to balance quality and cost between GPT-4o-mini and Nebius-hosted Llama.
            </p>
          </header>

          <section className="stats-grid" aria-label="Routing setup">
            <StatCard label="Router" value={routerLabel} />
            <StatCard label="Strong model" value={strongModel} />
            <StatCard label="Weak model" value={weakModel} />
          </section>

          {!keysReady ? (
            <div className="hint">Add your OpenAI and Nebius Token Factory API keys in the sidebar to start routing.</div>
          ) : null}

          <section className="examples" aria-label="Example prompts">
            {EXAMPLES.map((example) => (
              <button type="button" key={example} onClick={() => submitPrompt(example)}>
                {example}
              </button>
            ))}
          </section>

          <section className="messages" aria-live="polite">
            {messages.map((message, index) => (
              <article className={`message ${message.role}`} key={`${message.role}-${index}`}>
                <ModelBadge message={message} />
                <p>{message.content}</p>
              </article>
            ))}
          </section>

          {status ? <div className="status">{status}</div> : null}
          {error ? <div className="error">{error}</div> : null}
        </div>

        <form className="chat-form" onSubmit={handleSubmit}>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask a question and let RouteLLM choose the model..."
            aria-label="Chat prompt"
          />
          <button type="submit" aria-label="Send message">
            ^
          </button>
        </form>
      </section>
    </main>
  );
}
