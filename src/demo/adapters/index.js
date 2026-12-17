import baseballFixture from '../fixtures/baseball.json';
import basketballFixture from '../fixtures/basketball.json';
import footballFixture from '../fixtures/football.json';
import hockeyFixture from '../fixtures/hockey.json';
import soccerFixture from '../fixtures/soccer.json';
import { createBaseballAdapter } from './baseballAdapter';
import { createBasketballAdapter } from './basketballAdapter';
import { createFootballAdapter } from './footballAdapter';
import { createHockeyAdapter } from './hockeyAdapter';
import { createSoccerAdapter } from './soccerAdapter';

/**
 * Every game demo mode can replay. To add a sport: record a game, write an adapter next to this
 * file (same shape as footballAdapter), and add it here. Nothing else needs to change.
 */
export const ALL_ADAPTERS = [
  createFootballAdapter(footballFixture),
  createHockeyAdapter(hockeyFixture),
  createSoccerAdapter(soccerFixture),
  createBasketballAdapter(basketballFixture),
  createBaseballAdapter(baseballFixture),
];
