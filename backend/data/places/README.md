# Places

Every pincode a buyer can choose, in ten states: Andhra Pradesh, Delhi, Gujarat, Karnataka, Kerala,
Maharashtra, Odisha, Tamil Nadu, Telangana and Uttar Pradesh. `npm run db:migrate` loads them, adds what is
missing, and never changes what staff have set.

- `states.csv`: the states.
- `pincodes.csv`: 12,147 pincodes with their place, district and position. 310 have no position, because
  none we found was believable: they can be searched for, but "Use my current location" never picks them.
- `build.py`: how the file is made, and how to add a state.

Contains information from the All India Pincode Directory, Department of Posts, published on
[data.gov.in](https://www.data.gov.in) under the Government Open Data License - India. The names and positions
were cleaned up as `build.py` says.
