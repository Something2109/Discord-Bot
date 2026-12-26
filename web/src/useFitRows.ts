import { RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** What is under a table: its pages, and the padding of the card and the page. */
const BELOW = 100;
/** Below this width the rows are cards, as tall as they need. */
const NARROW = 520;
const FEWEST = 3;

/**
 * The rows of a table body that fit between its top and the bottom of the screen, so its pages stay in sight;
 * `rows` on a phone, or before a row is there to measure.
 */
export function useFitRows(bodyRef: RefObject<HTMLTableSectionElement | null>, rows: number) {
  const [fit, setFit] = useState<number>();
  const [width, setWidth] = useState(window.innerWidth);
  // Measured once, and again on a resize: rows of other heights on the next page must not change the count again
  const row = useRef(0);

  const measure = useCallback(
    (again = false) => {
      const element = bodyRef.current;
      if (!element) return;
      if (again || !row.current) {
        const heights = [...element.children].map((item) => (item as HTMLElement).offsetHeight);
        if (heights.length) row.current = heights.reduce((sum, height) => sum + height, 0) / heights.length;
      }
      if (!row.current) return;
      const space = window.innerHeight - element.getBoundingClientRect().top - window.scrollY - BELOW;
      setFit(Math.max(FEWEST, Math.floor(space / row.current)));
    },
    [bodyRef]
  );

  // After each drawing: the rows above the table, like a form, or their height may have changed
  useLayoutEffect(() => measure());
  useEffect(() => {
    const resize = () => {
      setWidth(window.innerWidth);
      measure(true);
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [measure]);

  return width <= NARROW || fit === undefined ? rows : fit;
}
