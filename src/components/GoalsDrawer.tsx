import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Check, Loader2, LogOut, X } from "lucide-react";
import {
  COMMON_TIMEZONES,
  GOAL_PRESETS,
  GOAL_TYPES,
  isValidTimezone,
  type GoalType,
  type NutritionGoals,
  type UserProfile,
} from "../types/nutrition";

interface GoalsDrawerProps {
  isOpen: boolean;
  goals: NutritionGoals;
  timezone: string;
  profile: UserProfile | null;
  isDemoMode: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSaveGoals: (next: Omit<NutritionGoals, "updatedAt">) => Promise<void>;
  onChangeTimezone: (nextTimezone: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function GoalsDrawer({
  isOpen,
  goals,
  timezone,
  profile,
  isDemoMode,
  isSaving,
  onClose,
  onSaveGoals,
  onChangeTimezone,
  onSignOut,
}: GoalsDrawerProps) {
  const [goalType, setGoalType] = useState<GoalType>(goals.goalType);
  const [calories, setCalories] = useState(goals.calories);
  const [protein, setProtein] = useState(goals.protein_g);
  const [carbs, setCarbs] = useState(goals.carbs_g);
  const [fat, setFat] = useState(goals.fat_g);
  const [fiber, setFiber] = useState(goals.fiber_g);
  const [selectedTimezone, setSelectedTimezone] = useState(timezone);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timezoneOptions = useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    try {
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browserTz && isValidTimezone(browserTz)) {
        set.add(browserTz);
      }
    } catch {
      // ignore
    }
    if (timezone && isValidTimezone(timezone)) {
      set.add(timezone);
    }
    return Array.from(set);
  }, [timezone]);

  useEffect(() => {
    if (!isOpen) return;
    setGoalType(goals.goalType);
    setCalories(goals.calories);
    setProtein(goals.protein_g);
    setCarbs(goals.carbs_g);
    setFat(goals.fat_g);
    setFiber(goals.fiber_g);
    setSelectedTimezone(timezone);
    setSaveError(null);
  }, [isOpen, goals, timezone]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectGoalType = (nextType: GoalType) => {
    setGoalType(nextType);
    const preset = GOAL_PRESETS[nextType].targets;
    setCalories(preset.calories);
    setProtein(preset.protein_g);
    setCarbs(preset.carbs_g);
    setFat(preset.fat_g);
    setFiber(preset.fiber_g);
  };

  const macroKcal = Math.round(protein * 4 + carbs * 4 + fat * 9);
  const proteinPct = macroKcal > 0 ? Math.round(((protein * 4) / macroKcal) * 100) : 0;
  const carbsPct = macroKcal > 0 ? Math.round(((carbs * 4) / macroKcal) * 100) : 0;
  const fatPct = macroKcal > 0 ? Math.max(0, 100 - proteinPct - carbsPct) : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    try {
      await onSaveGoals({
        goalType,
        calories,
        protein_g: protein,
        carbs_g: carbs,
        fat_g: fat,
        fiber_g: fiber,
      });
      if (selectedTimezone !== timezone) {
        await onChangeTimezone(selectedTimezone);
      }
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Unable to save settings. Please try again."
      );
    }
  };

  const GOAL_ACTIVE_CLASS: Record<GoalType, string> = {
    "Fat Loss": "border-rose-600 bg-gradient-to-br from-rose-500 to-orange-500 text-white",
    "Muscle Gain": "border-blue-600 bg-gradient-to-br from-blue-600 to-indigo-600 text-white",
    Maintenance: "border-teal-600 bg-gradient-to-br from-teal-600 to-sky-600 text-white",
    Recomposition: "border-emerald-600 bg-gradient-to-br from-emerald-600 to-teal-600 text-white",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-900/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goals-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-none sm:rounded-l-2xl border-t sm:border-t-0 sm:border-l border-emerald-200 flex flex-col max-h-[92vh] sm:max-h-full overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center bg-gradient-to-r from-emerald-600 to-teal-600">
          <div className="w-10 h-1 rounded-full bg-white/50" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white flex items-center justify-between gap-4">
          <div>
            <h2 id="goals-drawer-title" className="text-lg font-bold tracking-tight text-white">
              Goals, Timezone &amp; Account
            </h2>
            <p className="text-xs text-emerald-50/90 mt-0.5">
              Customize daily targets and your local calendar timezone.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Close nutrition goals"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Account & Timezone Section */}
          <div className="pb-5 border-b border-slate-100 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-teal-700">Account</div>
                <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
                  {isDemoMode
                    ? "Local Demo Mode"
                    : profile?.display_name || "Signed-In User"}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {isDemoMode
                    ? "Stored only in this browser"
                    : profile?.email || "Synced privately with Firebase"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void onSignOut();
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50/60 hover:bg-rose-100/80 text-xs font-semibold text-rose-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {isDemoMode ? "Exit Demo" : "Sign Out"}
              </button>
            </div>

            <div>
              <label
                htmlFor="user-timezone"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Daily Calendar Timezone
              </label>
              <select
                id="user-timezone"
                value={selectedTimezone}
                onChange={(e) => setSelectedTimezone(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:border-teal-600"
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Goal Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Goal Focus
            </label>
            <div className="grid grid-cols-2 gap-2">
              {GOAL_TYPES.map((type) => {
                const active = goalType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSelectGoalType(type)}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? GOAL_ACTIVE_CLASS[type]
                        : "border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/40"
                    }`}
                  >
                    <div className="text-sm font-bold">{type}</div>
                    <div
                      className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                        active ? "text-white/90" : "text-slate-500"
                      }`}
                    >
                      {GOAL_PRESETS[type].targets.calories} kcal ·{" "}
                      {GOAL_PRESETS[type].targets.protein_g}g P
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-xs text-slate-500 leading-relaxed">
              {GOAL_PRESETS[goalType].description}
            </p>
          </div>

          {/* Numeric Targets */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div>
              <label
                htmlFor="goal-calories"
                className="flex items-baseline justify-between text-xs font-semibold text-slate-700 mb-1.5"
              >
                <span>Daily Calories</span>
                <span className="font-mono text-slate-400 font-normal">kcal / day</span>
              </label>
              <input
                id="goal-calories"
                type="number"
                min={800}
                max={8000}
                step={25}
                value={calories}
                onChange={(e) => setCalories(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] rounded-lg border border-teal-300 bg-teal-50/30 px-3.5 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="goal-protein"
                  className="block text-xs font-bold text-blue-700 mb-1.5"
                >
                  Protein (g)
                </label>
                <input
                  id="goal-protein"
                  type="number"
                  min={20}
                  max={500}
                  step={5}
                  value={protein}
                  onChange={(e) => setProtein(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-blue-200 bg-blue-50/40 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/10"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-carbs"
                  className="block text-xs font-bold text-amber-700 mb-1.5"
                >
                  Carbs (g)
                </label>
                <input
                  id="goal-carbs"
                  type="number"
                  min={0}
                  max={900}
                  step={5}
                  value={carbs}
                  onChange={(e) => setCarbs(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-amber-200 bg-amber-50/45 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/10"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-fat"
                  className="block text-xs font-bold text-fuchsia-700 mb-1.5"
                >
                  Fat (g)
                </label>
                <input
                  id="goal-fat"
                  type="number"
                  min={10}
                  max={300}
                  step={2}
                  value={fat}
                  onChange={(e) => setFat(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-fuchsia-200 bg-fuchsia-50/40 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none focus:border-fuchsia-600 focus:ring-2 focus:ring-fuchsia-600/10"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-fiber"
                  className="block text-xs font-bold text-emerald-700 mb-1.5"
                >
                  Fiber (g)
                </label>
                <input
                  id="goal-fiber"
                  type="number"
                  min={5}
                  max={120}
                  step={1}
                  value={fiber}
                  onChange={(e) => setFiber(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-emerald-200 bg-emerald-50/45 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10"
                />
              </div>
            </div>

            <div className="pt-2 text-xs text-slate-500 tabular-nums">
              Macro energy split: <span className="font-mono font-semibold text-slate-800">{macroKcal} kcal</span>
              <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
              <span className="text-blue-700 font-medium">{proteinPct}% P</span>
              <span className="mx-1 text-slate-300">/</span>
              <span className="text-amber-700 font-medium">{carbsPct}% C</span>
              <span className="mx-1 text-slate-300">/</span>
              <span className="text-fuchsia-700 font-medium">{fatPct}% F</span>
            </div>
          </div>

          {saveError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          )}

          {/* Footer Actions inside Form */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:from-slate-400 disabled:to-slate-400 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Save Settings
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
