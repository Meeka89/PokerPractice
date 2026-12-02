import { expect, it } from 'vitest';
import { advanceRegistration, newTournamentRegistration, registerTournamentHero, registrationProblem, registrationSnapshot } from './tournamentRegistration.ts';

const config = { openingEntries: 21, lateEntries: 9, lateLevels: 3, buyIn: 200, fee: 20 };

it('grows the prize pool by net contributions and locks it at the exact cutoff', () => {
  let state = newTournamentRegistration(config, 123);
  expect(registrationSnapshot(state)).toMatchObject({ phase: 'regular', level: null, entries: 0 });
  for (let i = 0; i < state.openingArrivals.length; i++) state = advanceRegistration(state);
  expect(registrationSnapshot(state)).toEqual({ phase: 'late', level: 1, regular: 21, late: 0, entries: 21, prizePool: 3780 });
  state = advanceRegistration(state);
  const previous = registrationSnapshot(state);
  expect(previous).toMatchObject({ phase: 'late', level: 2 });
  expect(previous.prizePool).toBe(3780 + state.lateArrivals[0] * 180);
  state = advanceRegistration(state);
  expect(registrationSnapshot(state)).toMatchObject({ phase: 'late', level: 3 });
  state = advanceRegistration(state);
  expect(registrationSnapshot(state)).toEqual({ phase: 'closed', level: 4, regular: 21, late: 9, entries: 30, prizePool: 5400 });
  expect(registerTournamentHero(state)).toBe(state);
  expect(advanceRegistration(state)).toBe(state);
});

it('accepts the player once before the start or on the final late level and resumes the same arrivals', () => {
  const start = newTournamentRegistration(config, 123);
  expect(newTournamentRegistration(config, 123)).toEqual(start);
  const early = registerTournamentHero(start);
  expect(early.heroEntry).toEqual({ phase: 'regular', level: null });
  expect(registrationSnapshot(early)).toMatchObject({ regular: 1, entries: 1, prizePool: 180 });
  expect(registerTournamentHero(early)).toBe(early);
  let late = start;
  for (let i = 0; i < start.openingArrivals.length + config.lateLevels - 1; i++) late = advanceRegistration(late);
  const registered = registerTournamentHero(late);
  expect(registered.heroEntry).toEqual({ phase: 'late', level: 3 });
  expect(advanceRegistration(JSON.parse(JSON.stringify(registered)))).toEqual(advanceRegistration(registered));
  expect(registrationSnapshot(advanceRegistration(registered))).toMatchObject({ phase: 'closed', late: 10, entries: 31, prizePool: 5580 });
});

it('can close at the start with a cents-exact prize pool and a fee', () => {
  let state = newTournamentRegistration({ ...config, lateLevels: 0, lateEntries: 0, buyIn: 101, fee: 100 }, 5);
  for (let i = 0; i < state.openingArrivals.length; i++) state = advanceRegistration(state);
  expect(registrationSnapshot(state)).toMatchObject({ phase: 'closed', entries: 21, prizePool: 21 });
  expect(registrationProblem({ ...config, lateLevels: 0 })).toBeTruthy();
  expect(registrationProblem({ ...config, fee: 201 })).toBeTruthy();
  expect(registrationProblem({ ...config, buyIn: Number.MAX_SAFE_INTEGER })).toBeTruthy();
});
