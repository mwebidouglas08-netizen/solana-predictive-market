"use client";
import { useEffect, useState } from "react";
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(console.warn);
    const before = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", before); window.removeEventListener("appinstalled", done); };
  }, []);
  if (installed) return null;
  return <div className="install-control">
    <button type="button" onClick={async () => {
      if (!prompt) { setHelp(!help); return; }
      await prompt.prompt(); await prompt.userChoice; setPrompt(null);
    }}>Install app</button>
    {help && <p role="status">On iPhone/iPad, open in Safari, tap Share, then Add to Home Screen. On Android/desktop, use your browser’s Install app menu if available. An internet connection is required. Wallet approval stays in your wallet’s browser.</p>}
  </div>;
}
