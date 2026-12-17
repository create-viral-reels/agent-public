// Map Story demo: India's startup hubs (Hindi labels, no voice; times in seconds; the heat map is example data)
import { scene } from '/blz/engine/index.js';
import * as mp from '/blz/styles/map-story/kit.js';

const story = scene('map', { from: 0 }, (s) => {
  const M = mp.map(s, { view: { lon: 18, lat: 14, R: 450 }, y: 1080 });
  M.fly(0.1, 'globe', { dur: 1.0, ease: 'in-out-sine', y: 1080 });          // the globe turns to India
  M.fly(1.1, 'india', { dur: 2.0, y: 990 });                                   // and dives in
  M.trace(2.9, 'india', { dur: 1.3 });
  M.states(3.1);
  M.choropleth(3.5, { 'IN-KA': 10, 'IN-MH': 9.5, 'IN-DL': 9, 'IN-HR': 7, 'IN-UP': 6.5, 'IN-TG': 7.5, 'IN-TN': 7, 'IN-GJ': 6.5, 'IN-KL': 5, 'IN-WB': 4.5, 'IN-RJ': 4, 'IN-MP': 3.5, 'IN-AP': 4, 'IN-PB': 3.5, 'IN-OR': 3, 'IN-BR': 2.5, 'IN-AS': 2, 'IN-JH': 2, 'IN-CT': 2, 'IN-UT': 2.5, 'IN-HP': 1.5, 'IN-GA': 3, 'IN-JK': 1.5, 'IN-CH': 3 }, { stagger: 0.025, from: '#FFE9C7', to: '#E8590C' });
  M.pin(4.6, 'Bengaluru', { icon: 'rocket' }).pin(4.95, 'Mumbai').pin(5.3, 'Delhi');
  M.ring(4.6, 'Bengaluru', { until: 7.0 });
  s.add(mp.head('भारत के *स्टार्टअप* हब', 'स्टार्टअप मैप'), { x: 540, y: 320 }).in(0.3, 'map-pop', { sfx: 'swoosh' });
  s.add(mp.scale('कम', 'ज़्यादा'), { x: 540, y: 1478 }).in(4.2, 'map-pop').out(6.9, 'fade');
  s.add(mp.source('उदाहरण डेटा'), { x: 540, y: 1525 }).in(4.2, 'fade').out(6.9, 'fade');
  // then out to the world: routes from Bengaluru
  M.fly(7.0, { lon: 80, lat: 16, R: 860 }, { dur: 1.2, y: 1040 });
  M.route(7.5, 'Bengaluru', 'Dubai', { dur: 1.3 }).route(7.8, 'Bengaluru', 'Singapore', { dur: 1.3 });
  M.pin(8.75, 'Dubai').pin(9.05, 'Singapore');
  s.add(mp.stat('*100+*', 'यूनिकॉर्न, एक देश'), { x: 540, y: 1400 }).in(8.2, 'map-pop', { sfx: 'ding' });
});

export default [story];
