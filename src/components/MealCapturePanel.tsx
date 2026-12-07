import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertCircle,
  Camera,
  FileAudio,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Square,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import {
  blobToBase64,
  compressImageFile,
  fetchAssetAsEncodedImage,
  parseMealWithGemini,
  type EncodedMedia,
} from "../services/api";
import { SAMPLE_CAPTURE_PRESET } from "../services/storageRepository";
import {
  formatDisplayDate,
  MEAL_SLOTS,
  type MealSlot,
  type NutritionGoals,
  type ParsedMealResponse,
} from "../types/nutrition";

export interface ParsedMealDraft {
  parsed: ParsedMealResponse;
  imagePreviewUrl?: string;
  imageUpload?: { mimeType: string; data: string } | null;
  audioUpload?: { mimeType: string; data: string } | null;
  narrationText?: string;
  hasVoiceNote: boolean;
}

interface MealCapturePanelProps {
  goals: NutritionGoals;
  selectedDate: string;
  isToday: boolean;
  resetSignal: number;
  onMealParsed: (draft: ParsedMealDraft) => void;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getDefaultSlotForTime(): MealSlot {
  const hour = new Date().getHours();
  if (hour < 11) return "Breakfast";
  if (hour < 15) return "Lunch";
  if (hour < 18) return "Snack";
  return "Dinner";
}

export function MealCapturePanel({
  goals,
  selectedDate,
  isToday,
  resetSignal,
  onMealParsed,
}: MealCapturePanelProps) {
  const [mealSlot, setMealSlot] = useState<MealSlot>(() => getDefaultSlotForTime());
  const [narrationText, setNarrationText] = useState("");
  const [imageMedia, setImageMedia] = useState<EncodedMedia | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const [audioMedia, setAudioMedia] = useState<{
    mimeType: string;
    data: string;
    objectUrl: string;
    label: string;
  } | null>(null);

  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isDictating, setIsDictating] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  // Reset form only after the user successfully saves a parsed meal to the log
  useEffect(() => {
    if (resetSignal === 0) return;
    setImageMedia(null);
    setNarrationText("");
    setAudioMedia(null);
    setErrorMessage(null);
  }, [resetSignal]);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioMedia?.objectUrl) {
        URL.revokeObjectURL(audioMedia.objectUrl);
      }
    };
  }, [audioMedia]);

  const handleImageFile = async (file: File) => {
    setErrorMessage(null);
    setImageLoadFailed(false);
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please choose an image file (JPG, PNG, or WebP).");
      return;
    }
    setIsProcessingPhoto(true);
    try {
      const encoded = await compressImageFile(file);
      setImageMedia(encoded);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not process the selected photo.");
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
  };

  const handleAudioFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setErrorMessage("Please select an audio file (MP3, WAV, M4A, WebM, or OGG).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMessage("Audio clip must be under 8 MB.");
      return;
    }
    try {
      const base64 = await blobToBase64(file);
      const objectUrl = URL.createObjectURL(file);
      setAudioMedia({
        mimeType: file.type || "audio/webm",
        data: base64,
        objectUrl,
        label: file.name,
      });
    } catch {
      setErrorMessage("Could not read the uploaded audio clip.");
    }
  };

  const startVoiceRecording = async () => {
    setErrorMessage(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErrorMessage("Voice recording is not supported in this browser. Try uploading an audio file or typing your meal note.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const supportedType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsRecordingAudio(false);

        const rawMime = recorder.mimeType || "audio/webm";
        const cleanMime = rawMime.split(";")[0] || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        if (blob.size < 200) return;

        try {
          const base64 = await blobToBase64(blob);
          const objectUrl = URL.createObjectURL(blob);
          setAudioMedia({
            mimeType: cleanMime,
            data: base64,
            objectUrl,
            label: `Voice note (${recordingSeconds || 1}s)`,
          });
        } catch {
          setErrorMessage("Recorded audio could not be processed.");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 59) {
            recorder.stop();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setErrorMessage("Microphone permission was denied or unavailable.");
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const toggleSpeechDictation = () => {
    setErrorMessage(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMessage("Live speech-to-text is unavailable in this browser. Use Record Voice Clip instead.");
      return;
    }

    if (isDictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsDictating(false);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        let appended = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            appended += `${event.results[i][0].transcript.trim()} `;
          }
        }
        if (appended.trim()) {
          setNarrationText((prev) =>
            prev.trim() ? `${prev.trim()} ${appended.trim()}` : appended.trim()
          );
        }
      };

      recognition.onerror = () => {
        setIsDictating(false);
        setErrorMessage("Voice dictation stopped. You can continue typing or record a voice clip.");
      };

      recognition.onend = () => {
        setIsDictating(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsDictating(true);
    } catch {
      setIsDictating(false);
      setErrorMessage("Could not start speech dictation.");
    }
  };

  const handleLoadSampleMeal = async () => {
    setErrorMessage(null);
    setIsLoadingSample(true);
    setImageLoadFailed(false);
    try {
      const encoded = await fetchAssetAsEncodedImage(SAMPLE_CAPTURE_PRESET.imageUrl);
      setImageMedia({
        ...encoded,
        previewDataUrl: SAMPLE_CAPTURE_PRESET.imageUrl,
      });
      setMealSlot(SAMPLE_CAPTURE_PRESET.mealSlot);
      setNarrationText(SAMPLE_CAPTURE_PRESET.narrationText);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not load sample meal.");
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleParseMeal = async () => {
    setErrorMessage(null);
    if (!imageMedia && !narrationText.trim() && !audioMedia) {
      setErrorMessage("Add a food photo, describe your meal, or record a voice note first.");
      return;
    }

    setIsParsing(true);
    try {
      const parsed = await parseMealWithGemini({
        mealSlot,
        narrationText: narrationText.trim() || undefined,
        image: imageMedia
          ? { mimeType: imageMedia.mimeType, data: imageMedia.data }
          : null,
        audio: audioMedia
          ? { mimeType: audioMedia.mimeType, data: audioMedia.data }
          : null,
        goalContext: goals,
      });

      // Keep entered photo & narration intact until the user confirms & saves the meal
      onMealParsed({
        parsed,
        imagePreviewUrl: imageMedia?.previewDataUrl,
        imageUpload: imageMedia
          ? { mimeType: imageMedia.mimeType, data: imageMedia.data }
          : null,
        audioUpload: audioMedia
          ? { mimeType: audioMedia.mimeType, data: audioMedia.data }
          : null,
        narrationText: narrationText.trim() || undefined,
        hasVoiceNote: Boolean(audioMedia),
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Meal parsing failed. Your photo and notes have been preserved — please retry."
      );
    } finally {
      setIsParsing(false);
    }
  };

  const hasAnyInput = Boolean(imageMedia || narrationText.trim() || audioMedia);

  const SLOT_ACTIVE_CLASS: Record<MealSlot, string> = {
    Breakfast: "bg-amber-500 text-white shadow-xs",
    Lunch: "bg-emerald-600 text-white shadow-xs",
    Snack: "bg-rose-500 text-white shadow-xs",
    Dinner: "bg-indigo-600 text-white shadow-xs",
  };

  return (
    <section
      id="capture-panel"
      aria-label="Meal capture and parsing"
      className="bg-white border border-amber-200/80 rounded-xl overflow-hidden shadow-xs"
    >
      <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 bg-gradient-to-r from-amber-50/90 via-orange-50/50 to-emerald-50/60 border-b border-amber-100">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">Log a Meal</h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 tabular-nums">
            Saving to{" "}
            <span className="font-semibold text-amber-800">
              {isToday ? "Today" : formatDisplayDate(selectedDate)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLoadSampleMeal}
          disabled={isLoadingSample || isParsing}
          className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 py-1"
        >
          {isLoadingSample ? "Loading..." : "Try sample dinner"}
        </button>
      </div>

      <div className="p-5 sm:p-6">
        {/* Meal Slot Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Meal Slot
          </label>
          <div
            role="radiogroup"
            aria-label="Select meal slot"
            className="grid grid-cols-4 gap-1 p-1 bg-slate-100/90 rounded-lg"
          >
            {MEAL_SLOTS.map((slot) => {
              const active = mealSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMealSlot(slot)}
                  className={`min-h-[40px] px-2 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? SLOT_ACTIVE_CLASS[slot]
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>

        {/* Photo Upload / Camera Preview */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-700">Food Photo</span>
            {imageMedia && (
              <button
                type="button"
                onClick={() => {
                  setImageMedia(null);
                  setImageLoadFailed(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Remove photo
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          {isProcessingPhoto ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 aspect-[4/3] flex flex-col items-center justify-center gap-2 text-emerald-700">
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span className="text-xs font-medium">Preparing photo...</span>
            </div>
          ) : imageMedia ? (
            <div className="relative rounded-lg overflow-hidden border border-emerald-200 bg-slate-100 aspect-[4/3]">
              {!imageLoadFailed && imageMedia.previewDataUrl ? (
                <img
                  src={imageMedia.previewDataUrl}
                  alt={`Preview of ${mealSlot} meal`}
                  referrerPolicy="no-referrer"
                  onError={() => setImageLoadFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500 bg-slate-100">
                  <UtensilsCrossed className="w-7 h-7" aria-hidden="true" />
                  <span className="text-xs font-medium">Photo attached for analysis</span>
                </div>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-lg border border-dashed p-5 text-center transition-colors ${
                isDragging
                  ? "border-emerald-500 bg-emerald-50"
                  : "border-emerald-300/90 bg-gradient-to-br from-emerald-50/60 via-white to-amber-50/60 hover:border-emerald-400"
              }`}
            >
              <div className="flex flex-col items-center">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-700 flex items-center justify-center mb-3">
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  Drop a meal photo here or choose a source
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Photos are saved persistently with your meal log
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    Upload Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    Take Photo
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Text Narration & Voice Input */}
        <div className="mt-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label htmlFor="meal-narration" className="text-xs font-semibold text-slate-700">
              Meal Notes &amp; Preparation Details
            </label>
            <span className="text-xs text-slate-400">Optional if photo or audio added</span>
          </div>
          <textarea
            id="meal-narration"
            rows={3}
            value={narrationText}
            onChange={(e) => setNarrationText(e.target.value)}
            placeholder="Example: 160g pan-roasted chicken breast with 1 tsp olive oil, 1 cup steamed rice, boiled dal, 1 tbsp curd..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors resize-y"
          />

          {/* Voice Controls */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {speechSupported && (
              <button
                type="button"
                onClick={toggleSpeechDictation}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isDictating
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-sky-200 bg-sky-50/70 text-sky-800 hover:bg-sky-100/80"
                }`}
              >
                {isDictating ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                    Stop Dictation
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                    Dictate Note
                  </>
                )}
              </button>
            )}

            {isRecordingAudio ? (
              <button
                type="button"
                onClick={stopVoiceRecording}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                Stop Recording ({recordingSeconds}s)
              </button>
            ) : (
              <button
                type="button"
                onClick={startVoiceRecording}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100/80 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                Record Voice Clip
              </button>
            )}

            <input
              ref={audioFileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleAudioFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => audioFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100/80 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileAudio className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              Upload Audio
            </button>
          </div>

          {/* Attached Voice Clip Preview */}
          {audioMedia && (
            <div className="mt-3 p-3 rounded-lg border border-indigo-200 bg-indigo-50/50 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-indigo-950 truncate">{audioMedia.label}</span>
                <button
                  type="button"
                  onClick={() => setAudioMedia(null)}
                  className="text-rose-600 hover:text-rose-800 font-medium whitespace-nowrap cursor-pointer"
                >
                  Remove audio
                </button>
              </div>
              <audio controls src={audioMedia.objectUrl} className="w-full h-8" />
            </div>
          )}
        </div>

        {/* Error Message */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs sm:text-sm text-rose-800 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Primary Submit Action */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleParseMeal}
            disabled={isParsing || isProcessingPhoto || !hasAnyInput}
            className="w-full min-h-[48px] px-5 py-3 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:via-teal-700 hover:to-sky-700 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            {isParsing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Analyzing Meal with Gemini...
              </>
            ) : (
              "Parse Meal"
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
