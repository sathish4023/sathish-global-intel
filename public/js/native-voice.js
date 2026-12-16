/**
 * Phase 6: Cross-Platform Android Capacitor + Browser Microphone & Voice Bridge
 * - Inside Android APK: uses @capacitor-community/speech-recognition with runtime permission check.
 * - Inside Chrome/Desktop: uses Web Speech API (SpeechRecognition / webkitSpeechRecognition).
 * - Always provides barge-in TTS stop and clean typed fallback if mic is unavailable.
 */

export async function startListening({ onResult, onError, onStateChange } = {}) {
  const Cap = window.Capacitor;
  const NativeSR = Cap?.isNativePlatform?.() ? Cap.Plugins?.SpeechRecognition : null;

  // 1. Native Android APK Path (fixes WebView mic failures!)
  if (NativeSR) {
    try {
      const perm = await NativeSR.checkPermissions();
      if (perm?.speechRecognition !== 'granted') {
        const req = await NativeSR.requestPermissions();
        if (req?.speechRecognition !== 'granted') {
          onError?.('Microphone permission denied. Enable Microphone in Android App Settings.');
          return;
        }
      }
      onStateChange?.('listening');
      const res = await NativeSR.start({
        language: 'en-IN',
        maxResults: 1,
        prompt: 'Ask Sathish Global Intel',
        partialResults: false,
        popup: false
      });
      onStateChange?.('idle');
      const transcript = res?.matches?.[0];
      if (transcript) onResult?.(transcript);
      else onError?.('No speech detected. Try again or type your question.');
      return;
    } catch (e) {
      onStateChange?.('idle');
      onError?.(e?.message || 'Android speech recognition failed.');
      return;
    }
  }

  // 2. Standard Browser Web Speech API Path
  const WebSR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!WebSR) {
    onError?.('Browser microphone speech API unavailable here. Type your question below.');
    return;
  }

  try {
    const rec = new WebSR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    onStateChange?.('listening');
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      onStateChange?.('idle');
      if (transcript) onResult?.(transcript);
    };
    rec.onerror = (ev) => {
      onStateChange?.('idle');
      onError?.(`Mic error (${ev.error}). Check microphone permission or type below.`);
    };
    rec.onend = () => onStateChange?.('idle');
    rec.start();
  } catch (e) {
    onStateChange?.('idle');
    onError?.('Could not start microphone. Type your question below.');
  }
}

export function speakDirectAnswer(text) {
  if (!('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-IN';
    utter.rate = 1.04;
    window.speechSynthesis.speak(utter);
  } catch {}
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
}
