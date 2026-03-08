# Macro Mode

Macro mode lets you build a layout by writing a short, line‑based script rather than dragging shapes with the mouse.

## Activating

- Click the **Macro** button in the left toolbar or press `m` on the keyboard.
- The left panel will change to a small code editor. Typing inside automatically focuses the textarea.

## Syntax overview

Each command is a single line. Blank lines and comments (starting with `//` or `#`) are ignored.

### Rectangle
```
rect <layer> <x> <y> <w> <h> [label=<name>]
```
Creates a rectangle on the given layer, with coordinates and dimensions expressed in grid units (or with an explicit length unit such as `10nm`, `1µm`, `0.5mm`, `2m`). Optional `label=` adds a human‑readable tag that can be referenced later.

The coordinates may be zero or negative. Values are converted to the current grid size, which you can adjust in the *Scale & Grid* section.

### Tag connect (wires)
```
tag_connect:<tagA>/<layerA>{to}<tagB>/<layerB>(<width>)
```
Create a wire between the center points of two previously defined shapes that carry the given labels on the specified layers. If the layer names differ, the wire is placed on the first layer.

The macro parser also accepts the common typo `tag_conntect:` for convenience.

### Explicit wire
```
wire <layer> <x1>,<y1> <x2>,<y2> [<x3>,<y3> ...] [width=<n>]
```
Draws a polyline on `<layer>` connecting the listed coordinate pairs. Coordinates may include units; `width` overrides the stroke thickness in grid units.

- `<width>` is optional; if provided it must include a unit (`nm`, `µm`, `mm`, `m`) or is treated as grid units. The macro parser is liberal about whitespace and accepts the common misspelling `tag_conntect:`.

Example:
```
tag_connect:gate1/L1{to}gate2/L2(200nm)
``` 
or equivalently:
```
tag_conntect:gate1/L1{to}gate2/L2(0.2µm)
```

### Tags and labels
Any shape created with `label=foo` can later be referenced by that string.

If a `tag_connect` line appears earlier in the script than the referenced shapes, it will be skipped (the parser only looks back at shapes already added).

## Behaviour

- A single **Run** button executes the entire script. An undo entry is pushed so you can revert the changes at once.
- Errors in the script (syntax problems, missing shapes) are reported below the editor.
- Mouse dragging is disabled while macro mode is active; switch tools to pan/zoom then return.

## Tips

- You can mix unit types (e.g. `5`, `10nm`, `0.01mm`) – they are converted into grid units using the current grid size setting.
- Use tags to stitch together larger constructs or automate large repetitive layouts.
- ### Additional commands

You can create other shape types with simple one‑line commands:

- **Via** – `via <layer> <x> <y> [dia=<value>] [label=<name>]`
  places a circular via of given diameter (default one grid) on both top and bottom of the layer.
- **Text** – `text <layer> <x> <y> "Your text" [fontSize=<n>] [label=<name>]`
  adds a text item; a rough bounding box is calculated for selection and export.
- **Label assignment** – `label <shapeId> <name>` gives an existing shape a tag, useful when you know the id.
- **Image** – `image <layer> <x> <y> <src> [w=<n>] [h=<n>]` places an image at the given coordinates; width/height in grid units.

There is also support for `wire` (explicit coordinate list), which can be handy for custom routing.

Scripts are one‑time; they are not saved automatically. Copy them elsewhere if you need reuse.

### Floating panels & drag behaviour

Both the macro editor and the saved‑components panel appear as draggable floating windows. Click and hold the panel header to move them anywhere on the canvas; this lets you position the coding window and the chip library side‑by‑side as you work.

The side‑view stackup can also be toggled into a floating overlay (pin icon in the side‑view title bar) and, when floating, behaves like the other panels: drag its header to reposition it and it will stay on top of the workspace. This makes it easy to inspect internal layers while writing macros.

Enjoy coding your design!
