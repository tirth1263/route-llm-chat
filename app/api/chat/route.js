import checkpoint from "../../../lib/mf-gpt4-augmented.json";

export const runtime = "nodejs";

const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";
const NEBIUS_CHAT_URL = "https://api.tokenfactory.nebius.com/v1/chat/completions";

let cachedRouter = null;

function decodeFloat32(payload) {
  const buffer = Buffer.from(payload.data, "base64");
  return {
    shape: payload.shape,
    data: new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4)
  };
}

function getRouterWeights() {
  if (cachedRouter) {
    return cachedRouter;
  }

  const modelEmbeddings = decodeFloat32(checkpoint.tensors["P.weight"]);
  const classifier = decodeFloat32(checkpoint.tensors["classifier.0.weight"]);
  const textProjection = decodeFloat32(checkpoint.tensors["text_proj.0.weight"]);

  const [modelCount, hiddenSize] = modelEmbeddings.shape;
  const normalizedModels = new Float32Array(modelEmbeddings.data.length);

  for (let model = 0; model < modelCount; model += 1) {
    let norm = 0;
    const offset = model * hiddenSize;

    for (let i = 0; i < hiddenSize; i += 1) {
      const value = modelEmbeddings.data[offset + i];
      norm += value * value;
    }

    norm = Math.sqrt(norm) || 1;

    for (let i = 0; i < hiddenSize; i += 1) {
      normalizedModels[offset + i] = modelEmbeddings.data[offset + i] / norm;
    }
  }

  cachedRouter = {
    hiddenSize,
    textDim: textProjection.shape[1],
    normalizedModels,
    classifier: classifier.data,
    textProjection: textProjection.data
  };

  return cachedRouter;
}

function sigmoid(value) {
  return 1 / (1 + Math.exp(-value));
}

function projectEmbedding(embedding, weights) {
  const projected = new Float32Array(weights.hiddenSize);

  for (let row = 0; row < weights.hiddenSize; row += 1) {
    let sum = 0;
    const rowOffset = row * weights.textDim;

    for (let column = 0; column < weights.textDim; column += 1) {
      sum += weights.textProjection[rowOffset + column] * embedding[column];
    }

    projected[row] = sum;
  }

  return projected;
}

function modelLogit(modelId, projectedEmbedding, weights) {
  const modelOffset = modelId * weights.hiddenSize;
  let sum = 0;

  for (let i = 0; i < weights.hiddenSize; i += 1) {
    sum +=
      weights.classifier[i] *
      weights.normalizedModels[modelOffset + i] *
      projectedEmbedding[i];
  }

  return sum;
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || response.statusText;
    throw new Error(message);
  }

  return payload;
}

async function getPromptEmbedding(openaiApiKey, prompt) {
  const payload = await fetchJson(OPENAI_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openaiApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: checkpoint.embeddingModel,
      input: prompt
    })
  });

  return payload.data?.[0]?.embedding;
}

function calculateStrongWinRate(embedding) {
  const weights = getRouterWeights();
  const projected = projectEmbedding(embedding, weights);
  const strongLogit = modelLogit(checkpoint.strongModelId, projected, weights);
  const weakLogit = modelLogit(checkpoint.weakModelId, projected, weights);

  return sigmoid(strongLogit - weakLogit);
}

function stripNebiusPrefix(model) {
  return model.startsWith("nebius/") ? model.slice("nebius/".length) : model;
}

function latestUserPrompt(messages) {
  return [...messages].reverse().find((message) => message.role === "user")?.content || "";
}

function publicMessages(messages) {
  return messages
    .filter((message) => ["system", "user", "assistant"].includes(message.role))
    .map((message) => ({ role: message.role, content: String(message.content || "") }))
    .filter((message) => message.content.trim().length > 0);
}

async function createChatCompletion({
  provider,
  model,
  messages,
  temperature,
  maxTokens,
  openaiApiKey,
  nebiusApiKey
}) {
  const url = provider === "openai" ? OPENAI_CHAT_URL : NEBIUS_CHAT_URL;
  const apiKey = provider === "openai" ? openaiApiKey : nebiusApiKey;

  const payload = await fetchJson(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens
    })
  });

  return {
    content: payload.choices?.[0]?.message?.content || "",
    model: payload.model || model,
    usage: payload.usage || null
  };
}

export async function POST(request) {
  try {
    const body = await request.json();
    const openaiApiKey = String(body.openaiApiKey || "").trim();
    const nebiusApiKey = String(body.nebiusApiKey || "").trim();
    const strongModel = String(body.strongModel || "gpt-4o-mini").trim();
    const weakModel = String(
      body.weakModel || "nebius/meta-llama/Meta-Llama-3.1-70B-Instruct"
    ).trim();
    const threshold = Number(body.threshold ?? checkpoint.threshold);
    const temperature = Number(body.temperature ?? 0.2);
    const maxTokens = Number(body.maxTokens ?? 800);
    const messages = publicMessages(Array.isArray(body.messages) ? body.messages : []);
    const prompt = latestUserPrompt(messages);

    if (!openaiApiKey || !nebiusApiKey) {
      return Response.json(
        { error: "Please provide both OpenAI and Nebius API keys." },
        { status: 400 }
      );
    }

    if (!prompt) {
      return Response.json({ error: "Please send a user prompt." }, { status: 400 });
    }

    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
      return Response.json(
        { error: "Router threshold must be a number between 0 and 1." },
        { status: 400 }
      );
    }

    const embedding = await getPromptEmbedding(openaiApiKey, prompt);

    if (!Array.isArray(embedding) || embedding.length !== 1536) {
      throw new Error("OpenAI embedding response did not match the expected 1536 dimensions.");
    }

    const strongWinRate = calculateStrongWinRate(embedding);
    const useStrongModel = strongWinRate >= threshold;
    const provider = useStrongModel ? "openai" : "nebius";
    const routedModel = useStrongModel ? strongModel : stripNebiusPrefix(weakModel);

    const completion = await createChatCompletion({
      provider,
      model: routedModel,
      messages,
      temperature,
      maxTokens,
      openaiApiKey,
      nebiusApiKey
    });

    return Response.json({
      content: completion.content,
      model: completion.model,
      provider,
      routedModel,
      strongWinRate,
      threshold,
      usage: completion.usage
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unexpected routing failure." },
      { status: 500 }
    );
  }
}
