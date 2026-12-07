import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, storage } from "../firebase";

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function extensionForMime(mimeType: string, kind: "image" | "audio"): string {
  const clean = mimeType.split(";")[0].toLowerCase();
  if (clean === "image/png") return "png";
  if (clean === "image/webp") return "webp";
  if (clean.startsWith("image/")) return "jpg";
  if (clean === "audio/mpeg") return "mp3";
  if (clean === "audio/mp4") return "m4a";
  if (clean === "audio/ogg") return "ogg";
  if (clean === "audio/wav") return "wav";
  return kind === "audio" ? "webm" : "jpg";
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("Cloud storage upload timed out"));
    }, timeoutMs);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Persists a meal photo or voice clip for the signed-in user.
 * Tries Firebase Cloud Storage first, then seamlessly falls back to the
 * Firebase-token-authenticated Express media endpoint so thumbnails and voice
 * notes always persist cleanly across sessions without bloating Firestore docs.
 */
export async function uploadMealMediaAsset(params: {
  uid: string;
  mealId: string;
  kind: "image" | "audio";
  mimeType: string;
  base64Data: string;
}): Promise<string> {
  const cleanMime = params.mimeType.split(";")[0] || (params.kind === "audio" ? "audio/webm" : "image/jpeg");
  const ext = extensionForMime(cleanMime, params.kind);

  // Layer 1: Firebase Cloud Storage
  try {
    const blob = base64ToBlob(params.base64Data, cleanMime);
    const storagePath = `users/${params.uid}/meals/${params.mealId}/${params.kind}_${Date.now()}.${ext}`;
    const storageRef = ref(storage, storagePath);
    await withTimeout(uploadBytes(storageRef, blob, { contentType: cleanMime }), 5000);
    const downloadUrl = await withTimeout(getDownloadURL(storageRef), 5000);
    if (downloadUrl && downloadUrl.length <= 1024) {
      return downloadUrl;
    }
  } catch {
    // Fall through to authenticated server media storage
  }

  // Layer 2: Authenticated Express persistent media endpoint
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Sign in required to save meal media.");
  }
  const idToken = await currentUser.getIdToken();
  const response = await fetch("/api/media/upload", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      kind: params.kind,
      mimeType: cleanMime,
      data: params.base64Data,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !payload.url) {
    throw new Error(payload.error || "Unable to store meal media.");
  }
  return payload.url;
}
