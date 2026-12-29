'use client'

import type { Verdict } from '@/lib/source-check/claims'
import { cn } from '@/lib/utils'

export type OrbitSource = {
  url: string
  title: string
  verdict?: Verdict
}

const VERDICT_TEXT: Record<Verdict, string> = {
  supported: 'backs what it is cited for',
  partial: 'partly backs what it is cited for',
  unsupported: 'does not back what it is cited for',
  uncited: 'not cited',
  unchecked: 'not checked'
}

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * The cited sources as a constellation around the answer. Inner ring holds the
 * first four, the outer ring the rest; a node fills with the signal colour once
 * source check confirms it backs the sentences that cite it.
 */
export function SourceOrbit({
  sources,
  className,
  caption
}: {
  sources: OrbitSource[]
  className?: string
  caption?: string
}) {
  if (sources.length === 0) return null
  const rings = [sources.slice(0, 4), sources.slice(4, 12)].filter(
    ring => ring.length > 0
  )
  const radii = [92, 158].slice(0, rings.length)
  // Crop the empty outer band when only the inner ring is in use.
  const box = rings.length > 1 ? '0 0 400 400' : '60 60 280 280'

  return (
    <figure className={cn('m-0', className)}>
      <svg
        viewBox={box}
        className="w-full max-w-[340px] mx-auto block overflow-visible"
        aria-hidden={false}
      >
        {radii.map((r, i) => (
          <circle
            key={r}
            cx={200}
            cy={200}
            r={r}
            fill="none"
            className="stroke-border"
            strokeWidth={1}
            strokeDasharray={i ? '3 7' : undefined}
          />
        ))}
        {rings.map((ring, ringIndex) => (
          <g
            key={ringIndex}
            className="orbit-ring"
            style={
              {
                '--orbit-period': ringIndex ? '140s' : '90s'
              } as React.CSSProperties
            }
          >
            {ring.map((source, i) => {
              const angle =
                (2 * Math.PI * i) / ring.length - Math.PI / 2 + ringIndex * 0.6
              const x = 200 + radii[ringIndex] * Math.cos(angle)
              const y = 200 + radii[ringIndex] * Math.sin(angle)
              const host = hostname(source.url)
              const v = source.verdict
              return (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${host}: ${source.title}${v ? `. Source check: ${VERDICT_TEXT[v]}` : ''}`}
                  className="outline-none group"
                >
                  <line
                    x1={200}
                    y1={200}
                    x2={x}
                    y2={y}
                    strokeWidth={1}
                    className={
                      v === 'supported' ? 'stroke-signal' : 'stroke-border'
                    }
                  />
                  <g
                    className="orbit-node"
                    style={{ transformOrigin: `${x}px ${y}px` }}
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={16}
                      strokeWidth={2}
                      className={cn(
                        'transition-colors group-hover:stroke-signal group-focus-visible:stroke-signal',
                        v === 'supported' && 'fill-signal stroke-signal',
                        v === 'partial' && 'fill-signal-soft stroke-signal',
                        v === 'unsupported' && 'fill-card stroke-verdict-bad',
                        (!v || v === 'unchecked' || v === 'uncited') &&
                          'fill-card stroke-muted-foreground/50'
                      )}
                    />
                    <text
                      x={x}
                      y={y}
                      dy="0.35em"
                      textAnchor="middle"
                      className={cn(
                        'text-[14px] font-semibold pointer-events-none',
                        v === 'supported'
                          ? 'fill-background'
                          : 'fill-foreground'
                      )}
                    >
                      {host[0]?.toUpperCase()}
                    </text>
                    <text
                      x={x}
                      y={y + 32}
                      textAnchor="middle"
                      className="text-[12px] fill-muted-foreground pointer-events-none"
                    >
                      {host.length > 18 ? host.slice(0, 17) + '…' : host}
                    </text>
                    <title>{`${host}: ${source.title}`}</title>
                  </g>
                </a>
              )
            })}
          </g>
        ))}
        <circle cx={200} cy={200} r={22} className="fill-signal-soft" />
        <circle cx={200} cy={200} r={11} className="fill-signal" />
      </svg>
      {caption && (
        <figcaption className="text-center text-xs text-muted-foreground mt-1">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
