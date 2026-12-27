# A world from real data

Generic cities look fake because their proportions are invented. Take the proportions from the place.

## One frame for everything

- One unit is one metre. The origin is one landmark whose latitude and longitude are written down.
- Every data set is projected into that frame by one function, used by all scripts. Then houses,
  kerbs, rails and trees agree to the metre, and an error shows up as an error and not as "style".
- Write down which way north lies. In three.js it is usually minus z.

## What to look for

Most cities publish: building bodies or 3D massing, street centre lines, the pedestrian network,
trees with species and height, water, parks, elevation, monuments, stops and shelters, traffic
signals, timetables (GTFS), bicycle racks, benches. OpenStreetMap and Overture fill gaps and give
hints about material, colour and number of floors.

For each source note: name, date of the data, licence, what it covers, how many entries. Check the
counts after the import: a street with no trees is more often a lost file than a bare street.

## Bake it offline

The visitor's browser never parses raw map files and never calls somebody else's API.

- A script turns the raw data into compact binary files (typed arrays with a small header).
- Raw data and reference photographs stay in an ignored cache folder; the repository keeps scripts.
- Tiles, so that only what is near is loaded and the same code can serve a second city.
- The finished page makes no request to a foreign host.

## Landmarks by hand

Map data gives the silhouette. People look at the ten places they know.

- Model these to measurements from sources: total height, floors, span, date of the last change.
- Write the measurements as a test first, then the model.
- Cut their footprint out of the bulk data, trees and street furniture included, or a grey box
  stands inside the church. Clearing must shorten every parallel list by the same entries; a list
  that keeps its old length leaves invisible things that still drop leaves and cast shadows.
- Bend the ground to meet them, with one height function that all parts ask.
