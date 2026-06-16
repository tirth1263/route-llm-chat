import os
from typing import Any

import streamlit as st
from dotenv import load_dotenv


load_dotenv()

APP_TITLE = "RouteLLM Chat"


def config_value(name: str, default: str = "") -> str:
    try:
        value = st.secrets.get(name)
    except Exception:
        value = None
    return str(value or os.getenv(name, default))


ROUTER_NAME = config_value("ROUTELLM_ROUTER", "mf")
DEFAULT_THRESHOLD = float(config_value("ROUTELLM_THRESHOLD", "0.11593"))
DEFAULT_STRONG_MODEL = config_value("ROUTELLM_STRONG_MODEL", "gpt-4o-mini")
DEFAULT_WEAK_MODEL = config_value(
    "ROUTELLM_WEAK_MODEL", "nebius/meta-llama/Meta-Llama-3.1-70B-Instruct"
)


st.set_page_config(
    page_title=APP_TITLE,
    page_icon="R",
    layout="wide",
    initial_sidebar_state="expanded",
)


def inject_styles() -> None:
    st.markdown(
        """
        <style>
            :root {
                --strong: #667eea;
                --weak: #764ba2;
                --ink: #172033;
                --muted: #5f6f8a;
                --panel: rgba(255, 255, 255, 0.82);
                --line: rgba(22, 32, 51, 0.12);
            }

            .stApp {
                background:
                    radial-gradient(circle at 18% 0%, rgba(102, 126, 234, 0.16), transparent 28rem),
                    radial-gradient(circle at 88% 12%, rgba(118, 75, 162, 0.14), transparent 28rem),
                    linear-gradient(180deg, #f7f9ff 0%, #eef3fb 46%, #f8fbff 100%);
                color: var(--ink);
            }

            [data-testid="stSidebar"] {
                background: rgba(255, 255, 255, 0.88);
                border-right: 1px solid var(--line);
            }

            .app-shell {
                max-width: 1050px;
                margin: 0 auto;
                padding: 0.4rem 0 1rem;
            }

            .hero {
                padding: 1.2rem 0 0.6rem;
            }

            .hero h1 {
                font-size: clamp(2.1rem, 5vw, 4.4rem);
                line-height: 1.02;
                margin: 0;
                letter-spacing: 0;
                color: #101827;
            }

            .hero p {
                max-width: 760px;
                margin: 0.75rem 0 0;
                color: var(--muted);
                font-size: 1.06rem;
                line-height: 1.7;
            }

            .stats-grid {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 0.75rem;
                margin: 1.2rem 0 1rem;
            }

            .stat {
                border: 1px solid var(--line);
                background: var(--panel);
                border-radius: 8px;
                padding: 0.9rem 1rem;
                box-shadow: 0 14px 36px rgba(33, 46, 88, 0.08);
            }

            .stat span {
                display: block;
                color: var(--muted);
                font-size: 0.78rem;
                text-transform: uppercase;
                font-weight: 700;
            }

            .stat strong {
                display: block;
                margin-top: 0.2rem;
                font-size: 1.02rem;
                color: var(--ink);
                overflow-wrap: anywhere;
            }

            .model-badge {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                border-radius: 999px;
                color: white;
                font-weight: 800;
                font-size: 0.72rem;
                padding: 0.22rem 0.6rem;
                margin: 0.15rem 0 0.6rem;
                box-shadow: 0 8px 20px rgba(33, 46, 88, 0.18);
            }

            .badge-strong { background: var(--strong); }
            .badge-weak { background: var(--weak); }
            .badge-neutral { background: #526071; }

            .hint {
                border-left: 4px solid var(--strong);
                background: rgba(102, 126, 234, 0.08);
                padding: 0.75rem 0.9rem;
                border-radius: 8px;
                color: #2d3854;
                margin: 0.7rem 0 1.1rem;
            }

            div[data-testid="stChatMessage"] {
                border: 1px solid rgba(22, 32, 51, 0.08);
                background: rgba(255, 255, 255, 0.72);
                border-radius: 8px;
                padding: 0.8rem;
                box-shadow: 0 12px 28px rgba(33, 46, 88, 0.06);
            }

            button[kind="primary"] {
                background: linear-gradient(135deg, var(--strong), var(--weak));
                border: 0;
            }

            @media (max-width: 760px) {
                .stats-grid {
                    grid-template-columns: 1fr;
                }
            }
        </style>
        """,
        unsafe_allow_html=True,
    )


def initialize_state() -> None:
    defaults: dict[str, Any] = {
        "messages": [],
        "openai_api_key": config_value("OPENAI_API_KEY", ""),
        "nebius_api_key": config_value("NEBIUS_API_KEY", ""),
        "strong_model": DEFAULT_STRONG_MODEL,
        "weak_model": DEFAULT_WEAK_MODEL,
        "threshold": DEFAULT_THRESHOLD,
        "temperature": 0.2,
        "max_tokens": 800,
        "model_counts": {},
        "pending_prompt": None,
    }
    for key, value in defaults.items():
        st.session_state.setdefault(key, value)


def api_messages() -> list[dict[str, str]]:
    return [
        {"role": message["role"], "content": message["content"]}
        for message in st.session_state.messages
        if message["role"] in {"user", "assistant"} and message.get("content")
    ]


def badge_for_model(model_name: str | None) -> str:
    if not model_name:
        label = "Routed Model"
        badge_class = "badge-neutral"
    else:
        normalized = model_name.lower()
        if "gpt" in normalized or model_name == st.session_state.strong_model:
            label = f"Strong - {model_name}"
            badge_class = "badge-strong"
        elif "llama" in normalized or "nebius" in normalized or model_name == st.session_state.weak_model:
            label = f"Weak - {model_name}"
            badge_class = "badge-weak"
        else:
            label = model_name
            badge_class = "badge-neutral"

    return f'<span class="model-badge {badge_class}">{label}</span>'


@st.cache_resource(show_spinner=False)
def get_controller(
    openai_api_key: str,
    nebius_api_key: str,
    strong_model: str,
    weak_model: str,
    router_name: str,
):
    os.environ["OPENAI_API_KEY"] = openai_api_key
    os.environ["NEBIUS_API_KEY"] = nebius_api_key

    from routellm.controller import Controller

    return Controller(
        routers=[router_name],
        strong_model=strong_model,
        weak_model=weak_model,
        progress_bar=False,
    )


def sidebar() -> None:
    with st.sidebar:
        st.header("Configuration")
        st.caption("Keys stay in Streamlit session state and environment variables for this run.")

        openai_key = st.text_input(
            "OpenAI API key",
            value=st.session_state.openai_api_key,
            type="password",
            placeholder="sk-...",
        )
        nebius_key = st.text_input(
            "Nebius API key",
            value=st.session_state.nebius_api_key,
            type="password",
            placeholder="nebius token",
        )

        if st.button("Save API Keys", type="primary", use_container_width=True):
            st.session_state.openai_api_key = openai_key.strip()
            st.session_state.nebius_api_key = nebius_key.strip()
            get_controller.clear()
            st.success("API keys saved for this session.")

        st.divider()
        st.subheader("Routing")
        st.session_state.strong_model = st.text_input(
            "Strong model",
            value=st.session_state.strong_model,
            help="High-quality model for complex prompts.",
        ).strip()
        st.session_state.weak_model = st.text_input(
            "Weak model",
            value=st.session_state.weak_model,
            help="LiteLLM model name for Nebius. Keep the nebius/ prefix.",
        ).strip()
        st.session_state.threshold = st.slider(
            "MF router threshold",
            min_value=0.0,
            max_value=1.0,
            value=float(st.session_state.threshold),
            step=0.00001,
            format="%.5f",
            help="Lower values route more prompts to the strong model.",
        )

        st.divider()
        st.subheader("Generation")
        st.session_state.temperature = st.slider(
            "Temperature",
            min_value=0.0,
            max_value=1.5,
            value=float(st.session_state.temperature),
            step=0.1,
        )
        st.session_state.max_tokens = st.slider(
            "Max tokens",
            min_value=128,
            max_value=4096,
            value=int(st.session_state.max_tokens),
            step=64,
        )

        st.divider()
        if st.button("Clear Chat", use_container_width=True):
            st.session_state.messages = []
            st.session_state.model_counts = {}
            st.rerun()

        counts = st.session_state.model_counts
        if counts:
            st.caption("Session routing")
            for model, count in counts.items():
                st.write(f"{model}: {count}")


def render_header() -> None:
    st.markdown(
        f"""
        <div class="app-shell">
            <section class="hero">
                <h1>{APP_TITLE}</h1>
                <p>
                    A Streamlit chat interface that uses RouteLLM's Model Forwarding router
                    to balance quality and cost between GPT-4o-mini and Nebius-hosted Llama.
                </p>
            </section>
            <section class="stats-grid">
                <div class="stat"><span>Router</span><strong>{ROUTER_NAME.upper()} - {st.session_state.threshold:.5f}</strong></div>
                <div class="stat"><span>Strong Model</span><strong>{st.session_state.strong_model}</strong></div>
                <div class="stat"><span>Weak Model</span><strong>{st.session_state.weak_model}</strong></div>
            </section>
        </div>
        """,
        unsafe_allow_html=True,
    )

    if not st.session_state.openai_api_key or not st.session_state.nebius_api_key:
        st.markdown(
            """
            <div class="hint">
                Add your OpenAI and Nebius Token Factory API keys in the sidebar to start routing.
            </div>
            """,
            unsafe_allow_html=True,
        )


def render_examples() -> None:
    examples = [
        "What is the capital of France?",
        "Explain photosynthesis in one sentence.",
        "Write a detailed analysis comparing Python and JavaScript for web development.",
    ]
    cols = st.columns(3)
    for column, example in zip(cols, examples, strict=True):
        if column.button(example, use_container_width=True):
            st.session_state.pending_prompt = example
            st.rerun()


def render_history() -> None:
    for message in st.session_state.messages:
        with st.chat_message(message["role"]):
            if message["role"] == "assistant":
                st.markdown(badge_for_model(message.get("model")), unsafe_allow_html=True)
            st.markdown(message["content"])


def extract_response_text(response: Any) -> str:
    choice = response.choices[0]
    content = choice.message.content
    if isinstance(content, list):
        return "\n".join(part.get("text", "") for part in content if isinstance(part, dict))
    return content or ""


def handle_prompt(prompt: str) -> None:
    st.session_state.messages.append({"role": "user", "content": prompt})
    with st.chat_message("user"):
        st.markdown(prompt)

    missing_keys = [
        label
        for label, value in {
            "OpenAI API key": st.session_state.openai_api_key,
            "Nebius API key": st.session_state.nebius_api_key,
        }.items()
        if not value
    ]
    if missing_keys:
        st.warning(f"Please configure: {', '.join(missing_keys)}.")
        return

    router_model = f"router-{ROUTER_NAME}-{st.session_state.threshold:.5f}"

    with st.chat_message("assistant"):
        status = st.empty()
        status.info("RouteLLM is choosing the best model for this prompt...")
        try:
            controller = get_controller(
                st.session_state.openai_api_key,
                st.session_state.nebius_api_key,
                st.session_state.strong_model,
                st.session_state.weak_model,
                ROUTER_NAME,
            )
            response = controller.chat.completions.create(
                model=router_model,
                messages=api_messages(),
                temperature=st.session_state.temperature,
                max_tokens=st.session_state.max_tokens,
            )
            routed_model = getattr(response, "model", None) or "unknown"
            answer = extract_response_text(response)
            status.empty()
            st.markdown(badge_for_model(routed_model), unsafe_allow_html=True)
            st.markdown(answer)
        except Exception as exc:  # noqa: BLE001 - Streamlit should show provider errors to the user.
            status.empty()
            st.error(f"RouteLLM request failed: {exc}")
            return

    st.session_state.messages.append(
        {"role": "assistant", "content": answer, "model": routed_model}
    )
    st.session_state.model_counts[routed_model] = st.session_state.model_counts.get(routed_model, 0) + 1


def main() -> None:
    initialize_state()
    inject_styles()
    sidebar()
    render_header()
    render_examples()
    render_history()

    prompt = st.session_state.pending_prompt
    st.session_state.pending_prompt = None
    if prompt is None:
        prompt = st.chat_input("Ask a question and let RouteLLM choose the model...")
    if prompt:
        handle_prompt(prompt)


if __name__ == "__main__":
    main()
