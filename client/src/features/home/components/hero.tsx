import { PlaceChooser } from "@/features/place";
import type { HomePageState } from "../hooks/use-home-page";
import { DistanceBoard } from "./distance-board";
import { SearchCars } from "./search-cars";

/**
 * The top of the site is a highway sign: what you find here, and how far it is to the showrooms near
 * you. On a first visit, the question where you are. The search stands on its lower edge.
 */
export function Hero({ state }: { state: HomePageState }) {
  const { status, showrooms, placeName } = state;
  return (
    <>
      <section className="bg-sign p-2 pb-0 text-white sm:p-3 sm:pb-0">
        <div className="rounded-t-2xl border-[3px] border-b-0 border-white/90 pb-20 pt-6 sm:rounded-t-3xl sm:pb-28 sm:pt-14">
          <div className="container-page grid items-center gap-5 sm:gap-9 lg:grid-cols-[1.15fr_1fr] lg:gap-14 [&>*]:min-w-0">
            <div className="space-y-4 sm:space-y-6">
              <h1 className="font-display text-balance text-[2.1rem] leading-[1.04] sm:text-[3.4rem] xl:text-[4rem]">
                Know what the car really costs before you walk in.
              </h1>
              <p className="max-w-[46ch] text-pretty text-[17px] text-white/90 sm:text-xl">
                Road tax, registration and insurance for your area are already in the price. Then
                see which showroom sells it for less.
              </p>
            </div>
            {status === "no-place" ? (
              <div className="text-foreground">
                <PlaceChooser onChoose={state.choose} />
              </div>
            ) : (
              showrooms.length > 0 && <DistanceBoard showrooms={showrooms} placeName={placeName} />
            )}
          </div>
        </div>
      </section>
      <div className="container-page relative -mt-16 sm:-mt-[4.5rem]">
        <SearchCars brands={state.brands.map(({ name }) => name)} />
      </div>
    </>
  );
}
