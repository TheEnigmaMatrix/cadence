import { callGeminiWithFallback } from './aiEndpoint';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

export interface SpeechSessionHandle {
  stop: () => void;
  cancel: () => void;
}

function getSpeechCtor(): SpeechCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  return hasMediaRecorder || getSpeechCtor() !== null;
}

function pickAudioMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

async function transcribeWithGemini(blob: Blob, mimeType: string, apiKey: string): Promise<string> {
  const base64 = await blobToBase64(blob);
  const cleanMime = (mimeType || 'audio/webm').split(';')[0];

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: 'Transcribe the exact spoken words in this audio into clean, accurate English/Hinglish text. Preserve EVERY task, alarm time (like 7:00 AM, 1:30 PM), date (today, tomorrow, weekday), math problem / hard alarm mention, and action from start to finish. Output ONLY the transcript text, with no quotes or commentary.',
          },
          { inlineData: { mimeType: cleanMime, data: base64 } },
        ],
      },
    ],
  };

  const text = await callGeminiWithFallback({
    models: ['gemini-3.5-transcribe', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'],
    payload,
    userApiKey: apiKey,
    timeoutMs: 20_000,
  });
  if (text) return text;

  throw new Error('Could not transcribe audio with Gemini.');
}

/**
 * Records indefinitely with NO silence cutoff and NO time limit until stop() or cancel() is called.
 */
export async function startRecordedSpeechSession(
  geminiApiKey: string,
  handlers: {
    onStatus: (text: string) => void;
    onLevel?: (level: number) => void;
    onFinal: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }
): Promise<SpeechSessionHandle> {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let audioCtx: AudioContext | null = null;
  let elapsedTimer: number | null = null;
  let levelTimer: number | null = null;
  let stopped = false;
  let cancelled = false;

  const cleanup = () => {
    if (elapsedTimer !== null) window.clearInterval(elapsedTimer);
    if (levelTimer !== null) window.clearInterval(levelTimer);
    handlers.onLevel?.(0);
    try {
      stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    try {
      audioCtx?.close();
    } catch {
      // ignore
    }
  };

  const stopRecording = (discard = false) => {
    if (stopped) return;
    stopped = true;
    cancelled = discard;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      cleanup();
      handlers.onEnd();
    }
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = pickAudioMimeType();
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = async () => {
      cleanup();
      if (cancelled) {
        handlers.onStatus('Recording discarded.');
        handlers.onEnd();
        return;
      }
      try {
        const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
        if (blob.size < 800) {
          handlers.onError('Recording too short. Tap the mic, speak freely, then tap Stop when done.');
          handlers.onEnd();
          return;
        }
        handlers.onStatus('Transcribing your full voice note…');
        const transcript = await transcribeWithGemini(blob, mimeType || blob.type, geminiApiKey);
        if (!transcript) {
          handlers.onError('No clear speech detected. Please try again.');
        } else {
          handlers.onFinal(transcript);
        }
      } catch (err) {
        handlers.onError(err instanceof Error ? err.message : 'Transcription failed.');
      } finally {
        handlers.onEnd();
      }
    };

    // Visual-only mic level meter (never auto-stops)
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx && handlers.onLevel) {
      audioCtx = new AudioCtx();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      levelTimer = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        handlers.onLevel?.(Math.min(1, rms * 5));
      }, 80);
    }

    let elapsedSec = 0;
    handlers.onStatus('Recording 00:00 · Speak freely, tap ■ when finished');
    elapsedTimer = window.setInterval(() => {
      elapsedSec += 1;
      handlers.onStatus(`Recording ${formatDuration(elapsedSec)} · Speak freely, tap ■ when finished`);
    }, 1000);

    recorder.start(250);
  } catch (err) {
    cleanup();
    const msg =
      err instanceof Error && err.name === 'NotAllowedError'
        ? 'Microphone permission denied. Please allow mic access in your browser.'
        : err instanceof Error
          ? err.message
          : 'Could not access microphone.';
    handlers.onError(msg);
    handlers.onEnd();
  }

  return {
    stop: () => stopRecording(false),
    cancel: () => stopRecording(true),
  };
}

export function startBrowserSpeechSession(handlers: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): SpeechSessionHandle {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    handlers.onError('Speech recognition requires a Gemini API key in this browser. Add one in Settings.');
    handlers.onEnd();
    return { stop: () => {}, cancel: () => {} };
  }

  const recognition = new Ctor();
  recognition.lang = navigator.language || 'en-IN';
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';
  let cancelled = false;

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (res.isFinal) {
        finalTranscript += ` ${res[0].transcript}`;
      } else {
        interim += res[0].transcript;
      }
    }
    const combined = `${finalTranscript} ${interim}`.trim();
    if (combined) handlers.onInterim(combined);
  };

  recognition.onerror = (ev) => {
    if (ev.error === 'not-allowed') {
      handlers.onError('Microphone permission denied. Allow mic access or type below.');
    } else if (ev.error === 'network') {
      handlers.onError('Browser speech server unavailable here. Add your Gemini API key in Settings for built-in voice!');
    } else if (ev.error === 'no-speech') {
      handlers.onError('No speech detected. Tap the mic and speak clearly.');
    } else if (ev.error !== 'aborted') {
      handlers.onError(`Voice error: ${ev.error}`);
    }
  };

  recognition.onend = () => {
    if (!cancelled && finalTranscript.trim()) {
      handlers.onFinal(finalTranscript.trim());
    }
    handlers.onEnd();
  };

  recognition.start();

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
    cancel: () => {
      cancelled = true;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
  };
}

export function speakText(text: string, enabled: boolean): void {
  if (!enabled || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.03;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore
  }
}
