import { useEffect, useRef, useState } from 'react'

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Counts from the previous value to the new one (first time from 0). Text stays a plain number for screen readers. */
export default function CountUp({ value, duration = 700, format = (n: number) => n.toLocaleString('tr-TR') }: { value: number; duration?: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(() => reducedMotion() ? value : 0)
  const from = useRef(shown)
  useEffect(() => {
    const length = reducedMotion() || !Number.isFinite(value) ? 0 : duration
    const start = performance.now(), origin = from.current
    let frame = 0
    const tick = (now: number) => {
      const t = length ? Math.min(1, (now - start) / length) : 1
      const next = t === 1 ? value : Math.round(origin + (value - origin) * (1 - Math.pow(1 - t, 3)))
      setShown(next); from.current = next
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])
  return <>{format(shown)}</>
}
