export default function StatusPill({ tone = 'neutral', children, style }) {
  const cls = tone === 'neg' || tone === 'warn' || tone === 'pos' ? `pill ${tone}` : 'pill';
  return (
    <span className={cls} style={style}>
      {children}
    </span>
  );
}
