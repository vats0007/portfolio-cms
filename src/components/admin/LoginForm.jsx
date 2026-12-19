"use client";

import { signIn } from "@/app/admin/actions";
import { useActionState, useState } from "react";
import styles from "./Login.module.css";

export default function LoginForm() {
  const [visible, setVisible] = useState(false);

  const [state, action, pending] = useActionState(signIn, null);

  return (
    <form action={action} className={styles.fields} aria-busy={pending}>
      {state?.error && !pending && (
        <p className={styles.note} role="alert">{state.error}</p>
      )}
      <div>
        <label htmlFor="email">Email address</label>
        <div className={styles.field}>
          <svg className={styles.mail} aria-hidden="true" viewBox="0 0 24 24">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <path d="m3 6 9 7 9-7" />
          </svg>
          <input id="email" type="email" placeholder="you@studio.dev"
            name="email" autoComplete="username" required />
        </div>
      </div>
      <div>
        <label htmlFor="password">Password</label>
        <div className={styles.field}>
          <input id="password" type={visible ? "text" : "password"}
            name="password" autoComplete="current-password" required
            spellCheck={false} autoCapitalize="none" />
          <button type="button" className={styles.toggle} aria-controls="password"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((current) => !current)}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {visible && <path d="M3 3 21 21" />}
            </svg>
          </button>
        </div>
      </div>
      <button className={styles.signIn} type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign In"}
      </button>
    </form>
  );
}
