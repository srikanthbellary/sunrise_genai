import type { Metadata } from 'next'
import BlogShell from '@/components/BlogShell'

export const metadata: Metadata = {
  alternates: {
    types: {
      'application/rss+xml': '/blog/rss.xml',
    },
  },
}

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <BlogShell>{children}</BlogShell>
}
