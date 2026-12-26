import { useEffect, useRef, useState } from "react";
import { CloudOff, Download } from "lucide-react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pending: InstallEvent | null = null;
let installed = false;
const changed = "hv-install-change";
const standalone = window.matchMedia("(display-mode: standalone)");
const inApp = () => installed || standalone.matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

if (window.isSecureContext && "serviceWorker" in navigator) {
  window.addEventListener("beforeinstallprompt", (event) => {
    if (inApp() || typeof (event as InstallEvent).prompt !== "function") return;
    const candidate = event as InstallEvent;
    pending = candidate;
    const release = () => {
      if (pending === candidate) pending = null;
    };
    void candidate.userChoice.then(release, release);
    window.dispatchEvent(new Event(changed));
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    pending = null;
    window.dispatchEvent(new Event(changed));
  });
}

export function InstallApp() {
  const [hidden, setHidden] = useState(inApp);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const update = () => {
      setHidden(inApp());
      setHelp(false);
    };
    window.addEventListener(changed, update);
    standalone.addEventListener?.("change", update);
    return () => {
      window.removeEventListener(changed, update);
      standalone.removeEventListener?.("change", update);
    };
  }, []);

  async function install() {
    if (busy || inApp()) return;
    if (!pending) {
      setHelp(value => !value);
      return;
    }
    const event = pending;
    pending = null;
    setBusy(true);
    setHelp(false);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") setHidden(true);
    } catch {
      setHelp(true);
    } finally {
      setBusy(false);
    }
  }

  if (hidden) return null;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return (
    <div className="min-w-0 max-w-full">
      <button type="button" onClick={install} disabled={busy} aria-expanded={help}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-60 cursor-pointer">
        <Download aria-hidden="true" className="size-4" /> Install app
      </button>
      {help && (
        <p role="status" className="mt-2 max-w-xs text-sm text-[var(--text-secondary)]">
          {!window.isSecureContext ? "Open HabitVault over HTTPS or localhost to install."
            : apple ? "In Safari, tap Share, then Add to Home Screen. Enable Open as Web App if shown, then tap Add."
            : "Open your browser menu and choose Install HabitVault or Add to Home screen. If neither appears, check your installed apps or bookmark this page."}
        </p>
      )}
    </div>
  );
}

export function OfflineNotice() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (import.meta.env.PROD && window.isSecureContext && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => undefined);
    }
    const disconnect = () => setOffline(true);
    const reconnect = () => setOffline(false);
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
    };
  }, []);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (offline && !el.open) el.showModal?.();
    if (!offline && el.open) el.close();
  }, [offline]);
  return (
    <dialog ref={dialog} onCancel={() => setOffline(false)} aria-labelledby="offline-heading"
      className="m-auto w-[min(90vw,24rem)] rounded-3xl bg-[var(--bg-canvas)] p-6 text-center text-[var(--text-primary)] backdrop:bg-slate-950/80">
      <CloudOff aria-hidden="true" className="mx-auto size-10 text-emerald-600" />
      <h2 id="offline-heading" className="my-3 text-xl font-bold">You’re offline</h2>
      <p>Keep this tab open to preserve your edits. Check the save status after reconnecting.</p>
      <button type="button" onClick={() => setOffline(false)}
        className="mt-5 min-h-11 rounded-xl bg-emerald-700 px-5 font-semibold text-white">Back to my screen</button>
    </dialog>
  );
}
