import { SlidersHorizontal } from "lucide-react";
import type { NutritionGoals, NutritionTotals } from "../types/nutrition";
import { DateNavigator } from "./DateNavigator";

interface DailyProgressSummaryProps {
  goals: NutritionGoals;
  dailyTotals: NutritionTotals;
  remaining: NutritionTotals;
  mealCount: number;
  timezone: string;
  selectedDate: string;
  todayDateKey: string;
  isToday: boolean;
  recentLoggedDates: string[];
  isLoadingDay: boolean;
  onSelectDate: (dateKey: string) => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onGoToToday: () => void;
  onOpenGoals: () => void;
}

interface MacroRowConfig {
  key: keyof Omit<NutritionTotals, "calories">;
  label: string;
  surfaceTint: string;
  labelColor: string;
  barColor: string;
  trackColor: string;
}

const MACRO_ROWS: MacroRowConfig[] = [
  {
    key: "protein_g",
    label: "Protein",
    surfaceTint: "bg-blue-50/80",
    labelColor: "text-blue-800",
    barColor: "bg-gradient-to-r from-blue-500 to-indigo-600",
    trackColor: "bg-blue-200/70",
  },
  {
    key: "carbs_g",
    label: "Carbs",
    surfaceTint: "bg-amber-50/85",
    labelColor: "text-amber-800",
    barColor: "bg-gradient-to-r from-amber-400 to-orange-500",
    trackColor: "bg-amber-200/75",
  },
  {
    key: "fat_g",
    label: "Fat",
    surfaceTint: "bg-fuchsia-50/75",
    labelColor: "text-fuchsia-800",
    barColor: "bg-gradient-to-r from-fuchsia-500 to-purple-600",
    trackColor: "bg-fuchsia-200/70",
  },
  {
    key: "fiber_g",
    label: "Fiber",
    surfaceTint: "bg-emerald-50/85",
    labelColor: "text-emerald-800",
    barColor: "bg-gradient-to-r from-emerald-500 to-teal-600",
    trackColor: "bg-emerald-200/75",
  },
];

function formatHeadroom(value: number, unit: string): { text: string; isOver: boolean } {
  const rounded = unit === "kcal" ? Math.round(value) : Math.round(value * 10) / 10;
  if (rounded >= 0) {
    return { text: `${rounded} ${unit} left`, isOver: false };
  }
  return { text: `${Math.abs(rounded)} ${unit} over`, isOver: true };
}

export function DailyProgressSummary({
  goals,
  dailyTotals,
  remaining,
  mealCount,
  timezone,
  selectedDate,
  todayDateKey,
  isToday,
  recentLoggedDates,
  isLoadingDay,
  onSelectDate,
  onPrevDay,
  onNextDay,
  onGoToToday,
  onOpenGoals,
}: DailyProgressSummaryProps) {
  const calPct =
    goals.calories > 0
      ? Math.min(100, Math.round((dailyTotals.calories / goals.calories) * 100))
      : 0;
  const calOver = dailyTotals.calories > goals.calories;
  const calHeadroom = formatHeadroom(remaining.calories, "kcal");
  const proteinHeadroom = formatHeadroom(remaining.protein_g, "g");
  const fiberHeadroom = formatHeadroom(remaining.fiber_g, "g");

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - calPct / 100);

  return (
    <section
      aria-label="Daily nutrition progress"
      className="bg-white border border-emerald-200/80 rounded-xl overflow-hidden shadow-xs"
    >
      {/* Vibrant Botanical Header Band */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 sm:px-6 py-4 sm:py-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {isToday ? "Today's Nutrition Balance" : "Daily Nutrition Balance"}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-emerald-50/95 tabular-nums">
              Goal: <span className="font-semibold text-white">{goals.goalType}</span>
              <span className="mx-2 text-white/50" aria-hidden="true">·</span>
              <span>
                {mealCount} {mealCount === 1 ? "meal" : "meals"} logged
              </span>
              <span className="mx-2 text-white/50" aria-hidden="true">·</span>
              <span className="font-mono text-xs">{timezone}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenGoals}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-950 bg-white/95 hover:bg-white px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            Goals &amp; Timezone
          </button>
        </div>
      </div>

      {/* Historical Date Switcher */}
      <div className="px-5 sm:px-6 py-3.5 bg-gradient-to-r from-emerald-50/60 via-white to-sky-50/50 border-b border-slate-100">
        <DateNavigator
          selectedDate={selectedDate}
          todayDateKey={todayDateKey}
          isToday={isToday}
          recentLoggedDates={recentLoggedDates}
          onSelectDate={onSelectDate}
          onPrevDay={onPrevDay}
          onNextDay={onNextDay}
          onGoToToday={onGoToToday}
        />
      </div>

      {/* Main Progress Grid */}
      <div
        className={`p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center transition-opacity duration-150 ${
          isLoadingDay ? "opacity-55" : "opacity-100"
        }`}
      >
        {/* Focal Calorie Anchor + Key Remaining Headroom */}
        <div className="lg:col-span-5 flex items-center gap-5">
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <defs>
                <linearGradient id="calRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={calOver ? "#F43F5E" : "#10B981"} />
                  <stop offset="55%" stopColor={calOver ? "#E11D48" : "#0D9488"} />
                  <stop offset="100%" stopColor={calOver ? "#BE123C" : "#0284C7"} />
                </linearGradient>
              </defs>
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="url(#calRingGrad)"
                strokeWidth="8.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums leading-none">
                {calPct}%
              </span>
              <span className="text-[11px] text-teal-700 font-medium mt-1">of target</span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-teal-700">Calories Consumed</div>
            <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
              <span className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {dailyTotals.calories.toLocaleString()}
              </span>
              <span className="font-mono text-sm text-slate-500 tabular-nums">
                / {goals.calories.toLocaleString()} kcal
              </span>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-slate-500">Calories</div>
                <div
                  className={`font-mono font-semibold tabular-nums mt-0.5 ${
                    calHeadroom.isOver ? "text-rose-600" : "text-teal-700"
                  }`}
                >
                  {calHeadroom.text}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Protein</div>
                <div className="font-mono font-semibold tabular-nums mt-0.5 text-blue-700">
                  {proteinHeadroom.text}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Fiber</div>
                <div className="font-mono font-semibold tabular-nums mt-0.5 text-emerald-700">
                  {fiberHeadroom.text}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Color-Tinted Macro & Fiber Progress Blocks */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {MACRO_ROWS.map((row) => {
            const consumed = dailyTotals[row.key];
            const target = goals[row.key];
            const pct = target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0;
            const headroom = formatHeadroom(remaining[row.key], "g");

            return (
              <div key={row.key} className={`rounded-lg p-3.5 space-y-2 ${row.surfaceTint}`}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className={`font-bold ${row.labelColor}`}>{row.label}</span>
                  <span className="font-mono text-xs text-slate-600 tabular-nums">
                    <strong className="text-slate-900 font-bold">{consumed}g</strong> / {target}g
                  </span>
                </div>
                <div
                  className={`h-2.5 w-full rounded-full overflow-hidden ${row.trackColor}`}
                  role="progressbar"
                  aria-label={`${row.label} progress`}
                  aria-valuenow={Math.round(consumed)}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(target)}
                >
                  <div
                    className={`h-full rounded-full ${row.barColor} transition-all duration-300`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className={`font-medium ${row.labelColor}`}>{pct}% reached</span>
                  <span className="text-slate-600 font-medium">{headroom.text}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
