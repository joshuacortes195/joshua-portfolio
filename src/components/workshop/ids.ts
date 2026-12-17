// what each project is in the room, the index shows it next to the name so people can find it
export const THING: Record<string, string> = {
  tinygpt: 'monitor',
  resumefit: 'laptop',
  'event-horizon': 'framed print',
  'stock-predictor': 'wall screen',
  'wordle-clone': 'tile board',
  'book-app': 'bookshelf',
  'pacman-ai': 'maze poster',
  'gravity-sandbox': 'planet mobile',
  'drone-sim': 'drone',
  'bird-identifier': 'bluebird',
  asteroids: 'arcade',
  'photography-portfolio': 'camera',
}

// a color per category, the dot on the name plates and in the index
export const CAT_COLOR: Record<string, string> = {
  'ai-ml': '#7C9CFF',
  simulation: '#22B8CF',
  'web-apps': '#5EEAD4',
  games: '#F472B6',
  robotics: '#E9B949',
}

// shorter names for the plates in the room, so they don't crowd each other
export const SHORT: Record<string, string> = {
  'stock-predictor': 'Stock Predictor',
  'photography-portfolio': 'Photography',
  'wordle-clone': 'Wordle',
  asteroids: 'Asteroids',
}
