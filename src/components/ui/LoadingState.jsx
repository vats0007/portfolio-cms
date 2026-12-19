import styles from "./LoadingState.module.css";

export default function LoadingState({ children, variant = "workspace" }) {
  const compact = variant === "inline";
  const tiles = variant === "gallery" || variant === "projects";
  return (
    <div className={styles.state} data-layout={variant} role="status" aria-atomic="true">
      <div className={styles.caption}>
        <span className={styles.track} aria-hidden="true" />
        {children}
      </div>
      {!compact && (
        <div className={styles.preview} aria-hidden="true">
          {tiles ? Array.from({ length: variant === "gallery" ? 4 : 2 }, (_, i) => (
            <div className={styles.tile} key={i}>
              <div className={styles.art} />
              <div className={styles.line} />
            </div>
          )) : <>
            <div className={styles.copy}>
              <div className={styles.heading} />
              <div className={styles.line} />
              <div className={styles.line} />
              <div className={styles.line} />
            </div>
            <div className={styles.art} />
          </>}
        </div>
      )}
    </div>
  );
}
