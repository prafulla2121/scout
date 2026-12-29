import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Scout',
    short_name: 'Scout',
    description:
      'An answer engine that checks every sentence against its sources.',
    start_url: '/',
    display: 'standalone',
    // Black, like the mark: the app launches without a white flash in the
    // dark theme.
    background_color: '#0f151c',
    theme_color: '#0f151c',
    icons: [
      // The mark as is, its circle with transparent margins, for where the
      // icon is shown whole.
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      // Launchers cut an opaque icon to their own shape, which stands in for
      // the mark's circle: black to the edges, with only the eyes drawn.
      {
        src: '/icons/icon-maskable-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable'
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  }
}
