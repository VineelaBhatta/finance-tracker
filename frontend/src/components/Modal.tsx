import { X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { iconButton } from './ui'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  size?: 'sm' | 'md'
}

/** Accessible modal built on the native <dialog>: focus trap, Esc to close, backdrop click to close. */
export default function Modal({ title, onClose, children, size = 'md' }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`m-auto w-[calc(100%-2rem)] ${size === 'sm' ? 'max-w-sm' : 'max-w-lg'} rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-sm`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className={iconButton}>
          <X size={18} />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}
