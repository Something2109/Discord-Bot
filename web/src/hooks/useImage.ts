import { useEffect, useState } from "react";
import { usePanel } from "../api/panelContext";

// The token only goes in a header, so the images are fetched, not linked
const cache = new Map<string, Promise<string>>();

export function forgetImage(name: string) {
  cache.delete(name);
}

export function useImage(name: string) {
  const { image } = usePanel();
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState("");

  useEffect(() => {
    let loading = cache.get(name);
    if (!loading) {
      loading = image(name).then((blob) => URL.createObjectURL(blob));
      cache.set(name, loading);
    }
    loading.then(
      (loaded) => {
        setUrl(loaded);
        setError("");
      },
      (failure: Error) => {
        cache.delete(name);
        setError(failure.message);
      }
    );
  }, [image, name]);

  return { url, error };
}
