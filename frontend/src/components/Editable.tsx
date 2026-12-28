import { useEffect, useRef, useState, type KeyboardEvent } from "react";

interface Props {
  label: string;
  start: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}

/** A small text editor: Enter saves, Escape cancels. */
export function Editable({ label, start, onSave, onCancel }: Props) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    box.current?.focus();
    box.current?.select();
  }, []);

  const save = () => (text.trim() ? onSave(text.trim()) : onCancel());

  function key(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") onCancel();
  }

  return (
    <div className="editable">
      <textarea ref={box} aria-label={label} value={text} rows={Math.min(4, Math.ceil(text.length / 60) || 1)} onChange={(e) => setText(e.target.value)} onKeyDown={key} />
      <div className="row">
        <button className="button primary small" onClick={save}>
          Save
        </button>
        <button className="button quiet small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
