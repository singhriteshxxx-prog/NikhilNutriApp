import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2, Lock, UtensilsCrossed } from "lucide-react";
import { SAMPLE_IMAGES } from "../services/storageRepository";

interface SignInScreenProps {
  isSigningIn: boolean;
  authError: string | null;
  onSignInWithGoogle: () => Promise<void>;
  onEnterDemoMode: () => void;
}

export function SignInScreen({
  isSigningIn,
  authError,
  onSignInWithGoogle,
  onEnterDemoMode,
}: SignInScreenProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen text-slate-900 flex flex-col">
      <header className="h-16 bg-white/90 backdrop-blur-md border-b border-emerald-200/80">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 bg-clip-text text-transparent whitespace-nowrap shrink-0">
            NutriSnap
          </span>
          <span className="hidden sm:inline text-xs text-slate-600 whitespace-nowrap">
            Private cloud meal log · Photo &amp; voice nutrition tracking
          </span>
          <button
            type="button"
            onClick={() => void onSignInWithGoogle()}
            disabled={isSigningIn}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:from-slate-400 disabled:to-slate-400 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSigningIn ? "Signing in..." : "Sign In"}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Sign-In Form Column */}
          <div className="lg:col-span-6 bg-white/95 border border-emerald-200/80 rounded-xl p-6 sm:p-10 flex flex-col justify-between shadow-xs">
            <div>
              <p className="text-xs font-bold text-emerald-700">
                Personal Nutrition Ledger
              </p>
              <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 leading-tight">
                Log meals from photos and voice notes, synced securely to your account.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                Sign in to save your meal photos, itemized calories, protein, carbs, fat, and fiber
                across dates—plus personalized daily adherence summaries stored privately per account.
              </p>

              <dl className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-emerald-50/80 p-3">
                  <dt className="text-emerald-700 font-medium">Isolation</dt>
                  <dd className="mt-1 font-bold text-emerald-950">Per-user cloud</dd>
                </div>
                <div className="rounded-lg bg-amber-50/85 p-3">
                  <dt className="text-amber-700 font-medium">History</dt>
                  <dd className="mt-1 font-bold text-amber-950">Browse any date</dd>
                </div>
                <div className="rounded-lg bg-sky-50/85 p-3">
                  <dt className="text-sky-700 font-medium">Timezone</dt>
                  <dd className="mt-1 font-mono font-bold text-sky-950">Asia/Kolkata</dd>
                </div>
              </dl>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 space-y-3">
              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs sm:text-sm text-rose-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => void onSignInWithGoogle()}
                disabled={isSigningIn}
                className="w-full min-h-[48px] px-5 py-3 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:via-teal-700 hover:to-sky-700 disabled:from-slate-400 disabled:to-slate-400 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Connecting to Google...
                  </>
                ) : (
                  <>
                    Continue with Google
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onEnterDemoMode}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-xs sm:text-sm font-semibold text-amber-950 transition-colors cursor-pointer"
              >
                Try Local Demo Mode (browser-only, not cloud-synced)
              </button>

              <p className="pt-1 text-xs text-slate-500 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>Only your signed-in account can read or modify your goals, meals, and summaries.</span>
              </p>
            </div>
          </div>

          {/* Visual Editorial Showcase Column */}
          <div className="lg:col-span-6 rounded-xl overflow-hidden border border-emerald-200/80 bg-slate-100 relative min-h-[280px] lg:min-h-full shadow-xs">
            {!imgError ? (
              <img
                src={SAMPLE_IMAGES.lunch}
                alt="Roasted Atlantic salmon grain bowl with brown rice, broccoli, edamame, and avocado"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2 p-8">
                <UtensilsCrossed className="w-8 h-8" aria-hidden="true" />
                <span className="text-sm font-medium">NutriSnap Multimodal Meal Analysis</span>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent text-white">
              <div className="text-xs text-emerald-200 tabular-nums">
                Sample Parsed Breakdown · 5 items · 89% confidence
              </div>
              <div className="mt-1 text-base sm:text-lg font-bold tracking-tight">
                Roasted Salmon &amp; Brown Rice Bowl
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
                <span className="font-bold text-white">712 kcal</span>
                <span className="text-sky-300 font-semibold">Protein 48.1g</span>
                <span className="text-amber-300 font-semibold">Carbs 54.1g</span>
                <span className="text-fuchsia-300 font-semibold">Fat 35.2g</span>
                <span className="text-emerald-300 font-semibold">Fiber 13.4g</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
