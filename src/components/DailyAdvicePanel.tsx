import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2, RefreshCw } from "lucide-react";
import {
  formatDisplayDate,
  type NutritionGoals,
  type SavedDailySummary,
} from "../types/nutrition";

interface DailyAdvicePanelProps {
  selectedDate: string;
  isToday: boolean;
  goals: NutritionGoals;
  savedSummary: SavedDailySummary | null;
  isSummaryStale: boolean;
  isLoadingDay: boolean;
  isGenerating: boolean;
  onGenerateAndSave: () => Promise<SavedDailySummary>;
}

export function DailyAdvicePanel({
  selectedDate,
  isToday,
  goals,
  savedSummary,
  isSummaryStale,
  isLoadingDay,
  isGenerating,
  onGenerateAndSave,
}: DailyAdvicePanelProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTrigger = async () => {
    setErrorMessage(null);
    try {
      await onGenerateAndSave();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not generate daily advice right now."
      );
    }
  };

  return (
    <section
      id="daily-advice"
      aria-label="Personalized daily nutrition summary and advice"
      className="bg-white border border-indigo-200/80 rounded-xl overflow-hidden shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-emerald-50/60 border-b border-indigo-100">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Daily Advice &amp; Saved Summary
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
            Saved per date for{" "}
            <span className="font-semibold text-indigo-800">
              {isToday ? "Today" : formatDisplayDate(selectedDate)}
            </span>{" "}
            based on your calories, protein, and fiber headroom.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleTrigger()}
          disabled={isGenerating || isLoadingDay}
          className="min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:from-slate-300 disabled:to-slate-300 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Generating &amp; Saving...
            </>
          ) : savedSummary ? (
            <>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              {isSummaryStale ? "Regenerate Updated Summary" : "Regenerate Advice"}
            </>
          ) : (
            <>
              Generate Daily Advice &amp; Summary
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>

      <div className="p-5 sm:p-6">
        {errorMessage && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs sm:text-sm text-rose-800 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isSummaryStale && savedSummary && !isGenerating && (
          <div className="mb-4 p-3 rounded-lg border border-amber-200 bg-amber-50/85 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              Meals or nutrition targets changed after this summary was saved. Regenerate to refresh recommendations.
            </span>
            <button
              type="button"
              onClick={() => void handleTrigger()}
              className="font-semibold text-amber-900 underline underline-offset-2 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
            >
              Update now
            </button>
          </div>
        )}

        {isLoadingDay ? (
          <div className="space-y-3 animate-pulse" aria-busy="true">
            <div className="h-4 bg-indigo-100/70 rounded w-1/3" />
            <div className="h-3.5 bg-slate-100 rounded w-full" />
            <div className="h-3.5 bg-slate-100 rounded w-4/5" />
          </div>
        ) : !savedSummary && !isGenerating ? (
          <div className="text-sm text-slate-600 leading-relaxed">
            No summary saved for{" "}
            <span className="font-semibold text-slate-900">
              {isToday ? "today" : formatDisplayDate(selectedDate)}
            </span>{" "}
            yet. Click{" "}
            <span className="font-semibold text-indigo-700">
              Generate Daily Advice &amp; Summary
            </span>{" "}
            to evaluate intake against your{" "}
            <span className="font-semibold text-slate-900">{goals.goalType}</span> targets and
            save the recommendations to this date.
          </div>
        ) : isGenerating && !savedSummary ? (
          <div className="space-y-3 animate-pulse" aria-busy="true">
            <div className="h-4 bg-indigo-100/70 rounded w-1/3" />
            <div className="h-3.5 bg-slate-100 rounded w-full" />
            <div className="h-3.5 bg-slate-100 rounded w-5/6" />
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-20 bg-emerald-50 rounded-lg" />
              <div className="h-20 bg-amber-50 rounded-lg" />
            </div>
          </div>
        ) : savedSummary ? (
          <div className="space-y-6">
            {/* Adherence Status & Summary */}
            <div>
              <div className="text-xs text-slate-500 tabular-nums">
                Status:{" "}
                <span className="font-bold text-emerald-700">
                  {savedSummary.adherence_status}
                </span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="text-indigo-700 font-medium">Goal: {savedSummary.goal_type}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span>Saved {savedSummary.updatedAtLabel}</span>
              </div>
              <p className="mt-2 text-sm text-slate-800 leading-relaxed">
                {savedSummary.adherence_summary}
              </p>
            </div>

            {/* Strengths & Priorities */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-lg bg-emerald-50/75 p-4">
                <h3 className="text-xs font-bold text-emerald-900 mb-2">What&apos;s Working</h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-emerald-950/85 list-disc pl-4">
                  {savedSummary.highlights.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-amber-50/80 p-4">
                <h3 className="text-xs font-bold text-amber-900 mb-2">Priorities to Close</h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-amber-950/85 list-disc pl-4">
                  {savedSummary.gaps_to_close.map((gap, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {gap}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Practical Next-Meal Suggestions */}
            {savedSummary.next_meal_suggestions.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-bold text-indigo-900 mb-3">
                  {isToday ? "Practical Next-Meal Ideas" : "Actionable Meal Ideas"}
                </h3>
                <div className="divide-y divide-slate-100">
                  {savedSummary.next_meal_suggestions.map((suggestion, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">
                          {suggestion.title}
                        </h4>
                        <div className="font-mono text-xs text-slate-600 tabular-nums">
                          <span className="font-bold text-slate-900">
                            {Math.round(suggestion.est_calories)} kcal
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                          <span className="text-blue-700 font-semibold">
                            P {suggestion.est_protein_g}g
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                          <span className="text-amber-700 font-semibold">
                            C {suggestion.est_carbs_g}g
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                          <span className="text-fuchsia-700 font-semibold">
                            F {suggestion.est_fat_g}g
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-semibold">
                            Fiber {suggestion.est_fiber_g}g
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {suggestion.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Non-medical guidance note */}
            {savedSummary.disclaimer && (
              <p className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
                {savedSummary.disclaimer}
              </p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
