import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Sparkles, Tags, Trash2, Wand } from 'lucide-react'
import { useState } from 'react'
import { type Category, type CategoryInput, createCategory, deleteCategory, updateCategory } from '../api/categories'
import { type Rule, type RuleInput, createRule, deleteRule, listRules, updateRule } from '../api/rules'
import { applyRules } from '../api/transactions'
import CategoryBadge from '../components/CategoryBadge'
import CategoryForm from '../components/CategoryForm'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import RuleForm from '../components/RuleForm'
import { card, iconButton, primaryButton, secondaryButton } from '../components/ui'
import { useCategories } from '../hooks/useCategories'

const MATCH_LABEL = { contains: 'contains', starts_with: 'starts with' } as const

export default function CategoriesPage() {
  const qc = useQueryClient()
  const { categories, byId, expense, income, isPending } = useCategories()
  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: listRules })
  const rules = rulesQuery.data ?? []

  const [editingCategory, setEditingCategory] = useState<Category | 'new' | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [editingRule, setEditingRule] = useState<Rule | 'new' | null>(null)
  const [deletingRule, setDeletingRule] = useState<Rule | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Categories, rules and transactions all reference each other, so refresh them together.
  const refresh = () => {
    for (const key of ['categories', 'rules', 'transactions', 'budgets']) qc.invalidateQueries({ queryKey: [key] })
  }

  const saveCategory = useMutation({
    mutationFn: (values: CategoryInput) =>
      editingCategory && editingCategory !== 'new'
        ? updateCategory(editingCategory.id, values)
        : createCategory(values),
    onSuccess: () => {
      refresh()
      setEditingCategory(null)
    },
  })
  const removeCategory = useMutation({
    mutationFn: deleteCategory,
    onSuccess: () => {
      refresh()
      setDeletingCategory(null)
    },
  })
  const saveRule = useMutation({
    mutationFn: (values: RuleInput) =>
      editingRule && editingRule !== 'new' ? updateRule(editingRule.id, values) : createRule(values),
    onSuccess: () => {
      refresh()
      setEditingRule(null)
    },
  })
  const removeRule = useMutation({
    mutationFn: deleteRule,
    onSuccess: () => {
      refresh()
      setDeletingRule(null)
    },
  })
  const apply = useMutation({
    mutationFn: applyRules,
    onSuccess: ({ updated }) => {
      refresh()
      setNotice(
        updated === 0
          ? 'Everything is already up to date.'
          : `${updated} transaction${updated === 1 ? '' : 's'} updated.`,
      )
      setTimeout(() => setNotice(null), 5000)
    },
  })

  const renderGroup = (title: string, items: Category[]) =>
    items.length > 0 && (
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <li key={c.id} className={`${card} flex items-center gap-3 p-3.5`}>
              <span className="size-9 shrink-0 rounded-lg" style={{ backgroundColor: c.color }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                <p className="text-xs text-slate-500">
                  {c.transactionCount} transaction{c.transactionCount === 1 ? '' : 's'} · {c.ruleCount} rule
                  {c.ruleCount === 1 ? '' : 's'}
                </p>
              </div>
              <button className={iconButton} aria-label={`Edit ${c.name}`} title="Edit" onClick={() => setEditingCategory(c)}>
                <Pencil size={16} />
              </button>
              <button className={iconButton} aria-label={`Delete ${c.name}`} title="Delete" onClick={() => setDeletingCategory(c)}>
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    )

  return (
    <div className="space-y-10">
      <PageHeader
        title="Categories & rules"
        subtitle="Group your spending, and let rules categorise transactions automatically."
      />

      {/* Categories */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Tags size={18} className="text-slate-400" /> Categories
          </h2>
          <button className={primaryButton} onClick={() => setEditingCategory('new')}>
            <Plus size={16} /> Add category
          </button>
        </div>
        {isPending && <div className={`${card} h-24 animate-pulse`} />}
        {renderGroup('Expense', expense)}
        {renderGroup('Income', income)}
        {!isPending && categories.length === 0 && (
          <div className={card}>
            <EmptyState icon={Tags} title="No categories" text="Create a category to start grouping transactions." />
          </div>
        )}
      </section>

      {/* Rules */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Wand size={18} className="text-slate-400" /> Rules
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              New transactions are checked against these rules, lowest priority number first.
            </p>
          </div>
          <div className="flex gap-2">
            <button className={secondaryButton} disabled={apply.isPending || rules.length === 0} onClick={() => apply.mutate()}>
              <Sparkles size={16} /> {apply.isPending ? 'Applying…' : 'Apply to existing'}
            </button>
            <button className={primaryButton} disabled={categories.length === 0} onClick={() => setEditingRule('new')}>
              <Plus size={16} /> Add rule
            </button>
          </div>
        </div>

        {notice && (
          <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            {notice}
          </p>
        )}
        {apply.isError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            Could not apply rules.
          </p>
        )}

        <div className={`${card} overflow-hidden`}>
          {rules.length === 0 ? (
            <EmptyState
              icon={Wand}
              title="No rules yet"
              text={'Example: when the description contains "swiggy", use Food & Dining. Manually chosen categories are never overwritten.'}
              action={
                <button className={primaryButton} disabled={categories.length === 0} onClick={() => setEditingRule('new')}>
                  <Plus size={16} /> Add your first rule
                </button>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {rules.map((r) => {
                const cat = byId.get(r.categoryId)
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <span
                      className="grid size-8 place-items-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600"
                      title="Priority (lower is checked first)"
                    >
                      {r.priority}
                    </span>
                    <p className="min-w-0 flex-1 text-sm text-slate-600">
                      If description {MATCH_LABEL[r.matchType]}{' '}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-900">{r.pattern}</span>
                    </p>
                    {/* A fixed-width column so the arrows and badges line up from row to row */}
                    <div className="flex w-48 items-center gap-2">
                      <span className="text-slate-300">→</span>
                      {cat ? <CategoryBadge name={cat.name} color={cat.color} /> : <span className="text-xs text-slate-400">—</span>}
                    </div>
                    <div className="flex gap-1">
                      <button className={iconButton} aria-label="Edit rule" title="Edit" onClick={() => setEditingRule(r)}>
                        <Pencil size={16} />
                      </button>
                      <button className={iconButton} aria-label="Delete rule" title="Delete" onClick={() => setDeletingRule(r)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>

      {editingCategory && (
        <Modal title={editingCategory === 'new' ? 'New category' : 'Edit category'} onClose={() => setEditingCategory(null)}>
          <CategoryForm
            category={editingCategory === 'new' ? undefined : editingCategory}
            onSubmit={async (values) => {
              await saveCategory.mutateAsync(values)
            }}
            onCancel={() => setEditingCategory(null)}
          />
        </Modal>
      )}

      {editingRule && (
        <Modal title={editingRule === 'new' ? 'New rule' : 'Edit rule'} onClose={() => setEditingRule(null)}>
          <RuleForm
            rule={editingRule === 'new' ? undefined : editingRule}
            expense={expense}
            income={income}
            onSubmit={async (values) => {
              await saveRule.mutateAsync(values)
            }}
            onCancel={() => setEditingRule(null)}
          />
        </Modal>
      )}

      {deletingCategory && (
        <ConfirmDialog
          title={`Delete “${deletingCategory.name}”?`}
          confirmLabel="Delete category"
          busy={removeCategory.isPending}
          onConfirm={() => removeCategory.mutate(deletingCategory.id)}
          onCancel={() => setDeletingCategory(null)}
        >
          {deletingCategory.transactionCount === 0 && deletingCategory.ruleCount === 0 && deletingCategory.budgetCount === 0 ? (
            'This category is not used anywhere.'
          ) : (
            <>
              {deletingCategory.transactionCount} transaction{deletingCategory.transactionCount === 1 ? '' : 's'} will become
              uncategorised, and {deletingCategory.ruleCount} rule{deletingCategory.ruleCount === 1 ? '' : 's'} and{' '}
              {deletingCategory.budgetCount} budget{deletingCategory.budgetCount === 1 ? '' : 's'} will be deleted. The transactions
              themselves are kept.
            </>
          )}
        </ConfirmDialog>
      )}

      {deletingRule && (
        <ConfirmDialog
          title="Delete this rule?"
          confirmLabel="Delete rule"
          busy={removeRule.isPending}
          onConfirm={() => removeRule.mutate(deletingRule.id)}
          onCancel={() => setDeletingRule(null)}
        >
          Transactions already categorised by this rule keep their category until you run “Apply to existing”.
        </ConfirmDialog>
      )}
    </div>
  )
}
