/**
 * Langfuse tracing is on when its keys are set, so a deploy without them
 * runs with tracing as a no-op. ENABLE_LANGFUSE_TRACING=false turns it off.
 */
export function isTracingEnabled(): boolean {
  return (
    process.env.ENABLE_LANGFUSE_TRACING !== 'false' &&
    !!process.env.LANGFUSE_PUBLIC_KEY &&
    !!process.env.LANGFUSE_SECRET_KEY
  )
}
