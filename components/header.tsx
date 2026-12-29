'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import type { AppUser } from '@/lib/auth/types'
import { cn } from '@/lib/utils'

import { useSidebar } from '@/components/ui/sidebar'

import GuestMenu from './guest-menu' // Import the new GuestMenu component
import UserMenu from './user-menu'

interface HeaderProps {
  user: AppUser | null
}

export const Header: React.FC<HeaderProps> = ({ user }) => {
  const { open } = useSidebar()
  const pathname = usePathname()

  return (
    <>
      <header
        className={cn(
          'absolute top-0 right-0 p-2 md:p-3 flex justify-between items-center z-10 backdrop-blur-sm lg:backdrop-blur-none bg-background/80 lg:bg-transparent transition-[width] duration-200 ease-linear',
          open ? 'md:w-[calc(100%-var(--sidebar-width))]' : 'md:w-full',
          'w-full'
        )}
      >
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md px-1 font-display text-lg font-bold text-foreground"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/scout-mark.svg" alt="" className="size-6" />
          Scout
        </Link>

        <nav className="flex items-center gap-1" aria-label="Main">
          <Link
            href="/compare"
            aria-current={pathname === '/compare' ? 'page' : undefined}
            className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:text-signal"
          >
            Compare
          </Link>
          {user ? <UserMenu user={user} /> : <GuestMenu />}
        </nav>
      </header>

    </>
  )
}

export default Header
