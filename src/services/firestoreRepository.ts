import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  GOAL_PRESETS,
  GOAL_TYPES,
  MEAL_SLOTS,
  roundCalories,
  roundMacro,
  sumNutritionTotals,
  type DailyAdviceResponse,
  type GoalType,
  type LoggedMeal,
  type MealSlot,
  type NutritionGoals,
  type ParsedFoodItem,
  type SavedDailySummary,
} from "../types/nutrition";

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function toSafeGoalType(val: unknown): GoalType {
  return GOAL_TYPES.includes(val as GoalType) ? (val as GoalType) : "Recomposition";
}

function toSafeMealSlot(val: unknown): MealSlot {
  return MEAL_SLOTS.includes(val as MealSlot) ? (val as MealSlot) : "Lunch";
}

function sanitizeMealItems(items: ParsedFoodItem[]): ParsedFoodItem[] {
  return items.slice(0, 25).map((item, idx) => ({
    id: String(item.id || `item_${idx + 1}`).slice(0, 64),
    food_name: String(item.food_name || "Food Item").trim().slice(0, 140),
    preparation_method: String(item.preparation_method || "prepared").trim().slice(0, 100),
    estimated_grams: roundCalories(clamp(Number(item.estimated_grams) || 0, 0, 5000)),
    quantity_description: String(item.quantity_description || "1 serving").trim().slice(0, 100),
    calories: roundCalories(clamp(Number(item.calories) || 0, 0, 10000)),
    protein_g: roundMacro(clamp(Number(item.protein_g) || 0, 0, 500)),
    carbs_g: roundMacro(clamp(Number(item.carbs_g) || 0, 0, 1000)),
    fat_g: roundMacro(clamp(Number(item.fat_g) || 0, 0, 500)),
    fiber_g: roundMacro(clamp(Number(item.fiber_g) || 0, 0, 200)),
  }));
}

function sanitizeMediaUrl(url?: string): string {
  if (!url) return "";
  // Never store inline base64 blobs in Firestore (1MB doc cap + schema maxLength 1024)
  if (url.startsWith("data:")) return "";
  return url.slice(0, 1024);
}

function formatTimestampLabel(ts: unknown, timeZone?: string): string {
  if (ts instanceof Timestamp) {
    try {
      return ts.toDate().toLocaleTimeString([], {
        timeZone,
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return ts.toDate().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
  }
  return "Saved";
}

export async function fetchUserGoalsFromFirestore(uid: string): Promise<NutritionGoals> {
  const path = `users/${uid}/user_goals/active`;
  const ref = doc(db, "users", uid, "user_goals", "active");
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return {
        goalType: "Recomposition",
        ...GOAL_PRESETS.Recomposition.targets,
        updatedAt: new Date().toISOString(),
      };
    }
    const data = snap.data();
    return {
      goalType: toSafeGoalType(data.goal_type),
      calories: roundCalories(Number(data.calories) || 2050),
      protein_g: roundMacro(Number(data.protein_g) || 165),
      carbs_g: roundMacro(Number(data.carbs_g) || 195),
      fat_g: roundMacro(Number(data.fat_g) || 62),
      fiber_g: roundMacro(Number(data.fiber_g) || 34),
      updatedAt:
        data.updated_at instanceof Timestamp
          ? data.updated_at.toDate().toISOString()
          : new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserGoalsToFirestore(
  uid: string,
  next: Omit<NutritionGoals, "updatedAt">
): Promise<NutritionGoals> {
  const path = `users/${uid}/user_goals/active`;
  const ref = doc(db, "users", uid, "user_goals", "active");

  const sanitized = {
    goal_type: toSafeGoalType(next.goalType),
    calories: roundCalories(clamp(next.calories, 800, 8000)),
    protein_g: roundMacro(clamp(next.protein_g, 20, 500)),
    carbs_g: roundMacro(clamp(next.carbs_g, 0, 900)),
    fat_g: roundMacro(clamp(next.fat_g, 10, 300)),
    fiber_g: roundMacro(clamp(next.fiber_g, 5, 120)),
  };

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        ...sanitized,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        user_id: uid,
        ...sanitized,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  return {
    goalType: sanitized.goal_type,
    calories: sanitized.calories,
    protein_g: sanitized.protein_g,
    carbs_g: sanitized.carbs_g,
    fat_g: sanitized.fat_g,
    fiber_g: sanitized.fiber_g,
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchMealsForDateFromFirestore(
  uid: string,
  dateKey: string
): Promise<LoggedMeal[]> {
  const path = `users/${uid}/meal_logs`;
  try {
    const q = query(
      collection(db, "users", uid, "meal_logs"),
      where("user_id", "==", uid),
      where("local_date", "==", dateKey),
      limit(50)
    );
    const snap = await getDocs(q);
    const results: LoggedMeal[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const items = sanitizeMealItems(
        Array.isArray(data.meal_items) ? (data.meal_items as ParsedFoodItem[]) : []
      );
      const totals = sumNutritionTotals(items);
      const createdAtMs =
        data.created_at instanceof Timestamp ? data.created_at.toMillis() : 0;

      return {
        id: docSnap.id,
        user_id: uid,
        dateKey: String(data.local_date || dateKey),
        loggedAt: String(data.logged_at_label || ""),
        meal_slot: toSafeMealSlot(data.meal_slot),
        items,
        totals,
        confidence_score: clamp(Number(data.confidence_score) || 0.75, 0, 1),
        model_assumptions: String(data.model_assumptions || ""),
        is_user_verified: Boolean(data.is_user_verified),
        narration_text: String(data.narration_text || "") || undefined,
        image_url: String(data.image_url || "") || undefined,
        audio_url: String(data.audio_url || "") || undefined,
        has_voice_note: Boolean(data.has_voice_note),
        createdAtMs,
      };
    });

    results.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchRecentLoggedDatesFromFirestore(uid: string): Promise<string[]> {
  const path = `users/${uid}/meal_logs`;
  try {
    const q = query(
      collection(db, "users", uid, "meal_logs"),
      where("user_id", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const dateSet = new Set<string>();
    snap.docs.forEach((d) => {
      const ld = d.data().local_date;
      if (typeof ld === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(ld)) {
        dateSet.add(ld);
      }
    });
    return Array.from(dateSet).sort((a, b) => b.localeCompare(a));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createMealInFirestore(
  uid: string,
  meal: LoggedMeal
): Promise<LoggedMeal> {
  const safeId = meal.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || `meal_${Date.now()}`;
  const path = `users/${uid}/meal_logs/${safeId}`;
  const ref = doc(db, "users", uid, "meal_logs", safeId);

  const sanitizedItems = sanitizeMealItems(meal.items);
  if (sanitizedItems.length === 0) {
    throw new Error("A meal must contain at least one food item.");
  }
  const totals = sumNutritionTotals(sanitizedItems);
  const imageUrl = sanitizeMediaUrl(meal.image_url);
  const audioUrl = sanitizeMediaUrl(meal.audio_url);

  try {
    await setDoc(ref, {
      user_id: uid,
      local_date: meal.dateKey,
      logged_at_label: (meal.loggedAt || "12:00 PM").slice(0, 32),
      meal_slot: toSafeMealSlot(meal.meal_slot),
      meal_items: sanitizedItems,
      narration_text: (meal.narration_text || "").slice(0, 2000),
      image_url: imageUrl,
      audio_url: audioUrl,
      has_voice_note: Boolean(meal.has_voice_note || audioUrl),
      confidence_score: clamp(meal.confidence_score, 0, 1),
      model_assumptions: (meal.model_assumptions || "").slice(0, 1000),
      is_user_verified: true,
      calories: clamp(totals.calories, 0, 15000),
      protein_g: clamp(totals.protein_g, 0, 1000),
      carbs_g: clamp(totals.carbs_g, 0, 2000),
      fat_g: clamp(totals.fat_g, 0, 1000),
      fiber_g: clamp(totals.fiber_g, 0, 300),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    ...meal,
    id: safeId,
    user_id: uid,
    items: sanitizedItems,
    totals,
    is_user_verified: true,
    image_url: imageUrl || undefined,
    audio_url: audioUrl || undefined,
    createdAtMs: Date.now(),
  };
}

export async function updateMealInFirestore(
  uid: string,
  meal: LoggedMeal
): Promise<LoggedMeal> {
  const path = `users/${uid}/meal_logs/${meal.id}`;
  const ref = doc(db, "users", uid, "meal_logs", meal.id);

  const sanitizedItems = sanitizeMealItems(meal.items);
  if (sanitizedItems.length === 0) {
    throw new Error("A meal must contain at least one food item.");
  }
  const totals = sumNutritionTotals(sanitizedItems);

  try {
    await updateDoc(ref, {
      local_date: meal.dateKey,
      meal_slot: toSafeMealSlot(meal.meal_slot),
      meal_items: sanitizedItems,
      narration_text: (meal.narration_text || "").slice(0, 2000),
      is_user_verified: true,
      calories: clamp(totals.calories, 0, 15000),
      protein_g: clamp(totals.protein_g, 0, 1000),
      carbs_g: clamp(totals.carbs_g, 0, 2000),
      fat_g: clamp(totals.fat_g, 0, 1000),
      fiber_g: clamp(totals.fiber_g, 0, 300),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  return {
    ...meal,
    items: sanitizedItems,
    totals,
    is_user_verified: true,
  };
}

export async function deleteMealInFirestore(uid: string, mealId: string): Promise<void> {
  const path = `users/${uid}/meal_logs/${mealId}`;
  const ref = doc(db, "users", uid, "meal_logs", mealId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchDailySummaryFromFirestore(
  uid: string,
  summaryDate: string,
  timeZone?: string
): Promise<SavedDailySummary | null> {
  const path = `users/${uid}/daily_summaries/${summaryDate}`;
  const ref = doc(db, "users", uid, "daily_summaries", summaryDate);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      summary_date: String(data.summary_date || summaryDate),
      goal_type: toSafeGoalType(data.goal_type),
      meals_fingerprint: String(data.meals_fingerprint || ""),
      adherence_status: String(data.adherence_status || "On Track"),
      adherence_summary: String(data.adherence_summary || ""),
      highlights: Array.isArray(data.highlights) ? data.highlights.map(String) : [],
      gaps_to_close: Array.isArray(data.gaps_to_close) ? data.gaps_to_close.map(String) : [],
      next_meal_suggestions: Array.isArray(data.next_meal_suggestions)
        ? data.next_meal_suggestions
        : [],
      disclaimer: String(data.disclaimer || ""),
      consumed: {
        calories: roundCalories(Number(data.consumed_calories) || 0),
        protein_g: roundMacro(Number(data.consumed_protein_g) || 0),
        carbs_g: roundMacro(Number(data.consumed_carbs_g) || 0),
        fat_g: roundMacro(Number(data.consumed_fat_g) || 0),
        fiber_g: roundMacro(Number(data.consumed_fiber_g) || 0),
      },
      updatedAtLabel: formatTimestampLabel(data.updated_at, timeZone),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveDailySummaryToFirestore(params: {
  uid: string;
  summaryDate: string;
  goalType: GoalType;
  mealsFingerprint: string;
  consumed: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  advice: DailyAdviceResponse;
  timeZone?: string;
}): Promise<SavedDailySummary> {
  const { uid, summaryDate, goalType, mealsFingerprint, consumed, advice, timeZone } = params;
  const path = `users/${uid}/daily_summaries/${summaryDate}`;
  const ref = doc(db, "users", uid, "daily_summaries", summaryDate);

  const sanitizedHighlights = (Array.isArray(advice.highlights) ? advice.highlights : [])
    .slice(0, 6)
    .map((h) => String(h).slice(0, 300));
  const sanitizedGaps = (Array.isArray(advice.gaps_to_close) ? advice.gaps_to_close : [])
    .slice(0, 6)
    .map((g) => String(g).slice(0, 300));
  const sanitizedSuggestions = (
    Array.isArray(advice.next_meal_suggestions) ? advice.next_meal_suggestions : []
  )
    .slice(0, 5)
    .map((s) => ({
      title: String(s.title || "Balanced Meal").slice(0, 140),
      rationale: String(s.rationale || "").slice(0, 400),
      est_calories: roundCalories(Number(s.est_calories) || 0),
      est_protein_g: roundMacro(Number(s.est_protein_g) || 0),
      est_carbs_g: roundMacro(Number(s.est_carbs_g) || 0),
      est_fat_g: roundMacro(Number(s.est_fat_g) || 0),
      est_fiber_g: roundMacro(Number(s.est_fiber_g) || 0),
    }));

  const payload = {
    goal_type: toSafeGoalType(goalType),
    meals_fingerprint: (mealsFingerprint || "v1").slice(0, 200),
    adherence_status: String(advice.adherence_status || "On Track").slice(0, 64),
    adherence_summary: String(advice.adherence_summary || "Daily summary generated.").slice(0, 2000),
    highlights: sanitizedHighlights,
    gaps_to_close: sanitizedGaps,
    next_meal_suggestions: sanitizedSuggestions,
    disclaimer: String(advice.disclaimer || "General nutrition guidance only.").slice(0, 400),
    consumed_calories: roundCalories(clamp(consumed.calories, 0, 30000)),
    consumed_protein_g: roundMacro(clamp(consumed.protein_g, 0, 2000)),
    consumed_carbs_g: roundMacro(clamp(consumed.carbs_g, 0, 4000)),
    consumed_fat_g: roundMacro(clamp(consumed.fat_g, 0, 2000)),
    consumed_fiber_g: roundMacro(clamp(consumed.fiber_g, 0, 600)),
  };

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        ...payload,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        user_id: uid,
        summary_date: summaryDate,
        ...payload,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  let updatedAtLabel = "Just now";
  try {
    updatedAtLabel = new Date().toLocaleTimeString([], {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    // ignore
  }

  return {
    summary_date: summaryDate,
    goal_type: payload.goal_type,
    meals_fingerprint: payload.meals_fingerprint,
    adherence_status: payload.adherence_status,
    adherence_summary: payload.adherence_summary,
    highlights: payload.highlights,
    gaps_to_close: payload.gaps_to_close,
    next_meal_suggestions: payload.next_meal_suggestions,
    disclaimer: payload.disclaimer,
    consumed: {
      calories: payload.consumed_calories,
      protein_g: payload.consumed_protein_g,
      carbs_g: payload.consumed_carbs_g,
      fat_g: payload.consumed_fat_g,
      fiber_g: payload.consumed_fiber_g,
    },
    updatedAtLabel,
  };
}
