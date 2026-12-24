"use client";

import { useRef, useState } from "react";

export function ShareLink({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // The clipboard API is missing on plain HTTP outside localhost: leave the link selected
      input.current?.select();
    }
  }

  return (
    <div className="flex gap-2">
      <input
        ref={input}
        readOnly
        value={url}
        aria-label="Ссылка для записи"
        onFocus={(event) => event.target.select()}
        className="min-w-0 flex-1 rounded border border-gray-400 px-3 py-2"
      />
      <button type="button" onClick={copy} className="rounded border border-black px-4 py-2">
        {copied ? "Скопировано" : "Копировать"}
      </button>
    </div>
  );
}
