/**
 * Free, rate-limit-proof voice helper:
 * 1. Tries Gemini TTS REST (/api/py/tts) for natural voice audio.
 * 2. Seamlessly falls back to browser speechSynthesis if busy or unavailable.
 */
export async function speakQuestion(
  text: string,
  onEnd?: () => void
): Promise<"gemini-tts" | "browser-tts" | "none"> {
  if (typeof window === "undefined") return "none";

  // Stop any prior browser speech.
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // ignore
  }

  try {
    const res = await fetch("/api/py/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data?.audio_base64) {
        const mime = data.mime_type || "audio/wav";
        const audio = new Audio(`data:${mime};base64,${data.audio_base64}`);
        audio.onended = () => onEnd?.();
        audio.onerror = () => onEnd?.();
        await audio.play();
        return "gemini-tts";
      }
    }
  } catch {
    // Fall through cleanly to browser speechSynthesis.
  }

  if ("speechSynthesis" in window) {
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      utterance.onend = () => onEnd?.();
      utterance.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utterance);
      return "browser-tts";
    } catch {
      onEnd?.();
      return "none";
    }
  }

  onEnd?.();
  return "none";
}

export function stopSpeaking(): void {
  if (typeof window === "undefined") return;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // ignore
  }
}

export function hasSpeechRecognition(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}
