# Project cards on /play/

Date: 2026-12-30. Approved by Joel in conversation.

## Goal

Show eight personal projects on the playground, under the three existing tiles.

## Decisions

- A card does not need a public repository. It links to one when it exists and is otherwise a plain block.
- Every card has a picture. Projects with no usable picture yet get a drawn stand-in (a small CSS animation) that is replaced when a real image is supplied.
- The Clyde and IQ cards carry no link for now: neither is confirmed as published publicly in VRChat.
- The Wi-Fi heatmap card uses a stand-in so that no floor plan of Joel's home is published. Using the real render later is Joel's decision.
- Links go only to repositories under `https://github.com/joelmgallant/`.

## Cards, in order

Butterchurn+ for Cider, Butterchurn Dome, Clyde, IQ, MilkDrop on the TV (`butterchurn-webos`), terminal-vibes, AirPods mute (`airpods-meet-mute`), Wi-Fi heatmap.

Real pictures: Butterchurn Dome, Clyde, IQ. Stand-ins: the other five. The AirPods mute stand-in is expected to stay.

## Build

- `data/projects.toml`: one `[[project]]` per card; the file's header comment lists the fields.
- `layouts/partials/projects.html`: renders the grid and fails the build (`errorf`) when a card is missing a required field, has an unknown tone or stand-in, has an image without alt text, or links outside the allowed prefix.
- `assets/images/projects/`: source pictures; Hugo resizes them to 720x405 WebP.
- `assets/css/projects.css`: card and stand-in styles, loaded only on `/play/`. Animations stop under reduced motion.
- Each card is marked `data-ball-solid`, so the ball treats it as one block.

## Checks

- `hugo --minify --panicOnWarning -d public` exits 0, and exits non-zero when a card breaks a rule.
- `node tools/site/check-site.mjs public` passes.
- `/play/` viewed at desktop width and at 390px: two columns and one column, no horizontal overflow, no console errors.
