# Project Mandelbrot

A universe that starts with one big bang and works everything else out from there: galaxies, stars, planets, weather, genes, bodies, minds. It runs in a web browser, on a computer or a phone. There is nothing to install.

**Play it: https://meso-studios.github.io/Project-Mandelbrot-/**

Every universe comes from one seed number and one set of laws. Nothing inside it is drawn or written by hand. The same seed and laws give the same universe on every machine.

## What you can do

- **Watch a big bang.** Inflation, first nuclei, the fog clearing, first stars, today, then as far ahead as you like. The clock runs forwards or backwards, from real time up to 10^115 seconds a second.
- **Go anywhere.** Cosmic web, galaxy, star, planet, moon, then stand on the ground. Zoom in to go deeper, press the up arrow to come back.
- **Find life.** A survey keeps checking real stars in the background. Life is rare: in testing, about 1 star in 800 had any, nearly all of it microbes. Tap anything it finds to be taken there.
- **Enter a mind.** See through a creature's own senses, watch its network fire, and see what it is choosing right now.
- **Change anything.** Gravity, the forces, dark energy, the number of dimensions (2 to 5), a galaxy's arms, a planet's water, one letter of one gene.
- **Keep many universes.** Branch one, compare two, or tap a dot on the map of possible laws to set off a new bang.
- **Search the library.** Find Earth, Jupiter, Saturn, a human, a dog, a lizard or a dolphin by address. See below.

Settings has three graphics levels, plus sound, layout and a link to share your universe. Keys: `W A S D` to move, `E` and `Q` for up and down, `Space` to pause, `Esc` to go up a level, `1 2 3` for graphics, `H` to hide the panels.

## The library

This works like the Library of Babel, but for planets. Every planet you could describe with 18,500 numbers has exactly one address. There are about 10^89,096 of them, shuffled differently in each universe. Another library holds about 10^1,624 creatures.

A scan looks for the address whose contents best match a fact sheet. It does not visit every shelf one by one, because no computer could. It rules out whole branches at a time and builds and tests the rest, over a billion of them for Earth.

| Search | Match | Time in testing |
|---|---|---|
| Earth, whole library | 99.8% | about 3 s |
| Jupiter or Saturn, whole library | 100% | about 1 s |
| Human, dog, lizard, dolphin | 99.9% | under 1 s |
| Earth, first 25 septillion only | body and air right, continents and species wrong | under 1 s |

The last row is a limit of arithmetic, not of speed. Counting to 25 septillion takes 84 bits, and 84 bits cannot hold a map and a list of species. That is why the default is to search all of it.

What to know about "not made in advance":

- The fact sheets (what Earth is like) are in the code, because a search needs something to compare with. The planets are not stored anywhere.
- **Prove it** hands only the address to a separate program that never loads the fact sheets, and it rebuilds the same planet. See `src/babel/proof.worker.js`.
- **Check the method** builds all 4,194,304 planets of a small library one by one and compares the winner with the shortcut's.
- "99.8%" means it matches the fact sheet: 16 physical traits, a height map, the genetic code, real gene letters and 64 species. It is not a copy of every tree on Earth.

## How it works

There are more than 30 numbered systems. Search the source for `SYSTEM` to find each one.

| Part | What is worked out |
|---|---|
| Laws | How stars, atoms and chemistry shift when you change a constant |
| Bang | Helium and deuterium yields, expansion with dark energy, sound ripples, when the fog clears |
| Structure | Particle-mesh gravity in 2, 3, 4 or 5 dimensions, then galaxies found in the result |
| Atoms | All 118 elements from nuclear binding, where each was forged, and how a planet sorts them. One atom in five is a "strange twin" with its own weight and bonds |
| Stars | Lives from birth to white dwarf, neutron star or black hole, with bent light around black holes |
| Planets | Disks, migration, giant impacts, orbits with relativity, tides, plates, air loss, ice ages, runaway greenhouses |
| Origin of life | One odd event on one planet. What life is built from, how it remembers and how it thinks follow from that event. Most is carbon with a tape like DNA. Some is not |
| Genes | Real letters, codons, promoters and switch genes. Mutations fix or vanish by Kimura's formula |
| Bodies | Embryos grown from gene switches. Heat, light, gravity and air press on those switches, so the same genes grow differently on another world |
| Minds | Wiring laid out by the same genes. A human-like genome gives about 9×10^10 units and 4×10^14 links |
| Choices | Each animal acts on the output of its own small network and learns from what feels good |
| Making | Creatures lift, stack, dig and smear what lies around them. Rings, pillars, beds of stones or nothing at all come out of that. No buildings are stored |

## What is real and what is a guess

Expansion, helium, star lives, orbits, climate and planet sizes follow published formulas and are checked against the real sky.

These parts are guesses, because nobody knows the answer: how often life starts, what alien life is made of, what alien minds are like, how civilisations end, and the very far future.

Minds here are not conscious, and a "human-like" one is not as clever as a person. All of its links exist as a rule that works out any one of them when asked. Only a sample, up to 33 million links, is run at a time. The memory and logic scores shown are real test results from a smaller sample still.

Simplifications: gravity between galaxies treats matter as particles on a grid, planets on the ground are flat patches curved at the horizon, and bodies smaller than 30 cm are drawn larger so you can see them.

## Run it yourself

It is plain JavaScript with no build step. Any static server will do:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`. It needs WebGL 2 with float textures, which recent Chrome, Edge, Firefox and Safari have.

`npm test` runs 109 checks. Examples: the universe is 13.8 billion years old with 24.5% helium, Mercury's orbit turns 43 arcseconds a century, Venus cooks, U-238 has the right half-life, and brute force finds the same planet as the library shortcut.

`tools/make_reference.py` rebuilds `data/`. `tools/shoot.cjs` opens the game in headless Chrome for screenshots.

## Credits

- Earth's height map: NOAA ETOPO, reduced to the size the library uses.
- Colours of other planets: averages by latitude of the photo maps in the `threex.planets` package.
- Typeface: Archivo, under the SIL Open Font License (`fonts/OFL.txt`).
