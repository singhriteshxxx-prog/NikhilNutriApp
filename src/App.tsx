import { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  ClipboardList,
  Compass,
  Loader2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { DailyAdvicePanel } from "./components/DailyAdvicePanel";
import { DailyMealsLedger } from "./components/DailyMealsLedger";
import { DailyProgressSummary } from "./components/DailyProgressSummary";
import { GoalsDrawer } from "./components/GoalsDrawer";
import {
  MealCapturePanel,
  type ParsedMealDraft,
} from "./components/MealCapturePanel";
import { MealReviewEditor, type MealReviewValue } from "./components/MealReviewEditor";
import { SignInScreen } from "./components/SignInScreen";
import { useAuth } from "./context/AuthContext";
import { useNutritionStore } from "./hooks/useNutritionStore";
import { createItemId } from "./types/nutrition";

export default function App() {
  const {
    authReady,
    user,
    profile,
    timezone,
    isDemoMode,
    authError,
    isSigningIn,
    signInWithGoogle,
    signOutUser,
    updateTimezone,
    enterDemoMode,
  } = useAuth();

  const {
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
  } = useNutritionStore();

  const [pendingDraft, setPendingDraft] = useState<ParsedMealDraft | null>(null);
  const [captureResetSignal, setCaptureResetSignal] = useState(0);
  const [isGoalsOpen, setIsGoalsOpen] = useState(false);
  const [activeMobileSection, setActiveMobileSection] = useState<
    "capture" | "ledger" | "advice"
  >("capture");

  const reviewContainerRef = useRef<HTMLDivElement | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen text-slate-900 flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-800 bg-white/90 border border-emerald-200 rounded-xl px-5 py-3 shadow-xs">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" aria-hidden="true" />
          <span>Loading NutriSnap...</span>
        </div>
      </div>
    );
  }

  if (!user && !isDemoMode) {
    return (
      <SignInScreen
        isSigningIn={isSigningIn}
        authError={authError}
        onSignInWithGoogle={signInWithGoogle}
        onEnterDemoMode={enterDemoMode}
      />
    );
  }

  const handleMealParsed = (draft: ParsedMealDraft) => {
    setPendingDraft(draft);
    window.requestAnimationFrame(() => {
      reviewContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const handleConfirmMeal = async (value: MealReviewValue) => {
    await addMeal({
      meal_slot: value.meal_slot,
      items: value.items,
      confidence_score: value.confidence_score,
      model_assumptions: value.model_assumptions,
      narration_text: value.narration_text,
      has_voice_note: value.has_voice_note,
      imagePreviewUrl: value.image_url,
      imageUpload: value.imageUpload,
      audioUpload: value.audioUpload,
    });
    setPendingDraft(null);
    setCaptureResetSignal((n) => n + 1);
  };

  const scrollToSection = (id: string, mobileKey: "capture" | "ledger" | "advice") => {
    setActiveMobileSection(mobileKey);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const firstName = profile?.display_name?.split(" ")[0] || "Account";

  return (
    <div className="min-h-screen flex flex-col text-slate-900">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/90 backdrop-blur-md border-b border-emerald-200/80">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 bg-clip-text text-transparent whitespace-nowrap shrink-0"
          >
            NutriSnap
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#capture-panel"
              className="hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Log Meal
            </a>
            <a
              href="#daily-ledger"
              className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0"
            >
              Meal Ledger
            </a>
            <a
              href="#daily-advice"
              className="hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              Daily Advice
            </a>
            <button
              type="button"
              onClick={() => setIsGoalsOpen(true)}
              className="hover:text-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Goals &amp; Profile
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {isDemoMode ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSigningIn ? "Signing in..." : "Sign In"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsGoalsOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[160px] truncate"
              >
                {firstName} · Goals
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main
        id="top"
        className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-12 space-y-6 sm:space-y-8"
      >
        {isDemoMode && (
          <div className="bg-gradient-to-r from-amber-50 via-orange-50/70 to-emerald-50 border border-amber-200/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="text-amber-950">
              <strong className="font-semibold">Local Demo Mode:</strong> Meals
              and summaries are stored only in this browser.
            </span>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              Sign in with Google for cloud sync
            </button>
          </div>
        )}

        {(storeError || authError) && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-800"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{storeError || authError}</span>
            </div>
            <button
              type="button"
              onClick={clearStoreError}
              aria-label="Dismiss error"
              className="text-rose-600 hover:text-rose-900 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Full-Width Daily Progress + Date Switcher */}
        <DailyProgressSummary
          goals={goals}
          dailyTotals={dailyTotals}
          remaining={remaining}
          mealCount={meals.length}
          timezone={timezone}
          selectedDate={selectedDate}
          todayDateKey={todayDateKey}
          isToday={isToday}
          recentLoggedDates={recentLoggedDates}
          isLoadingDay={isLoadingDay}
          onSelectDate={setSelectedDate}
          onPrevDay={goToPreviousDay}
          onNextDay={goToNextDay}
          onGoToToday={goToToday}
          onOpenGoals={() => setIsGoalsOpen(true)}
        />

        {/* Balanced 2-Column Workspace on Desktop, Clean Vertical Flow on Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Confirmation Review + Capture */}
          <div className="lg:col-span-5 space-y-6">
            {pendingDraft && (
              <div ref={reviewContainerRef}>
                <MealReviewEditor
                  mode="confirm"
                  targetDateLabel={selectedDate}
                  isToday={isToday}
                  isSaving={isSavingMeal}
                  savingLabel={savingMealPhase}
                  initialValue={{
                    meal_slot: pendingDraft.parsed.meal_slot,
                    items: pendingDraft.parsed.items.map((item) => ({
                      ...item,
                      id: createItemId(),
                    })),
                    confidence_score: pendingDraft.parsed.confidence_score,
                    model_assumptions: pendingDraft.parsed.model_assumptions,
                    image_url: pendingDraft.imagePreviewUrl,
                    imageUpload: pendingDraft.imageUpload,
                    audioUpload: pendingDraft.audioUpload,
                    narration_text: pendingDraft.narrationText,
                    has_voice_note: pendingDraft.hasVoiceNote,
                  }}
                  onSave={handleConfirmMeal}
                  onCancel={() => setPendingDraft(null)}
                />
              </div>
            )}

            <MealCapturePanel
              goals={goals}
              selectedDate={selectedDate}
              isToday={isToday}
              resetSignal={captureResetSignal}
              onMealParsed={handleMealParsed}
            />
          </div>

          {/* Right Column: Selected Date's Meal Ledger + Persisted Daily Summary */}
          <div className="lg:col-span-7 space-y-6">
            <DailyMealsLedger
              meals={meals}
              dailyTotals={dailyTotals}
              selectedDate={selectedDate}
              isToday={isToday}
              isLoadingDay={isLoadingDay}
              isSavingMeal={isSavingMeal}
              savingMealPhase={savingMealPhase}
              onUpdateMeal={updateMeal}
              onDeleteMeal={deleteMeal}
              onLoadSampleDay={loadSampleMealsForSelectedDate}
            />

            <DailyAdvicePanel
              selectedDate={selectedDate}
              isToday={isToday}
              goals={goals}
              savedSummary={savedSummary}
              isSummaryStale={isSummaryStale}
              isLoadingDay={isLoadingDay}
              isGenerating={isGeneratingSummary}
              onGenerateAndSave={generateAndSaveDailySummary}
            />
          </div>
        </div>
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-emerald-200/70 bg-white/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex items-center justify-between text-xs text-slate-600">
          <span>
            <strong className="text-emerald-700 font-semibold">NutriSnap</strong> ·{" "}
            {isDemoMode
              ? "Local demo session"
              : `Signed in as ${profile?.email || "private account"}`}
          </span>
          <span>General nutrition guidance only · Not medical advice</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Navigation (<=15% aggregate fixed height with top bar) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-emerald-200/80 grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => scrollToSection("capture-panel", "capture")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activeMobileSection === "capture" ? "text-emerald-600" : "text-slate-500"
          }`}
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          <span>Log</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection("daily-ledger", "ledger")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activeMobileSection === "ledger" ? "text-teal-600" : "text-slate-500"
          }`}
        >
          <ClipboardList className="w-4 h-4" aria-hidden="true" />
          <span>Ledger</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection("daily-advice", "advice")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activeMobileSection === "advice" ? "text-indigo-600" : "text-slate-500"
          }`}
        >
          <Compass className="w-4 h-4" aria-hidden="true" />
          <span>Advice</span>
        </button>
        <button
          type="button"
          onClick={() => setIsGoalsOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-amber-600 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          <span>Goals</span>
        </button>
      </nav>

      {/* Goals, Timezone & Account Drawer */}
      <GoalsDrawer
        isOpen={isGoalsOpen}
        goals={goals}
        timezone={timezone}
        profile={profile}
        isDemoMode={isDemoMode}
        isSaving={isSavingGoals}
        onClose={() => setIsGoalsOpen(false)}
        onSaveGoals={updateGoals}
        onChangeTimezone={updateTimezone}
        onSignOut={signOutUser}
      />
    </div>
  );
}
