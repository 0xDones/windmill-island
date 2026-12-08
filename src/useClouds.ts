import { useCallback, useEffect, useRef, useState } from "react";
import {
  BANK_ROWS,
  backCloudCount,
  frontCloudGapS,
  makeBankCloud,
  makeBankRow,
  makeCloud,
  nextBankCloudInS,
  type Cloud,
  type View,
} from "./clouds";

/**
 * Keeps the sky populated: back and front clouds are replaced by a new random
 * cloud when they leave the view; each bank row feeds in its next cloud just
 * in time to leave no gap.
 */
export function useClouds(view: View) {
  const viewRef = useRef(view);
  const [clouds, setClouds] = useState<Cloud[]>([]);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const later = useCallback((seconds: number, run: () => void) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      run();
    }, seconds * 1000);
    timers.current.add(id);
  }, []);

  const feedBankRow = useCallback(
    (last: Cloud) => {
      later(nextBankCloudInS(last), () => {
        const next = makeBankCloud(viewRef.current, last.row);
        setClouds((current) => [...current, next]);
        feedBankRow(next);
      });
    },
    [later],
  );

  useEffect(() => {
    const view = viewRef.current;
    const back = Array.from({ length: backCloudCount(view) }, () => makeCloud("back", view, Math.random()));
    const front = [
      makeCloud("front", view, 0.15 + Math.random() * 0.2),
      makeCloud("front", view, 0, 12 + Math.random() * 10),
    ];
    const bank = BANK_ROWS.flatMap((_, row) => makeBankRow(view, row));
    setClouds([...back, ...bank, ...front]);
    for (let row = 0; row < BANK_ROWS.length; row++) {
      const rowClouds = bank.filter((c) => c.row === row);
      feedBankRow(rowClouds[rowClouds.length - 1]);
    }
    const pending = timers.current;
    return () => {
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
    };
  }, [feedBankRow]);

  const onCloudGone = useCallback((gone: Cloud) => {
    const view = viewRef.current;
    const replacement =
      gone.depth === "front"
        ? makeCloud("front", view, 0, frontCloudGapS())
        : gone.depth === "back"
          ? makeCloud("back", view, 0, Math.random() * 6)
          : null;
    setClouds((current) => {
      const rest = current.filter((c) => c.id !== gone.id);
      return replacement ? [...rest, replacement] : rest;
    });
  }, []);

  return { clouds, onCloudGone };
}
