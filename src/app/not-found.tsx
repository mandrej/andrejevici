import type { Metadata } from 'next'
import NotFoundPageContent from '@/app/404/NotFoundPageContent'

export const metadata: Metadata = {
  title: '404',
}

export default function NotFoundPage() {
  return <NotFoundPageContent />
}
