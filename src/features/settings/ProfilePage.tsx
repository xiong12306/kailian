import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { replaceActivePlan, saveProfile, useProfile } from "../../db";
import { buildPlan, PHASE_NAMES } from "../../domain/plan";
import type { Profile } from "../../domain/types";
import { Button, ErrorNote, Field, Page, Sheet, useToast } from "../../ui";
import { BodyFields, GoalFields, NameSexFields, NotesFields, SportsFields, TrainDaysField } from "../onboarding/ProfileFields";
import { draftToProfile, draftValid, profileChanges, profileToDraft, type ProfileDraft } from "../onboarding/profileDraft";

export default function ProfilePage() {
  const profile = useProfile();
  if (!profile) return null;
  // The form keeps its own draft; it starts from the profile as it was when the page opened.
  return <ProfileForm profile={profile} />;
}

function ProfileForm({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [d, setD] = useState<ProfileDraft>(() => profileToDraft(profile));
  const [saving, setSaving] = useState(false);
  // Set after a save that changed lifting days or sports: the sheet asks whether to rebuild the plan from it.
  const [askRebuild, setAskRebuild] = useState<Profile | null>(null);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);
  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const edited = draftToProfile(d, profile.createdAt);
  const changes = profileChanges(profile, edited);
  const valid = draftValid(d);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveProfile(edited);
    } catch (e) {
      setError({ title: "保存失败", error: e });
      setSaving(false);
      return;
    }
    setSaving(false);
    if (changes.schedule) {
      setAskRebuild(edited);
    } else {
      toast("资料已保存");
      navigate("/me");
    }
  };

  const rebuild = async (saved: Profile) => {
    setSaving(true);
    setError(null);
    try {
      await replaceActivePlan(buildPlan(saved, Date.now()));
    } catch (e) {
      setAskRebuild(null);
      setError({ title: "资料已保存，但重新生成计划失败", error: e });
      setSaving(false);
      return;
    }
    setAskRebuild(null);
    toast("资料已保存，计划已按新的安排重新生成");
    navigate("/me");
  };

  const keepPlan = () => {
    setAskRebuild(null);
    toast("资料已保存，计划没有改");
    navigate("/me");
  };

  return (
    <Page
      title="编辑资料"
      back="/me"
      footer={
        <Button size="lg" block disabled={!valid || !changes.any || saving || askRebuild !== null} onClick={save}>
          {saving ? "正在保存" : "保存"}
        </Button>
      }
    >
      <div className="flex flex-col gap-10">
        <NameSexFields draft={d} set={set} />
        <BodyFields draft={d} set={set} />
        <Field label="现在的目标">
          <GoalFields draft={d} set={set} weightKg={d.weightKg} />
          {changes.phase && (
            <p className="mt-3 text-[13px] leading-relaxed text-soft">
              保存后，每天的热量和蛋白质目标会按{PHASE_NAMES[d.phase]}来算，训练计划不用改。
            </p>
          )}
        </Field>
        <Field label="每周哪几天去健身房">
          <TrainDaysField draft={d} set={set} />
        </Field>
        <Field label="还做哪些运动">
          <SportsFields draft={d} set={set} />
        </Field>
        <NotesFields draft={d} set={set} />
        {error && <ErrorNote error={error.error} title={error.title} />}
      </div>

      <Sheet open={askRebuild !== null} onClose={keepPlan} title="训练安排变了">
        <p className="text-[15px] leading-relaxed text-soft">
          资料已保存。要按新的健身日和运动安排重新生成计划吗？会替换当前计划，已经记下的训练不受影响。
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button size="lg" block disabled={saving} onClick={() => askRebuild && rebuild(askRebuild)}>
            按新的安排重新生成计划
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent" disabled={saving} onClick={keepPlan}>
            先不改计划
          </Button>
        </div>
      </Sheet>
    </Page>
  );
}
