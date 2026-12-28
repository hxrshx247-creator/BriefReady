import { useEffect, useRef, useState } from "react";
import type { Toast } from "../App";
import { copyText } from "../lib/storage";
import { Copy, Tick } from "./icons";

interface Props {
  children: string;
  text: () => string;
  kind?: "primary" | "outline";
  notify: (toast: Toast) => void;
}

export function CopyButton({ children, text, kind = "outline", notify }: Props) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    if (!(await copyText(text()))) return notify({ text: "Copying was blocked. Select the text and copy it yourself." });
    window.clearTimeout(timer.current);
    setCopied(true);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" className={`button copy ${kind}`} onClick={copy}>
      {copied ? <Tick /> : <Copy />}
      {/* Both words share one cell, so the button keeps its width. */}
      <span className="copy-words" aria-live="polite">
        <span data-on={!copied} aria-hidden={copied}>
          {children}
        </span>
        <span data-on={copied} aria-hidden={!copied}>
          Copied
        </span>
      </span>
    </button>
  );
}
