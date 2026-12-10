import { pipeline } from "@xenova/transformers";
import OpenAI from "openai";
import { OPENCODE_API_KEY, OPENROUTER_API_KEY } from "../config.js";

// Prefer OpenCode Go. It is OpenAI-compatible, so the SDK stays the same; only
// the base URL, key and model ids change. OpenRouter remains as a fallback for
// environments that have not been given OPENCODE_API_KEY yet, so a deploy
// without the new variable does not take chat down.
export const USING_OPENCODE_GO = Boolean(OPENCODE_API_KEY);

export const llmClient = USING_OPENCODE_GO
  ? new OpenAI({
      baseURL: "https://opencode.ai/inference/go/openai/v1",
      apiKey: OPENCODE_API_KEY,
      timeout: 30_000,
      maxRetries: 0,
      defaultHeaders: { "x-opencode-session": "brainlinks-chat" },
    })
  : new OpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: OPENROUTER_API_KEY,
      timeout: 30_000,
      maxRetries: 0,
      defaultHeaders: {
        "HTTP-Referer": "https://brainlinks.byaniket.site",
        "X-Title": "Brainlinks",
      },
    });

// Cheap, capable models on the Go plan, tried in order. The old free OpenRouter
// slugs were regularly unavailable: the first returned 404 ("use the paid
// slug") and the second returned 429 ("Provider returned error").
export const CHAT_MODELS = USING_OPENCODE_GO
  ? [
      "deepseek-v4.1-flash",
      "claude-haiku-5-5",
      "gpt-6-luna",
      "glm-5.3-flash",
    ]
  : [
      "nvidia/nemotron-3-super-120b-a12b:free",
      "google/gemma-4-26b-a4b-it:free",
      "google/gemma-4-31b-it:free",
    ];

let embeddingPipeline: any = null;
let embeddingPipelinePromise: Promise<any> | null = null;
let embeddingLoadMs: number | null = null;
let embeddingLoadedAt: number | null = null;

export const initEmbeddingModel = async () => {
  if (embeddingPipeline) return embeddingPipeline;

  // Collapse concurrent cold requests onto one load. Without this, two searches
  // arriving while the model is still loading can each start their own pipeline
  // and double the memory/CPU cost.
  if (!embeddingPipelinePromise) {
    console.log("Loading local embedding model (Xenova/all-MiniLM-L6-v2)...");
    const startedAt = Date.now();
    embeddingPipelinePromise = pipeline(
      "feature-extraction",
      "Xenova/all-MiniLM-L6-v2"
    )
      .then((loaded) => {
        embeddingPipeline = loaded;
        embeddingLoadMs = Date.now() - startedAt;
        embeddingLoadedAt = Date.now();
        console.log(
          `✅ Local embedding model loaded in ${embeddingLoadMs}ms (384-dimensional)`
        );
        return loaded;
      })
      .catch((error) => {
        embeddingPipelinePromise = null;
        console.error("❌ Failed to load embedding model:", error);
        throw error;
      });
  }

  return embeddingPipelinePromise;
};

export const getEmbeddingModelInfo = () => ({
  loaded: Boolean(embeddingPipeline),
  loadMs: embeddingLoadMs,
  loadedAt: embeddingLoadedAt,
});
