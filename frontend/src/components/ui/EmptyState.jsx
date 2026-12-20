export default function EmptyState({ title, message, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      {title && <strong>{title} </strong>}
      {message}
      {actionLabel && onAction && (
        <div style={{ marginTop: 10 }}>
          <button className="btn sm" type="button" onClick={onAction}>
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
