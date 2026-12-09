import { useActivePlan, useProfile } from "../../db";
import { fromDay, today, toDay, weekStart } from "../../domain/dates";
import { PHASE_NAMES } from "../../domain/plan";
import { useSession } from "../../sync/session";
import { List, Page, Row, Stat } from "../../ui";

/** Calendar weeks since the profile was created, counting the first week as 1. */
function weeksSince(createdAt: number): number {
  const start = fromDay(weekStart(toDay(new Date(createdAt)))).getTime();
  const now = fromDay(weekStart(today())).getTime();
  return Math.round((now - start) / (7 * 86_400_000)) + 1;
}

export default function MePage() {
  const profile = useProfile();
  const plan = useActivePlan();
  const session = useSession();
  if (!profile || plan === undefined || session === undefined) return null;

  return (
    <Page title={profile.name}>
      <div className="mb-8 grid grid-cols-2 gap-4">
        <Stat size="md" value={PHASE_NAMES[profile.phase]} label="当前阶段" />
        <Stat size="md" value={`第 ${weeksSince(profile.createdAt)}`} unit="周" label="坚持中" />
      </div>
      <List>
        <Row title="身体记录" to="/me/body" />
        <Row title="每周复盘" to="/me/review" />
        <Row title="动作检查" to="/me/form" />
        <Row title="我的计划" detail={plan?.name} to="/me/plan" />
        <Row title="编辑资料" to="/me/profile" />
        <Row title="账号" detail={session ? session.username : "未登录"} to="/account" />
        <Row title="设置" to="/me/settings" />
      </List>
    </Page>
  );
}
