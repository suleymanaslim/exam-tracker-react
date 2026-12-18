/** Animated loading state: a book turning its pages. Styles live in index.html, so the first paint shows the same loader. */
export default function PageLoader({ label = 'Sayfa hazırlanıyor', full = false }: { label?: string; full?: boolean }) {
  return <div className={`et-loader ${full ? 'is-full' : ''}`} role="status">
    <div className="et-book" aria-hidden="true">
      <div className="et-page is-left" /><div className="et-page is-right" />
      <div className="et-page is-turning" /><div className="et-page is-turning is-late" />
      <div className="et-book-spine" />
    </div>
    <p className="et-loader-label">{label}<span aria-hidden="true" /></p>
    <div className="et-loader-bar" aria-hidden="true"><i /></div>
  </div>
}
