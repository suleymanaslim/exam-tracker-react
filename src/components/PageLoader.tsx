/** Animated loading state: books softly landing on a pile. Styles live in index.html, so the first paint shows the same loader. */
export default function PageLoader({ label = 'Sayfa hazırlanıyor', full = false }: { label?: string; full?: boolean }) {
  return <div className={`et-loader ${full ? 'is-full' : ''}`} role="status">
    <div className="et-stack" aria-hidden="true">
      <span className="et-bk is-1" /><span className="et-bk is-2" /><span className="et-bk is-3" /><span className="et-apple" /><span className="et-stack-shadow" />
    </div>
    <p className="et-loader-label">{label}<span aria-hidden="true" /></p>
    <div className="et-loader-bar" aria-hidden="true"><i /></div>
  </div>
}
