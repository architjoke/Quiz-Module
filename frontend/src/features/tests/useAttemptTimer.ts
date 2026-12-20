import { useEffect, useRef, useState } from 'react';

function initialRemaining(
  expiresAt: string | null | undefined,
  secondsRemaining: number | null | undefined
): number | null {
  if (secondsRemaining !== null && secondsRemaining !== undefined) return secondsRemaining;
  if (expiresAt) return Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  return null;
}

/**
 * Counts down to a server-provided deadline. `secondsRemaining` (computed by the server at
 * response time) anchors the countdown so client clock skew does not matter; `expiresAt` is
 * the fallback. `onExpire` fires once when the timer reaches zero.
 */
export function useAttemptTimer(
  expiresAt: string | null | undefined,
  secondsRemaining: number | null | undefined,
  onExpire?: () => void
) {
  const [remaining, setRemaining] = useState<number | null>(() =>
    initialRemaining(expiresAt, secondsRemaining)
  );
  const onExpireRef = useRef(onExpire);
  const firedRef = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  useEffect(() => {
    const hasServerValue = secondsRemaining !== null && secondsRemaining !== undefined;
    if (!hasServerValue && !expiresAt) return;

    firedRef.current = false;
    const deadline = hasServerValue
      ? Date.now() + (secondsRemaining as number) * 1000
      : Date.parse(expiresAt as string);

    const tick = () => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0 && !firedRef.current) {
        firedRef.current = true;
        onExpireRef.current?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, secondsRemaining]);

  return { remaining, expired: remaining === 0 };
}

export function formatDuration(totalSeconds: number | null): string {
  if (totalSeconds === null) return '--:--';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}
