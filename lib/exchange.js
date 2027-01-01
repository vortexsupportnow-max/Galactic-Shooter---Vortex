'use strict';

// CAMBIO VALUTE (NEGOZIO, third tab): what gems can be swapped for.
// One way only: nothing here (or bought here) may give back more gems than it
// costs, or a player could go round in circles. A Fionda shot returns about 6
// gems on average (WHEEL_REWARDS in routes/game.js), so it must cost more.
// `column` is the users column that grows by `amount`.
const EXCHANGE_OFFERS = [
  { id: 'coins_s', kind: 'coins', column: 'coins', amount: 500, gems: 10 },
  { id: 'coins_m', kind: 'coins', column: 'coins', amount: 2750, gems: 50 },
  { id: 'coins_l', kind: 'coins', column: 'coins', amount: 9000, gems: 150 },
  { id: 'token', kind: 'token', column: 'upgrade_tokens', amount: 1, gems: 25 },
  { id: 'spin', kind: 'spin', column: 'bonus_wheel_spins', amount: 1, gems: 15 }
];

const offerView = ({ id, kind, amount, gems }) => ({ id, kind, amount, gems });

module.exports = { EXCHANGE_OFFERS, offerView };
