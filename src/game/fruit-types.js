// Fruit catalogue. All art is drawn procedurally from these values, so the
// game ships with zero image assets.
//
// skin:   [highlight, shadow] for the radial body gradient
// flesh:  colour of the cut face
// rind:   thin ring around the cut face
// juice:  particle / splatter colour
// detail: what is drawn on the cut face ("segments" | "seeds" | "pit" | "speckle")

export const FRUITS = [
  {
    id: 'orange', radius: 46, points: 10,
    skin: ['#ffc46b', '#f26b00'], flesh: '#ffc85a', rind: '#fff1cf', juice: '#ff9d1f',
    detail: 'segments', leaf: true, pores: true,
  },
  {
    id: 'lime', radius: 38, points: 10,
    skin: ['#cbff6b', '#3f9e1c'], flesh: '#d7ff8c', rind: '#f5ffe3', juice: '#a6e83b',
    detail: 'segments', pores: true,
  },
  {
    id: 'plum', radius: 36, points: 10,
    skin: ['#d28bff', '#4b137f'], flesh: '#ffd36e', rind: '#f6e3ff', juice: '#b75cff',
    detail: 'pit', stem: true,
  },
  {
    id: 'apple', radius: 44, points: 10,
    skin: ['#ff8a80', '#a8001a'], flesh: '#fff3d1', rind: '#ffe0dc', juice: '#ffe7a6',
    detail: 'seeds', stem: true, leaf: true,
  },
  {
    id: 'melon', radius: 64, points: 15,
    skin: ['#8df08a', '#1b6b33'], flesh: '#ff4f6a', rind: '#effbe6', juice: '#ff3d5f',
    detail: 'seeds', stripes: true,
  },
  {
    id: 'dragonfruit', radius: 42, points: 20,
    skin: ['#ff7ac8', '#c2186b'], flesh: '#fbf7f2', rind: '#ff9fd6', juice: '#ff6fbd',
    detail: 'speckle', scales: true,
  },
];

export const BOMB = { id: 'bomb', radius: 40 };
