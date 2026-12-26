import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from "react";

export function useFlash<T>(empty: T) {
  const initial = useRef(empty);
  const [entry, setEntry] = useState({ value: empty });
  const set = useCallback((next: SetStateAction<T>) => {
    setEntry((previous) => ({
      value:
        typeof next === "function"
          ? (next as (old: T) => T)(previous.value)
          : next,
    }));
  }, []);
  useEffect(() => {
    if (Object.is(entry.value, initial.current)) return;
    const id = window.setTimeout(
      () =>
        setEntry((current) =>
          current === entry ? { value: initial.current } : current,
        ),
      2500,
    );
    return () => window.clearTimeout(id);
  }, [entry]);
  return [entry.value, set] as const;
}
export function useNotice(value: string | null, key: unknown = value) {
  const [message, show] = useFlash<string | null>(null);
  useEffect(() => {
    show(value);
  }, [value, key, show]);
  return message;
}
