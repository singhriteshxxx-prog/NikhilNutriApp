import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDisplayDate } from "../types/nutrition";

interface DateNavigatorProps {
  selectedDate: string;
  todayDateKey: string;
  isToday: boolean;
  recentLoggedDates: string[];
  onSelectDate: (dateKey: string) => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onGoToToday: () => void;
}

export function DateNavigator({
  selectedDate,
  todayDateKey,
  isToday,
  recentLoggedDates,
  onSelectDate,
  onPrevDay,
  onNextDay,
  onGoToToday,
}: DateNavigatorProps) {
  const pastLoggedDates = recentLoggedDates
    .filter((d) => d !== todayDateKey)
    .slice(0, 4);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPrevDay}
          aria-label="Previous day"
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <label className="relative min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-200 bg-white hover:border-emerald-400 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-900 cursor-pointer transition-colors">
          <Calendar className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap tabular-nums">
            {isToday ? `Today · ${formatDisplayDate(selectedDate)}` : formatDisplayDate(selectedDate)}
          </span>
          <input
            type="date"
            aria-label="Choose calendar date"
            value={selectedDate}
            max={todayDateKey}
            onChange={(e) => {
              if (e.target.value) onSelectDate(e.target.value);
            }}
            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          />
        </label>

        <button
          type="button"
          onClick={onNextDay}
          disabled={isToday}
          aria-label="Next day"
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-white hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-800 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>

        {!isToday && (
          <button
            type="button"
            onClick={onGoToToday}
            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:text-teal-950 bg-teal-50 hover:bg-teal-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            Back to Today
          </button>
        )}
      </div>

      {pastLoggedDates.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 mr-1">Recent logs:</span>
          {pastLoggedDates.map((d) => {
            const active = d === selectedDate;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelectDate(d)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md font-mono text-[11px] tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-teal-600 text-white font-semibold"
                    : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                }`}
              >
                {d.slice(5)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
