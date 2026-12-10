import express, {Request, Response} from "express"
import jwt from "jsonwebtoken"
import mongoose from "mongoose"
import bcrypt from "bcryptjs"
import rateLimit from "express-rate-limit"
import dotenv from "dotenv";
import { JWT_PASSWORD, PORT } from "./config.js"
import { hashgen } from "./hashgen.js"
import { z } from "zod"
import { initEmbeddingModel, getEmbeddingModelInfo, llmClient, CHAT_MODELS, USING_OPENCODE_GO } from "./services/embeddings.js";
import { querySimilarVectors, deleteFromPinecone } from "./config/pinecone.js";
import { processAndEmbedContent } from "./services/contentProcessor.js";
import { asyncHandler, errorHandler, notFound } from "./asyncHandler.js";

dotenv.config();

const MONGO_URL = process.env.MONGO_URL

if(!MONGO_URL) {
    throw new Error("MONGO_URL env undefined")
}

mongoose.connect(process.env.MONGO_URL!)
import { ContentModel, UserModel, LinkModel, TagModel } from "./db.js"
import { userMiddleware } from "./middleware.js"

import cors from "cors";

const signupSchema = z.object({
    username: z.string().min(3).max(20),
    password: z.string().min(6)
});

const contentSchema = z.object({
    title: z.string().min(1),
    // Absolute http(s) URLs only — anything else (file://, gopher://,
    // http://169.254.169.254/...) could reach the embed pipeline's scrapers.
    link: z.string()
        .refine((v) => {
            if (v === "") return true;
            try {
                const { protocol } = new URL(v);
                return protocol === "http:" || protocol === "https:";
            } catch {
                return false;
            }
        }, "Link must be a valid http(s) URL")
        .optional(),
    textContent: z.string().optional(),
    type: z.enum(["youtube", "twitter", "text"]),
    tags: z.array(z.string().min(1).max(30)).optional()
});

// Mirrors the FE embed/preview URL patterns so a note's link matches its type.
const YOUTUBE_URL_RE = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/|playlist\?list=))[\w-]+/;
const TWITTER_URL_RE = /(?:twitter\.com|x\.com)\/\w+\/status\/\d+/;

const isLinkValidForType = (type: string, link?: string): boolean => {
    if (type === "text") return true;
    if (!link) return false;
    if (type === "youtube") return YOUTUBE_URL_RE.test(link);
    if (type === "twitter") return TWITTER_URL_RE.test(link);
    return true;
};

const resolveTagIds = async (userId: string, names: string[] = []): Promise<string[]> => {
    const ids: string[] = [];
    for (const raw of names) {
        // Lowercase first so the unique (name, userId) index treats "AI" and
        // "ai" as the same tag regardless of which client saved it.
        const name = raw.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 30);
        if (!name) continue;
        let tag;
        try {
            tag = await TagModel.findOneAndUpdate(
                { name, userId },
                { $setOnInsert: { name, userId } },
                { upsert: true, new: true }
            );
        } catch (e: any) {
            // Two concurrent saves racing on the same new tag both try the
            // insert; the loser hits the unique-index E11000. Just fetch the
            // winner's doc instead of failing the whole save.
            if (e?.code === 11000) {
                tag = await TagModel.findOne({ name, userId });
            } else {
                throw e;
            }
        }
        if (tag) ids.push(tag._id.toString());
    }
    return ids;
};

// Client IP for rate-limit keys. Trusting the FIRST X-Forwarded-For entry is a
// bypass: the *.run.app origin is public, so an attacker can hit it directly and
// forge an arbitrary first entry to rotate keys and dodge the auth limiter.
// Every request (via Cloudflare worker or direct) passes Google's front end, which
// APPENDS the real immediate peer as the LAST entry — that entry can never be
// spoofed by the caller. For proxied traffic it is Cloudflare's egress IP; for
// direct traffic it's the actual client (or, absent any XFF, the socket peer).
// All legitimate traffic uses the branded URLs through the worker, so nobody is
// throttled wrongly, and spoofing the chain no longer buys a limiter bypass.
const clientIp = (req: Request): string => {
    const xff = req.headers["x-forwarded-for"];
    const chain = (Array.isArray(xff) ? xff.join(",") : xff ?? "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    return chain[chain.length - 1] || req.socket?.remoteAddress || "unknown";
};

// Generic limiter for auth endpoints (brute-force protection)
const authLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    limit: 20,           // max 20 requests/minute per IP
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => clientIp(req),
    message: { message: "Too many authentication attempts. Please slow down." }
});

// Chat hits a paid external LLM (OpenRouter), so limit harder to avoid token burnout.
// Keyed by the authenticated userId so one user can't drain the quota via the API.
const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10, // max 10 chat requests/minute per user
    keyGenerator: (req: Request) => {
        return (req as any).userId?.toString() || clientIp(req);
    },
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many chat requests. Please wait a moment and try again." }
});

const FRONTEND_URL = process.env.FRONTEND_URL || "*";

const app = express();
app.set("trust proxy", true);
app.use(express.json())
app.use(cors({
    origin: FRONTEND_URL === "*" ? "*" : FRONTEND_URL.split(","),
    credentials: true
}));

// Instance-level request counter for cold/warm analysis. Cloud Run does not
// expose "is this a cold instance" to the app, but the first request handled by
// a process is the cold one, and the age of the process tells us how long it
// has been alive.
const PROCESS_STARTED_AT = Date.now();
let instanceRequestCount = 0;

app.use((req: Request, _res: Response, next) => {
    //@ts-ignore
    req.instanceRequestNo = ++instanceRequestCount;
    next();
});

console.log(JSON.stringify({
    event: "instance_start",
    startedAt: new Date(PROCESS_STARTED_AT).toISOString(),
    pid: process.pid,
}));

app.get("/", (req: Request, res: Response) => {
    res.json({ status: "ok" })
});

app.post("/api/v1/signup", authLimiter, asyncHandler(async (req: Request,res: Response) => {
    const parsedData = signupSchema.safeParse(req.body);
    if (!parsedData.success) {
        res.status(400).json({ message: "Invalid input", errors: parsedData.error });
        return;
    }
    const { username, password } = parsedData.data;
    const hashedPassword = await bcrypt.hash(password, 10);
    try{
        await UserModel.create({
            username,
            password: hashedPassword
        })

        res.status(201).json("User Signed up")
    }catch(e: any){
        if (e && e.code === 11000) {
            res.status(409).json({
                message: "Username already taken"
            })
            return;
        }
        console.error("Signup error:", e)
        res.status(500).json({
            "message": "An unexpected error occurred. Please try again."
        })
    }
}))

app.post("/api/v1/signin", authLimiter, asyncHandler(async (req: Request,res: Response) =>  {
    const parsedData = signupSchema.safeParse(req.body);
    if (!parsedData.success) {
        res.status(400).json({ message: "Invalid input", errors: parsedData.error });
        return;
    }
    const { username, password } = parsedData.data;
    
    const existingUser = await UserModel.findOne({
        username
    })

    const storedPassword = existingUser?.password;
    const isBcrypt = !!storedPassword && storedPassword.startsWith("$2");

    let passwordMatches: boolean;
    if (!existingUser || !storedPassword) {
        passwordMatches = false;
    } else if (isBcrypt) {
        passwordMatches = await bcrypt.compare(password, storedPassword);
    } else {
        // Legacy plaintext password — compare directly, then upgrade to a hash
        // on success so the stored credential is hashed from now on.
        passwordMatches = password === storedPassword;
        if (passwordMatches) {
            existingUser.password = await bcrypt.hash(password, 10);
            await existingUser.save();
        }
    }

    if(existingUser && passwordMatches){
        const token = jwt.sign({
            id: existingUser._id
        }, JWT_PASSWORD, {
            expiresIn: "7d"
        })

        res.json({token})
    }
    else{
        res.status(401).json({
            message: "Incorrect Credentials"
        })
    }
}))

app.post("/api/v1/content", userMiddleware, asyncHandler(async (req: Request,res: Response) => {
    const parsedData = contentSchema.safeParse(req.body);
    if (!parsedData.success) {
        res.status(400).json({ message: "Invalid inputs", errors: parsedData.error });
        return;
    }
    const { link, title, type, textContent, tags } = parsedData.data;

    if (type !== "text" && !isLinkValidForType(type, link)) {
        const msg = type === "youtube"
            ? "Link doesn't look like a valid YouTube URL."
            : "Link doesn't look like a valid tweet URL.";
        res.status(400).json({ message: msg });
        return;
    }

    //@ts-ignore
    const userId = req.userId;

    const tagIds = await resolveTagIds(String(userId), tags);

    const newContent = await ContentModel.create({
        link,
        title,
        type,
        textContent,
        tags: tagIds,
        userId
    })

    processAndEmbedContent(newContent).catch(err => {
        console.error("Unhandled error in background processor:", err);
    });

    res.status(201).json({
        message: "Content Added successfully. Context processing in the background." 
    })
}))

app.get("/api/v1/content", userMiddleware, asyncHandler(async (req:Request, res:Response)=> {
    //@ts-ignore
    const userId = req.userId
    const content = await ContentModel.find({
        userId
    }).populate("userId", "username").populate("tags", "name")

    res.json({
        content
    })
}))

app.get("/api/v1/content/search", userMiddleware, asyncHandler(async (req: Request, res: Response) => {
    
    //@ts-ignore
    const userId = req.userId;
    const query = req.query.q as string;

    if (!query) {
        res.status(400).json({ message: "Search query required" });
        return;
    }

    const requestStartedAt = Date.now();
    const timings = { model: 0, embed: 0, pinecone: 0, mongo: 0 };

    try {
        const modelStartedAt = Date.now();
        const getEmbedding = await initEmbeddingModel();
        timings.model = Date.now() - modelStartedAt;
        const modelInfo = getEmbeddingModelInfo();
        // The pipeline was loaded during this request (it did not exist before).
        const modelCold = modelInfo.loadedAt !== null && modelInfo.loadedAt >= requestStartedAt;

        const embedStartedAt = Date.now();
        const output = await getEmbedding(query, { pooling: 'mean', normalize: true });
        timings.embed = Date.now() - embedStartedAt;
        const queryEmbedding = Array.from(output.data) as number[];

        // Query Pinecone for top 5 matches. Drop weak matches instead of
        // padding the list, but keep the floor low: MiniLM scores are usually
        // 0.2-0.5, and a real note ("job" -> "job prep agent tutorial", 0.275)
        // was being cut off by a 0.3 cutoff while unrelated notes scored 0.14.
        const pineconeStartedAt = Date.now();
        const searchResults = await querySimilarVectors(queryEmbedding, userId, 5);
        timings.pinecone = Date.now() - pineconeStartedAt;
        const SEMANTIC_SCORE_FLOOR = 0.15;

        const matches = searchResults.matches ?? [];
        const matchedIds = matches
            .filter((match: any) => (match.score ?? 0) >= SEMANTIC_SCORE_FLOOR)
            .map((match: any) => match.id);

        const mongoStartedAt = Date.now();
        const content = await ContentModel.find({
            _id: { $in: matchedIds },
            userId
        }).populate("userId", "username").populate("tags", "name");
        timings.mongo = Date.now() - mongoStartedAt;

        // Mongo's $in does not preserve the order of the ids, so a plain find
        // replaced Pinecone's ranked order with natural/insertion order. Rebuild
        // the list in the exact order Pinecone returned.
        const byId = new Map(content.map((doc) => [String(doc._id), doc]));
        const ordered = matchedIds
            .map((id: string) => byId.get(String(id)))
            .filter(Boolean);

        const totalMs = Date.now() - requestStartedAt;
        const instanceRequestNo = (req as any).instanceRequestNo;
        console.log(JSON.stringify({
            event: "search_timing",
            instanceRequestNo,
            instanceAgeMs: requestStartedAt - PROCESS_STARTED_AT,
            cold: instanceRequestNo === 1,
            modelCold,
            modelLoadMs: modelInfo.loadMs,
            queryLength: query.length,
            timings,
            totalMs,
            rawMatchCount: matches.length,
            keptCount: matchedIds.length,
            resultCount: ordered.length,
            topScore: matches[0]?.score ?? null,
        }));

        res.set("Server-Timing", `model;dur=${timings.model},embed;dur=${timings.embed},pinecone;dur=${timings.pinecone},mongo;dur=${timings.mongo}`);
        res.json({ content: ordered });
    } catch (error) {
        const totalMs = Date.now() - requestStartedAt;
        const instanceRequestNo = (req as any).instanceRequestNo;
        console.log(JSON.stringify({
            event: "search_timing",
            error: true,
            instanceRequestNo,
            instanceAgeMs: requestStartedAt - PROCESS_STARTED_AT,
            cold: instanceRequestNo === 1,
            queryLength: query.length,
            timings,
            totalMs,
            message: error instanceof Error ? error.message : String(error),
        }));
        res.status(500).json({ message: "Semantic search failed" });
    }
}));

app.get("/api/v1/content/title", userMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const requestStartedAt = Date.now();
    //@ts-ignore
    const userId = req.userId;
    const searchValue = req.query.searchValue as string;

    if (!searchValue) {
        res.status(400).json({ message: "searchValue query param is required" });
        return;
    }

    // Escape regex metacharacters so user input can't break/inject the query
    const escaped = searchValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const content = await ContentModel.find({
        userId,
        title: {
            $regex: escaped,
            $options: "i" // case-insensitive substring match on the title
        }
    }).populate("userId", "username").populate("tags", "name")

    const durationMs = Date.now() - requestStartedAt;
    const instanceRequestNo = (req as any).instanceRequestNo;
    console.log(JSON.stringify({
        event: "title_search_timing",
        instanceRequestNo,
        instanceAgeMs: requestStartedAt - PROCESS_STARTED_AT,
        cold: instanceRequestNo === 1,
        queryLength: searchValue.length,
        durationMs,
        resultCount: content.length,
    }));

    res.set("Server-Timing", `mongo;dur=${durationMs}`);
    res.json({content})
}))

app.patch("/api/v1/content/:id", userMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const contentId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(contentId)) {
        res.status(400).json({ message: "Invalid contentId" });
        return;
    }

    const parsedData = contentSchema.safeParse(req.body);
    if (!parsedData.success) {
        res.status(400).json({ message: "Invalid inputs", errors: parsedData.error });
        return;
    }

    const { link, title, type, textContent, tags } = parsedData.data;

    if (type !== "text" && !isLinkValidForType(type, link)) {
        const msg = type === "youtube"
            ? "Link doesn't look like a valid YouTube URL."
            : "Link doesn't look like a valid tweet URL.";
        res.status(400).json({ message: msg });
        return;
    }

    //@ts-ignore
    const userId = req.userId;
    const tagIds = await resolveTagIds(String(userId), tags);

    const updated = await ContentModel.findOneAndUpdate(
        { _id: contentId, userId },
        { title, link, type, textContent, tags: tagIds },
        { new: true }
    );

    if (!updated) {
        res.status(404).json({ message: "Content not found" });
        return;
    }

    // Upsert by _id is idempotent in Pinecone, so re-embedding the edited note is safe.
    processAndEmbedContent(updated).catch(err =>
        console.error("Unhandled error re-embedding content:", err)
    );

    res.json({ message: "Content updated", content: updated });
}))

app.delete("/api/v1/content", userMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const contentId = req.body.contentId;

    if (!contentId) {
        res.status(400).json({ message: "contentId is required" });
        return;
    }

    if (!mongoose.Types.ObjectId.isValid(contentId)) {
        res.status(400).json({ message: "Invalid contentId" });
        return;
    }

    const result = await ContentModel.deleteOne({
        _id: contentId,
        //@ts-ignore
        userId: req.userId
    });

    if (result.deletedCount === 0) {
        res.status(404).json({ message: "Content not found" });
        return;
    }

    deleteFromPinecone(contentId).catch(err =>
        console.error("Unhandled error deleting from Pinecone:", err)
    );

    res.json({ message: "Content deleted" });
}))

app.post("/api/v1/chat", userMiddleware, chatLimiter, asyncHandler(async (req: Request, res: Response) => {
    const query = req.body.query as string;
    //@ts-ignore
    const userId = req.userId;

    if (!query) {
        res.status(400).json({ message: "Query is required" });
        return;
    }

    try {
        // 1. Embed user's question
        const getEmbedding = await initEmbeddingModel();
        const output = await getEmbedding(query, { pooling: 'mean', normalize: true });
        const queryEmbedding = Array.from(output.data) as number[];

        // 2. Query Pinecone for 5 most relevant documents
        const searchResults = await querySimilarVectors(queryEmbedding, userId, 5);
        const matchedIds = searchResults.matches.map((match: any) => match.id);

        // 3. Fetch the full content from MongoDB. YouTube/Twitter notes keep
        // their scraped transcript in a select:false field, so opt in here.
        const content = await ContentModel.find({
            _id: { $in: matchedIds },
            userId
        }).select("+scrapedContext");

        // 4. Construct the context string
        const contextString = content.map(c => 
            `Title: ${c.title}\nType: ${c.type}\nLink: ${c.link || 'N/A'}\nNote: ${c.textContent || 'N/A'}\nScraped Content: ${c.scrapedContext || 'N/A'}`
        ).join("\n\n---\n\n");

        // 5. Ask the configured LLM provider to answer using ONLY the context.
        // OpenCode Go is preferred; the model list is chosen in embeddings.ts.
        let answer: string | null = null;
        let lastError: any = null;
        for (const model of CHAT_MODELS) {
            try {
                const completion = await llmClient.chat.completions.create({
                    model,
                    messages: [
                        { 
                            role: "system", 
                            content: "You are an AI assistant for the 'Brainlinks' app. Answer the user's question using ONLY the provided context from their saved notes. If the answer is not in the context, say 'I cannot answer this based on your current brain state.'\n\nContext:\n" + contextString 
                        },
                        { role: "user", content: query }
                    ],
                    max_tokens: 800,
                    ...(USING_OPENCODE_GO ? { reasoning_effort: "low" as const } : {}),
                });
                answer = completion.choices[0].message.content;
                if (answer) break;
                console.error(`Chat model ${model} returned an empty answer`);
            } catch (e: any) {
                lastError = e;
                console.error(
                    `Chat model ${model} failed:`,
                    e?.status,
                    e?.error?.message || e?.message
                );
            }
        }
        if (!answer) {
            throw lastError || new Error("All models failed");
        }

        res.json({ answer });

    } catch (error) {
        console.error("Chat error:", error);
        // Every model in the fallback chain failed (or retrieval did). Say so
        // honestly and use 503, so the client can tell a transient provider
        // outage apart from a bug in the request.
        res.status(503).json({
            message: "The AI provider is unavailable right now. Please try again in a minute."
        });
    }
}));

app.get("/api/v1/brain/share", userMiddleware, asyncHandler(async (req: Request, res: Response) => {
    //@ts-ignore
    const link = await LinkModel.findOne({ userId: req.userId });
    res.json({ hash: link?.hash || null });
}))

app.post("/api/v1/brain/share", userMiddleware, asyncHandler(async (req: Request, res: Response) => {
    const share = req.body.share;
    if(share){
    //need to look up if return statement after if-if block's end is really necessary
        const existingLink = await LinkModel.findOne({
            //@ts-ignore
            userId: req.userId
        })

        if(existingLink){
            res.json({
                hash: existingLink.hash
            })
            return;
        }
        const hash = hashgen(10)
        await LinkModel.create({
            //@ts-ignore
            userId: req.userId,
            hash
        })

        res.status(201).json({
            hash
        })
        return;
    }
    else{
        await LinkModel.deleteOne({
            //@ts-ignore
            userId: req.userId
        })
    
        res.json({
            message: "Removed link"
        })
    }
    
}))

app.get("/api/v1/brain/:shareLink", asyncHandler(async (req: Request, res: Response) => {
    const hash = req.params.shareLink;

    const link = await LinkModel.findOne({
        hash
    })

    if(!link){
        res.status(404).json({
            message: "The shareable link in the URL doesnt exist or has expired!"
        })
    return;
    }
    
    const content = await ContentModel.find({
        userId: link.userId    
    }).populate("tags", "name")

    const user = await UserModel.findOne({
        _id: link.userId
    })

    if(!user){
        res.status(404).json({
            message: "Link and its corresponding content is validated, however userId stored in these databases is not validated in the User Database"
        })

    return;
    }

    res.json({
        username: user.username,
        content
    })
}))


// Unknown routes get a JSON 404, and any error thrown/rejected by a handler is
// turned into a JSON 500 (previously a rejected async handler left the client
// hanging with no response at all).
app.use(notFound);
app.use(errorHandler);

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
});
process.on("uncaughtException", (err) => {
    console.error("Uncaught exception:", err);
});

app.listen(Number(PORT), () => {
    console.log(`Server running on port ${PORT}`);
});   