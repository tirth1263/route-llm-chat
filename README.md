# RouteLLM Chat with Nebius Token Factory

[![Python](https://img.shields.io/badge/python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Streamlit](https://img.shields.io/badge/streamlit-app-ff4b4b?style=for-the-badge&logo=streamlit&logoColor=white)](https://streamlit.io/)
[![RouteLLM](https://img.shields.io/badge/RouteLLM-smart%20routing-667eea?style=for-the-badge)](https://github.com/lm-sys/RouteLLM)
[![Nebius](https://img.shields.io/badge/Nebius-Token%20Factory-764ba2?style=for-the-badge)](https://docs.tokenfactory.nebius.com/)

RouteLLM Chat is an intelligent AI chat application that automatically decides whether a prompt should be handled by a cost-effective open model or a stronger OpenAI model. It uses RouteLLM's Model Forwarding router to balance quality and cost, then shows exactly which model answered each message with clear model badges.

The repository includes two implementations:

- **Streamlit app:** `main.py`, matching the original Python RouteLLM workflow.
- **Hosted web app:** `app/`, a Next.js implementation with a server-side MF router port that uses the exported RouteLLM checkpoint and OpenAI embeddings.

**Live project website:** https://tirth1263.github.io/route-llm-chat/  
**Repository:** https://github.com/tirth1263/route-llm-chat

## Why This Project

Most chat apps send every request to one model. That is simple, but it can be expensive: a basic factual question and a complex analysis prompt do not need the same level of model power.

This project demonstrates a smarter pattern:

- Send simple prompts to a cheaper Nebius-hosted Llama model.
- Send complex prompts to GPT-4o-mini for stronger reasoning and writing quality.
- Let RouteLLM make the routing decision automatically.
- Keep the user experience seamless with one chat interface and transparent routing badges.

## Features

### Intelligent Model Routing

- **Automatic model selection:** RouteLLM evaluates each prompt and routes it to the better model for the job.
- **Cost optimization:** Straightforward queries can go to a cheaper Nebius model.
- **Performance balance:** More nuanced prompts can go to GPT-4o-mini.
- **Transparent badges:** Every assistant response includes a color-coded model badge.

### Streamlit Chat Experience

- **Modern interface:** Clean Streamlit UI with gradient styling and responsive layout.
- **Chat history:** Conversation context is preserved during the browser session.
- **Sidebar configuration:** API keys, models, threshold, temperature, and token limits are adjustable without editing code.
- **Example prompts:** Quick examples help demonstrate simple vs. complex routing behavior.
- **Clear chat:** Reset the conversation and routing counters in one click.

### Model Pair

| Role | Model | Provider | Purpose |
| --- | --- | --- | --- |
| Strong model | `gpt-4o-mini` | OpenAI | Higher-quality answers for complex prompts |
| Weak model | `nebius/meta-llama/Meta-Llama-3.1-70B-Instruct` | Nebius Token Factory via LiteLLM | Lower-cost answers for simpler prompts |
| Router | `router-mf-0.11593` | RouteLLM | Model Forwarding router and threshold |

> Note: Nebius Token Factory model IDs usually start with `meta-llama/...`. In this app, the model is prefixed with `nebius/` because RouteLLM calls providers through LiteLLM.

## Tech Stack

- **RouteLLM:** Framework for serving and evaluating LLM routers.
- **Streamlit:** Python web app framework for the chat UI.
- **LiteLLM:** Provider abstraction used by RouteLLM for OpenAI-compatible model calls.
- **OpenAI API:** Provides the strong `gpt-4o-mini` model and embeddings used by RouteLLM's MF router.
- **Nebius Token Factory:** Provides the weak Llama model through an OpenAI-compatible API.

## Architecture

```mermaid
flowchart LR
    A["User prompt"] --> B["Streamlit chat UI"]
    B --> C["RouteLLM Controller"]
    C --> D["MF router"]
    D --> E{"Prompt complexity"}
    E -->|Simple / cost-sensitive| F["Nebius Llama 3.1 70B"]
    E -->|Complex / quality-sensitive| G["OpenAI GPT-4o-mini"]
    F --> H["Assistant response"]
    G --> H
    H --> I["Streamlit response with model badge"]
```

## Quick Start

### Streamlit App

#### 1. Clone the Repository

```bash
git clone https://github.com/tirth1263/route-llm-chat.git
cd route-llm-chat
```

#### 2. Install Dependencies

Using `uv`:

```bash
uv sync
```

Using `pip`:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

On macOS or Linux, activate the virtual environment with:

```bash
source .venv/bin/activate
```

#### 3. Configure Environment Variables

Create a `.env` file in the project root:

```bash
OPENAI_API_KEY=your_openai_api_key_here
NEBIUS_API_KEY=your_nebius_api_key_here
```

Optional overrides:

```bash
ROUTELLM_ROUTER=mf
ROUTELLM_THRESHOLD=0.11593
ROUTELLM_STRONG_MODEL=gpt-4o-mini
ROUTELLM_WEAK_MODEL=nebius/meta-llama/Meta-Llama-3.1-70B-Instruct
```

#### 4. Run the Application

```bash
streamlit run main.py
```

The app opens in your browser. Add your API keys in the sidebar if you did not set them in `.env`.

### Hosted Web App

The Next.js version mirrors the screenshot-style UI and can be deployed to a serverless host that supports Next.js API routes.

```bash
npm install
npm run build
npm run start
```

Unlike the Streamlit app, the hosted web app does not require provider keys in deployment environment variables. Users enter their OpenAI and Nebius keys in the sidebar; the keys are sent to the server route for the current request and are not stored by the app.

The hosted router implementation exports RouteLLM's `routellm/mf_gpt4_augmented` checkpoint into `lib/mf-gpt4-augmented.json` and reproduces the MF routing score with the same checkpoint weights.

## Streamlit Secrets

For Streamlit Cloud or managed deployment, use the same keys in your app secrets:

```toml
OPENAI_API_KEY = "your_openai_api_key_here"
NEBIUS_API_KEY = "your_nebius_api_key_here"
ROUTELLM_ROUTER = "mf"
ROUTELLM_THRESHOLD = "0.11593"
ROUTELLM_STRONG_MODEL = "gpt-4o-mini"
ROUTELLM_WEAK_MODEL = "nebius/meta-llama/Meta-Llama-3.1-70B-Instruct"
```

A copyable template is available at `.streamlit/secrets.toml.example`.

## Usage

1. Enter your OpenAI and Nebius API keys in the sidebar.
2. Confirm the strong model, weak model, and MF threshold.
3. Send a chat message.
4. Watch RouteLLM route the request automatically.
5. Check the response badge to see which model answered.

Try prompts like:

- `What is the capital of France?`
- `Explain photosynthesis in one sentence.`
- `List three benefits of exercise.`
- `Write a detailed analysis comparing Python and JavaScript for web development.`
- `Create a comprehensive marketing strategy for a tech startup.`

## Customization

You can modify the models in `main.py` or through environment variables:

```python
client = Controller(
    routers=["mf"],
    strong_model="gpt-4o-mini",
    weak_model="nebius/meta-llama/Meta-Llama-3.1-70B-Instruct",
)
```

You can also tune the threshold:

```bash
ROUTELLM_THRESHOLD=0.11593
```

Lower thresholds usually route more prompts to the strong model. Higher thresholds usually route more prompts to the weak model. The best value depends on your actual traffic, so calibrate it against representative prompts before using this in production.

## Deployment Notes

This repository is ready for Streamlit-compatible hosting:

- Push the repo to GitHub.
- Create a Streamlit Cloud app from `main.py`.
- Add `OPENAI_API_KEY` and `NEBIUS_API_KEY` as secrets.
- Keep API keys server-side. Do not expose provider keys in browser JavaScript.

The included `requirements.txt`, `.streamlit/config.toml`, and secrets template are designed to make deployment straightforward.

## Security and Privacy

- API keys are read from `.env`, Streamlit secrets, or Streamlit session state.
- `.env` and `.streamlit/secrets.toml` are ignored by Git.
- Chat history is stored only in the active Streamlit session.
- Provider calls are sent over HTTPS through OpenAI-compatible APIs.
- Conversations are not written to disk by this app.

## Troubleshooting

### "Please configure your API keys"

Add both API keys in the sidebar or define them in `.env`.

### "RouteLLM request failed"

Check that:

- Your API keys are valid and have available credits.
- You are connected to the internet.
- Your Nebius model name includes the `nebius/` LiteLLM prefix.
- Your Python version is 3.11 or newer.

### First request is slow

RouteLLM may download or initialize router assets the first time it starts. Later requests should be faster.

### Routing does not match what I expected

RouteLLM routes based on its learned model preference signal and your threshold. Some simple prompts may still go to the strong model, and some longer prompts may route to the weak model if the router believes the weak model is sufficient.

## Project Structure

```text
route-llm-chat/
|-- main.py
|-- app/
|   |-- api/chat/route.js
|   |-- layout.js
|   |-- page.js
|   `-- styles.css
|-- lib/mf-gpt4-augmented.json
|-- package.json
|-- requirements.txt
|-- pyproject.toml
|-- .env.example
|-- .streamlit/
|   |-- config.toml
|   `-- secrets.toml.example
|-- docs/
|   |-- index.html
|   |-- styles.css
|   `-- assets/app-preview.png
|-- LICENSE
`-- README.md
```

## Learn More

- [RouteLLM GitHub repository](https://github.com/lm-sys/RouteLLM)
- [Nebius Token Factory documentation](https://docs.tokenfactory.nebius.com/)
- [Nebius Token Factory LiteLLM integration](https://docs.tokenfactory.nebius.com/integrations/api/litellm)
- [OpenAI API documentation](https://platform.openai.com/docs)
- [Streamlit documentation](https://docs.streamlit.io/)

## Contributing

Contributions are welcome. To contribute:

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test the Streamlit app locally.
5. Submit a pull request.

## License

This project is licensed under the MIT License.
