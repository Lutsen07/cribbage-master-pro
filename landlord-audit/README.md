# Landlord audit suite

Independent reference data and engine-agnostic rules scenarios for a family pass-and-play replica of classic US standard-edition Monopoly (in-game name **Landlord**).

This folder is the audit oracle. It was written without reading the game implementation.

## Files

| File | Purpose |
| --- | --- |
| `reference-data.json` | Board, deeds, cards, bank, and chosen rule values |
| `sources.md` | Sources, disagreements, and genuinely ambiguous official points |
| `scenarios.json` | 150+ rules scenarios |
| `generate-scenarios.mjs` | Rebuilds `scenarios.json` from the reference data |
| `check.mjs` | No-dependency self-check |

Run the self-check:

```bash
node landlord-audit/check.mjs
```

Rebuild scenarios after editing the generator:

```bash
node landlord-audit/generate-scenarios.mjs
```

## Ruleset

Chosen ruleset id: `us-standard-classic-post-2008`.

- 40 spaces, index `0 = GO` through `39 = Boardwalk`
- Income Tax `$200`, Luxury Tax `$100`
- Classic 2008–2020 Chance / Community Chest effects
- Classic / 2021 mortgaged-property transfer: 10% immediately, then mortgage + another 10% if lifted later
- Official Free Parking: nothing happens
- Optional house rule `freeParkingRule`: specified pot behavior only

See `sources.md` for 2025 G0009 print differences (Rhode Island Avenue, puppy-card wording, dropped transfer interest).

## `reference-data.json` schema

- `spaces[]`: `{ index, name, type, ... }`
  - `street`: `group`, `price`, `rent[0..5]` (unimproved, 1/2/3/4 houses, hotel), `rentMonopoly`, `houseCost`, `hotelCost`, `mortgage`, `unmortgage`
  - `railroad`: `price`, `rentByOwned[4]`, `mortgage`, `unmortgage`
  - `utility`: `price`, `mortgage`, `unmortgage`
  - `tax`: `amount`
- `chance[]` / `communityChest[]`: `{ id, text, effect }`
- `bank`: `{ houses, hotels, startingCash, goSalary, jailFine }`

Buildings encoding used by scenarios: `0–4` houses, `5` = hotel.

## `scenarios.json` schema

```json
{
  "meta": { "rulesetId": "...", "count": 171 },
  "scenarios": [
    {
      "id": "RENT-001",
      "area": "rent",
      "rule": "Official rule quote or paraphrase",
      "setup": { "...": "see below" },
      "actions": [{ "type": "roll", "dice": [1, 2] }],
      "expected": { "...": "snapshot fields" },
      "ledger": [{ "player": "A", "delta": -2, "reason": "rent" }],
      "moneyComputable": true
    }
  ]
}
```

### `setup` / `expected`

- `players[]`: `{ id, cash, position, inJail, jailTurns, heldCards, bankrupt }`
- `currentPlayer`
- `ownership`: map of space index → player id
- `buildings`: map of space index → `0..5`
- `mortgages`: array of space indexes
- `bankHouses`, `bankHotels`
- `freeParkingRule`, `pot`
- `doublesCount`
- `pendingBuy`, `pendingAuction`
- `winner`: player id or `null`

Omitted ownership / buildings keys mean unowned / zero buildings.

### Actions

| `type` | Fields | Meaning |
| --- | --- | --- |
| `roll` | `dice: [d1,d2]` | Current player rolls and moves, unless the scenario is a jail try |
| `buy` | | Buy the pending unowned property at printed price |
| `declineBuy` | | Decline purchase; property goes to auction |
| `auctionWin` | `player`, `amount`, optional `space` | Named player wins the auction |
| `auctionNoBids` | | No bids; deed stays with the Bank |
| `drawCard` | `deck`, `cardId` | Next required Chance / Community Chest draw |
| `utilityRoll` | `dice` | Rent-calculation throw for a utility |
| `payJailFine` | | Pay $50 before rolling |
| `useJailCard` | `cardId` | Use a held GOOJF card |
| `build` | `space`, optional `player` | Buy one house |
| `buildHotel` | `space` | Upgrade four houses to a hotel |
| `sellHouse` | `space` | Sell one house at half price |
| `sellHotel` | `space` | Sell a hotel at half price and take back 4 houses |
| `mortgage` / `unmortgage` | `space`, optional `player` | Mortgage or lift |
| `trade` | `playerA`, `playerB`, property/card/cash fields, optional `liftNow` | Execute an agreed trade |
| `endTurn` | | Pass the turn |
| `declareBankruptcy` | `debtor`, `creditor` (`player id` or `"bank"`) | Resolve bankruptcy |
| `rejectIllegal` | `attempt` | The attempted action must be rejected; state stays as setup |

Dice are always two values from 1 to 6. A scenario that needs a card or utility throw lists that action immediately after the landing that requires it.

## Minimal engine adapter

An engine can run these scenarios with three functions:

```js
function createGame(setup) {
  // Build engine state from the scenario setup.
  // Honor cash, positions, ownership, buildings, mortgages,
  // jail flags, heldCards, bank counts, freeParkingRule, and pot.
}

function applyAction(state, action) {
  // Apply one scenario action.
  // For rejectIllegal, the engine must refuse action.attempt
  // and leave state unchanged.
}

function snapshot(state) {
  // Return the expected-state fields listed above.
}
```

Suggested harness:

```js
import scenarios from "./scenarios.json" assert { type: "json" };

for (const sc of scenarios.scenarios) {
  let state = createGame(sc.setup);
  for (const action of sc.actions) state = applyAction(state, action);
  const got = snapshot(state);
  // Compare got with sc.expected for cash, positions, ownership,
  // buildings, mortgages, jail, bank counts, pot, bankrupt, winner.
}
```

The adapter may ignore `ledger`; it exists so `check.mjs` can verify cash arithmetic.

## Free Parking house rule used by ON scenarios

When `freeParkingRule` is true:

- Income Tax, Luxury Tax, card fines/payments to the Bank, and the $50 Jail fine feed `pot`
- Landing on Free Parking awards the whole pot and resets it to `$0`
- There is no `$500` seed
- Property purchases, house/hotel purchases, auction bids, mortgage interest, and payments to other players do **not** feed the pot

When `freeParkingRule` is false, Free Parking pays nothing and those Bank payments do not accumulate.
