xDylanFPS portfolio
===================

Open index.html in Edge or Chrome. That is all: no install, no server, no internet needed.

Make it yours
-------------
Every word, list and link on the page is in one file:

    assets\js\content.js

Open it in Notepad, change the text between the quotes, save, and reload the page.

- Contact links: put the full address in "url" (https://...). A tile with an empty url says so when clicked.
- The pieces under "The work" are EXAMPLES drawn live by the page (5 models, 6 effects, 4 scripts).
  To show your own work on a card, add a picture or a video to that entry and remove its "show" line:
      image: "assets/img/work/my-render.jpg"
      video: "assets/video/my-effect.mp4"
  (make the folders assets\img\work and assets\video and drop the files in).
- When the examples are gone, set exampleNote to "" to remove the "Example pieces" line.

What is inside
--------------
index.html              the page
assets\css\site.css     the look
assets\css\font.css     the typeface, built in
assets\js\content.js    the words (edit this one)
assets\js\engine.js     the 3D renderer (WebGL 2)
assets\js\models.js     the five example models, built from code
assets\js\fx.js         the entrance door and the six effects (shaders)
assets\js\app.js        the page's behaviour
assets\img\             the image textures (steel, carbon, hex, tread, hazard, grunge, grain)
tools\                  the scripts that made the textures, and shot.py which tests the page (not needed to run it)

Optimisations (this copy)
-------------------------
- WebGL shadow map halved (1024→512): faster frame times, especially on integrated graphics
- Device-pixel-ratio caps lowered (Viewer 2→1.5, Quad 1.5→1.25): fewer pixels to shade per frame
- Preview thumbnails rendered at 480×300 instead of 640×400: faster boot, less memory
- Boot delays reduced: page becomes interactive sooner
- CSS and HTML minified: smaller download, quicker parse
- Comments stripped from tex-data.js and font.css

The typeface
------------
Transformers Movie by P. A. Vannucci (alphabetype.it), "All rights reserved". It is fine on your own PC.
Before putting this page on the public internet, check the font's licence with its designer or swap the font
(replace assets\css\font.css and the --font line at the top of site.css).
