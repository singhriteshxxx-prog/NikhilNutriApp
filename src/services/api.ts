import type {
  DailyAdviceResponse,
  LoggedMeal,
  MealSlot,
  NutritionGoals,
  NutritionTotals,
  ParsedMealResponse,
} from "../types/nutrition";

export interface EncodedMedia {
  mimeType: string;
  data: string;
  previewDataUrl?: string;
}

export interface ParseMealRequest {
  mealSlot: MealSlot;
  narrationText?: string;
  image?: { mimeType: string; data: string } | null;
  audio?: { mimeType: string; data: string } | null;
  goalContext: NutritionGoals;
}

export async function parseMealWithGemini(
  payload: ParseMealRequest
): Promise<ParsedMealResponse> {
  const response = await fetch("/api/meals/parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as ParsedMealResponse & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Unable to parse meal (HTTP ${response.status}).`);
  }

  return data;
}

export async function fetchDailyAdvice(params: {
  consumed: NutritionTotals;
  goals: NutritionGoals;
  meals: LoggedMeal[];
  summaryDate: string;
  isHistoricalDate: boolean;
  timezone: string;
}): Promise<DailyAdviceResponse> {
  let localTimeLabel = "Today";
  try {
    localTimeLabel = new Date().toLocaleTimeString([], {
      timeZone: params.timezone,
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    localTimeLabel = new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  const response = await fetch("/api/advice/daily", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      consumed: params.consumed,
      goals: params.goals,
      summaryDate: params.summaryDate,
      isHistoricalDate: params.isHistoricalDate,
      localTimeLabel,
      meals: params.meals.map((meal) => ({
        meal_slot: meal.meal_slot,
        item_names: meal.items.map((i) => i.food_name),
        calories: meal.totals.calories,
        protein_g: meal.totals.protein_g,
        carbs_g: meal.totals.carbs_g,
        fat_g: meal.totals.fat_g,
        fiber_g: meal.totals.fiber_g,
      })),
    }),
  });

  const data = (await response.json().catch(() => ({}))) as DailyAdviceResponse & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Unable to generate daily advice (HTTP ${response.status}).`);
  }

  return data;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read media file."));
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

export async function compressImageFile(
  file: Blob,
  maxDimension = 1200,
  quality = 0.82
): Promise<EncodedMedia> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error("Could not decode image file."));
      imageEl.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      const fallbackBase64 = await blobToBase64(file);
      const mimeType = file.type || "image/jpeg";
      return {
        mimeType,
        data: fallbackBase64,
        previewDataUrl: `data:${mimeType};base64,${fallbackBase64}`,
      };
    }

    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    return {
      mimeType: "image/jpeg",
      data: base64,
      previewDataUrl: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function fetchAssetAsEncodedImage(assetUrl: string): Promise<EncodedMedia> {
  const res = await fetch(assetUrl);
  if (!res.ok) {
    throw new Error("Could not load sample meal photo.");
  }
  const blob = await res.blob();
  return compressImageFile(blob, 1200, 0.85);
}
