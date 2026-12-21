import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

const MAX_SECONDS = 180;

export type RecorderState = 'idle' | 'recording' | 'ready';

/** Records a voice note with the microphone, up to three minutes */
export const useVoiceRecorder = () => {
  const [state, setState] = useState<RecorderState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [audio, setAudio] = useState<{ blob: Blob; url: string } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const isSupported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }, []);

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error('No se pudo usar el micrófono', { description: 'Permite el acceso al micrófono en tu navegador.' });
      return;
    }
    const chunks: Blob[] = [];
    const media = new MediaRecorder(stream);
    media.ondataavailable = event => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    media.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      const blob = new Blob(chunks, { type: media.mimeType || 'audio/webm' });
      setAudio({ blob, url: URL.createObjectURL(blob) });
      setState('ready');
    };
    recorder.current = media;
    media.start();
    setSeconds(0);
    setState('recording');
  };

  const discard = useCallback(() => {
    setAudio(current => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
    setState('idle');
  }, []);

  useEffect(() => {
    if (state !== 'recording') return;
    const timer = window.setInterval(() => setSeconds(current => current + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  useEffect(() => {
    if (seconds >= MAX_SECONDS) stop();
  }, [seconds, stop]);

  // Leaving while recording turns the microphone off
  useEffect(() => () => {
    if (recorder.current?.state === 'recording') {
      recorder.current.onstop = null;
      recorder.current.stream.getTracks().forEach(track => track.stop());
      recorder.current.stop();
    }
  }, []);

  return { isSupported, state, seconds, audio, start, stop, discard };
};

export const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
