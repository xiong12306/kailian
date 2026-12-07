// Color utilities of the theme (src/index.css). Two classes that set the same color property conflict,
// and the one passed later wins, so a caller's className can override a component's default color.
const COLORS = "bg|surface|line|ink|soft|accent|on-accent|good|warn|bad|white|black|transparent|current";
const CONFLICT_GROUPS: [group: string, pattern: RegExp][] = [
  ["text-color", new RegExp(`^text-(${COLORS})(/\\d+)?$`)],
  ["bg-color", new RegExp(`^bg-(${COLORS})(/\\d+)?$`)],
  ["border-color", new RegExp(`^border-(${COLORS})(/\\d+)?$`)],
];

function groupOf(cls: string): string | undefined {
  return CONFLICT_GROUPS.find(([, re]) => re.test(cls))?.[0];
}

/** Joins class names, skipping falsy ones. Of conflicting theme color classes (e.g. text-ink, text-bad), the last one wins. */
export function cn(...parts: (string | false | null | undefined)[]): string {
  const classes = parts.filter(Boolean).join(" ").split(/\s+/).filter(Boolean);
  const lastOfGroup = new Map<string, number>();
  classes.forEach((cls, i) => {
    const group = groupOf(cls);
    if (group) lastOfGroup.set(group, i);
  });
  return classes.filter((cls, i) => {
    const group = groupOf(cls);
    return group === undefined || lastOfGroup.get(group) === i;
  }).join(" ");
}
