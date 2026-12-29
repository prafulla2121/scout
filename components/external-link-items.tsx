'use client'

import Link from 'next/link'

import { IconBrandGithub as SiGithub } from '@tabler/icons-react'

import { DropdownMenuItem } from '@/components/ui/dropdown-menu'

const externalLinks = [
  {
    name: 'Scout on GitHub',
    href: 'https://github.com/prafulla2121/scout',
    icon: <SiGithub className="size-4" />
  },
  {
    name: 'Built on Morphic',
    href: 'https://github.com/miurla/morphic',
    icon: <SiGithub className="size-4" />
  }
]

export function ExternalLinkItems() {
  return (
    <>
      {externalLinks.map(link => (
        <DropdownMenuItem key={link.name} asChild>
          <Link href={link.href} target="_blank" rel="noopener noreferrer">
            {link.icon}
            <span>{link.name}</span>
          </Link>
        </DropdownMenuItem>
      ))}
    </>
  )
}
