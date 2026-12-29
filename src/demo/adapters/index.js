import baseballFixture from '../fixtures/baseball.json';
import basketballFixture from '../fixtures/basketball.json';
import ncaafFixture from '../fixtures/ncaaf.json';
import ncaamFixture from '../fixtures/ncaam.json';
import ncaawFixture from '../fixtures/ncaaw.json';
import footballFixture from '../fixtures/football.json';
import hockeyFixture from '../fixtures/hockey.json';
import hockeyShootoutFixture from '../fixtures/hockey-shootout.json';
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
  createFootballAdapter(ncaafFixture),
  createHockeyAdapter(hockeyFixture),
  createHockeyAdapter(hockeyShootoutFixture),
  createSoccerAdapter(soccerFixture),
  createBasketballAdapter(basketballFixture),
  createBasketballAdapter(ncaamFixture),
  createBasketballAdapter(ncaawFixture),
  createBaseballAdapter(baseballFixture),
];
