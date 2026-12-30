import { AppLanguage } from '../types';

export function speakVoiceAlert(text: string, language: AppLanguage, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = language === 'te' ? 'te-IN' : 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = language === 'te' ? 0.95 : 1.02;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(language === 'te' ? 'te' : 'en'));
    if (matched) {
      utterance.voice = matched;
    }

    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn('Voice alert playback unavailable:', err);
  }
}

export function stopVoiceAlerts(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
