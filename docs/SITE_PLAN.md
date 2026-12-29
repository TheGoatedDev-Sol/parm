# Interactive demo

**Status: playable at [thegoateddev-sol.github.io/parm](https://thegoateddev-sol.github.io/parm/).** This is for the last #Shipmas challenge, "Ship It".

## What the challenge asks for

- An interactive site, or a launch on devnet or mainnet. This is a site.
- A post on X tagging @MeteoraEco and #Shipmas, with its link sent through the
  [Shipmas page](https://meteco.xyz/shipmas).
- Closes 31 December 2026, 23:59 UTC.

## What it does

The page is one opening screen in the pixel style of the video. "Open the vault" swings the door open,
and everything else is inside, along one aisle of cheese:

- **Play.** Pick one of three wheels, one of them cracked. Tap it with the hammer: good cheese rings
  and a crack thuds. Split a good wheel into 40 tokens of 1 kg, choose how many to take, and age it from
  12 to 24 months. Then sell your share at any month, or claim the cheese at month 24.
- **Watch.** The 30-second pitch in a small theatre.
- **How.** The idea in five moving pictures.
- **Wheels.** A made-up batch of 103 wheels, to show what a buyer should be able to check: weight,
  hammer test, storage and dates.
- **Prices.** The two Milan prices the demo uses, with a link to the sources.

## Rules

- No wallet connection, no real token, no payments and no tracking.
- Prices are labelled as examples, with their source and "prices can fall". The gap between months is
  never shown as a promised gain.
- "Concept only" is on the opening screen and at every stop in the vault.
- Built for phones, keyboards and screen readers, and it works with the sound off. If your device asks for
  less motion, nothing moves by itself. With scripts off, the page is plain text with the video.

## Build

A plain static page (HTML, CSS and JavaScript modules), so there is nothing to install. Everything is
drawn on one small canvas and enlarged, with a real, see-through button over each drawn one. The sounds
are made in the browser.

## Left to do

- A test on real phones, and with a real screen reader.
