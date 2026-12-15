import { quickWaterAction } from "@/app/app/actions";
import { fromMl } from "@/shared/units";

export function WaterButtons({ presetsMl, unit, date }: { presetsMl: number[]; unit: "OZ" | "ML"; date: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {presetsMl.map((ml) => (
        <form key={ml} action={quickWaterAction}>
          <input type="hidden" name="ml" value={ml} />
          <input type="hidden" name="date" value={date} />
          <button type="submit" className="btn btn-outline btn-sm" aria-label={`Add ${Math.round(fromMl(ml, unit))} ${unit === "OZ" ? "ounces" : "milliliters"} of water`}>
            💧 +{Math.round(fromMl(ml, unit))} {unit === "OZ" ? "oz" : "ml"}
          </button>
        </form>
      ))}
      <a href={`/app/log/water?date=${date}&returnTo=/app/water`} className="btn btn-ghost btn-sm">Custom…</a>
    </div>
  );
}
