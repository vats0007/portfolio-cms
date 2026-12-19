import styles from "./Workspace.module.css";

export default function WorkspacePreview({ title, children }) {
  return (
    <>
      <header className={styles.heading}>
        <p className={styles.label}>Dashboard</p>
        <h1>{title}</h1>
      </header>
      <div className={styles.preview}>
        <h2>Read-only preview</h2>
        <p>{children}</p>
      </div>
    </>
  );
}
