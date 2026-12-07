import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import {
  formatDisplayDate,
  type LoggedMeal,
  type NutritionTotals,
} from "../types/nutrition";
import { MealReviewEditor, type MealReviewValue } from "./MealReviewEditor";

interface DailyMealsLedgerProps {
  meals: LoggedMeal[];
  dailyTotals: NutritionTotals;
  selectedDate: string;
  isToday: boolean;
  isLoadingDay: boolean;
  isSavingMeal: boolean;
  savingMealPhase: string | null;
  onUpdateMeal: (mealId: string, updated: LoggedMeal) => Promise<void>;
  onDeleteMeal: (mealId: string) => Promise<void>;
  onLoadSampleDay: () => Promise<void>;
}

export function DailyMealsLedger({
  meals,
  dailyTotals,
  selectedDate,
  isToday,
  isLoadingDay,
  isSavingMeal,
  savingMealPhase,
  onUpdateMeal,
  onDeleteMeal,
  onLoadSampleDay,
}: DailyMealsLedgerProps) {
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (mealId: string) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [mealId]: !prev[mealId],
    }));
  };

  const handleSaveEdit = async (meal: LoggedMeal, nextValue: MealReviewValue) => {
    await onUpdateMeal(meal.id, {
      ...meal,
      meal_slot: nextValue.meal_slot,
      items: nextValue.items,
    });
    setEditingMealId(null);
  };

  const handleConfirmDelete = async (mealId: string) => {
    setDeletingId(mealId);
    try {
      await onDeleteMeal(mealId);
      setPendingDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const headingLabel = isToday
    ? "Today's Meal Log"
    : `Meal Log · ${formatDisplayDate(selectedDate)}`;

  const SLOT_TITLE_COLOR: Record<LoggedMeal["meal_slot"], string> = {
    Breakfast: "text-amber-700",
    Lunch: "text-emerald-700",
    Snack: "text-rose-600",
    Dinner: "text-indigo-700",
  };

  return (
    <section
      id="daily-ledger"
      aria-label="Logged meals for selected date"
      className="bg-white border border-sky-200/80 rounded-xl overflow-hidden shadow-xs"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3 px-5 sm:px-6 py-4 bg-gradient-to-r from-sky-50/85 via-teal-50/55 to-emerald-50/60 border-b border-sky-100">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            {headingLabel}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
            Itemized weights, photos, notes, macros, and fiber saved to your account.
          </p>
        </div>

        {meals.length === 0 && !isLoadingDay && (
          <button
            type="button"
            disabled={isSavingMeal}
            onClick={() => void onLoadSampleDay()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add sample meals
          </button>
        )}
      </div>

      <div className="px-5 sm:px-6 pb-5 sm:pb-6">
        {isLoadingDay ? (
          <div className="py-6 space-y-4 animate-pulse" aria-busy="true">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-lg bg-sky-100/70 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-sky-100/70 rounded w-1/3" />
                <div className="h-3 bg-slate-100 rounded w-2/3" />
              </div>
            </div>
            <div className="h-24 bg-slate-50 rounded-lg border border-slate-100" />
          </div>
        ) : meals.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-100 to-emerald-100 text-teal-700 mx-auto flex items-center justify-center mb-3">
              <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No meals logged for {isToday ? "today" : formatDisplayDate(selectedDate)}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
              Upload a plate photo or add notes in the capture panel to log a meal for this date.
            </p>
            <button
              type="button"
              disabled={isSavingMeal}
              onClick={() => void onLoadSampleDay()}
              className="mt-4 min-h-[42px] px-4 py-2 rounded-lg border border-teal-300 bg-teal-50/70 hover:bg-teal-100/80 text-xs font-semibold text-teal-900 transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
            >
              {isSavingMeal ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  {savingMealPhase || "Adding..."}
                </>
              ) : (
                "Seed Sample Breakfast & Lunch"
              )}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80">
            {meals.map((meal) => {
              if (editingMealId === meal.id) {
                return (
                  <div key={meal.id} className="py-4">
                    <MealReviewEditor
                      mode="edit"
                      isSaving={isSavingMeal}
                      savingLabel={savingMealPhase}
                      initialValue={{
                        meal_slot: meal.meal_slot,
                        items: meal.items,
                        confidence_score: meal.confidence_score,
                        model_assumptions: meal.model_assumptions,
                        image_url: meal.image_url,
                        narration_text: meal.narration_text,
                        has_voice_note: meal.has_voice_note,
                      }}
                      onSave={(val) => handleSaveEdit(meal, val)}
                      onCancel={() => setEditingMealId(null)}
                    />
                  </div>
                );
              }

              const isExpanded = !collapsedIds[meal.id];
              const confidencePct = Math.round(meal.confidence_score * 100);
              const isDeleting = pendingDeleteId === meal.id;
              const isBusyDeleting = deletingId === meal.id;

              return (
                <article key={meal.id} className="py-5 first:pt-4 last:pb-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {meal.image_url ? (
                        <div className="w-16 h-16 sm:w-20 sm:h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          {!brokenImageIds[meal.id] ? (
                            <img
                              src={meal.image_url}
                              alt={`${meal.meal_slot} photo`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImageIds((prev) => ({ ...prev, [meal.id]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-16 rounded-lg border border-emerald-100 bg-emerald-50/50 flex items-center justify-center text-emerald-500 shrink-0">
                          <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h3 className={`text-base font-bold ${SLOT_TITLE_COLOR[meal.meal_slot]}`}>
                            {meal.meal_slot}
                          </h3>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {meal.loggedAt}
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            {meal.items.length} {meal.items.length === 1 ? "item" : "items"}
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            {confidencePct}% confidence
                            {meal.is_user_verified && (
                              <>
                                <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                                <span className="text-emerald-700 font-semibold">Verified</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                          <span className="font-bold text-slate-900">
                            {meal.totals.calories} kcal
                          </span>
                          <span className="text-blue-700 font-semibold">
                            P {meal.totals.protein_g}g
                          </span>
                          <span className="text-amber-700 font-semibold">
                            C {meal.totals.carbs_g}g
                          </span>
                          <span className="text-fuchsia-700 font-semibold">
                            F {meal.totals.fat_g}g
                          </span>
                          <span className="text-emerald-700 font-semibold">
                            Fiber {meal.totals.fiber_g}g
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      {isDeleting ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusyDeleting}
                            onClick={() => void handleConfirmDelete(meal.id)}
                            className="min-h-[36px] px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            {isBusyDeleting && (
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                            )}
                            Delete
                          </button>
                          <button
                            type="button"
                            disabled={isBusyDeleting}
                            onClick={() => setPendingDeleteId(null)}
                            className="min-h-[36px] px-2.5 py-1 rounded-md border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingMealId(meal.id)}
                            aria-label={`Edit ${meal.meal_slot}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(meal.id)}
                            aria-label={`Delete ${meal.meal_slot}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleExpand(meal.id)}
                            aria-label={isExpanded ? "Collapse items" : "Expand items"}
                            aria-expanded={isExpanded}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Expandable Itemized Nutrition Table + Saved Narration & Voice Clip */}
                  {isExpanded && (
                    <div className="mt-3.5 space-y-3">
                      {meal.narration_text && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          <span className="font-semibold text-slate-700">Narration: </span>
                          {meal.narration_text}
                        </p>
                      )}

                      {meal.audio_url && (
                        <div className="max-w-sm">
                          <audio controls src={meal.audio_url} className="w-full h-8" />
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                              <th className="py-2 pr-3 font-semibold">Food Item</th>
                              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">Weight</th>
                              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">kcal</th>
                              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap text-blue-700">Prot</th>
                              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap text-amber-700">Carb</th>
                              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap text-fuchsia-700">Fat</th>
                              <th className="py-2 pl-2 text-right font-semibold whitespace-nowrap text-emerald-700">Fiber</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {meal.items.map((item) => (
                              <tr key={item.id} className="hover:bg-emerald-50/35">
                                <td className="py-2.5 pr-3">
                                  <div className="font-medium text-slate-900">{item.food_name}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {item.preparation_method}
                                    {item.quantity_description ? ` · ${item.quantity_description}` : ""}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                  {item.estimated_grams}g
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                  {item.calories}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono text-blue-800 tabular-nums whitespace-nowrap">
                                  {item.protein_g}g
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono text-amber-800 tabular-nums whitespace-nowrap">
                                  {item.carbs_g}g
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono text-fuchsia-800 tabular-nums whitespace-nowrap">
                                  {item.fat_g}g
                                </td>
                                <td className="py-2.5 pl-2 text-right font-mono text-emerald-700 font-semibold tabular-nums whitespace-nowrap">
                                  {item.fiber_g}g
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {meal.model_assumptions && (
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          <span className="font-medium text-slate-600">Assumptions: </span>
                          {meal.model_assumptions}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Daily Totals Footer Strip */}
        {meals.length > 0 && !isLoadingDay && (
          <div className="mt-3 px-4 py-3 rounded-lg bg-gradient-to-r from-emerald-900 via-teal-900 to-sky-900 text-white flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-emerald-100">
              Daily Logged Total ({meals.length} {meals.length === 1 ? "meal" : "meals"})
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs sm:text-sm tabular-nums">
              <span className="font-bold text-white">{dailyTotals.calories} kcal</span>
              <span className="text-sky-300 font-semibold">P {dailyTotals.protein_g}g</span>
              <span className="text-amber-300 font-semibold">C {dailyTotals.carbs_g}g</span>
              <span className="text-fuchsia-300 font-semibold">F {dailyTotals.fat_g}g</span>
              <span className="text-emerald-300 font-semibold">Fiber {dailyTotals.fiber_g}g</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
