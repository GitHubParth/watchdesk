export default function Skeleton() {
  return (
    <div className="skeleton-layout" aria-busy="true" aria-label="Loading telemetry">
      <div className="skeleton-bar" style={{ height: 64 }} />
      <div className="skeleton-tray">
        <div className="skeleton-bar" style={{ height: 86 }} />
        <div className="skeleton-grid">
          <div className="skeleton-bar" style={{ height: 280 }} />
          <div className="skeleton-bar" style={{ height: 280 }} />
        </div>
      </div>
    </div>
  );
}
