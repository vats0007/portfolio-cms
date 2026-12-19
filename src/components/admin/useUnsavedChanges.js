"use client";

import { useLayoutEffect } from "react";

// A media dialog and its parent editor can both have pending work. Share
// one set of listeners so leaving the workspace prompts only once.
const active = new Set();
const discard = "Discard unsaved changes and leave this page?";

export function canLeave() {
  const tasks = [...active].map(entry => entry.task);
  if (tasks.includes("upload")) return window.confirm("An upload is in progress. Leaving may interrupt it and discard unsaved changes. Leave anyway?");
  if (tasks.includes("save")) return window.confirm("Saving is still in progress. Leave without waiting for confirmation?");
  return !active.size || window.confirm(discard);
}

function beforeUnload(event) {
  event.preventDefault();
  event.returnValue = true;
}

function linkClick(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.("a[href]");
  if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
  const url = new URL(link.href, location.href);
  // Full document navigations are already handled by beforeunload.
  if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
  if (!canLeave()) {
    event.preventDefault();
    event.stopPropagation();
  }
}

function signOut(event) {
  if (event.target.hasAttribute("data-sign-out") && !canLeave()) {
    event.preventDefault();
    event.stopPropagation();
  }
}

function listen() {
  const current = new URL(location.href);
  const previousState = history.state;
  let accepted = false;
  const sameEditor = url => url.pathname === current.pathname && url.search === current.search;
  function traverse(event) {
    if (event.navigationType !== "traverse" || !event.destination.sameDocument ||
        !event.cancelable || sameEditor(new URL(event.destination.url))) return;
    accepted = canLeave();
    if (!accepted) event.preventDefault();
  }
  // Some browsers only notify us after the history entry has changed.
  // Restore the current editor before the router can unmount its form.
  function pop(event) {
    if (sameEditor(location)) return;
    if (!accepted && !canLeave()) {
      event.stopImmediatePropagation();
      history.pushState(previousState, "", current.href);
    }
    accepted = false;
  }
  document.addEventListener("click",linkClick,true);
  document.addEventListener("submit",signOut,true);
  window.addEventListener("beforeunload",beforeUnload);
  window.navigation?.addEventListener("navigate",traverse);
  window.addEventListener("popstate",pop,true);
  return () => {
    document.removeEventListener("click",linkClick,true);
    document.removeEventListener("submit",signOut,true);
    window.removeEventListener("beforeunload",beforeUnload);
    window.navigation?.removeEventListener("navigate",traverse);
    window.removeEventListener("popstate",pop,true);
  };
}

let stop;
export default function useUnsavedChanges(dirty, task = null) {
  useLayoutEffect(() => {
    if (!dirty && !task) return;
    const entry = { task };
    if (!active.size) stop = listen();
    active.add(entry);
    return () => {
      active.delete(entry);
      if (!active.size) {
        stop();
        stop = undefined;
      }
    };
  }, [dirty, task]);
}
