import { toVariant, type ApiVariant } from "../catalogue/catalogue.mapper";
import { toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type { Purchase } from "../pricing/pricing.types";
import type { ShowroomConfidence } from "../showrooms/showrooms.types";
import type {
  CarDetails,
  CarOnSale,
  CarPhoto,
  CarsOnSale,
  NearbyShowroom,
  ShowroomPrices,
  ShowroomProfile,
} from "./browse.types";

type ApiRange = { lowPaise: number; highPaise: number };
type ApiCars = {
  asOf: string;
  location: { locality: string };
  data: {
    variant: ApiVariant & { transmission?: CarOnSale["variant"]["transmission"] };
    exShowroomPaise: number;
    onRoad: ApiRange;
    details: CarDetails | null;
    photo: CarPhoto | null;
  }[];
};
type ApiShowroomPrices = {
  asOf: string;
  showroom: ShowroomProfile;
  distanceKm: number | null;
  data: {
    offer: {
      id: number;
      variantId: string;
      validUntil: string | null;
      waitingDays: number | null;
      collectedOn: string;
      benefits: { kind: string; description: string; conditions: string | null }[];
    };
    pricing: { payablePaise: number };
    complete: boolean;
    missingCharges: string[];
    confidence: ShowroomConfidence;
    daysSinceCollected: number;
    fair: ApiRange;
  }[];
};

const asQuery = ({ pincode, ownerType, payment }: Purchase) =>
  new URLSearchParams({ pincode, ownerType, paymentMode: payment }).toString();

/** Everything somebody can look around in without signing in. */
export function createBrowseApi(request: ApiRequest) {
  return {
    /** Every car we have a price for at a pincode, cheapest first. */
    async getCarsOnSale(purchase: Purchase): Promise<CarsOnSale> {
      const { asOf, location, data } = await request<ApiCars>(`/v1/cars?${asQuery(purchase)}`);
      return {
        asOf,
        locality: location.locality,
        cars: data.map(({ variant, exShowroomPaise, onRoad, details, photo }) => {
          const exShowroom = toRupees(exShowroomPaise);
          return {
            variant: {
              ...toVariant(variant, exShowroom),
              ...(variant.transmission && { transmission: variant.transmission }),
            },
            exShowroom,
            fairLow: toRupees(onRoad.lowPaise),
            fairHigh: toRupees(onRoad.highPaise),
            details,
            photo,
          };
        }),
      };
    },

    /** Every photo of the car's model: outside, inside, then all round. */
    async getCarPhotos(variantId: string): Promise<CarPhoto[]> {
      const path = `/v1/variants/${encodeURIComponent(variantId)}/photos`;
      return (await request<{ data: CarPhoto[] }>(path)).data;
    },

    /** Showrooms around a pincode, in its state, nearest first. */
    async getNearbyShowrooms(pincode: string, radiusKm: number): Promise<NearbyShowroom[]> {
      const query = new URLSearchParams({ pincode, radiusKm: String(radiusKm) });
      return (await request<{ data: NearbyShowroom[] }>(`/v1/nearby-showrooms?${query}`)).data;
    },

    /** One showroom, and its price for every car it has quoted. */
    async getShowroomPrices(showroomId: string, purchase: Purchase): Promise<ShowroomPrices> {
      const body = await request<ApiShowroomPrices>(
        `/v1/showrooms/${encodeURIComponent(showroomId)}/prices?${asQuery(purchase)}`,
      );
      return {
        asOf: body.asOf,
        showroom: body.showroom,
        distanceKm: body.distanceKm,
        prices: body.data.map(({ offer, pricing, fair, ...rest }) => ({
          offerId: offer.id,
          variantId: offer.variantId,
          price: toRupees(pricing.payablePaise),
          fairLow: toRupees(fair.lowPaise),
          fairHigh: toRupees(fair.highPaise),
          complete: rest.complete,
          missingCharges: rest.missingCharges,
          confidence: rest.confidence,
          ...(rest.confidence === "verified" && { verifiedDaysAgo: rest.daysSinceCollected }),
          waitingDays: offer.waitingDays,
          validUntil: offer.validUntil,
          collectedOn: offer.collectedOn,
          extras: offer.benefits
            // Everybody's discount is in the price already.
            .filter(({ kind, conditions }) => kind !== "cash_discount" || conditions !== null)
            .map(({ description, conditions }) =>
              conditions === null ? description : `${description}: ${conditions}`,
            ),
        })),
      };
    },
  };
}
