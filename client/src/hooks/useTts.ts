import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { toast } from '../store/ui';
import { useSettings } from '../store/settings';

let speakingId: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function stopSpeaking() {
  if (!ttsSupported()) return;
  window.speechSynthesis.cancel();
  speakingId = null;
  emit();
}

/** Web Speech API text-to-speech. Only one abstract is read at a time. */
export function useTts(id: string, text: string) {
  const lang = useSettings((s) => s.language);
  const active = useSyncExternalStore(
    subscribe,
    () => speakingId === id,
    () => false,
  );

  const toggle = useCallback(() => {
    if (!ttsSupported()) {
      toast('Text-to-speech is not supported in this browser');
      return;
    }
    if (speakingId === id) {
      stopSpeaking();
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'zh-CN' ? 'zh-CN' : lang;
    u.rate = 1;
    u.onend = u.onerror = () => {
      if (speakingId === id) {
        speakingId = null;
        emit();
      }
    };
    speakingId = id;
    emit();
    window.speechSynthesis.speak(u);
  }, [id, text, lang]);

  useEffect(
    () => () => {
      if (speakingId === id) stopSpeaking();
    },
    [id],
  );

  return { speaking: active, toggle, supported: ttsSupported() };
}
