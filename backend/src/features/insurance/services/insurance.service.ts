import { assertStartsSoonEnough } from "../../../shared/domain/admin-entry.js";
import { systemClock, type Clock } from "../../../shared/utils/time.js";
import type {
  InsuranceRepository,
  NewInsuranceBand,
} from "../repositories/insurance.repository.js";

export class InsuranceService {
  constructor(
    private readonly repository: InsuranceRepository,
    private readonly clock: Clock = systemClock,
  ) {}
  async replaceInsurance(band: NewInsuranceBand): Promise<{ id: number }> {
    assertStartsSoonEnough(band.effectiveFrom, this.clock());
    return this.repository.replaceInsurance(band);
  }

  undoInsurance(id: number, by: string) {
    return this.repository.undoInsurance(id, by);
  }
}
