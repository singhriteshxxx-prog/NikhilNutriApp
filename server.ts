import "dotenv/config";
import crypto from "crypto";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-4-hydrogen";
const UPLOADS_ROOT = path.resolve(__dirname, "data", "uploads");

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, "firebase-applet-config.json");
    if (!fs.existsSync(configPath)) return {};
    const raw = fs.readFileSync(configPath, "utf8");
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseConfig();

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; emailVerified: boolean } | null> {
  if (!idToken || !firebaseConfig.apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean }>;
    };
    const first = data.users?.[0];
    if (!first?.localId) return null;
    return {
      uid: first.localId,
      emailVerified: Boolean(first.emailVerified),
    };
  } catch {
    return null;
  }
}

const ALLOWED_MEDIA_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  webm: "audio/webm",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  wav: "audio/wav",
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getErrorStatusAndMessage(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key was rejected or lacks permission. Please verify your API key in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  if (lower.includes("gemini_api_key is not configured")) {
    return { status: 500, message: rawMessage };
  }
  return {
    status: 502,
    message: rawMessage || "Failed to reach Gemini nutrition parser.",
  };
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const isTransient =
        msg.includes("503") ||
        msg.includes("unavailable") ||
        msg.includes("timeout") ||
        msg.includes("econnreset");
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

const VALID_MEAL_SLOTS = new Set(["Breakfast", "Lunch", "Snack", "Dinner"]);

function round1(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 10) / 10;
}

function roundInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

const MEAL_PARSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    meal_slot: {
      type: Type.STRING,
      description: "Meal slot name: Breakfast, Lunch, Snack, or Dinner.",
    },
    items: {
      type: Type.ARRAY,
      description: "Itemized list of every distinct food component identified in the meal.",
      items: {
        type: Type.OBJECT,
        properties: {
          food_name: {
            type: Type.STRING,
            description: "Concise, recognizable food name (e.g., 'Atlantic Salmon Fillet', 'Steamed Brown Rice').",
          },
          preparation_method: {
            type: Type.STRING,
            description: "Cooking or preparation method (e.g., 'roasted with olive oil', 'steamed', 'raw', 'boiled', 'soaked').",
          },
          estimated_grams: {
            type: Type.NUMBER,
            description: "Estimated edible portion weight in grams.",
          },
          quantity_description: {
            type: Type.STRING,
            description: "Human-friendly portion description (e.g., '1 fillet (~5 oz)', '3/4 cup cooked', '1 tbsp').",
          },
          calories: {
            type: Type.NUMBER,
            description: "Estimated kilocalories for this item.",
          },
          protein_g: {
            type: Type.NUMBER,
            description: "Estimated protein in grams.",
          },
          carbs_g: {
            type: Type.NUMBER,
            description: "Estimated total carbohydrates in grams.",
          },
          fat_g: {
            type: Type.NUMBER,
            description: "Estimated total fat in grams.",
          },
          fiber_g: {
            type: Type.NUMBER,
            description: "Estimated dietary fiber in grams.",
          },
        },
        required: [
          "food_name",
          "preparation_method",
          "estimated_grams",
          "quantity_description",
          "calories",
          "protein_g",
          "carbs_g",
          "fat_g",
          "fiber_g",
        ],
      },
    },
    totals: {
      type: Type.OBJECT,
      description: "Sum of calories and macronutrients across all items.",
      properties: {
        calories: { type: Type.NUMBER },
        protein_g: { type: Type.NUMBER },
        carbs_g: { type: Type.NUMBER },
        fat_g: { type: Type.NUMBER },
        fiber_g: { type: Type.NUMBER },
      },
      required: ["calories", "protein_g", "carbs_g", "fat_g", "fiber_g"],
    },
    confidence_score: {
      type: Type.NUMBER,
      description: "Overall confidence in the portion and nutrition estimate from 0.0 to 1.0.",
    },
    model_assumptions: {
      type: Type.STRING,
      description: "Brief 1-2 sentence explanation of key portion, hidden oil/sauce, or cooking assumptions made.",
    },
  },
  required: ["meal_slot", "items", "totals", "confidence_score", "model_assumptions"],
};

const DAILY_ADVICE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    adherence_status: {
      type: Type.STRING,
      description: "One of: 'On Track', 'Under Target', 'Near Target', 'Over Target'.",
    },
    adherence_summary: {
      type: Type.STRING,
      description: "Concise 2-3 sentence summary comparing the day's intake against the user's goal targets, mentioning calories, protein, and fiber.",
    },
    highlights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-3 concise positive observations or accurate tracking notes.",
    },
    gaps_to_close: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "1-3 concrete remaining macro or fiber priorities.",
    },
    next_meal_suggestions: {
      type: Type.ARRAY,
      description: "2-3 practical, everyday next-meal or snack ideas (or next-day adjustments if reviewing a past date) tailored to remaining calories, protein, and fiber.",
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          rationale: { type: Type.STRING },
          est_calories: { type: Type.NUMBER },
          est_protein_g: { type: Type.NUMBER },
          est_carbs_g: { type: Type.NUMBER },
          est_fat_g: { type: Type.NUMBER },
          est_fiber_g: { type: Type.NUMBER },
        },
        required: [
          "title",
          "rationale",
          "est_calories",
          "est_protein_g",
          "est_carbs_g",
          "est_fat_g",
          "est_fiber_g",
        ],
      },
    },
    disclaimer: {
      type: Type.STRING,
      description: "Short one-line general wellness note clarifying this is general nutrition guidance, not medical advice.",
    },
  },
  required: [
    "adherence_status",
    "adherence_summary",
    "highlights",
    "gaps_to_close",
    "next_meal_suggestions",
    "disclaimer",
  ],
};

interface MediaPayload {
  mimeType: string;
  data: string;
}

interface GoalContextPayload {
  goalType?: string;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
}

interface ParseMealBody {
  mealSlot?: string;
  narrationText?: string;
  image?: MediaPayload | null;
  audio?: MediaPayload | null;
  goalContext?: GoalContextPayload | null;
}

interface AdviceBody {
  consumed?: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  goals?: GoalContextPayload;
  meals?: Array<{
    meal_slot: string;
    item_names: string[];
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  }>;
  summaryDate?: string;
  isHistoricalDate?: boolean;
  localTimeLabel?: string;
}

interface MediaUploadBody {
  mimeType?: string;
  data?: string;
  kind?: "image" | "audio";
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Persistent user-scoped media upload endpoint (authenticated via Firebase ID token)
  app.post("/api/media/upload", async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const verified = await verifyFirebaseIdToken(token);
      if (!verified) {
        res.status(401).json({ error: "Authentication required to upload meal media." });
        return;
      }

      const body = (req.body ?? {}) as MediaUploadBody;
      const cleanMime = String(body.mimeType || "").split(";")[0].trim().toLowerCase();
      const ext = ALLOWED_MEDIA_MIME_EXT[cleanMime];
      if (!ext) {
        res.status(400).json({ error: "Unsupported media MIME type." });
        return;
      }

      const rawBase64 = typeof body.data === "string" ? body.data.trim() : "";
      if (!rawBase64) {
        res.status(400).json({ error: "Missing base64 media payload." });
        return;
      }

      const buffer = Buffer.from(rawBase64, "base64");
      const maxBytes = body.kind === "audio" ? 8 * 1024 * 1024 : 4 * 1024 * 1024;
      if (buffer.length === 0 || buffer.length > maxBytes) {
        res.status(413).json({ error: "Media file exceeds allowed size limit." });
        return;
      }

      const safeUid = verified.uid.replace(/[^a-zA-Z0-9_-]/g, "");
      if (!safeUid || safeUid.length > 128) {
        res.status(400).json({ error: "Invalid user identifier." });
        return;
      }

      const userDir = path.join(UPLOADS_ROOT, safeUid);
      fs.mkdirSync(userDir, { recursive: true });

      const fileName = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const filePath = path.join(userDir, fileName);
      fs.writeFileSync(filePath, buffer);

      res.json({
        url: `/api/media/${safeUid}/${fileName}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save media.";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/media/:uid/:filename", (req: Request, res: Response) => {
    const uid = String(req.params.uid || "");
    const filename = String(req.params.filename || "");

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid) || !/^[a-zA-Z0-9_-]+\.(jpg|png|webp|webm|mp3|m4a|ogg|wav)$/.test(filename)) {
      res.status(400).json({ error: "Invalid media path." });
      return;
    }

    const filePath = path.join(UPLOADS_ROOT, uid, filename);
    if (!filePath.startsWith(UPLOADS_ROOT) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: "Media asset not found." });
      return;
    }

    const ext = filename.split(".").pop() || "jpg";
    const mimeType = EXT_TO_MIME[ext] || "application/octet-stream";
    res.setHeader("Content-Type", mimeType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=31536000");
    fs.createReadStream(filePath).pipe(res);
  });

  app.post("/api/meals/parse", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as ParseMealBody;
      const mealSlot = VALID_MEAL_SLOTS.has(body.mealSlot ?? "")
        ? (body.mealSlot as string)
        : "Lunch";
      const narrationText = typeof body.narrationText === "string" ? body.narrationText.trim() : "";
      const image = body.image && body.image.data && body.image.mimeType ? body.image : null;
      const audio = body.audio && body.audio.data && body.audio.mimeType ? body.audio : null;

      if (!image && !narrationText && !audio) {
        res.status(400).json({
          error: "Please provide at least a food photo, text narration, or voice note to parse a meal.",
        });
        return;
      }

      if (image && !image.mimeType.startsWith("image/")) {
        res.status(400).json({ error: "Unsupported image format. Please upload a JPG, PNG, or WebP photo." });
        return;
      }

      if (audio && !audio.mimeType.startsWith("audio/") && !audio.mimeType.startsWith("video/webm")) {
        res.status(400).json({ error: "Unsupported audio format." });
        return;
      }

      const goal = body.goalContext ?? {};
      const goalSummary = `Active nutrition goal: ${goal.goalType || "Maintenance"} (Daily targets: ${
        goal.calories || 2100
      } kcal, ${goal.protein_g || 145}g protein, ${goal.carbs_g || 215}g carbs, ${
        goal.fat_g || 68
      }g fat, ${goal.fiber_g || 32}g fiber).`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (image) {
        parts.push({
          inlineData: {
            mimeType: image.mimeType,
            data: image.data,
          },
        });
      }

      if (audio) {
        parts.push({
          inlineData: {
            mimeType: audio.mimeType,
            data: audio.data,
          },
        });
      }

      const promptLines = [
        `Analyze this ${mealSlot} meal using all provided inputs (photo, text narration, and/or audio voice note).`,
        goalSummary,
        narrationText
          ? `User text narration: "${narrationText}"`
          : "No written text narration was provided.",
        audio
          ? "An audio voice note from the user is attached — listen carefully to any spoken weights, counts, cooking methods, oils, sauces, or substitutions."
          : "",
        "Instructions:",
        "- Break the meal into clear, individual food items (max 20 items, including visible or mentioned cooking oils, dressings, toppings, or sauces when meaningful).",
        "- Prioritize explicit user-stated weights, counts, or cooking methods (e.g., roasted, boiled, steamed, soaked, air-fried) over visual guesses.",
        "- Estimate realistic USDA/Indian-food-consistent calories, protein_g, carbs_g, fat_g, and fiber_g for every item.",
        "- Ensure totals equal the sum of all items.",
        "- Set confidence_score between 0.0 and 1.0 based on clarity of photo and specificity of user narration.",
        "- Provide a brief, candid model_assumptions note explaining key portion or preparation assumptions.",
      ].filter(Boolean);

      parts.push({ text: promptLines.join("\n") });

      const ai = getGeminiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: { parts },
          config: {
            systemInstruction:
              "You are a precise nutrition analyst for NutriSnap. You estimate realistic food weights, cooking methods, calories, protein, carbohydrates, fat, and dietary fiber from meal photos, text descriptions, and voice notes. Always return accurate, internally consistent structured JSON without medical claims.",
            responseMimeType: "application/json",
            responseSchema: MEAL_PARSE_SCHEMA,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({ error: "Gemini returned an empty response. Please try again." });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        meal_slot?: string;
        items?: Array<Record<string, unknown>>;
        totals?: Record<string, unknown>;
        confidence_score?: number;
        model_assumptions?: string;
      };

      const normalizedItems = (Array.isArray(parsed.items) ? parsed.items : [])
        .slice(0, 25)
        .map((item) => ({
          food_name: String(item.food_name || "Food Item").trim().slice(0, 140),
          preparation_method: String(item.preparation_method || "prepared").trim().slice(0, 100),
          estimated_grams: roundInt(item.estimated_grams),
          quantity_description: String(item.quantity_description || "1 serving").trim().slice(0, 100),
          calories: roundInt(item.calories),
          protein_g: round1(item.protein_g),
          carbs_g: round1(item.carbs_g),
          fat_g: round1(item.fat_g),
          fiber_g: round1(item.fiber_g),
        }));

      const recomputedTotals = normalizedItems.reduce(
        (acc, item) => ({
          calories: roundInt(acc.calories + item.calories),
          protein_g: round1(acc.protein_g + item.protein_g),
          carbs_g: round1(acc.carbs_g + item.carbs_g),
          fat_g: round1(acc.fat_g + item.fat_g),
          fiber_g: round1(acc.fiber_g + item.fiber_g),
        }),
        { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 }
      );

      const rawConfidence = Number(parsed.confidence_score);
      const confidence_score = Number.isFinite(rawConfidence)
        ? Math.min(1, Math.max(0, Math.round(rawConfidence * 100) / 100))
        : 0.75;

      res.json({
        meal_slot: VALID_MEAL_SLOTS.has(parsed.meal_slot ?? "") ? parsed.meal_slot : mealSlot,
        items: normalizedItems,
        totals: recomputedTotals,
        confidence_score,
        model_assumptions:
          typeof parsed.model_assumptions === "string" && parsed.model_assumptions.trim()
            ? parsed.model_assumptions.trim().slice(0, 950)
            : "Estimated from standard cooked portion weights and typical preparation.",
      });
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/advice/daily", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as AdviceBody;
      const consumed = body.consumed ?? {
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        fiber_g: 0,
      };
      const goals = body.goals ?? {
        goalType: "Maintenance",
        calories: 2100,
        protein_g: 145,
        carbs_g: 215,
        fat_g: 68,
        fiber_g: 32,
      };
      const meals = Array.isArray(body.meals) ? body.meals : [];
      const isHistorical = Boolean(body.isHistoricalDate);

      const remaining = {
        calories: Math.round((goals.calories ?? 2100) - consumed.calories),
        protein_g: round1((goals.protein_g ?? 145) - consumed.protein_g),
        carbs_g: round1((goals.carbs_g ?? 215) - consumed.carbs_g),
        fat_g: round1((goals.fat_g ?? 68) - consumed.fat_g),
        fiber_g: round1((goals.fiber_g ?? 32) - consumed.fiber_g),
      };

      const mealDigest =
        meals.length > 0
          ? meals
              .map(
                (m) =>
                  `- ${m.meal_slot}: ${m.item_names.join(", ")} (${Math.round(m.calories)} kcal, ${m.protein_g}g P, ${m.carbs_g}g C, ${m.fat_g}g F, ${m.fiber_g}g fiber)`
              )
              .join("\n")
          : "No meals logged for this date.";

      const dateContextLine = isHistorical
        ? `Summary Date: ${body.summaryDate || "Past day"} (Historical day review — provide a clear adherence summary and practical meal ideas or swaps to apply on similar days ahead).`
        : `Summary Date: ${body.summaryDate || "Today"} (Current local time: ${body.localTimeLabel || "Today"}).`;

      const prompt = [
        `Goal Type: ${goals.goalType || "Maintenance"}`,
        dateContextLine,
        `Daily Targets: ${goals.calories} kcal | ${goals.protein_g}g Protein | ${goals.carbs_g}g Carbs | ${goals.fat_g}g Fat | ${goals.fiber_g}g Fiber`,
        `Consumed Totals: ${Math.round(consumed.calories)} kcal | ${round1(consumed.protein_g)}g Protein | ${round1(consumed.carbs_g)}g Carbs | ${round1(consumed.fat_g)}g Fat | ${round1(consumed.fiber_g)}g Fiber`,
        `Remaining Headroom: ${remaining.calories} kcal | ${remaining.protein_g}g Protein | ${remaining.carbs_g}g Carbs | ${remaining.fat_g}g Fat | ${remaining.fiber_g}g Fiber`,
        `Logged Meals:\n${mealDigest}`,
        "Provide a clear, practical adherence summary and 2-3 realistic meal/snack suggestions that fit the remaining headroom (paying special attention to calories, protein, and fiber). If calories are already near or over target, suggest light protein/fiber-rich or next-day balancing tips. Avoid all medical claims, diagnoses, or clinical prescriptions.",
      ].join("\n\n");

      const ai = getGeminiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              "You are a practical, encouraging everyday nutrition coach for NutriSnap. Give grounded, non-medical food suggestions aligned with the user's stated fitness goal and remaining calorie, macro, and fiber headroom. Keep copy crisp, scannable, and specific.",
            responseMimeType: "application/json",
            responseSchema: DAILY_ADVICE_SCHEMA,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({ error: "Gemini returned an empty advice response. Please try again." });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`NutriSnap server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start NutriSnap server:", err);
  process.exit(1);
});
