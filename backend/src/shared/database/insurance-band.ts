export const SQL_INSERT_BAND = `
  INSERT INTO insurance_bands (state_code, low_bps, high_bps, valid_during, source)
  VALUES ($1, $2, $3, daterange($4::date, NULL), $5)
  RETURNING id`;
