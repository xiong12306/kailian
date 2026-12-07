import { useState } from "react";
import { db, useProfile } from "../../db";
import { activityKcal } from "../../domain/activity";
import { today } from "../../domain/dates";
import { SPORT_NAMES } from "../../domain/plan";
import type { Intensity, Profile, SportKind } from "../../domain/types";
import { Button, Chip, ErrorNote, Field, List, NumberInput, Page, Row, Segmented, Stat, useToast } from "../../ui";
import { addActivity, deleteActivity, latestWeightKg, shortDay } from "./data";
import { useLive } from "./useLive";

const KINDS: SportKind[] = ["basketball", "badminton", "running", "hiking", "swimming", "cycling", "other"];

const INTENSITY_NAMES: Record<Intensity, string> = { easy: "轻松", moderate: "中等", hard: "激烈" };

export default function ActivityPage() {
  const profile = useProfile();
  if (!profile) return null;
  return <ActivityForm profile={profile} />;
}

function ActivityForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const [kind, setKind] = useState<SportKind>(profile.sports[0]?.kind ?? "basketball");
  const [minutes, setMinutes] = useState(60);
  const [intensity, setIntensity] = useState<Intensity>("moderate");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);
  const { data, error: loadError } = useLive(async () => {
    const [weight, recent] = await Promise.all([latestWeightKg(), db.activities.orderBy("date").reverse().limit(30).toArray()]);
    return { weight, recent };
  }, []);

  if (loadError !== null) {
    return (
      <Page title="记一次运动" back="/training">
        <ErrorNote error={loadError} title="读取运动记录失败" />
      </Page>
    );
  }
  if (!data) return null;

  // Before any weigh-in the start weight from the profile is the latest known weight.
  const weightKg = data.weight ?? profile.startWeightKg;
  const kcal = activityKcal(kind, minutes, intensity, weightKg);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await addActivity({ date: today(), kind, minutes, intensity, kcal });
      toast(`已记下${SPORT_NAMES[kind]} ${minutes} 分钟`);
    } catch (e) {
      setError({ title: "保存失败", error: e });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    setError(null);
    try {
      await deleteActivity(id);
      toast("已删除");
    } catch (e) {
      setError({ title: "删除失败", error: e });
    }
  };

  return (
    <Page
      title="记一次运动"
      back="/training"
      footer={
        <Button size="lg" block disabled={saving || minutes <= 0} onClick={() => void save()}>
          记下今天这次运动
        </Button>
      }
    >
      <div className="flex flex-col gap-7">
        <div className="flex flex-wrap gap-2" role="group" aria-label="运动种类">
          {KINDS.map((k) => (
            <Chip key={k} selected={kind === k} onClick={() => setKind(k)}>
              {SPORT_NAMES[k]}
            </Chip>
          ))}
        </div>
        <Field label="时长">
          <NumberInput label="时长" value={minutes} onChange={setMinutes} step={5} min={0} max={600} unit="分钟" />
        </Field>
        <Field label="强度">
          <Segmented
            label="强度"
            value={intensity}
            onChange={setIntensity}
            options={(["easy", "moderate", "hard"] as const).map((v) => ({ value: v, label: INTENSITY_NAMES[v] }))}
          />
        </Field>
        <Stat value={kcal} unit="千卡" label={`估算消耗，按体重 ${weightKg}kg 算`} size="lg" />

        {error && <ErrorNote error={error.error} title={error.title} />}

        {data.recent.length > 0 && (
          <section>
            <h2 className="mb-2 text-[13px] text-soft">最近的运动</h2>
            <List>
              {data.recent.map((a) => (
                <Row
                  key={a.id}
                  title={`${SPORT_NAMES[a.kind]} ${a.minutes} 分钟`}
                  sub={`${shortDay(a.date)} · ${INTENSITY_NAMES[a.intensity]} · 约 ${a.kcal} 千卡`}
                  trailing={
                    <button
                      type="button"
                      onClick={() => void remove(a.id as number)}
                      className="press -mr-2 h-11 shrink-0 rounded-full px-3 text-[15px] text-soft"
                      aria-label={`删除 ${shortDay(a.date)} 的${SPORT_NAMES[a.kind]}`}
                    >
                      删除
                    </button>
                  }
                />
              ))}
            </List>
          </section>
        )}
      </div>
    </Page>
  );
}
