![First Colony](header.png)

# First Colony

Early-stage production (playable). This is an early-stage playable build, so expect rough edges; it is shared as-is from the toybox.

A Pocket ROM by ELLE (SKU `elle.fco`), shared as part of [me & grok](https://github.com/meandgrok), the ALICE_BOX Pocket ROMs collection.

![First Colony title screen](screenshot.png)

![Early gameplay: the rocket on its launch pad, the base habitat, and two colonists](screenshot-2.png)

## What it is

First Colony is an isometric pixel-art Mars colony and farming sim that runs locally in your browser. You land on Mars, grow food in the Farm, unlock the TerraFab chip fab to make chips, and ship food and chips to Earth by rocket. Colonists walk the colony, crops grow and can wither, and Grok, the colony advisor, calls in with hints and goals.

A new colony starts farm-first: you place the launch pad, then build a habitat, plow, seed, harvest and feed the crew to fill the first Earth order. TerraFab opens after the first shipment, and its machines are bought with coins one at a time. There are two modes: **Cozy**, which stays relaxed with no losing, and **Colony**, where difficulty scales with your level (longer crop and etch times, hungrier crew, tighter Earth orders, and dust storms that cut solar power).

Progress saves in the browser's `localStorage` in three save slots (A, B and C). There is no database and no backend setup.

The game also has a compact layout for phones and works on iPad; on a phone you can pinch to zoom and drag to pan the map.

## How to run standalone

First Colony needs Python 3.10 or newer and has no other dependencies.

From the repository root:

**Windows**

```bat
python prod\colony_sys\server.py
```

**macOS / Linux**

```sh
python3 prod/colony_sys/server.py
```

Then open `http://127.0.0.1:43162/` in your browser. The server listens on this computer only (`127.0.0.1`). Set `FCO_PORT` to use a different port, or pass a port as the first argument, for example `python prod/colony_sys/server.py 8080`.

## Running on a shared Surface

First Colony also runs as one of several Pocket ROMs on a shared Surface through the Pocket ROM launcher. In that setup `run.bat` starts it inside the deck host window; `run.bat` expects `ROM_DECK` to be present in the surrounding Pocket ROMs folder layout, so on its own it will report that the deck host is missing. For a standalone copy, use the commands above.

## Current condition

Early-stage production (playable). Exported as-is in its current condition.

This export leaves out local runtime data (logs, caches, local launch scripts, and internal notes), so a fresh copy starts clean. Saved games live in your browser, not in the repository.

## Credits

Made by ELLE.

Repository: [meandgrok/first-colony](https://github.com/meandgrok/first-colony)
