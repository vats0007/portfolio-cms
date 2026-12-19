"use client";

import { useEffect, useRef } from "react";
import styles from "./ProjectNavigation.module.css";

export default function ProjectDropdown({ title, children }) {
  const menu = useRef(null);

  useEffect(() => {
    const element = menu.current;
    const desktop = window.matchMedia("(min-width: 1024px)");

    function dismiss(event) {
      if (!event.composedPath().includes(element)) element.open = false;
    }

    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    desktop.addEventListener("change", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      desktop.removeEventListener("change", dismiss);
    };
  }, []);

  function closeOnSelection(event) {
    if (event.target.closest("a")) menu.current.open = false;
  }

  function handleKey(event) {
    if (event.key === "Escape" && menu.current.open) {
      menu.current.open = false;
      menu.current.querySelector("summary").focus();
    }
  }

  return (
    <details className={styles.dropdown} ref={menu} onKeyDown={handleKey}>
      <summary>
        <span>Project index</span>
        {title}
      </summary>
      <div className={styles.options} onClick={closeOnSelection}>
        {children}
      </div>
    </details>
  );
}
