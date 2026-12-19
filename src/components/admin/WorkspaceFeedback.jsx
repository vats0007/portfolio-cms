"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import styles from "./WorkspaceFeedback.module.css";

const Feedback = createContext(null);
export const useFeedback = () => useContext(Feedback);

export default function WorkspaceFeedback({ children }) {
  const [notice, setNotice] = useState(null);
  const announce = useCallback((text, error = false) => {
    setNotice(text ? { text, error } : null);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.error ? 9000 : 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  return <Feedback.Provider value={announce}>
    {children}
    <div className={styles.region}>
      {notice && <div className={styles.notice} data-error={notice.error}>
        <span aria-hidden="true">{notice.error ? "!" : "✓"}</span>
        <p role={notice.error ? "alert" : "status"}>{notice.text}</p>
        <button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}>×</button>
      </div>}
    </div>
  </Feedback.Provider>;
}

// Form edits take effect only on save. Permanent project and file deletions
// use their own dialogs with server-side progress and error handling.
export function ConfirmRemoval({ children, subject, onConfirm, disabled, media = false }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) ref.current.showModal(); }, [open]);
  const title = useId();
  const description = useId();
  return <>
    <button type="button" disabled={disabled} className={styles.remove}
      onClick={() => setOpen(true)}>{children}</button>
    {open && <dialog onClose={() => setOpen(false)} ref={ref} className={styles.confirm} aria-labelledby={title} aria-describedby={description}>
      <h2 id={title}>Remove {subject}?</h2>
      <p id={description}>This removes the entry from this edit. Save to apply the change.{media && " Files stay in the Media Library."}</p>
      <div>
        <button type="button" onClick={() => ref.current.close()}>Cancel</button>
        <button type="button" className={styles.accept} onClick={() => {
          ref.current.close();
          onConfirm();
        }}>Confirm removal</button>
      </div>
    </dialog>}
  </>;
}
