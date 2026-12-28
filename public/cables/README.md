# Cables background patch

Export your patch from cables.gl for your own website, and unzip it into this folder
so that `public/cables/index.html` exists. The app then uses it as the background.
Without it, the background stays plain.

In the patch:

- Make the canvas fill the window.
- Keep it dark, so the graph and text stay readable.
- Optionally read two variables: `bandHue` (0 to 1, color of the selected band)
  and `energy` (1 when a band or musician is selected, else 0).

The background does not receive mouse input.
