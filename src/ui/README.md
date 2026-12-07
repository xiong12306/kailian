# src/ui

Shared UI kit. Import everything from `src/ui` (e.g. `import { Page, Button } from "../../ui"`).
Colors are Tailwind classes backed by CSS variables: `bg-bg`, `bg-surface`, `border-line`, `text-ink`, `text-soft`,
`bg-accent` / `text-on-accent`, `text-good`, `text-warn`, `text-bad`. Big numerals: `font-display num`.
Rules: one primary button per screen, no cards inside cards, no icons for decoration, labels small and quiet.

| Component | Props | Usage |
|---|---|---|
| `Page` | `title`, `back?: string \| true \| () => void`, `action?`, `footer?`, `children`, `className?` | `<Page title="训练" back="/me" footer={<Button size="lg" block>开始今天的训练</Button>}>…</Page>` |
| `Button` | `variant?: "primary" \| "ghost" \| "danger"`, `size?: "lg" \| "md"`, `block?`, `to?` (renders a Link), plus button attrs | `<Button size="lg" block onClick={start}>开始今天的训练</Button>` |
| `Sheet` | `open`, `onClose`, `title?`, `children` | `<Sheet open={open} onClose={() => setOpen(false)} title="记一餐">…</Sheet>` |
| `Field` | `label`, `hint?`, `children` | `<Field label="体重"><NumberInput … /></Field>` |
| `TextInput` / `TextArea` | `value`, `onChange(value: string)`, plus input/textarea attrs | `<TextInput value={name} onChange={setName} placeholder="名称" />` |
| `NumberInput` | `value`, `onChange(n)`, `label` (a11y name), `step?`, `min?`, `max?`, `unit?`, `size?: "lg" \| "md"` | `<NumberInput label="重量" value={w} onChange={setW} step={2.5} min={0} unit="公斤" />` |
| `Segmented` | `options: {value, label}[]`, `value`, `onChange`, `label` | `<Segmented label="范围" value={r} onChange={setR} options={[{value: 30, label: "30 天"}]} />` |
| `Chip` | `selected`, `onClick`, `children` | `<Chip selected={on} onClick={toggle}>篮球</Chip>` |
| `Stat` | `value`, `label`, `unit?`, `size?: "xl" \| "lg" \| "md"`, `tone?` (text class) | `<Stat value={1850} unit="千卡" label="还能吃" />` |
| `ProgressRing` | `value` (0–1, >1 turns warn), `label`, `size?`, `stroke?`, `children` | `<ProgressRing value={eaten / target} label="热量"><Stat … /></ProgressRing>` |
| `ProgressBar` | `value`, `max`, `label?`, `detail?`, `tone?` | `<ProgressBar label="蛋白质" detail="82 / 130 克" value={82} max={130} />` |
| `LineChart` | `points: {x, y}[]`, `label`, `trend?: {x, y}[]`, `target?`, `unit?`, `height?` | `<LineChart label="体重" points={raw} trend={avg7} target={70} unit="kg" />` |
| `Empty` | `text`, `actionLabel?`, `onAction?`, `to?` | `<Empty text="还没有训练记录。" actionLabel="开始今天的训练" to="/training" />` |
| `ErrorNote` | `error: unknown`, `title?` | `{error && <ErrorNote error={error} title="保存失败" />}` |
| `ToastProvider` / `useToast` | `useToast()` returns `show(message)` | `const toast = useToast(); toast("已保存");` |
| `List` / `Row` | `List`: `children`; `Row`: `title`, `sub?`, `detail?`, `to?`, `onClick?`, `trailing?` | `<List><Row title="身体记录" to="/me/body" /></List>` |
| `cn` | `(...classes)` | `className={cn("h-11", on && "text-accent")}` |

Notes
- `Page` handles the top safe area and keeps content and `footer` clear of the tab bar and home indicator (`--tabbar-h`, `--safe-bottom`).
- Hooks in `src/db` return `undefined` while loading: render `null` (no skeletons), `null` means "no row".
- Errors are never swallowed: catch at the event handler, keep the error in state, render `ErrorNote`.
