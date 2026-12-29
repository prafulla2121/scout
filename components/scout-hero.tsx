import Link from 'next/link'

import { SourceOrbit } from './source-orbit'

// Illustration only: shows how cited sources light up once they check out.
const DEMO = [
  { url: 'https://en.wikipedia.org', title: 'Wikipedia', verdict: 'supported' },
  { url: 'https://www.nasa.gov', title: 'NASA', verdict: 'supported' },
  { url: 'https://www.reuters.com', title: 'Reuters', verdict: 'partial' },
  { url: 'https://www.nature.com', title: 'Nature', verdict: 'supported' },
  { url: 'https://www.who.int', title: 'WHO' },
  { url: 'https://www.bbc.com', title: 'BBC', verdict: 'supported' },
  { url: 'https://arxiv.org', title: 'arXiv' }
] as const

export function ScoutHero() {
  return (
    <div className="w-full max-w-3xl mx-auto grid gap-4 md:gap-6 md:grid-cols-[1fr_240px] md:items-center text-left">
      <div className="flex flex-col gap-3 order-2 md:order-1">
        <h1 className="font-display text-3xl md:text-[2.4rem] leading-[1.05] font-bold text-foreground">
          {'Ask the web. '}
          <br />
          See what backs the answer.
        </h1>
        <p className="text-sm md:text-base text-muted-foreground max-w-[52ch]">
          Scout searches, answers with citations, then checks every sentence
          against the source it cites. Free, no sign-in, 20 questions a day.
        </p>
        <Link
          href="/compare"
          className="text-sm font-medium text-signal underline underline-offset-4 decoration-signal/40 hover:decoration-signal w-fit"
        >
          Compare two models on one question
        </Link>
      </div>
      <div aria-hidden inert className="order-1 md:order-2 w-40 md:w-full">
        <SourceOrbit sources={[...DEMO]} />
      </div>
    </div>
  )
}
