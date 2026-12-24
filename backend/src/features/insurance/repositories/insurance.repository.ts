import type { InsuranceVersion, IsoDate } from "../../../shared/domain/pricing.js";
import type { BasisPoints } from "../../../shared/utils/money.js";

export type NewInsuranceBand = {
  stateCode: string;
  low: BasisPoints;
  high: BasisPoints;
  effectiveFrom: IsoDate;
  source: string;
  by: string;
};

export interface InsuranceRepository {
  listInsurance(today: IsoDate): Promise<InsuranceVersion[]>;

  replaceInsurance(band: NewInsuranceBand): Promise<{ id: number }>;
  undoInsurance(id: number, by: string): Promise<{ reopenedId: number }>;
}
