"use client";
import styles from "./ReservationTimer.module.scss";
import { useEffect, useState } from "react";

export function ReservationTimer({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds);
  useEffect(() => {
    setRemaining(seconds);
    const timer = window.setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);
  const minutes = Math.floor(remaining / 60)
    .toString()
    .padStart(2, "0");
  const secs = (remaining % 60).toString().padStart(2, "0");
  return (
    <span className={styles.timer} aria-live="polite">
      {minutes}:{secs}
    </span>
  );
}
