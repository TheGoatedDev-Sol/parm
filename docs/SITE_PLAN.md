# Interactive demo: plan

**Status: in progress.** The page text, game rules, sample batch data and opening screen are in place.
The playable part is next. This is the plan for the last #Shipmas challenge, "Ship It".

## What the challenge asks for

- An interactive site, or a launch on devnet or mainnet. This plan is for the site.
- A post on X tagging @MeteoraEco and #Shipmas, with its link sent through the
  [Shipmas page](https://meteco.xyz/shipmas).
- Closes 31 December 2026, 23:59 UTC.

## What it does

One screen, playable in under a minute, in the same pixel style as the video.

1. **Pick a wheel** from the vault shelf.
2. **Tap it with the hammer.** It makes a "tok" sound. Good wheels ring clean and cracked ones sound dull.
3. **Split it** into 40 tokens, 1 kg each, and choose how many to take. This happens at month 12,
   because that is when PARM would sell them.
4. **Age it** with a slider from 12 to 24 months. The wheel darkens and the example price moves.
5. **Choose an ending:** sell your share at any month, or claim the cheese at month 24. Then share
   the result on X.

After the game, a **sample batch** of 103 made-up wheels shows what a buyer should be able to check:
weight, hammer test, storage and dates.

## Rules

- No wallet connection, no real token and no payments.
- Prices are labelled as examples, with their source and "prices can fall". The gap between months is
  never shown as a promised gain.
- "Concept" is always visible on the page.
- Works on phones, with a keyboard, and with the sound off.

## Build

A plain static page (HTML, CSS and JavaScript with a canvas), so there is nothing to install and it
can be hosted free. The drawing code in `video/make_video.py` is the reference for the art.

## Done when

- All five steps work on a phone and a computer.
- It has a public link that opens without signing in.
- The "concept" label and price source are visible.
