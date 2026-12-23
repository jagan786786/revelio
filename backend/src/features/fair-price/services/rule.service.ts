/** SERVICE: tax rules and insurance ranges for admins: see, try out, replace, undo. */
import { assertStartsSoonEnough, RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import type { Paise } from "../../../shared/utils/money.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { calculateFairPrice } from "../engine/pricing-engine.js";
import { FairPriceError, InsuranceBandMissingError } from "../errors/fair-price.errors.js";
import type {
  InsuranceBand,
  IsoDate,
  RuleCharge,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";
import type { FairPriceRepository } from "../repositories/fair-price.repository.js";
import type {
  InsuranceVersion,
  NewInsuranceBand,
  NewRule,
  NewState,
  NewRuleVersion,
  RuleRepository,
  RuleVersion,
} from "../repositories/rule.repository.js";

const PREVIEW_CARS = 50;

export type RulePreview = {
  /** Where it was tried out. */
  place: { pincode: string; locality: string } | null;
  asOf: IsoDate;
  /** Cars whose price would change: the total of all fixed charges, before and after. */
  changes: { variant: Variant; before: Paise; after: Paise }[];
  unchanged: number;
};

export class RuleService {
  constructor(
    private readonly rules: RuleRepository,
    private readonly prices: Pick<FairPriceRepository, "listTaxRules" | "findInsuranceBand">,
    private readonly clock: Clock = systemClock,
  ) {}

  async list(): Promise<{ rules: RuleVersion[]; insurance: InsuranceVersion[] }> {
    const today = todayInIndia(this.clock());
    const [rules, insurance] = await Promise.all([
      this.rules.listRules(today),
      this.rules.listInsurance(today),
    ]);
    return { rules, insurance };
  }

  /** Today's rules for a state and the country, and its insurance range: for buyers to read. */
  async inForce(stateCode: string): Promise<{ rules: TaxRule[]; insurance: InsuranceBand | null }> {
    const today = todayInIndia(this.clock());
    const [rules, insurance] = await Promise.all([
      this.prices.listTaxRules({ stateCode, rtoCode: "" }, today),
      this.prices.findInsuranceBand(stateCode, today),
    ]);
    return { rules, insurance };
  }

  /** What buyers would see change, worked out with the same engine. Saves nothing. */
  async preview(id: number, charge: RuleCharge, effectiveFrom: IsoDate): Promise<RulePreview> {
    const rule = await this.ruleOrThrow(id);
    const place = await this.rules.placeFor(rule);
    if (!place) return { place: null, asOf: effectiveFrom, changes: [], unchanged: 0 };

    const [rules, insurance, cars] = await Promise.all([
      this.prices.listTaxRules(place, effectiveFrom),
      this.prices.findInsuranceBand(place.stateCode, effectiveFrom),
      this.rules.listPricedCars(place.stateCode, effectiveFrom, PREVIEW_CARS),
    ]);
    if (!insurance) throw new InsuranceBandMissingError(place.stateCode, effectiveFrom);

    const changed = rules.map((other) => (other.id === id ? { ...other, charge } : other));
    const totalFor = (car: (typeof cars)[number], using: readonly TaxRule[]) => {
      try {
        return calculateFairPrice({
          variant: car.variant,
          location: place,
          ownerType: rule.conditions.ownerType ?? "individual",
          paymentMode: rule.conditions.paymentMode ?? "cash",
          asOf: effectiveFrom,
          exShowroom: { amount: car.amount, source: car.source, validFrom: effectiveFrom },
          rules: using,
          insurance,
        }).fixedTotal;
      } catch (error) {
        if (error instanceof FairPriceError) return null; // a car we can't price either way
        throw error;
      }
    };
    const changes = cars.flatMap((car) => {
      const before = totalFor(car, rules);
      const after = totalFor(car, changed);
      return before === null || after === null || before === after
        ? []
        : [{ variant: car.variant, before, after }];
    });
    return {
      place: { pincode: place.pincode, locality: place.locality },
      asOf: effectiveFrom,
      changes,
      unchanged: cars.length - changes.length,
    };
  }

  async replaceRule(id: number, version: NewRuleVersion): Promise<{ id: number }> {
    assertStartsSoonEnough(version.effectiveFrom, this.clock());
    return this.rules.replaceRule(id, version);
  }

  addRule(rule: NewRule): Promise<{ id: number }> {
    assertStartsSoonEnough(rule.effectiveFrom, this.clock());
    return this.rules.addRule(rule);
  }

  /** Opens a state for RTOs and rules. Buyers can be priced there once its road tax is added. */
  addState(state: Omit<NewState, "validFrom">): Promise<{ code: string }> {
    return this.rules.addState({ ...state, validFrom: todayInIndia(this.clock()) });
  }

  undoRule(id: number, by: string) {
    return this.rules.undoRule(id, by);
  }

  async replaceInsurance(band: NewInsuranceBand): Promise<{ id: number }> {
    assertStartsSoonEnough(band.effectiveFrom, this.clock());
    return this.rules.replaceInsurance(band);
  }

  undoInsurance(id: number, by: string) {
    return this.rules.undoInsurance(id, by);
  }

  private async ruleOrThrow(id: number): Promise<TaxRule> {
    const rule = await this.rules.findRule(id);
    if (!rule) throw new RecordNotFoundError("tax rule", id);
    return rule;
  }
}
