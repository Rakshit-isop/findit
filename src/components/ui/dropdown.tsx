'use client'

import { ReactNode, useState, useRef, useEffect } from 'react'
import { cn } from '@/lib/utils'

interface DropdownMenuProps {
  trigger: ReactNode | ((props: { open: boolean; setOpen: (open: boolean) => void }) => ReactNode)
  content: ReactNode
  align?: 'left' | 'right'
}

export function DropdownMenu({ trigger, content, align = 'right' }: DropdownMenuProps) {
  const [open, setOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: Event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const triggerElement = typeof trigger === 'function' ? trigger({ open, setOpen }) : trigger

  return (
    <div className="relative inline-block" ref={dropdownRef}>
      <div>{triggerElement}</div>
      
      {open && (
        <div
          className={cn(
            'fixed z-50 mt-2 w-56 origin-top-right rounded-md border border-gray-200 bg-white py-1 shadow-lg',
            'dark:border-gray-700 dark:bg-gray-800',
            align === 'right' ? 'right-0' : 'left-0'
          )}
          role="menu"
          tabIndex={-1}
        >
          <div className="py-1">{content}</div>
        </div>
      )}
    </div>
  )
}

interface DropdownMenuItemProps {
  children: ReactNode
  onClick?: () => void
  className?: string
  disabled?: boolean
  icon?: ReactNode
  destructive?: boolean
}

export function DropdownMenuItem({ 
  children, 
  onClick, 
  className, 
  disabled, 
  icon,
  destructive 
}: DropdownMenuItemProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center px-4 py-2 text-sm',
        'hover:bg-gray-100 dark:hover:bg-gray-700',
        'focus:outline-none focus:bg-gray-100 dark:focus:bg-gray-700',
        disabled && 'opacity-50 cursor-not-allowed',
        destructive && 'text-red-600 dark:text-red-400',
        className
      )}
      role="menuitem"
      tabIndex={-1}
    >
      {icon && <span className="mr-3 h-4 w-4">{icon}</span>}
      {children}
    </button>
  )
}

interface DropdownMenuSeparatorProps {
  className?: string
}

export function DropdownMenuSeparator({ className }: DropdownMenuSeparatorProps) {
  return <div className={cn('h-px bg-gray-200 dark:bg-gray-700 my-1', className)} role="separator" />
}

interface DropdownMenuLabelProps {
  children: ReactNode
  className?: string
}

export function DropdownMenuLabel({ children, className }: DropdownMenuLabelProps) {
  return (
    <div className={cn('px-4 py-2 text-sm font-medium text-gray-500 dark:text-gray-400', className)}>
      {children}
    </div>
  )
}