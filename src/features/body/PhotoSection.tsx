import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { db } from "../../db";
import { today } from "../../domain/dates";
import type { Day, Photo } from "../../domain/types";
import { Button, cn, ErrorNote, Segmented, Sheet, useToast } from "../../ui";
import { deletePhoto, groupPhotos, PHOTO_VIEWS, savePhoto, VIEW_NAMES, type PhotoDay, type PhotoView } from "./data";
import { shortDay } from "./format";
import { compressImage } from "./image";
import { usePhotoUrls } from "./usePhotoUrls";

const VIEW_OPTIONS = PHOTO_VIEWS.map((v) => ({ value: v, label: VIEW_NAMES[v] }));

/** Body photos grouped by date, with adding, viewing and side-by-side comparison. Photos never leave the device. */
export function PhotoSection() {
  const photos = useLiveQuery(() => db.photos.orderBy("date").toArray());
  const urls = usePhotoUrls(photos);
  const days = useMemo(() => groupPhotos(photos ?? []), [photos]);
  const [adding, setAdding] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [viewing, setViewing] = useState<Photo | null>(null);

  if (photos === undefined) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">身材照片</h2>
        <div className="flex gap-2">
          {days.length >= 2 && (
            <Button variant="ghost" onClick={() => setComparing(true)}>
              对比
            </Button>
          )}
          <Button variant="ghost" onClick={() => setAdding(true)}>
            加照片
          </Button>
        </div>
      </div>

      {days.length === 0 ? (
        <p className="text-[14px] leading-relaxed text-soft">
          每隔两三周在同一个地方、同样的光线下拍一组，比体重更能看出变化。照片只存在这台手机里。
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {days.map((d) => (
            <div key={d.date}>
              <div className="mb-2 text-[13px] text-soft">{shortDay(d.date)}</div>
              <div className="grid grid-cols-3 gap-2">
                {PHOTO_VIEWS.map((v) => {
                  const p = d.views[v];
                  const url = p?.id === undefined ? undefined : urls.get(p.id);
                  return p && url ? (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setViewing(p)}
                      className="press aspect-[3/4] overflow-hidden rounded-2xl bg-surface"
                      aria-label={`查看${shortDay(d.date)}的${VIEW_NAMES[v]}照片`}
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <div
                      key={v}
                      className="flex aspect-[3/4] items-center justify-center rounded-2xl border border-dashed border-line text-[13px] text-soft"
                    >
                      {VIEW_NAMES[v]}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="加一张今天的照片">
        {adding && <AddPhoto existing={days.find((d) => d.date === today())} onDone={() => setAdding(false)} />}
      </Sheet>
      <Sheet open={viewing !== null} onClose={() => setViewing(null)} title={viewing ? `${shortDay(viewing.date)} ${VIEW_NAMES[viewing.view]}` : undefined}>
        {viewing && <ViewPhoto photo={viewing} url={viewing.id === undefined ? undefined : urls.get(viewing.id)} onDone={() => setViewing(null)} />}
      </Sheet>
      <Sheet open={comparing} onClose={() => setComparing(false)} title="对比">
        {comparing && <Compare days={days} urls={urls} />}
      </Sheet>
    </section>
  );
}

function AddPhoto({ existing, onDone }: { existing: PhotoDay | undefined; onDone: () => void }) {
  const toast = useToast();
  const firstMissing = PHOTO_VIEWS.find((v) => !existing?.views[v]);
  const [view, setView] = useState<PhotoView>(firstMissing ?? "front");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);

  const store = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      await savePhoto(today(), view, await compressImage(file));
      toast(`已保存${VIEW_NAMES[view]}照片`);
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void store(file);
  };

  return (
    <div className="flex flex-col gap-5">
      <Segmented label="拍哪一面" value={view} onChange={setView} options={VIEW_OPTIONS} />
      <p className="text-[14px] leading-relaxed text-soft">
        {existing?.views[view] ? `今天已经有一张${VIEW_NAMES[view]}照片，新拍的会替换它。` : "穿贴身的衣服，站直放松，手机放在胸口高度。"}
      </p>
      {error !== null && <ErrorNote error={error} title="保存照片失败" />}
      <div className="flex flex-col gap-2">
        <Button size="lg" block disabled={busy} onClick={() => camera.current?.click()}>
          {busy ? "正在保存" : "拍一张"}
        </Button>
        <Button variant="ghost" size="lg" block disabled={busy} onClick={() => album.current?.click()}>
          从相册选
        </Button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
      <input ref={album} type="file" accept="image/*" className="hidden" onChange={onPick} />
    </div>
  );
}

function ViewPhoto({ photo, url, onDone }: { photo: Photo; url: string | undefined; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const remove = async () => {
    setError(null);
    try {
      if (photo.id === undefined) throw new Error("照片缺少 id");
      await deletePhoto(photo.id);
      onDone();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {url && <img src={url} alt={`${shortDay(photo.date)}的${VIEW_NAMES[photo.view]}照片`} className="w-full rounded-2xl" />}
      {error !== null && <ErrorNote error={error} title="删除失败" />}
      {confirming ? (
        <div className="flex gap-2">
          <Button variant="danger" className="flex-1" onClick={remove}>
            确定删除
          </Button>
          <Button variant="ghost" className="flex-1" onClick={() => setConfirming(false)}>
            不删了
          </Button>
        </div>
      ) : (
        <Button variant="ghost" block className="text-bad" onClick={() => setConfirming(true)}>
          删除这张照片
        </Button>
      )}
    </div>
  );
}

function Compare({ days, urls }: { days: PhotoDay[]; urls: Map<number, string> }) {
  // days is newest first; start with the oldest on the left and the newest on the right.
  const dates = days.map((d) => d.date);
  const [left, setLeft] = useState<Day>(dates[dates.length - 1]);
  const [right, setRight] = useState<Day>(dates[0]);
  const [view, setView] = useState<PhotoView>("front");

  return (
    <div className="flex flex-col gap-4">
      <Segmented label="看哪一面" value={view} onChange={setView} options={VIEW_OPTIONS} />
      <div className="grid grid-cols-2 gap-2">
        {[
          { value: left, set: setLeft, name: "左边的日期" },
          { value: right, set: setRight, name: "右边的日期" },
        ].map((side) => {
          const day = days.find((d) => d.date === side.value);
          const p = day?.views[view];
          const url = p?.id === undefined ? undefined : urls.get(p.id);
          return (
            <div key={side.name} className="flex min-w-0 flex-col gap-2">
              <select
                aria-label={side.name}
                value={side.value}
                onChange={(e) => side.set(e.target.value)}
                className="h-11 w-full rounded-[14px] border border-line bg-surface px-3 text-[15px] text-ink"
              >
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {shortDay(d)}
                  </option>
                ))}
              </select>
              <div className={cn("aspect-[3/4] overflow-hidden rounded-2xl", url ? "bg-bg" : "border border-dashed border-line")}>
                {url ? (
                  <img src={url} alt={`${shortDay(side.value)}的${VIEW_NAMES[view]}照片`} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center px-3 text-center text-[13px] text-soft">
                    这天没有拍{VIEW_NAMES[view]}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
