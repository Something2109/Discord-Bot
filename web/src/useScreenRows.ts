import { useEffect, useState } from "react";

/** The height a page size of the panel is chosen for, a laptop screen. */
const BASE_HEIGHT = 900;

/** The rows a page holds on this screen: more on a tall one, like a 4K screen. */
export function useScreenRows(rows: number) {
  const [height, setHeight] = useState(window.innerHeight);

  useEffect(() => {
    const resize = () => setHeight(window.innerHeight);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  return Math.round(rows * Math.max(1, height / BASE_HEIGHT));
}
