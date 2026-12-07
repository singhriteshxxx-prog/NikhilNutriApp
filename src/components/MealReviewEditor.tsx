import { useMemo, useState } from "react";
import { AlertCircle, Check, Loader2, Plus, Trash2, UtensilsCrossed, X } from "lucide-react";
import {
  formatDisplayDate,
  MEAL_SLOTS,
  createItemId,
  roundCalories,
  roundMacro,
  sumNutritionTotals,
  type MealSlot,
  type ParsedFoodItem,
} from "../types/nutrition";

export interface MealReviewValue {
  meal_slot: MealSlot;
  items: ParsedFoodItem[];
  confidence_score: number;
  model_assumptions: string;
  image_url?: string;
  imageUpload?: { mimeType: string; data: string } | null;
  audioUpload?: { mimeType: string; data: string } | null;
  narration_text?: string;
  has_voice_note?: boolean;
}

interface MealReviewEditorProps {
  initialValue: MealReviewValue;
  mode: "confirm" | "edit";
  targetDateLabel?: string;
  isToday?: boolean;
  isSaving?: boolean;
  savingLabel?: string | null;
  onSave: (value: MealReviewValue) => Promise<void> | void;
  onCancel: () => void;
}

export function MealReviewEditor({
  initialValue,
  mode,
  targetDateLabel,
  isToday = true,
  isSaving = false,
  savingLabel,
  onSave,
  onCancel,
}: MealReviewEditorProps) {
  const [mealSlot, setMealSlot] = useState<MealSlot>(initialValue.meal_slot);
  const [items, setItems] = useState<ParsedFoodItem[]>(() =>
    initialValue.items.map((item) => ({ ...item, id: item.id || createItemId() }))
  );
  const [scaleByWeight, setScaleByWeight] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const totals = useMemo(() => sumNutritionTotals(items), [items]);
  const confidencePct = Math.round(initialValue.confidence_score * 100);

  const updateItemField = (
    itemId: string,
    field: keyof ParsedFoodItem,
    rawValue: string
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;

        if (
          field === "food_name" ||
          field === "preparation_method" ||
          field === "quantity_description"
        ) {
          return { ...item, [field]: rawValue };
        }

        const parsedNum = Math.max(0, Number(rawValue) || 0);

        if (field === "estimated_grams") {
          const oldGrams = item.estimated_grams;
          if (scaleByWeight && oldGrams > 0 && parsedNum > 0) {
            const ratio = parsedNum / oldGrams;
            return {
              ...item,
              estimated_grams: roundCalories(parsedNum),
              calories: roundCalories(item.calories * ratio),
              protein_g: roundMacro(item.protein_g * ratio),
              carbs_g: roundMacro(item.carbs_g * ratio),
              fat_g: roundMacro(item.fat_g * ratio),
              fiber_g: roundMacro(item.fiber_g * ratio),
            };
          }
          return { ...item, estimated_grams: roundCalories(parsedNum) };
        }

        if (field === "calories") {
          return { ...item, calories: roundCalories(parsedNum) };
        }

        return { ...item, [field]: roundMacro(parsedNum) };
      })
    );
  };

  const handleAddRow = () => {
    if (items.length >= 25) return;
    setItems((prev) => [
      ...prev,
      {
        id: createItemId(),
        food_name: "Additional Item",
        preparation_method: "prepared",
        estimated_grams: 100,
        quantity_description: "1 serving",
        calories: 100,
        protein_g: 5,
        carbs_g: 12,
        fat_g: 3,
        fiber_g: 2,
      },
    ]);
  };

  const handleRemoveRow = (itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleSubmit = async () => {
    if (items.length === 0 || isSaving) return;
    setSaveError(null);
    try {
      await onSave({
        ...initialValue,
        meal_slot: mealSlot,
        items,
      });
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Could not save meal. Your edits are preserved — try again."
      );
    }
  };

  const confirmCtaLabel =
    mode === "edit"
      ? "Save Meal Changes"
      : isToday || !targetDateLabel
        ? "Add to Today's Log"
        : `Add to ${formatDisplayDate(targetDateLabel)}`;

  return (
    <section
      aria-label={mode === "confirm" ? "Review parsed meal" : "Edit logged meal"}
      className="bg-white border border-teal-300 rounded-xl p-5 sm:p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-teal-100">
        <div className="flex items-start gap-3.5 min-w-0">
          {initialValue.image_url && (
            <div className="w-16 h-16 rounded-lg overflow-hidden border border-teal-200 bg-slate-100 shrink-0">
              {!imgError ? (
                <img
                  src={initialValue.image_url}
                  alt={`${mealSlot} preview`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
                </div>
              )}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-teal-950">
              {mode === "confirm" ? "Review & Confirm Meal" : "Edit Logged Meal"}
            </h2>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              <span>
                {items.length} {items.length === 1 ? "item" : "items"}
              </span>
              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
              <span className="text-teal-700 font-medium">Confidence {confidencePct}%</span>
              {initialValue.has_voice_note && (
                <>
                  <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                  <span className="text-indigo-700 font-medium">Includes voice note</span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          aria-label="Discard review"
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Meal Slot + Auto-scale weight toggle */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {MEAL_SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              disabled={isSaving}
              onClick={() => setMealSlot(slot)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mealSlot === slot
                  ? "bg-teal-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {slot}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={scaleByWeight}
            onChange={(e) => setScaleByWeight(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
          />
          Auto-scale macros when editing grams
        </label>
      </div>

      {/* Model Assumptions Note */}
      {initialValue.model_assumptions && (
        <div className="mt-4 p-3 rounded-lg bg-sky-50/75 border border-sky-200/80 text-xs text-sky-950 leading-relaxed">
          <span className="font-semibold text-sky-900">Estimation notes: </span>
          {initialValue.model_assumptions}
        </div>
      )}

      {/* Editable Itemized Breakdown */}
      <div className="mt-4 divide-y divide-slate-100 border-t border-b border-slate-100">
        {items.map((item) => (
          <div key={item.id} className="py-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                <input
                  type="text"
                  aria-label="Food name"
                  value={item.food_name}
                  onChange={(e) => updateItemField(item.id, "food_name", e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                />
                <input
                  type="text"
                  aria-label="Preparation method"
                  value={item.preparation_method}
                  onChange={(e) =>
                    updateItemField(item.id, "preparation_method", e.target.value)
                  }
                  placeholder="Preparation method"
                  className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 focus:outline-none focus:border-teal-600"
                />
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleRemoveRow(item.id)}
                aria-label={`Remove ${item.food_name}`}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Weight (g)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={item.estimated_grams}
                  onChange={(e) => updateItemField(item.id, "estimated_grams", e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Calories
                </label>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={item.calories}
                  onChange={(e) => updateItemField(item.id, "calories", e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-2 py-1.5 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-blue-700 mb-1">
                  Protein (g)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={item.protein_g}
                  onChange={(e) => updateItemField(item.id, "protein_g", e.target.value)}
                  className="w-full rounded-md border border-blue-200 bg-blue-50/40 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={item.carbs_g}
                  onChange={(e) => updateItemField(item.id, "carbs_g", e.target.value)}
                  className="w-full rounded-md border border-amber-200 bg-amber-50/40 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-fuchsia-700 mb-1">
                  Fat (g)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={item.fat_g}
                  onChange={(e) => updateItemField(item.id, "fat_g", e.target.value)}
                  className="w-full rounded-md border border-fuchsia-200 bg-fuchsia-50/40 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:border-fuchsia-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                  Fiber (g)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={item.fiber_g}
                  onChange={(e) => updateItemField(item.id, "fiber_g", e.target.value)}
                  className="w-full rounded-md border border-emerald-200 bg-emerald-50/40 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3">
        <button
          type="button"
          onClick={handleAddRow}
          disabled={isSaving || items.length >= 25}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-950 py-1.5 cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Add food item
        </button>
      </div>

      {/* Live Recomputed Totals Bar */}
      <div className="mt-4 p-3.5 rounded-lg bg-gradient-to-r from-emerald-50 via-teal-50/80 to-sky-50 border border-teal-200/80 grid grid-cols-5 gap-2 text-center">
        <div>
          <div className="text-[11px] text-slate-600 font-medium">Calories</div>
          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
            {totals.calories}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-blue-700 font-semibold">Protein</div>
          <div className="font-mono text-sm font-bold text-blue-900 tabular-nums mt-0.5">
            {totals.protein_g}g
          </div>
        </div>
        <div>
          <div className="text-[11px] text-amber-700 font-semibold">Carbs</div>
          <div className="font-mono text-sm font-bold text-amber-900 tabular-nums mt-0.5">
            {totals.carbs_g}g
          </div>
        </div>
        <div>
          <div className="text-[11px] text-fuchsia-700 font-semibold">Fat</div>
          <div className="font-mono text-sm font-bold text-fuchsia-900 tabular-nums mt-0.5">
            {totals.fat_g}g
          </div>
        </div>
        <div>
          <div className="text-[11px] text-emerald-700 font-semibold">Fiber</div>
          <div className="font-mono text-sm font-bold text-emerald-900 tabular-nums mt-0.5">
            {totals.fiber_g}g
          </div>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="mt-4 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs sm:text-sm text-rose-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Confirm / Cancel Actions */}
      <div className="mt-5 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 transition-colors cursor-pointer disabled:opacity-40"
        >
          {mode === "confirm" ? "Discard" : "Cancel"}
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={items.length === 0 || isSaving}
          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:from-slate-300 disabled:to-slate-300 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              {savingLabel || "Saving meal..."}
            </>
          ) : (
            <>
              <Check className="w-4 h-4" aria-hidden="true" />
              {confirmCtaLabel}
            </>
          )}
        </button>
      </div>
    </section>
  );
}
