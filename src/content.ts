import type { App } from './core/App';
import type { BaseScene } from './core/Scene';
import { progress } from './core/progress';
import { CodePathScene } from './scenes/robotics/CodePathScene';
import { BuildBotScene } from './scenes/robotics/BuildBotScene';
import { ColorMixScene } from './scenes/crafts/ColorMixScene';
import { ShapeBuilderScene } from './scenes/crafts/ShapeBuilderScene';
import { CountScene } from './scenes/math/CountScene';
import { AddScene } from './scenes/math/AddScene';
import { SinkFloatScene } from './scenes/science/SinkFloatScene';
import { PlantScene } from './scenes/science/PlantScene';

// The curriculum map: 4 zones x 2 activities. Add new activities here.

export type ZoneId = 'robotics' | 'crafts' | 'math' | 'science';

export interface ActivityDef {
  id: string;
  title: string;
  icon: string;
  skill: string;
  make: (app: App) => BaseScene;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  icon: string;
  color: string;
  crystal: number;
  blurb: string;
  arrive: string;
  activities: ActivityDef[];
}

export const ZONES: ZoneDef[] = [
  {
    id: 'robotics',
    name: 'Gear Workshop',
    icon: '🤖',
    color: '#ff9f1c',
    crystal: 0xff9f1c,
    blurb: 'Write code and build robots!',
    arrive: 'The Gear Workshop! This is where robots are made. Let\'s play!',
    activities: [
      { id: 'robotics-code', title: 'Code Pip', icon: '🧭', skill: 'Sequencing & coding', make: (a) => new CodePathScene(a) },
      { id: 'robotics-build', title: 'Build a Robot', icon: '🔧', skill: 'Robot parts & what they do', make: (a) => new BuildBotScene(a) },
    ],
  },
  {
    id: 'crafts',
    name: 'Rainbow Studio',
    icon: '🎨',
    color: '#ff5fa2',
    crystal: 0xff5fa2,
    blurb: 'Mix colors and build with shapes!',
    arrive: 'The Rainbow Studio! Artists make wonderful things here.',
    activities: [
      { id: 'crafts-color', title: 'Color Mixer', icon: '🖌️', skill: 'Primary & secondary colors', make: (a) => new ColorMixScene(a) },
      { id: 'crafts-shapes', title: 'Shape Builder', icon: '🔺', skill: 'Shapes & composing pictures', make: (a) => new ShapeBuilderScene(a) },
    ],
  },
  {
    id: 'math',
    name: 'Number Garden',
    icon: '🍎',
    color: '#3ddc84',
    crystal: 0x3ddc84,
    blurb: 'Count, add and take away with Benny!',
    arrive: 'The Number Garden! My friend Benny the bear lives here.',
    activities: [
      { id: 'math-count', title: 'Apple Count', icon: '🔢', skill: 'Counting 1 to 10', make: (a) => new CountScene(a) },
      { id: 'math-add', title: 'Add & Take Away', icon: '➕', skill: 'Addition & subtraction within 10', make: (a) => new AddScene(a) },
    ],
  },
  {
    id: 'science',
    name: 'Discovery Lab',
    icon: '🔬',
    color: '#3a86ff',
    crystal: 0x3a86ff,
    blurb: 'Experiment like a real scientist!',
    arrive: 'The Discovery Lab! Scientists find out how the world works.',
    activities: [
      { id: 'science-sink', title: 'Sink or Float', icon: '🛟', skill: 'Predict, test & observe', make: (a) => new SinkFloatScene(a) },
      { id: 'science-plant', title: 'Grow a Sunflower', icon: '🌻', skill: 'What plants need to grow', make: (a) => new PlantScene(a) },
    ],
  },
];

/** A zone's crystal is earned once every activity in it has at least one star. */
export function zoneComplete(zone: ZoneDef): boolean {
  return zone.activities.every((a) => progress.stars(a.id) > 0);
}

export function zoneStars(zone: ZoneDef): number {
  return zone.activities.reduce((n, a) => n + progress.stars(a.id), 0);
}
