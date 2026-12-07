import dotenv from "dotenv";
dotenv.config();

export const MONGO_URL = process.env.MONGO_URL || "";
export const JWT_PASSWORD = process.env.JWT_PASSWORD || "";
export const OPENCODE_API_KEY = process.env.OPENCODE_API_KEY || "";
export const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "";
export const PINECONE_API_KEY = process.env.PINECONE_API_KEY || "";
export const PINECONE_INDEX = process.env.PINECONE_INDEX || "brainlinks";
export const PINECONE_HOST = process.env.PINECONE_HOST || "";
export const PORT = process.env.PORT || 3005;
export const NODE_ENV = process.env.NODE_ENV || "development";


const requiredVars = [
  "MONGO_URL",
  "JWT_PASSWORD",
  "PINECONE_API_KEY",
  "PINECONE_HOST",
] as const;

for (const varName of requiredVars) {
  if (!process.env[varName]) {
    throw new Error(`Missing required environment variable: ${varName}`);
  }
}

// Chat needs one LLM provider. Prefer OpenCode Go; OpenRouter is the legacy
// fallback for environments that have not been migrated yet.
if (!process.env.OPENCODE_API_KEY && !process.env.OPENROUTER_API_KEY) {
  throw new Error(
    "Missing required environment variable: OPENCODE_API_KEY (or OPENROUTER_API_KEY)"
  );
}

console.log(`All configuration loaded for ${NODE_ENV} environment`);
