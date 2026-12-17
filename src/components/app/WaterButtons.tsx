import { quickWaterAction } from "@/app/app/actions";
import { fromMl } from "@/shared/units";

export function WaterButtons({ presetsMl, unit, date }: { presetsMl: number[]; unit: "OZ" | "ML"; date: string }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
      {presetsMl.map((ml) => (
        <form key={ml} action={quickWaterAction}>
          <input type="hidden" name="ml" value={ml} />
          <input type="hidden" name="date" value={date} />
          <button type="submit" className="btn btn-outline min-h-12 w-full text-base sm:w-auto" aria-label={`Add ${Math.round(fromMl(ml, unit))} ${unit === "OZ" ? "ounces" : "milliliters"} of water`}>
            💧 +{Math.round(fromMl(ml, unit))} {unit === "OZ" ? "oz" : "ml"}
          </button>
        </form>
      ))}
      <a href={`/app/log/water?date=${date}&returnTo=/app/water`} className="btn btn-ghost min-h-12">Custom…</a>
    </div>
  );
}
