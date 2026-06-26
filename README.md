# Starship Prompt Generator

An interactive Node.js command-line tool that generates large batches of
**AI image-generation prompts** using the [Anthropic Claude API](https://docs.anthropic.com/).

It ships with rich **sci-fi presets** — spaceships of many classes (alien,
shuttle, carrier, mining, stealth, transport, corvette, cruiser, destroyer,
battleship), **space stations**, **orbital defense platforms** and **planets** —
**plus a "Generate Anything" freestyle mode** that writes prompt batches for
*any* subject you describe: characters, buildings, icons, vehicles, items,
creatures, and more. It is not limited to spaceships.

Each run produces a text file of richly described prompts in an **Inspire Pack
TXT** layout (`positive:` / `negative:` blocks) — ready to drop into a ComfyUI
batch image-generation workflow.

---

## What it produces

The generator writes timestamped `.txt` files like this:

```
positive: Interlocking hexagon-shaped bulkhead panels with metallic silver edging, textured with a grid-like circuit pattern in neon blue, on plain dark-grey background

negative: item_00001_Modular_Hex_Paneling
----
positive: Glowing cyan tubes winding across the bulkhead, pulsing with organic bioluminescent energy, on plain dark-grey background

negative: item_00002_Bioluminescent_Conduits
----
```

`positive:` is the image prompt; `negative:` carries a short, unique label used
as the output filename. This is the format ComfyUI's batch prompt loaders read
directly, so a single run gives you a whole set of labelled prompts to render.

---

## Features

- **Interactive CLI** — pick everything from menus, no flags to memorize.
- **Model choice with live cost estimates** — Claude 3 Haiku, 3.5 Haiku,
  4 Sonnet, 4.1 Opus (price per prompt shown before you commit).
- **Two generation modes:**
  - **Spaceship Generation** — choose a ship/subject type (small ships, capital
    ships, stations, aliens, planets…), or **RANDOM** (rotates every 20 prompts).
  - **Generate Anything (Freestyle)** — describe *any* subject or art style
    (not just sci-fi) and batch-generate prompts for it.
- **View orientations** — isometric or front-45° for better symmetry.
- **Seeded randomization** — enter a number ("hparticles") to make a run
  reproducible, or leave it blank for a fresh random seed.
- **Robust error handling** — configurable retry count and delay for API hiccups.
- **ComfyUI-ready output** — Inspire Pack TXT, loadable directly by batch nodes.

---

## Setup

1. **Install [Node.js](https://nodejs.org/) 18+.**
2. **Install dependencies** — run `00_install_dependencies.bat` (Windows), or:
   ```
   npm install
   ```
3. **Provide your Anthropic API key** — get one at
   <https://console.anthropic.com/settings/keys>, then either:
   - **(recommended)** set an environment variable:
     ```
     # Windows (PowerShell)
     setx ANTHROPIC_API_KEY "sk-ant-api03-YOUR-KEY-HERE"
     # macOS / Linux
     export ANTHROPIC_API_KEY="sk-ant-api03-YOUR-KEY-HERE"
     ```
   - **or** edit the `API_KEY` constant near the top of
     `spaceship-generator.js` (replace the `sk-ant-api03-YOUR-KEY-HERE` placeholder).

   If the key is missing, the tool stops and tells you exactly how to set it.

---

## Usage

```
node spaceship-generator.js
```

On Windows you can also double-click **`spaceship-generator.bat`**.

The tool walks you through: retry settings → seed → model → generation type →
subject/ship type → count, shows an estimated cost, then writes a timestamped
`*_prompts_*.txt` into the project folder.

---

## Cost

This tool calls the **paid Anthropic API** — every batch consumes tokens billed
to your account. The CLI prints a per-prompt and total cost estimate before each
run; start small and pick a cheaper model (Haiku) while experimenting.

---

## Requirements

- Node.js 18+ (`@anthropic-ai/sdk`, `chalk`, `readline-sync` — installed via `npm install`)

---

## License

[MIT](LICENSE) © 2026 Grzegorz Korycki.

Prompts you generate are yours, subject to Anthropic's usage terms. This
repository licenses the **tool**, not any content you create with it.
