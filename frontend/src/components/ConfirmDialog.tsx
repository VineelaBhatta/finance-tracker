import type { ReactNode } from 'react'
import Modal from './Modal'
import { dangerButton, secondaryButton } from './ui'

interface Props {
  title: string
  children: ReactNode
  confirmLabel: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({ title, children, confirmLabel, busy, onConfirm, onCancel }: Props) {
  return (
    <Modal title={title} size="sm" onClose={onCancel}>
      <div className="text-sm text-slate-600">{children}</div>
      <div className="mt-5 flex justify-end gap-2">
        <button className={secondaryButton} onClick={onCancel}>
          Cancel
        </button>
        <button className={dangerButton} disabled={busy} onClick={onConfirm}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
