export type MealSlot = "Breakfast" | "Lunch" | "Snack" | "Dinner";

export const MEAL_SLOTS: MealSlot[] = ["Breakfast", "Lunch", "Snack", "Dinner"];

export type GoalType = "Fat Loss" | "Muscle Gain" | "Maintenance" | "Recomposition";

export const GOAL_TYPES: GoalType[] = [
  "Fat Loss",
  "Muscle Gain",
  "Maintenance",
  "Recomposition",
];

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const COMMON_TIMEZONES: string[] = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

export interface UserProfile {
  user_id: string;
  display_name: string;
  email: string;
  photo_url: string;
  timezone: string;
}

export interface NutritionTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export interface ParsedFoodItem extends NutritionTotals {
  id: string;
  food_name: string;
  preparation_method: string;
  estimated_grams: number;
  quantity_description: string;
}

export interface ParsedMealResponse {
  meal_slot: MealSlot;
  items: Omit<ParsedFoodItem, "id">[];
  totals: NutritionTotals;
  confidence_score: number;
  model_assumptions: string;
}

export interface LoggedMeal {
  id: string;
  user_id?: string;
  dateKey: string; // YYYY-MM-DD (local_date)
  loggedAt: string;
  meal_slot: MealSlot;
  items: ParsedFoodItem[];
  totals: NutritionTotals;
  confidence_score: number;
  model_assumptions: string;
  is_user_verified: boolean;
  narration_text?: string;
  image_url?: string;
  audio_url?: string;
  has_voice_note?: boolean;
  createdAtMs?: number;
}

export interface NutritionGoals extends NutritionTotals {
  goalType: GoalType;
  updatedAt: string;
}

export interface NextMealSuggestion {
  title: string;
  rationale: string;
  est_calories: number;
  est_protein_g: number;
  est_carbs_g: number;
  est_fat_g: number;
  est_fiber_g: number;
}

export interface DailyAdviceResponse {
  adherence_status: "On Track" | "Under Target" | "Near Target" | "Over Target" | string;
  adherence_summary: string;
  highlights: string[];
  gaps_to_close: string[];
  next_meal_suggestions: NextMealSuggestion[];
  disclaimer: string;
}

export interface SavedDailySummary extends DailyAdviceResponse {
  summary_date: string;
  goal_type: GoalType;
  meals_fingerprint: string;
  consumed: NutritionTotals;
  updatedAtLabel: string;
}

export interface GoalPreset {
  goalType: GoalType;
  description: string;
  targets: NutritionTotals;
}

export const GOAL_PRESETS: Record<GoalType, GoalPreset> = {
  "Fat Loss": {
    goalType: "Fat Loss",
    description: "Moderate calorie deficit with elevated protein and fiber for satiety.",
    targets: {
      calories: 1850,
      protein_g: 150,
      carbs_g: 165,
      fat_g: 58,
      fiber_g: 32,
    },
  },
  "Muscle Gain": {
    goalType: "Muscle Gain",
    description: "Controlled surplus prioritizing training fuel and high daily protein.",
    targets: {
      calories: 2650,
      protein_g: 175,
      carbs_g: 320,
      fat_g: 74,
      fiber_g: 36,
    },
  },
  Maintenance: {
    goalType: "Maintenance",
    description: "Balanced daily intake for steady energy, recovery, and gut health.",
    targets: {
      calories: 2150,
      protein_g: 145,
      carbs_g: 225,
      fat_g: 68,
      fiber_g: 32,
    },
  },
  Recomposition: {
    goalType: "Recomposition",
    description: "Near-maintenance calories paired with high protein and fiber density.",
    targets: {
      calories: 2050,
      protein_g: 165,
      carbs_g: 195,
      fat_g: 62,
      fiber_g: 34,
    },
  },
};

export function roundMacro(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 10) / 10;
}

export function roundCalories(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

export function sumNutritionTotals(items: NutritionTotals[]): NutritionTotals {
  const sum = items.reduce(
    (acc, item) => ({
      calories: acc.calories + (Number(item.calories) || 0),
      protein_g: acc.protein_g + (Number(item.protein_g) || 0),
      carbs_g: acc.carbs_g + (Number(item.carbs_g) || 0),
      fat_g: acc.fat_g + (Number(item.fat_g) || 0),
      fiber_g: acc.fiber_g + (Number(item.fiber_g) || 0),
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 }
  );

  return {
    calories: roundCalories(sum.calories),
    protein_g: roundMacro(sum.protein_g),
    carbs_g: roundMacro(sum.carbs_g),
    fat_g: roundMacro(sum.fat_g),
    fiber_g: roundMacro(sum.fiber_g),
  };
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return /^[A-Za-z0-9_/+-]{2,64}$/.test(tz);
  } catch {
    return false;
  }
}

export function getDateKeyForTimezone(
  timeZone: string = DEFAULT_TIMEZONE,
  date: Date = new Date()
): string {
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to local clock
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(timeZone: string = DEFAULT_TIMEZONE): string {
  return getDateKeyForTimezone(timeZone, new Date());
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatTimeLabelForTimezone(
  timeZone: string = DEFAULT_TIMEZONE,
  date: Date = new Date()
): string {
  const safeTz = isValidTimezone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  try {
    return date.toLocaleTimeString([], {
      timeZone: safeTz,
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}

export function computeMealsFingerprint(
  meals: LoggedMeal[],
  goals: NutritionGoals
): string {
  const totals = sumNutritionTotals(meals.map((m) => m.totals));
  const ids = meals
    .map((m) => m.id)
    .sort()
    .slice(0, 12)
    .join(",");
  return `n=${meals.length}|c=${totals.calories}|p=${totals.protein_g}|cb=${totals.carbs_g}|f=${totals.fat_g}|fb=${totals.fiber_g}|g=${goals.goalType}:${goals.calories}:${goals.protein_g}:${goals.fiber_g}|k=${ids}`.slice(
    0,
    190
  );
}

export function createItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
