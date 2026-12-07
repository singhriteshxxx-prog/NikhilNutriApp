import {
  DEFAULT_TIMEZONE,
  GOAL_PRESETS,
  getTodayDateKey,
  sumNutritionTotals,
  type LoggedMeal,
  type MealSlot,
  type NutritionGoals,
  type SavedDailySummary,
} from "../types/nutrition";

export const SAMPLE_IMAGES = {
  breakfast: "/src/assets/images/sample_breakfast_oats_1796618224779.jpg",
  lunch: "/src/assets/images/sample_lunch_salmon_bowl_1796618225326.jpg",
  dinner: "/src/assets/images/sample_dinner_chicken_plate_1796618226529.jpg",
} as const;

export const SAMPLE_CAPTURE_PRESET: {
  mealSlot: MealSlot;
  imageUrl: string;
  narrationText: string;
} = {
  mealSlot: "Dinner",
  imageUrl: SAMPLE_IMAGES.dinner,
  narrationText:
    "Grilled herb chicken breast ~170g, roasted sweet potato cubes ~150g tossed with 1 tsp olive oil, 1/2 cup roasted chickpeas (~80g), fresh baby spinach and cherry tomatoes with 1 tbsp light olive oil lemon dressing.",
};

export interface LocalNutritionRepository {
  loadGoals(userId: string): NutritionGoals;
  saveGoals(userId: string, goals: NutritionGoals): void;
  loadMealsForDate(userId: string, dateKey: string): LoggedMeal[] | null;
  saveMealsForDate(userId: string, dateKey: string, meals: LoggedMeal[]): void;
  loadSummaryForDate(userId: string, dateKey: string): SavedDailySummary | null;
  saveSummaryForDate(userId: string, dateKey: string, summary: SavedDailySummary): void;
  listLoggedDates(userId: string): string[];
}

const GOALS_KEY_PREFIX = "nutrisnap_goals_v1";
const MEALS_KEY_PREFIX = "nutrisnap_meals_v1";
const SUMMARY_KEY_PREFIX = "nutrisnap_summary_v1";

export function buildDefaultGoals(): NutritionGoals {
  return {
    goalType: "Recomposition",
    ...GOAL_PRESETS.Recomposition.targets,
    updatedAt: new Date().toISOString(),
  };
}

export function buildSeededMeals(
  dateKey: string = getTodayDateKey(DEFAULT_TIMEZONE)
): LoggedMeal[] {
  const breakfastItems = [
    {
      id: "seed-bf-1",
      food_name: "Steel-Cut Oats",
      preparation_method: "boiled in water",
      estimated_grams: 185,
      quantity_description: "3/4 cup cooked",
      calories: 148,
      protein_g: 5.2,
      carbs_g: 26.8,
      fat_g: 2.5,
      fiber_g: 4.1,
    },
    {
      id: "seed-bf-2",
      food_name: "Plain 2% Greek Yogurt",
      preparation_method: "chilled",
      estimated_grams: 140,
      quantity_description: "1/2 cup generous scoop",
      calories: 102,
      protein_g: 13.8,
      carbs_g: 5.4,
      fat_g: 2.8,
      fiber_g: 0,
    },
    {
      id: "seed-bf-3",
      food_name: "Fresh Blueberries",
      preparation_method: "raw",
      estimated_grams: 65,
      quantity_description: "1/2 cup",
      calories: 37,
      protein_g: 0.5,
      carbs_g: 9.4,
      fat_g: 0.2,
      fiber_g: 1.6,
    },
    {
      id: "seed-bf-4",
      food_name: "Toasted Sliced Almonds & Chia Seeds",
      preparation_method: "toasted / dry",
      estimated_grams: 22,
      quantity_description: "1.5 tbsp almonds + 1 tsp chia",
      calories: 124,
      protein_g: 4.1,
      carbs_g: 5.1,
      fat_g: 10.2,
      fiber_g: 3.4,
    },
  ];

  const lunchItems = [
    {
      id: "seed-ln-1",
      food_name: "Atlantic Salmon Fillet",
      preparation_method: "pan-roasted with 1 tsp olive oil",
      estimated_grams: 145,
      quantity_description: "1 medium fillet (~5 oz)",
      calories: 318,
      protein_g: 31.6,
      carbs_g: 0,
      fat_g: 20.5,
      fiber_g: 0,
    },
    {
      id: "seed-ln-2",
      food_name: "Steamed Brown Rice",
      preparation_method: "steamed",
      estimated_grams: 150,
      quantity_description: "3/4 cup cooked",
      calories: 168,
      protein_g: 3.9,
      carbs_g: 35.2,
      fat_g: 1.4,
      fiber_g: 2.7,
    },
    {
      id: "seed-ln-3",
      food_name: "Charred Broccoli Florets",
      preparation_method: "roasted",
      estimated_grams: 95,
      quantity_description: "1 cup florets",
      calories: 46,
      protein_g: 2.6,
      carbs_g: 6.8,
      fat_g: 1.4,
      fiber_g: 3.1,
    },
    {
      id: "seed-ln-4",
      food_name: "Shelled Edamame",
      preparation_method: "steamed",
      estimated_grams: 75,
      quantity_description: "1/2 cup",
      calories: 92,
      protein_g: 8.9,
      carbs_g: 7.4,
      fat_g: 3.8,
      fiber_g: 3.9,
    },
    {
      id: "seed-ln-5",
      food_name: "Avocado Slices",
      preparation_method: "raw",
      estimated_grams: 55,
      quantity_description: "1/3 medium avocado",
      calories: 88,
      protein_g: 1.1,
      carbs_g: 4.7,
      fat_g: 8.1,
      fiber_g: 3.7,
    },
  ];

  return [
    {
      id: "seed-meal-breakfast",
      dateKey,
      loggedAt: "08:15 AM",
      meal_slot: "Breakfast",
      items: breakfastItems,
      totals: sumNutritionTotals(breakfastItems),
      confidence_score: 0.91,
      model_assumptions:
        "Assumed oats were boiled in water without added butter, 2% plain Greek yogurt, and a light 1 tsp drizzle of honey omitted unless added.",
      is_user_verified: true,
      narration_text:
        "Steel-cut oats boiled in water (~3/4 cup), big scoop of 2% plain Greek yogurt, fresh blueberries, toasted sliced almonds, and a sprinkle of chia seeds.",
      image_url: SAMPLE_IMAGES.breakfast,
    },
    {
      id: "seed-meal-lunch",
      dateKey,
      loggedAt: "12:50 PM",
      meal_slot: "Lunch",
      items: lunchItems,
      totals: sumNutritionTotals(lunchItems),
      confidence_score: 0.89,
      model_assumptions:
        "Estimated 5 oz roasted Atlantic salmon with 1 tsp olive oil for searing, steamed brown rice base, and unseasoned steamed edamame.",
      is_user_verified: true,
      narration_text:
        "Roasted salmon grain bowl with steamed brown rice, charred broccoli, steamed shelled edamame, 1/3 sliced avocado, and sesame seeds.",
      image_url: SAMPLE_IMAGES.lunch,
    },
  ];
}

export const localStorageRepository: LocalNutritionRepository = {
  loadGoals(userId: string): NutritionGoals {
    try {
      const raw = window.localStorage.getItem(`${GOALS_KEY_PREFIX}:${userId}`);
      if (!raw) return buildDefaultGoals();
      const parsed = JSON.parse(raw) as Partial<NutritionGoals>;
      if (!parsed.goalType || !Number.isFinite(parsed.calories)) {
        return buildDefaultGoals();
      }
      return {
        goalType: parsed.goalType,
        calories: Number(parsed.calories),
        protein_g: Number(parsed.protein_g ?? 145),
        carbs_g: Number(parsed.carbs_g ?? 215),
        fat_g: Number(parsed.fat_g ?? 65),
        fiber_g: Number(parsed.fiber_g ?? 32),
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {
      return buildDefaultGoals();
    }
  },

  saveGoals(userId: string, goals: NutritionGoals): void {
    try {
      window.localStorage.setItem(`${GOALS_KEY_PREFIX}:${userId}`, JSON.stringify(goals));
    } catch {
      // Ignore storage quota errors gracefully
    }
  },

  loadMealsForDate(userId: string, dateKey: string): LoggedMeal[] | null {
    try {
      const raw = window.localStorage.getItem(`${MEALS_KEY_PREFIX}:${userId}:${dateKey}`);
      if (raw === null) return null;
      const parsed = JSON.parse(raw) as LoggedMeal[];
      if (!Array.isArray(parsed)) return null;
      return parsed.map((m) => ({
        ...m,
        is_user_verified: m.is_user_verified ?? true,
        totals: sumNutritionTotals(m.items || []),
      }));
    } catch {
      return null;
    }
  },

  saveMealsForDate(userId: string, dateKey: string, meals: LoggedMeal[]): void {
    try {
      window.localStorage.setItem(
        `${MEALS_KEY_PREFIX}:${userId}:${dateKey}`,
        JSON.stringify(meals)
      );
    } catch {
      try {
        const compactMeals = meals.map((m) =>
          m.image_url?.startsWith("data:") ? { ...m, image_url: undefined } : m
        );
        window.localStorage.setItem(
          `${MEALS_KEY_PREFIX}:${userId}:${dateKey}`,
          JSON.stringify(compactMeals)
        );
      } catch {
        // Ignore secondary quota errors
      }
    }
  },

  loadSummaryForDate(userId: string, dateKey: string): SavedDailySummary | null {
    try {
      const raw = window.localStorage.getItem(`${SUMMARY_KEY_PREFIX}:${userId}:${dateKey}`);
      if (!raw) return null;
      return JSON.parse(raw) as SavedDailySummary;
    } catch {
      return null;
    }
  },

  saveSummaryForDate(userId: string, dateKey: string, summary: SavedDailySummary): void {
    try {
      window.localStorage.setItem(
        `${SUMMARY_KEY_PREFIX}:${userId}:${dateKey}`,
        JSON.stringify(summary)
      );
    } catch {
      // ignore
    }
  },

  listLoggedDates(userId: string): string[] {
    const prefix = `${MEALS_KEY_PREFIX}:${userId}:`;
    const dates: string[] = [];
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(prefix)) {
          const datePart = key.slice(prefix.length);
          const raw = window.localStorage.getItem(key);
          if (raw && raw !== "[]") {
            dates.push(datePart);
          }
        }
      }
    } catch {
      // ignore
    }
    return dates.sort((a, b) => b.localeCompare(a));
  },
};
