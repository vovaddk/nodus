# Nodus

A landing page where the browser window is a sundial. The rod stands at the edge of the window, the hour lines leave the window where the real ones would, and the shadow lies where the sun of your town puts it now.

Nodus is an invented studio. The sun, the dial and the drawings are real.

**Live:** https://vovaddk.github.io/nodus/

![The first window by day: an apricot wall, hour numerals at the edges, a long shadow](docs/day.png)

![The same window at night: a dotted outline marks where the next shadow will fall](docs/night.png)

![Further down: the wall is turned to the southeast and the hour lines have moved](docs/turn.png)

## What you can do on it

- Read the time by the sun and the time on the clock. They are different, and the page shows why, as a sum.
- Drag the shadow to another hour, or move it with the arrow keys.
- Choose one of 77 towns or use the place of your device. The page starts in the town of your time zone.
- Turn the wall and lean it. The hour lines follow. On a day without sun they are gone.
- See how many hours of sun the wall gets, for every day of the year.
- Take two SVG files at true size: the dial (layers for cutting, engraving, the slot and the fixing holes) and the rod.

The scroll is a day. It starts at the moment in the first window, swings to the morning, goes on through the afternoon, and ends at night. The numerals of the dial are the navigation: each one leads to the part of the page where the shadow stands on that hour.

Everything you choose is in the address, so a link opens the same dial. Nothing is sent anywhere.

## What is computed, and from what

| What                | How                                                                                       | Checked against                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Position of the sun | Low accuracy method of Jean Meeus, _Astronomical Algorithms_, chapter 25, as used by NOAA | Values of the U.S. Naval Observatory for places in both hemispheres, to 0.01°            |
| Hour lines          | Vector geometry: the plane through the rod and the sun, cut by the wall                   | Textbook formulas for a vertical declining dial, a worked example for 52° north          |
| Window dial         | The same geometry with the edges of the window as the edges of the dial                   | The shadow at every hour must point at its numeral, on four screen sizes and seven walls |
| Clock time          | `Intl` with IANA time zones                                                               | Changes to and from summer time, both hemispheres                                        |
| Equation of time    | From the position of the sun                                                              | The four yearly extremes in Meeus, chapter 28                                            |
| Sun on the wall     | Exact arcs of the hour angle, clear sky, nothing in the way                               | The sun every 8 minutes, and one second before and after each end, on 900 cases          |

The soft edge of the shadow comes from the real width of the sun, about half a degree. The rod you see is drawn from the front, so it looks shorter than its shadow.

Coordinates of the towns: [GeoNames](https://www.geonames.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), taken through Open-Meteo.

## Run it

The tests use Node 24.

```sh
npm ci
npm run dev        # the page while you work on it
npm run build      # the finished page in dist/
npm test           # unit tests
npm run test:e2e   # browser tests on the built page
npm run lint
npm run materials  # the slate and the metal, drawn from noise
npm run shots      # the pictures above, from the built page
```

There is no framework. The maths in `src/core` and the drawings in `src/draw` are pure functions. The build uses the same functions to write a finished page, so it shows a dial and whole sentences without JavaScript.

The first window needs 16 kB of JavaScript (gzip). The rest, 73 kB with [GSAP](https://gsap.com/), loads after it.

## Tested and not tested

Tested: 264 unit tests, and 74 browser tests in Chromium at desktop and phone size. They cover dragging, the keyboard, the address, the files, reduced motion, no JavaScript, four widths from 320 pixels, and axe on every part of the page by day and at night.

Not tested: Safari and Firefox, real phones, a real screen reader, and a real workshop. Nobody has cut a dial from these files yet, so check the drawing on paper first.

## Known limits

- The horizon is flat. Hills, trees, roofs and clouds are not counted.
- The direction of the wall must be measured from true north, not from the compass needle. An error of 5° can mean 20 minutes.
- Places above 89° of latitude are not offered.
- The drawing alphabet has Latin and Cyrillic capitals. The letters І Ї Є Ґ Ј Ѕ are built from parts of the font, because the font lacks them.

## Licences

The code is under the [MIT licence](LICENSE). The font is [Jost](https://github.com/indestructible-type/Jost) by Owen Earl, SIL Open Font License 1.1, through Fontsource. The letters in the drawings are outlines of the same font. GSAP has its own [standard licence](https://gsap.com/community/standard-license/), free of charge.
