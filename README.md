# pearceoconnor.com

Plain HTML and one CSS file, served by GitHub Pages. No build step. Edit a file, push to `main`, and the site updates in a minute or two.

```
index.html          home page, with three 3D viewers
projects.html       all projects
about.html
projects/*.html     case studies
style.css           all styling
js/viewer.js        the 3D viewer (three.js, loaded from a CDN)
models/*.glb        3D models
images/             screenshots for case studies
resume.pdf
CNAME               tells GitHub Pages to serve pearceoconnor.com
```

## Adding a 3D model

1. Export your part or assembly as **GLB** (binary glTF).
   - If your CAD program has a glTF/GLB option under Save As or Export, use that.
   - Otherwise export STEP, OBJ or STL, open it in Blender, and use File > Export > glTF 2.0 with the format set to GLB. Blender is also where you can fix colors before exporting.
2. Keep files small, ideally under 5 MB. Simplify fillets, small fasteners and internal parts you don't need. In Blender, the Decimate modifier helps.
3. Put the file in `models/`.
4. Add a viewer wherever you want it:

```html
<div class="viewer" data-model="models/your-part.glb">
  <span class="viewer-status">Loading model</span>
  <span class="viewer-hint">Drag to rotate</span>
  <div class="viewer-tools"><button data-action="reset">Reset</button><button data-action="full">Full screen</button></div>
</div>
```

Add `class="viewer wide"` for a 16:9 viewer instead of the taller 4:5 one. Optional settings:

- `data-angle="35"` sets how high the starting camera sits, in degrees (default 28)
- `data-spin="false"` turns off the slow spin

Inside `projects/`, use `../models/your-part.glb`.

Any page with a viewer needs these two lines in its `<head>` (use `../js/viewer.js` inside `projects/`):

```html
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
<script type="module" src="js/viewer.js"></script>
```

The models in `models/` right now (`rov.glb`, `air-handler.glb`, `exhibit-arm.glb`) are simple placeholders. Replace each one with your real export, using the same file name, and nothing else needs to change.

## Previewing locally

The viewers won't load models from a `file://` page, so run a tiny server from this folder:

```
python3 -m http.server
```

Then open http://localhost:8000.
