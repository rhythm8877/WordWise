import styles from "./SessionList.module.css";

export function wordStatus(record) {
  if (!record) return "";
  if (record.attempts === 0) return "Skipped";
  return `${Math.floor(record.best)}${record.passed ? " passed" : ""}`;
}

export default function SessionList({ words, records, currentId }) {
  const all = Object.values(records);
  const attempts = all.reduce((sum, item) => sum + item.attempts, 0);
  return (
    <aside className={styles.list} aria-label="This session">
      <ol>
        {words.map((word) => (
          <li key={word.id} aria-current={word.id === currentId ? "step" : undefined} data-passed={Boolean(records[word.id]?.passed)}>
            <span>{word.word}</span>
            <span className={styles.status}>{wordStatus(records[word.id])}</span>
          </li>
        ))}
      </ol>
      <p>{all.filter((item) => item.passed).length} passed, {attempts} {attempts === 1 ? "attempt" : "attempts"}</p>
    </aside>
  );
}
