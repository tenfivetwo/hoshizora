// 説明の写真の出典（tools/fetch-images.mjs が作る。手で直さない）
// 写真は Wikimedia Commons から縮小して使用。CC BY / CC BY-SA のものは出典を表示し、同じ条件で公開する
const IMG_CREDITS = {
 "sun": {
  "src": "img/sun.jpg",
  "title": "Full disk view of the sun June 21, 2010 (4721839258).jpg",
  "author": "NASA Goddard Space Flight Center from Greenbelt, MD, USA",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Full_disk_view_of_the_sun_June_21,_2010_(4721839258).jpg"
 },
 "mercury": {
  "src": "img/mercury.jpg",
  "title": "Mercury in color - Prockter07 centered.jpg",
  "author": "NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington. Edited version of Image:Mercury in color - Prockter07.jpg by Papa L",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Mercury_in_color_-_Prockter07_centered.jpg"
 },
 "venus": {
  "src": "img/venus.png",
  "title": "Venus Mariner 10 true color.png",
  "author": "Omarius257",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Venus_Mariner_10_true_color.png"
 },
 "mars": {
  "src": "img/mars.jpg",
  "title": "Mars globe.jpg",
  "author": "NASA/USGS",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Mars_globe.jpg"
 },
 "jupiter": {
  "src": "img/jupiter.jpg",
  "title": "Jupiter by Cassini-Huygens.jpg",
  "author": "NASA/JPL/University of Arizona",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Jupiter_by_Cassini-Huygens.jpg"
 },
 "saturn": {
  "src": "img/saturn.jpg",
  "title": "Saturn during Equinox.jpg",
  "author": "NASA / JPL / Space Science Institute",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Saturn_during_Equinox.jpg"
 },
 "uranus": {
  "src": "img/uranus.jpg",
  "title": "Uranus2.jpg",
  "author": "NASA/JPL-Caltech",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Uranus2.jpg"
 },
 "neptune": {
  "src": "img/neptune.jpg",
  "title": "Neptune Full.jpg",
  "author": "NASA",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Neptune_Full.jpg"
 },
 "m45": {
  "src": "img/m45.jpg",
  "title": "Pleiades large.jpg",
  "author": "NASA, ESA, AURA/Caltech, Palomar Observatory The science team consists of: D. Soderblom and E. Nelan (STScI), F. Benedict and B. Arthur (U. Texas), and B. Jones",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Pleiades_large.jpg"
 },
 "m42": {
  "src": "img/m42.jpg",
  "title": "Orion Nebula - Hubble 2006 mosaic.jpg",
  "author": "NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Orion_Nebula_-_Hubble_2006_mosaic.jpg"
 },
 "m31": {
  "src": "img/m31.jpg",
  "title": "Andromeda galaxy.jpg",
  "author": "NASA/JPL/California Institute of Technology",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Andromeda_galaxy.jpg"
 },
 "magellan": {
  "src": "img/magellan.jpg",
  "title": "The Large Magellanic Cloud and the Small Magellanic Cloud (iss071e418742).jpg",
  "author": "NASA Johnson Space Center",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:The_Large_Magellanic_Cloud_and_the_Small_Magellanic_Cloud_(iss071e418742).jpg"
 },
 "voyager": {
  "src": "img/voyager.png",
  "title": "Voyager spacecraft model.png",
  "author": "National Aeronautics and Space Administration (NASA)",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Voyager_spacecraft_model.png"
 },
 "pioneer": {
  "src": "img/pioneer.jpg",
  "title": "An artist's impression of a Pioneer spacecraft on its way to interstellar space.jpg",
  "author": "NASA/Don Davis",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:An_artist%27s_impression_of_a_Pioneer_spacecraft_on_its_way_to_interstellar_space.jpg"
 },
 "newhorizons": {
  "src": "img/newhorizons.png",
  "title": "New Horizons spacecraft model 2.png",
  "author": "NASA",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:New_Horizons_spacecraft_model_2.png"
 },
 "parker": {
  "src": "img/parker.jpg",
  "title": "Solar Probe Plus spacecraft on approach to the sun.jpg",
  "author": "NASA/Johns Hopkins University Applied Physics Laboratory",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Solar_Probe_Plus_spacecraft_on_approach_to_the_sun.jpg"
 },
 "solarorbiter": {
  "src": "img/solarorbiter.jpg",
  "title": "Solar Orbiter- journey around the Sun ESA21809047.jpg",
  "author": "European Space Agency",
  "license": "CC BY-SA 3.0 igo",
  "page": "https://commons.wikimedia.org/wiki/File:Solar_Orbiter-_journey_around_the_Sun_ESA21809047.jpg"
 },
 "moon": {
  "src": "img/moon.jpg",
  "title": "Moon nearside LRO.jpg",
  "author": "NASA/GSFC/Arizona State University",
  "license": "Public domain",
  "page": "https://commons.wikimedia.org/wiki/File:Moon_nearside_LRO.jpg"
 }
};
