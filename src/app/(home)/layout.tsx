import type { Metadata } from 'next'
import { HOME_DESCRIPTION, HOME_TITLE, socialCard } from '@/lib/site'

const HOME_OG_DESCRIPTION =
  'Enterprise GenAI, built to run. Agents, retrieval, and data platforms in production, plus OpenStinger portable MCP agent memory and Ingre label scanning.'
const HOME_TWITTER_DESCRIPTION =
  'Enterprise GenAI, built to run. Agents, retrieval, and data platforms in production.'

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: '/' },
  ...socialCard({
    title: HOME_TITLE,
    description: HOME_OG_DESCRIPTION,
    url: '/',
  }),
  twitter: {
    ...socialCard({
      title: HOME_TITLE,
      description: HOME_TWITTER_DESCRIPTION,
      url: '/',
    }).twitter,
  },
}

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return children
}
