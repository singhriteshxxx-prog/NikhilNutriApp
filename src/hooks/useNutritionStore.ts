import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { extractFriendlyError } from "../firebase";
import { fetchDailyAdvice } from "../services/api";
import {
  createMealInFirestore,
  deleteMealInFirestore,
  fetchDailySummaryFromFirestore,
  fetchMealsForDateFromFirestore,
  fetchRecentLoggedDatesFromFirestore,
  fetchUserGoalsFromFirestore,
  saveDailySummaryToFirestore,
  saveUserGoalsToFirestore,
  updateMealInFirestore,
} from "../services/firestoreRepository";
import { uploadMealMediaAsset } from "../services/mediaStorage";
import {
  buildDefaultGoals,
  buildSeededMeals,
  localStorageRepository,
} from "../services/storageRepository";
import {
  computeMealsFingerprint,
  createItemId,
  formatTimeLabelForTimezone,
  getTodayDateKey,
  roundCalories,
  roundMacro,
  shiftDateKey,
  sumNutritionTotals,
  type LoggedMeal,
  type NutritionGoals,
  type NutritionTotals,
  type SavedDailySummary,
} from "../types/nutrition";

export interface NewMealUploadInput {
  meal_slot: LoggedMeal["meal_slot"];
  items: LoggedMeal["items"];
  confidence_score: number;
  model_assumptions: string;
  narration_text?: string;
  has_voice_note?: boolean;
  imagePreviewUrl?: string;
  imageUpload?: { mimeType: string; data: string } | null;
  audioUpload?: { mimeType: string; data: string } | null;
}

export interface UseNutritionStoreResult {
  todayDateKey: string;
  selectedDate: string;
  isToday: boolean;
  recentLoggedDates: string[];
  setSelectedDate: (nextDate: string) => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;
  goToToday: () => void;
  goals: NutritionGoals;
  meals: LoggedMeal[];
  dailyTotals: NutritionTotals;
  remaining: NutritionTotals;
  savedSummary: SavedDailySummary | null;
  isSummaryStale: boolean;
  isLoadingDay: boolean;
  isSavingMeal: boolean;
  savingMealPhase: string | null;
  isSavingGoals: boolean;
  isGeneratingSummary: boolean;
  storeError: string | null;
  clearStoreError: () => void;
  updateGoals: (next: Omit<NutritionGoals, "updatedAt">) => Promise<void>;
  addMeal: (input: NewMealUploadInput) => Promise<LoggedMeal>;
  updateMeal: (mealId: string, updated: LoggedMeal) => Promise<void>;
  deleteMeal: (mealId: string) => Promise<void>;
  generateAndSaveDailySummary: () => Promise<SavedDailySummary>;
  loadSampleMealsForSelectedDate: () => Promise<void>;
}

const DEMO_UID = "local-demo-user";

export function useNutritionStore(): UseNutritionStoreResult {
  const { authReady, user, profile, timezone, isDemoMode } = useAuth();
  const isCloudUser = Boolean(authReady && user && profile && !isDemoMode);
  const activeUid = isCloudUser ? user!.uid : DEMO_UID;

  const todayDateKey = useMemo(() => getTodayDateKey(timezone), [timezone]);
  const [selectedDate, setSelectedDateState] = useState<string>(() =>
    getTodayDateKey(timezone)
  );

  const [goals, setGoals] = useState<NutritionGoals>(() => buildDefaultGoals());
  const [meals, setMeals] = useState<LoggedMeal[]>([]);
  const [recentLoggedDates, setRecentLoggedDates] = useState<string[]>([]);
  const [savedSummary, setSavedSummary] = useState<SavedDailySummary | null>(null);

  const [isLoadingDay, setIsLoadingDay] = useState(false);
  const [isSavingMeal, setIsSavingMeal] = useState(false);
  const [savingMealPhase, setSavingMealPhase] = useState<string | null>(null);
  const [isSavingGoals, setIsSavingGoals] = useState(false);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);

  const setSelectedDate = useCallback((nextDate: string) => {
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(nextDate)) {
      setSelectedDateState(nextDate);
    }
  }, []);

  const goToPreviousDay = useCallback(() => {
    setSelectedDateState((prev) => shiftDateKey(prev, -1));
  }, []);

  const goToNextDay = useCallback(() => {
    setSelectedDateState((prev) => shiftDateKey(prev, 1));
  }, []);

  const goToToday = useCallback(() => {
    setSelectedDateState(todayDateKey);
  }, [todayDateKey]);

  // Reset selected date to user's today when switching accounts or entering demo mode
  useEffect(() => {
    setSelectedDateState(todayDateKey);
  }, [activeUid, todayDateKey]);

  // Load user goals + recent logged dates when session changes
  useEffect(() => {
    if (!authReady) return;
    if (!isCloudUser && !isDemoMode) {
      setMeals([]);
      setSavedSummary(null);
      setRecentLoggedDates([]);
      return;
    }

    let cancelled = false;
    setStoreError(null);

    if (isDemoMode) {
      setGoals(localStorageRepository.loadGoals(DEMO_UID));
      setRecentLoggedDates(localStorageRepository.listLoggedDates(DEMO_UID));
      return;
    }

    (async () => {
      try {
        const [loadedGoals, dates] = await Promise.all([
          fetchUserGoalsFromFirestore(activeUid),
          fetchRecentLoggedDatesFromFirestore(activeUid),
        ]);
        if (!cancelled) {
          setGoals(loadedGoals);
          setRecentLoggedDates(dates);
        }
      } catch (err) {
        if (!cancelled) {
          setStoreError(extractFriendlyError(err, "Unable to load your saved nutrition goals."));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, isCloudUser, isDemoMode, activeUid]);

  // Load meals & saved daily summary whenever selectedDate or user changes
  useEffect(() => {
    if (!authReady) return;
    if (!isCloudUser && !isDemoMode) return;

    let cancelled = false;
    setStoreError(null);

    if (isDemoMode) {
      const existing = localStorageRepository.loadMealsForDate(DEMO_UID, selectedDate);
      if (existing !== null) {
        setMeals(existing);
      } else if (selectedDate === todayDateKey) {
        const seeded = buildSeededMeals(selectedDate);
        localStorageRepository.saveMealsForDate(DEMO_UID, selectedDate, seeded);
        setMeals(seeded);
        setRecentLoggedDates(localStorageRepository.listLoggedDates(DEMO_UID));
      } else {
        setMeals([]);
      }
      setSavedSummary(localStorageRepository.loadSummaryForDate(DEMO_UID, selectedDate));
      setIsLoadingDay(false);
      return;
    }

    setIsLoadingDay(true);
    (async () => {
      try {
        const [loadedMeals, loadedSummary] = await Promise.all([
          fetchMealsForDateFromFirestore(activeUid, selectedDate),
          fetchDailySummaryFromFirestore(activeUid, selectedDate, timezone),
        ]);
        if (!cancelled) {
          setMeals(loadedMeals);
          setSavedSummary(loadedSummary);
        }
      } catch (err) {
        if (!cancelled) {
          setStoreError(
            extractFriendlyError(err, `Could not load your log for ${selectedDate}.`)
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDay(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, isCloudUser, isDemoMode, activeUid, selectedDate, todayDateKey, timezone]);

  const dailyTotals = useMemo(
    () => sumNutritionTotals(meals.map((meal) => meal.totals)),
    [meals]
  );

  const remaining = useMemo<NutritionTotals>(
    () => ({
      calories: roundCalories(goals.calories - dailyTotals.calories),
      protein_g: roundMacro(goals.protein_g - dailyTotals.protein_g),
      carbs_g: roundMacro(goals.carbs_g - dailyTotals.carbs_g),
      fat_g: roundMacro(goals.fat_g - dailyTotals.fat_g),
      fiber_g: roundMacro(goals.fiber_g - dailyTotals.fiber_g),
    }),
    [goals, dailyTotals]
  );

  const currentFingerprint = useMemo(
    () => computeMealsFingerprint(meals, goals),
    [meals, goals]
  );

  const isSummaryStale = Boolean(
    savedSummary && savedSummary.meals_fingerprint !== currentFingerprint
  );

  const isToday = selectedDate === todayDateKey;

  const updateGoals = useCallback(
    async (next: Omit<NutritionGoals, "updatedAt">) => {
      setStoreError(null);
      setIsSavingGoals(true);
      try {
        if (isCloudUser) {
          const saved = await saveUserGoalsToFirestore(activeUid, next);
          setGoals(saved);
        } else {
          const localGoals: NutritionGoals = {
            ...next,
            calories: Math.max(800, roundCalories(next.calories)),
            protein_g: Math.max(20, roundMacro(next.protein_g)),
            carbs_g: Math.max(0, roundMacro(next.carbs_g)),
            fat_g: Math.max(10, roundMacro(next.fat_g)),
            fiber_g: Math.max(5, roundMacro(next.fiber_g)),
            updatedAt: new Date().toISOString(),
          };
          setGoals(localGoals);
          localStorageRepository.saveGoals(DEMO_UID, localGoals);
        }
      } catch (err) {
        const msg = extractFriendlyError(err, "Unable to save nutrition targets.");
        setStoreError(msg);
        throw new Error(msg);
      } finally {
        setIsSavingGoals(false);
      }
    },
    [isCloudUser, activeUid]
  );

  const addMeal = useCallback(
    async (input: NewMealUploadInput): Promise<LoggedMeal> => {
      setStoreError(null);
      setIsSavingMeal(true);
      const mealId = `meal_${Date.now()}_${createItemId().replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}`;

      try {
        const normalizedItems = input.items.map((item) => ({
          ...item,
          id: item.id || createItemId(),
        }));
        const computedTotals = sumNutritionTotals(normalizedItems);
        const loggedAt = formatTimeLabelForTimezone(timezone, new Date());

        let persistedImageUrl = input.imagePreviewUrl;
        let persistedAudioUrl: string | undefined;

        if (isCloudUser) {
          if (input.imageUpload?.data) {
            setSavingMealPhase("Uploading food photo...");
            persistedImageUrl = await uploadMealMediaAsset({
              uid: activeUid,
              mealId,
              kind: "image",
              mimeType: input.imageUpload.mimeType,
              base64Data: input.imageUpload.data,
            });
          } else if (persistedImageUrl?.startsWith("data:")) {
            persistedImageUrl = undefined;
          }

          if (input.audioUpload?.data) {
            setSavingMealPhase("Uploading voice clip...");
            persistedAudioUrl = await uploadMealMediaAsset({
              uid: activeUid,
              mealId,
              kind: "audio",
              mimeType: input.audioUpload.mimeType,
              base64Data: input.audioUpload.data,
            });
          }

          setSavingMealPhase("Saving meal to your cloud log...");
          const savedMeal = await createMealInFirestore(activeUid, {
            id: mealId,
            user_id: activeUid,
            dateKey: selectedDate,
            loggedAt,
            meal_slot: input.meal_slot,
            items: normalizedItems,
            totals: computedTotals,
            confidence_score: input.confidence_score,
            model_assumptions: input.model_assumptions,
            is_user_verified: true,
            narration_text: input.narration_text,
            image_url: persistedImageUrl,
            audio_url: persistedAudioUrl,
            has_voice_note: Boolean(input.has_voice_note || persistedAudioUrl),
          });

          setMeals((prev) => [...prev, savedMeal]);
          setRecentLoggedDates((prev) =>
            prev.includes(selectedDate)
              ? prev
              : [selectedDate, ...prev].sort((a, b) => b.localeCompare(a))
          );
          return savedMeal;
        }

        // Local Demo fallback
        const localMeal: LoggedMeal = {
          id: mealId,
          dateKey: selectedDate,
          loggedAt,
          meal_slot: input.meal_slot,
          items: normalizedItems,
          totals: computedTotals,
          confidence_score: input.confidence_score,
          model_assumptions: input.model_assumptions,
          is_user_verified: true,
          narration_text: input.narration_text,
          image_url: persistedImageUrl,
          has_voice_note: Boolean(input.has_voice_note),
          createdAtMs: Date.now(),
        };

        setMeals((prev) => {
          const updatedList = [...prev, localMeal];
          localStorageRepository.saveMealsForDate(DEMO_UID, selectedDate, updatedList);
          return updatedList;
        });
        setRecentLoggedDates(localStorageRepository.listLoggedDates(DEMO_UID));
        return localMeal;
      } catch (err) {
        const msg = extractFriendlyError(err, "Unable to save meal. Your edits have been kept.");
        setStoreError(msg);
        throw new Error(msg);
      } finally {
        setIsSavingMeal(false);
        setSavingMealPhase(null);
      }
    },
    [isCloudUser, activeUid, selectedDate, timezone]
  );

  const updateMeal = useCallback(
    async (mealId: string, updated: LoggedMeal) => {
      setStoreError(null);
      setIsSavingMeal(true);
      setSavingMealPhase("Saving meal edits...");
      try {
        const recomputed: LoggedMeal = {
          ...updated,
          id: mealId,
          is_user_verified: true,
          totals: sumNutritionTotals(updated.items),
        };

        if (isCloudUser) {
          const saved = await updateMealInFirestore(activeUid, recomputed);
          setMeals((prev) => prev.map((m) => (m.id === mealId ? saved : m)));
        } else {
          setMeals((prev) => {
            const nextList = prev.map((m) => (m.id === mealId ? recomputed : m));
            localStorageRepository.saveMealsForDate(DEMO_UID, selectedDate, nextList);
            return nextList;
          });
        }
      } catch (err) {
        const msg = extractFriendlyError(err, "Unable to save meal edits.");
        setStoreError(msg);
        throw new Error(msg);
      } finally {
        setIsSavingMeal(false);
        setSavingMealPhase(null);
      }
    },
    [isCloudUser, activeUid, selectedDate]
  );

  const deleteMeal = useCallback(
    async (mealId: string) => {
      setStoreError(null);
      try {
        if (isCloudUser) {
          await deleteMealInFirestore(activeUid, mealId);
          setMeals((prev) => {
            const nextList = prev.filter((m) => m.id !== mealId);
            if (nextList.length === 0) {
              setRecentLoggedDates((dates) => dates.filter((d) => d !== selectedDate));
            }
            return nextList;
          });
        } else {
          setMeals((prev) => {
            const nextList = prev.filter((m) => m.id !== mealId);
            localStorageRepository.saveMealsForDate(DEMO_UID, selectedDate, nextList);
            setRecentLoggedDates(localStorageRepository.listLoggedDates(DEMO_UID));
            return nextList;
          });
        }
      } catch (err) {
        const msg = extractFriendlyError(err, "Unable to delete meal.");
        setStoreError(msg);
        throw new Error(msg);
      }
    },
    [isCloudUser, activeUid, selectedDate]
  );

  const generateAndSaveDailySummary = useCallback(async (): Promise<SavedDailySummary> => {
    setStoreError(null);
    setIsGeneratingSummary(true);
    try {
      const advice = await fetchDailyAdvice({
        consumed: dailyTotals,
        goals,
        meals,
        summaryDate: selectedDate,
        isHistoricalDate: selectedDate !== todayDateKey,
        timezone,
      });

      const fingerprint = computeMealsFingerprint(meals, goals);

      if (isCloudUser) {
        const persisted = await saveDailySummaryToFirestore({
          uid: activeUid,
          summaryDate: selectedDate,
          goalType: goals.goalType,
          mealsFingerprint: fingerprint,
          consumed: dailyTotals,
          advice,
          timeZone: timezone,
        });
        setSavedSummary(persisted);
        return persisted;
      }

      const localSummary: SavedDailySummary = {
        ...advice,
        summary_date: selectedDate,
        goal_type: goals.goalType,
        meals_fingerprint: fingerprint,
        consumed: dailyTotals,
        updatedAtLabel: formatTimeLabelForTimezone(timezone, new Date()),
      };
      localStorageRepository.saveSummaryForDate(DEMO_UID, selectedDate, localSummary);
      setSavedSummary(localSummary);
      return localSummary;
    } catch (err) {
      const msg = extractFriendlyError(
        err,
        "Could not generate and save your daily summary."
      );
      setStoreError(msg);
      throw new Error(msg);
    } finally {
      setIsGeneratingSummary(false);
    }
  }, [
    dailyTotals,
    goals,
    meals,
    selectedDate,
    todayDateKey,
    timezone,
    isCloudUser,
    activeUid,
  ]);

  const loadSampleMealsForSelectedDate = useCallback(async () => {
    setStoreError(null);
    setIsSavingMeal(true);
    setSavingMealPhase("Adding sample meals...");
    try {
      const sampleMeals = buildSeededMeals(selectedDate).map((m) => ({
        ...m,
        id: `meal_${Date.now()}_${createItemId().replace(/[^a-zA-Z0-9]/g, "").slice(0, 6)}`,
      }));

      if (isCloudUser) {
        const created: LoggedMeal[] = [];
        for (const sm of sampleMeals) {
          const saved = await createMealInFirestore(activeUid, sm);
          created.push(saved);
        }
        setMeals((prev) => [...prev, ...created]);
        setRecentLoggedDates((prev) =>
          prev.includes(selectedDate)
            ? prev
            : [selectedDate, ...prev].sort((a, b) => b.localeCompare(a))
        );
      } else {
        setMeals((prev) => {
          const next = [...prev, ...sampleMeals];
          localStorageRepository.saveMealsForDate(DEMO_UID, selectedDate, next);
          return next;
        });
        setRecentLoggedDates(localStorageRepository.listLoggedDates(DEMO_UID));
      }
    } catch (err) {
      setStoreError(extractFriendlyError(err, "Unable to add sample meals."));
    } finally {
      setIsSavingMeal(false);
      setSavingMealPhase(null);
    }
  }, [isCloudUser, activeUid, selectedDate]);

  const clearStoreError = useCallback(() => setStoreError(null), []);

  return {
    todayDateKey,
    selectedDate,
    isToday,
    recentLoggedDates,
    setSelectedDate,
    goToPreviousDay,
    goToNextDay,
    goToToday,
    goals,
    meals,
    dailyTotals,
    remaining,
    savedSummary,
    isSummaryStale,
    isLoadingDay,
    isSavingMeal,
    savingMealPhase,
    isSavingGoals,
    isGeneratingSummary,
    storeError,
    clearStoreError,
    updateGoals,
    addMeal,
    updateMeal,
    deleteMeal,
    generateAndSaveDailySummary,
    loadSampleMealsForSelectedDate,
  };
}
