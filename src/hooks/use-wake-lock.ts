import { useEffect, useState } from "react";

/**
 * Keeps the screen on while `enabled`. Returns whether that is working now:
 * browsers can lack support or refuse, for example on a low battery.
 */
export function useWakeLock(enabled: boolean): boolean {
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;

    let lock: WakeLockSentinel | null = null;
    let isStopped = false;

    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const newLock = await navigator.wakeLock.request("screen");
        if (isStopped) {
          await newLock.release();
          return;
        }
        lock = newLock;
        setIsActive(true);
        newLock.addEventListener("release", () => {
          if (lock === newLock) setIsActive(false);
        });
      } catch {
        setIsActive(false);
      }
    };

    // The browser drops the lock when the app goes to the background
    document.addEventListener("visibilitychange", request);
    void request();

    return () => {
      isStopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
      setIsActive(false);
    };
  }, [enabled]);

  return isActive;
}
