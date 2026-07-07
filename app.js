// Constants
const EARTH_RADIUS_METERS = 6371000;
const METERS_PER_KM = 1000;
const METERS_PER_MILE = 1609.344;

// Default KML Colors (hex format: aabbggrr - Alpha, Blue, Green, Red)
const KML_COLORS = [
    { name: 'Violet', hex: 'e1d88be3', rgb: 'rgb(139, 92, 246)', kml: 'fff65c8b' }, // violet
    { name: 'Cyan', hex: 'e1d6b606', rgb: 'rgb(6, 182, 212)', kml: 'ffd4b606' },   // cyan
    { name: 'Emerald', hex: 'e181b910', rgb: 'rgb(16, 185, 129)', kml: 'ff81b910' }, // emerald
    { name: 'Amber', hex: 'e10b9ef5', rgb: 'rgb(245, 158, 11)', kml: 'ff0b9ef5' },   // amber
    { name: 'Rose', hex: 'e14444ef', rgb: 'rgb(239, 68, 68)', kml: 'ff4444ef' },    // rose
    { name: 'Pink', hex: 'e1db27ec', rgb: 'rgb(236, 72, 153)', kml: 'ff9948ec' },   // pink
    { name: 'Blue', hex: 'e1eb8a3b', rgb: 'rgb(59, 130, 246)', kml: 'fff6823b' },   // blue
    { name: 'Orange', hex: 'e10ea5f9', rgb: 'rgb(249, 115, 22)', kml: 'ff1673f9' },  // orange
    { name: 'Teal', hex: 'e18bba14', rgb: 'rgb(20, 186, 175)', kml: 'ffafba14' },    // teal
    { name: 'Lime', hex: 'e115be84', rgb: 'rgb(132, 190, 21)', kml: 'ff15be84' }     // lime
];

// App State
let map = null;
let centerMarker = null;
let minRadiusCircle = null;
let maxRadiusCircle = null;
let pinMarkersLayerGroup = null;
let generatedPins = [];
let boundaryGeoJSON = null;
let boundaryPolygonLayer = null;

// DOM Elements
const inputLat = document.getElementById('input-lat');
const inputLng = document.getElementById('input-lng');
const addressSearch = document.getElementById('address-search');
const btnSearch = document.getElementById('btn-search');
const searchStatus = document.getElementById('search-status');

const inputBusinessName = document.getElementById('input-business-name');
const inputKeywords = document.getElementById('input-keywords');
const inputDesc = document.getElementById('input-desc');

const selectMode = document.getElementById('select-mode');
const selectPattern = document.getElementById('select-pattern');
const selectUnit = document.getElementById('select-unit');
const radialTypeWrapper = document.getElementById('radial-type-wrapper');

const circlesConfigGroup = document.getElementById('circles-config-group');
const sliderRings = document.getElementById('slider-rings');
const valRings = document.getElementById('val-rings');
const sliderPointsRing = document.getElementById('slider-points-ring');
const valPointsRing = document.getElementById('val-points-ring');
const chkStagger = document.getElementById('chk-stagger');

const spiralConfigGroup = document.getElementById('spiral-config-group');
const sliderTotalPoints = document.getElementById('slider-total-points');
const valTotalPoints = document.getElementById('val-total-points');
const sliderRotations = document.getElementById('slider-rotations');
const valRotations = document.getElementById('val-rotations');

const sliderMinRadius = document.getElementById('slider-min-radius');
const valMinRadius = document.getElementById('val-min-radius');
const lblMinRadius = document.getElementById('lbl-min-radius');

const sliderMaxRadius = document.getElementById('slider-max-radius');
const valMaxRadius = document.getElementById('val-max-radius');
const lblMaxRadius = document.getElementById('lbl-max-radius');

const radiusConfigGroup = document.getElementById('radius-config-group');
const boundaryConfigGroup = document.getElementById('boundary-config-group');
const sliderGridSpacing = document.getElementById('slider-grid-spacing');
const valGridSpacing = document.getElementById('val-grid-spacing');
const lblGridSpacing = document.getElementById('lbl-grid-spacing');
const boundaryHelperText = document.getElementById('boundary-helper-text');
const searchSuggestions = document.getElementById('search-suggestions');

const btnExportKml = document.getElementById('btn-export-kml');
const btnExportCsv = document.getElementById('btn-export-csv');
const btnResetZoom = document.getElementById('btn-reset-zoom');

const previewTableBody = document.getElementById('preview-table-body');
const scaleIndicator = document.getElementById('scale-indicator');
const statsTotalPins = document.getElementById('stats-total-pins');

// Tab Controls
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Bounding Box for GeoJSON boundary
function getGeoJSONBoundingBox(geojson) {
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    const checkPoint = (lng, lat) => {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
    };
    if (geojson.type === "Polygon") {
        geojson.coordinates[0].forEach(c => checkPoint(c[0], c[1]));
    } else if (geojson.type === "MultiPolygon") {
        geojson.coordinates.forEach(poly => {
            poly[0].forEach(c => checkPoint(c[0], c[1]));
        });
    }
    return { minLat, maxLat, minLng, maxLng };
}

// Point in polygon Ray Casting test
function isPointInPolygon(point, vs) {
    const x = point[0], y = point[1];
    let inside = false;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        const xi = vs[i][0], yi = vs[i][1];
        const xj = vs[j][0], yj = vs[j][1];
        const intersect = ((yi > y) !== (yj > y))
            && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

// Check if point is inside loaded GeoJSON boundary
function isPointInGeoJSON(lat, lng, geojson) {
    if (!geojson) return false;
    if (geojson.type === "Polygon") {
        const vertices = geojson.coordinates[0].map(coord => [coord[1], coord[0]]);
        return isPointInPolygon([lat, lng], vertices);
    } else if (geojson.type === "MultiPolygon") {
        for (const polygonCoords of geojson.coordinates) {
            const vertices = polygonCoords[0].map(coord => [coord[1], coord[0]]);
            if (isPointInPolygon([lat, lng], vertices)) {
                return true;
            }
        }
    }
    return false;
}

// Initialize Map
function initMap() {
    const lat = parseFloat(inputLat.value) || 46.1680;
    const lng = parseFloat(inputLng.value) || 8.7990;

    // CartoDB Positron light map layer
    const baseLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    });

    map = L.map('map', {
        center: [lat, lng],
        zoom: 12,
        layers: [baseLayer],
        zoomControl: true
    });

    // Create Pin LayerGroup
    pinMarkersLayerGroup = L.layerGroup().addTo(map);

    // Draggable target center marker
    centerMarker = L.marker([lat, lng], {
        draggable: true,
        title: "Drag me to reposition center!"
    }).addTo(map);

    // Dynamic guide circles (Color matching GMB Theme)
    minRadiusCircle = L.circle([lat, lng], {
        color: '#0053db',
        fillColor: 'transparent',
        weight: 1.5,
        dashArray: '5, 5',
        interactive: false
    }).addTo(map);

    maxRadiusCircle = L.circle([lat, lng], {
        color: '#00a472',
        fillColor: 'transparent',
        weight: 1.5,
        dashArray: '5, 5',
        interactive: false
    }).addTo(map);

    // Event Listeners for drag and map clicks
    centerMarker.on('drag', function (e) {
        const position = centerMarker.getLatLng();
        inputLat.value = position.lat.toFixed(6);
        inputLng.value = position.lng.toFixed(6);
        updateCirclesOnMap(false);
        generatePoints();
    });

    map.on('click', function (e) {
        setCenterCoordinates(e.latlng.lat, e.latlng.lng);
    });

    // Setup initial points
    updateUnitLabels();
    generatePoints();
}

// Set center coords and update UI
function setCenterCoordinates(lat, lng) {
    inputLat.value = lat.toFixed(6);
    inputLng.value = lng.toFixed(6);
    centerMarker.setLatLng([lat, lng]);
    updateCirclesOnMap();
    generatePoints();
}

// Get the conversion factor for the selected distance unit
function getUnitConversionFactor() {
    return selectUnit.value === 'mi' ? METERS_PER_MILE : METERS_PER_KM;
}

// Update guidance circles on map
function updateCirclesOnMap(updateMarker = true) {
    const lat = parseFloat(inputLat.value) || 0;
    const lng = parseFloat(inputLng.value) || 0;
    const center = [lat, lng];
    
    const factor = getUnitConversionFactor();
    const minRadiusMeters = parseFloat(sliderMinRadius.value) * factor;
    const maxRadiusMeters = parseFloat(sliderMaxRadius.value) * factor;

    if (updateMarker) {
        centerMarker.setLatLng(center);
    }
    minRadiusCircle.setLatLng(center).setRadius(minRadiusMeters);
    maxRadiusCircle.setLatLng(center).setRadius(maxRadiusMeters);
}

// Generate new coordinates on a sphere
function calculateDestination(lat, lng, distanceMeters, bearingRadians) {
    const lat1 = (lat * Math.PI) / 180;
    const lon1 = (lng * Math.PI) / 180;
    
    const lat2 = Math.asin(
        Math.sin(lat1) * Math.cos(distanceMeters / EARTH_RADIUS_METERS) +
        Math.cos(lat1) * Math.sin(distanceMeters / EARTH_RADIUS_METERS) * Math.cos(bearingRadians)
    );
    
    const lon2 = lon1 + Math.atan2(
        Math.sin(bearingRadians) * Math.sin(distanceMeters / EARTH_RADIUS_METERS) * Math.cos(lat1),
        Math.cos(distanceMeters / EARTH_RADIUS_METERS) - Math.sin(lat1) * Math.sin(lat2)
    );

    return {
        lat: (lat2 * 180) / Math.PI,
        lng: (lon2 * 180) / Math.PI
    };
}

// Get clean array of keywords
function getKeywordsList() {
    const raw = inputKeywords.value.trim();
    if (!raw) return [];
    return raw.split('\n')
              .map(k => k.trim())
              .filter(k => k.length > 0);
}

// Generate point details
function generatePoints() {
    const centerLat = parseFloat(inputLat.value) || 0;
    const centerLng = parseFloat(inputLng.value) || 0;
    
    const factor = getUnitConversionFactor();
    const minRadiusMeters = parseFloat(sliderMinRadius.value) * factor;
    const maxRadiusMeters = parseFloat(sliderMaxRadius.value) * factor;

    const patternType = selectMode.value === 'boundary' ? 'boundary' : selectPattern.value;
    const businessName = inputBusinessName.value.trim() || "Local Business";
    const descTemplate = inputDesc.value;
    const keywords = getKeywordsList();

    // Keywords Validation Check
    if (keywords.length === 0) {
        inputKeywords.style.borderColor = "var(--color-danger)";
        
        // Display validation notice in preview table
        previewTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--color-danger); font-weight: 600; padding: 24px;">⚠ Keywords are required! Please enter at least one keyword (one per line) in the settings.</td></tr>`;
        
        // Clear map layers
        pinMarkersLayerGroup.clearLayers();
        statsTotalPins.textContent = "Pins: 0";
        
        document.getElementById('stat-total-count').textContent = "0";
        document.getElementById('stat-spacing').textContent = "0.0";
        document.getElementById('stat-area').textContent = "0.0";
        document.getElementById('stat-size').textContent = "0.0 KB";
        return;
    } else {
        inputKeywords.style.borderColor = "var(--border-color)";
    }

    generatedPins = [];

    if (patternType === 'circles') {
        const ringsCount = parseInt(sliderRings.value);
        const pointsPerRing = parseInt(sliderPointsRing.value);
        const stagger = chkStagger.checked;

        for (let r = 0; r < ringsCount; r++) {
            // Radial distance calculation for this ring
            let currentRadius = minRadiusMeters;
            if (ringsCount > 1) {
                currentRadius = minRadiusMeters + (r * (maxRadiusMeters - minRadiusMeters) / (ringsCount - 1));
            } else {
                currentRadius = maxRadiusMeters; // Single ring matches max radius
            }
            const angleStep = (2 * Math.PI) / pointsPerRing;
            // Phase offset staggered per ring to align pins cleanly
            const ringOffset = stagger ? (r * (angleStep / 2)) : 0;

            for (let p = 0; p < pointsPerRing; p++) {
                const bearing = p * angleStep + ringOffset;
                const coord = calculateDestination(centerLat, centerLng, currentRadius, bearing);
                
                const pinIndex = generatedPins.length;
                const keyword = keywords[pinIndex % keywords.length];
                const pinName = `${businessName} - ${keyword}`;
                const pinDesc = descTemplate
                    .replace(/{keyword}/g, keyword)
                    .replace(/{business}/g, businessName);

                // Assign KML Color index based on ring layer
                const colorObj = KML_COLORS[r % KML_COLORS.length];

                generatedPins.push({
                    id: pinIndex + 1,
                    name: pinName,
                    lat: coord.lat,
                    lng: coord.lng,
                    distanceMeters: currentRadius,
                    layerName: `Ring ${r + 1}`,
                    keyword: keyword,
                    description: pinDesc,
                    color: colorObj
                });
            }
        }
    } else if (patternType === 'boundary') {
        if (!boundaryGeoJSON) {
            boundaryHelperText.textContent = "* Warning: No city border loaded! Search for a city first.";
            boundaryHelperText.style.color = "var(--color-danger)";
            
            renderPinsOnMap();
            renderDataPreview();
            updateStatsPanel();
            return;
        }

        const spacing = parseFloat(sliderGridSpacing.value);
        const spacingMeters = spacing * factor;

        // Calculate bounding box
        const bbox = getGeoJSONBoundingBox(boundaryGeoJSON);

        // Step sizes in degrees
        const latStep = spacingMeters / 111320;
        // Compute longitude step depending on center latitude
        const radCenterLat = (centerLat * Math.PI) / 180;
        const lngStep = spacingMeters / (111320 * Math.cos(radCenterLat));

        let pinCount = 0;
        
        // Loop grid rows and columns
        for (let lat = bbox.minLat; lat <= bbox.maxLat; lat += latStep) {
            for (let lng = bbox.minLng; lng <= bbox.maxLng; lng += lngStep) {
                if (isPointInGeoJSON(lat, lng, boundaryGeoJSON)) {
                    pinCount++;
                    
                    // Safety check to avoid browser freezing on massive cities
                    if (pinCount > 2000) {
                        alert("Generating too many pins! Please increase the 'Grid Pin Spacing' in settings to run smoothly.");
                        break;
                    }

                    // Compute distance from center coordinates
                    const distMeters = map.distance([centerLat, centerLng], [lat, lng]);

                    const keyword = keywords[pinCount % keywords.length];
                    const pinName = `${businessName} - ${keyword}`;
                    const pinDesc = descTemplate
                        .replace(/{keyword}/g, keyword)
                        .replace(/{business}/g, businessName);

                    // Color based on row (lat fraction of bounding box) to create gradient
                    const latFraction = (lat - bbox.minLat) / (bbox.maxLat - bbox.minLat || 1);
                    const colorIndex = Math.floor(latFraction * KML_COLORS.length) % KML_COLORS.length;
                    const colorObj = KML_COLORS[colorIndex];

                    generatedPins.push({
                        id: pinCount,
                        name: pinName,
                        lat: lat,
                        lng: lng,
                        distanceMeters: distMeters,
                        layerName: `Boundary Grid`,
                        keyword: keyword,
                        description: pinDesc,
                        color: colorObj
                    });
                }
            }
            if (pinCount > 2000) break;
        }
    } else if (patternType === 'spiral') {
        const totalPoints = parseInt(sliderTotalPoints.value);
        const rotations = parseFloat(sliderRotations.value);

        for (let i = 0; i < totalPoints; i++) {
            const fraction = totalPoints > 1 ? i / (totalPoints - 1) : 0;
            const currentRadius = minRadiusMeters + fraction * (maxRadiusMeters - minRadiusMeters);
            const bearing = fraction * rotations * 2 * Math.PI;

            const coord = calculateDestination(centerLat, centerLng, currentRadius, bearing);
            
            const keyword = keywords[i % keywords.length];
            const pinName = `${businessName} - ${keyword}`;
            const pinDesc = descTemplate
                .replace(/{keyword}/g, keyword)
                .replace(/{business}/g, businessName);

            // Style coloring based on rotation phase
            const colorIndex = Math.floor(fraction * KML_COLORS.length) % KML_COLORS.length;
            const colorObj = KML_COLORS[colorIndex];

            generatedPins.push({
                id: i + 1,
                name: pinName,
                lat: coord.lat,
                lng: coord.lng,
                distanceMeters: currentRadius,
                layerName: `Spiral Point`,
                keyword: keyword,
                description: pinDesc,
                color: colorObj
            });
        }
    }

    // Update map views and data display
    renderPinsOnMap();
    renderDataPreview();
    updateStatsPanel();
}

// Render generated points as styled CircleMarkers
function renderPinsOnMap() {
    // Clear old layers
    pinMarkersLayerGroup.clearLayers();

    generatedPins.forEach(pin => {
        const marker = L.circleMarker([pin.lat, pin.lng], {
            radius: 5,
            fillColor: pin.color.rgb,
            color: '#ffffff',
            weight: 0.8,
            fillOpacity: 0.95
        });

        // Set rich popup contents
        marker.bindPopup(`
            <h4>${pin.name}</h4>
            <div>${pin.description}</div>
            <div class="popup-dist">Distance: ${formatDistance(pin.distanceMeters)} (${pin.layerName})</div>
            <div style="font-size: 10px; color: #888; margin-top: 4px;">Lat: ${pin.lat.toFixed(6)}, Lng: ${pin.lng.toFixed(6)}</div>
        `);

        // Highlight marker on hover
        marker.on('mouseover', function(e) {
            this.openPopup();
            this.setStyle({ radius: 8, weight: 1.5 });
        });

        marker.on('mouseout', function(e) {
            this.setStyle({ radius: 5, weight: 0.8 });
        });

        pinMarkersLayerGroup.addLayer(marker);
    });

    // Update stats total
    statsTotalPins.textContent = `Pins: ${generatedPins.length}`;
}

// Render the scrollable data details table
function renderDataPreview() {
    previewTableBody.innerHTML = '';

    generatedPins.forEach(pin => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${pin.id}</td>
            <td style="font-weight: 500;">${pin.name}</td>
            <td style="color: var(--text-secondary);">${pin.keyword}</td>
            <td>${pin.lat.toFixed(6)}</td>
            <td>${pin.lng.toFixed(6)}</td>
            <td>${formatDistance(pin.distanceMeters)}</td>
            <td><span style="color: ${pin.color.rgb}; font-weight: 600;">${pin.layerName}</span></td>
        `;
        
        // Map pan to row click
        row.addEventListener('click', () => {
            map.panTo([pin.lat, pin.lng]);
            // Search Leaflet Layer group to open popup for selected pin coordinate
            pinMarkersLayerGroup.eachLayer(marker => {
                if (marker.getLatLng().lat === pin.lat && marker.getLatLng().lng === pin.lng) {
                    marker.openPopup();
                }
            });
        });

        previewTableBody.appendChild(row);
    });
}

// Update stats panel labels and totals
function updateStatsPanel() {
    const isMile = selectUnit.value === 'mi';
    const totalCount = generatedPins.length;
    
    // Spacing calculation
    const minR = parseFloat(sliderMinRadius.value);
    const maxR = parseFloat(sliderMaxRadius.value);
    const diff = maxR - minR;
    
    let radialSpacing = 0;
    if (selectPattern.value === 'circles') {
        const rings = parseInt(sliderRings.value);
        radialSpacing = rings > 1 ? diff / (rings - 1) : 0;
    } else {
        const total = parseInt(sliderTotalPoints.value);
        radialSpacing = total > 1 ? diff / total : 0;
    }

    // Coverage Area estimation: pi * r^2
    const totalArea = Math.PI * (maxR * maxR);

    // KML File Size estimation (roughly 400 bytes per pin structure)
    const kmlSizeKb = (totalCount * 0.45).toFixed(1);

    document.getElementById('stat-total-count').textContent = totalCount;
    document.getElementById('stat-spacing').textContent = `${radialSpacing.toFixed(2)} ${isMile ? 'mi' : 'km'}`;
    document.getElementById('stat-area').textContent = `${totalArea.toLocaleString(undefined, {maximumFractionDigits: 1})} ${isMile ? 'mi²' : 'km²'}`;
    document.getElementById('stat-size').textContent = `${kmlSizeKb} KB`;
}

// Utility: format distance for presentation
function formatDistance(meters) {
    if (selectUnit.value === 'mi') {
        const miles = meters / METERS_PER_MILE;
        return `${miles.toFixed(2)} mi`;
    } else {
        const km = meters / METERS_PER_KM;
        return `${km.toFixed(2)} km`;
    }
}

// Manage slide unit labels dynamically
function updateUnitLabels() {
    const unit = selectUnit.value;
    const isMile = unit === 'mi';
    
    lblMinRadius.textContent = `Min Radius (${unit})`;
    lblMaxRadius.textContent = `Max Radius (${unit})`;
    lblGridSpacing.textContent = `Grid Pin Spacing (${unit})`;
    
    scaleIndicator.textContent = `Unit: ${isMile ? 'Miles' : 'Kilometers'}`;
    
    // Update labels in stats tab
    document.getElementById('lbl-spacing').textContent = `Radial Spacing (${unit})`;
    document.getElementById('lbl-area').textContent = `Total Coverage Area (${unit}²)`;

    // Re-adjust slider maximums depending on selected scale unit
    if (isMile) {
        sliderMinRadius.max = 30;
        sliderMaxRadius.max = 60;
        sliderGridSpacing.max = 10.0;
    } else {
        sliderMinRadius.max = 50;
        sliderMaxRadius.max = 100;
        sliderGridSpacing.max = 15.0;
    }

    updateCirclesOnMap();
    generatePoints();
}

// Helper function to update config layout settings dynamically (defined globally)
function updateLayoutVisibility() {
    const mode = selectMode.value;
    const pattern = selectPattern.value;

    if (mode === 'radial') {
        radialTypeWrapper.classList.remove('hidden');
        radiusConfigGroup.classList.remove('hidden');
        boundaryConfigGroup.classList.add('hidden');
        minRadiusCircle.addTo(map);
        maxRadiusCircle.addTo(map);

        if (pattern === 'circles') {
            circlesConfigGroup.classList.remove('hidden');
            spiralConfigGroup.classList.add('hidden');
        } else {
            circlesConfigGroup.classList.add('hidden');
            spiralConfigGroup.classList.remove('hidden');
        }
    } else if (mode === 'boundary') {
        radialTypeWrapper.classList.add('hidden');
        radiusConfigGroup.classList.add('hidden');
        boundaryConfigGroup.classList.remove('hidden');
        circlesConfigGroup.classList.add('hidden');
        spiralConfigGroup.classList.add('hidden');
        minRadiusCircle.remove();
        maxRadiusCircle.remove();
    }
}

// Load boundary GeoJSON polygon from OSM relation Details
async function loadBoundaryFromOSM(osmType, osmId, areaName) {
    // Reset boundary layer
    if (boundaryPolygonLayer) {
        map.removeLayer(boundaryPolygonLayer);
        boundaryPolygonLayer = null;
    }
    boundaryGeoJSON = null;

    boundaryHelperText.textContent = "Loading boundary polygon...";
    boundaryHelperText.style.color = "var(--text-secondary)";

    // Nominatim details osm type characters: R = Relation, W = Way, N = Node
    let typeChar = 'N';
    if (osmType === 'R' || osmType === 'relation') typeChar = 'R';
    else if (osmType === 'W' || osmType === 'way') typeChar = 'W';

    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/details?osmtype=${typeChar}&osmid=${osmId}&format=json&polygon_geojson=1`);
        if (!response.ok) throw new Error("CORS or network error");
        
        const data = await response.json();
        
        if (data && data.geometry && (data.geometry.type === "Polygon" || data.geometry.type === "MultiPolygon")) {
            boundaryGeoJSON = data.geometry;
            boundaryPolygonLayer = L.geoJSON(data.geometry, {
                color: '#ef4444', // Red border
                fillColor: '#ef4444',
                fillOpacity: 0.05,
                weight: 2,
                dashArray: '4, 4',
                interactive: false
            }).addTo(map);

            boundaryHelperText.textContent = `✓ Border loaded for: ${areaName}`;
            boundaryHelperText.style.color = "var(--color-success)";

            // Zoom map to fit the loaded boundary polygon!
            map.fitBounds(boundaryPolygonLayer.getBounds());
            
            // Auto switch mode to boundary grid!
            selectMode.value = 'boundary';
            updateLayoutVisibility();

            // Re-generate points
            generatePoints();
        } else {
            boundaryHelperText.textContent = `* Notice: Selected area does not have a boundary polygon.`;
            boundaryHelperText.style.color = "var(--color-warning)";
        }
    } catch (err) {
        console.error(err);
        boundaryHelperText.textContent = `* Note: Boundary load failed (CORS restriction). Please run local server (localhost) to bypass.`;
        boundaryHelperText.style.color = "var(--color-danger)";
    }
}

let debounceTimer = null;

// Fetch suggestions from Photon API (optimized for search-on-keypress)
async function fetchPhotonSuggestions(query) {
    if (query.length < 3) {
        searchSuggestions.classList.add('hidden');
        return;
    }

    try {
        const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6`);
        if (!response.ok) throw new Error("Search suggestions failed");
        
        const data = await response.json();
        if (data && data.features) {
            renderSuggestions(data.features);
        }
    } catch (err) {
        console.error("Suggestions error:", err);
    }
}

// Render Photon features in autocomplete dropdown
function renderSuggestions(features) {
    searchSuggestions.innerHTML = '';
    
    if (features.length === 0) {
        searchSuggestions.classList.add('hidden');
        return;
    }

    features.forEach(feature => {
        const props = feature.properties;
        const geom = feature.geometry;
        
        if (!geom || !geom.coordinates) return;

        const name = props.name || "";
        const city = props.city || props.town || props.state || "";
        const country = props.country || "";
        const subtitle = [city, country].filter(x => x.length > 0).join(', ');

        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `
            <span class="suggestion-title">${name}</span>
            <span class="suggestion-subtitle">${subtitle} (${props.osm_value || 'location'})</span>
        `;

        item.addEventListener('click', () => {
            const lng = geom.coordinates[0];
            const lat = geom.coordinates[1];
            
            addressSearch.value = name + (subtitle ? `, ${subtitle}` : "");
            searchSuggestions.classList.add('hidden');

            // Set coordinates
            setCenterCoordinates(lat, lng);
            
            // Load border if it is a boundary relation/way
            if (props.osm_type === 'R' || props.osm_type === 'W' || props.osm_type === 'relation' || props.osm_type === 'way') {
                loadBoundaryFromOSM(props.osm_type, props.osm_id, name);
            } else {
                // Clear old boundary if single point selected
                if (boundaryPolygonLayer) {
                    map.removeLayer(boundaryPolygonLayer);
                    boundaryPolygonLayer = null;
                }
                boundaryGeoJSON = null;
                boundaryHelperText.textContent = "* Search resolved to a point, no boundary loaded.";
                boundaryHelperText.style.color = "var(--text-secondary)";
                map.setView([lat, lng], 13);
            }
        });

        searchSuggestions.appendChild(item);
    });

    searchSuggestions.classList.remove('hidden');
}

// Backup Address Search (triggers on search button click / Enter press)
async function performSearch() {
    const query = addressSearch.value.trim();
    if (!query) return;

    searchSuggestions.classList.add('hidden');
    searchStatus.className = "search-status pending";
    searchStatus.textContent = "Searching location...";

    try {
        const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1`);
        if (!response.ok) throw new Error("Search failed");
        
        const data = await response.json();
        if (data && data.features && data.features.length > 0) {
            const feature = data.features[0];
            const geom = feature.geometry;
            const props = feature.properties;
            const lng = geom.coordinates[0];
            const lat = geom.coordinates[1];

            searchStatus.className = "search-status success";
            searchStatus.textContent = `Found: ${props.name || query}`;

            setCenterCoordinates(lat, lng);

            if (props.osm_type === 'R' || props.osm_type === 'W' || props.osm_type === 'relation' || props.osm_type === 'way') {
                loadBoundaryFromOSM(props.osm_type, props.osm_id, props.name || query);
            } else {
                if (boundaryPolygonLayer) {
                    map.removeLayer(boundaryPolygonLayer);
                    boundaryPolygonLayer = null;
                }
                boundaryGeoJSON = null;
                boundaryHelperText.textContent = "* Search resolved to a point, no boundary loaded.";
                boundaryHelperText.style.color = "var(--text-secondary)";
                map.setView([lat, lng], 13);
            }
        } else {
            searchStatus.className = "search-status error";
            searchStatus.textContent = "Location not found!";
        }
    } catch (err) {
        searchStatus.className = "search-status error";
        searchStatus.textContent = "Search failed! Server issue.";
        console.error(err);
    }
}

// Export CSV File Handler
function exportToCSV() {
    if (generatedPins.length === 0) return;

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Name,Latitude,Longitude,Keyword,Description,Layer\n";

    generatedPins.forEach(pin => {
        // Escape quotes for CSV compatibility
        const cleanName = `"${pin.name.replace(/"/g, '""')}"`;
        const cleanDesc = `"${pin.description.replace(/"/g, '""')}"`;
        const cleanLayer = `"${pin.layerName.replace(/"/g, '""')}"`;
        const cleanKeyword = `"${pin.keyword.replace(/"/g, '""')}"`;
        
        csvContent += `${cleanName},${pin.lat.toFixed(6)},${pin.lng.toFixed(6)},${cleanKeyword},${cleanDesc},${cleanLayer}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", encodedUri);
    downloadAnchor.setAttribute("download", `geostack_citations_${Date.now()}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
}

// Export KML File Handler with Custom Colors Styles for My Maps
function exportToKML() {
    if (generatedPins.length === 0) return;

    let kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>GeoStack Citations Map</name>
    <description>Generated with GeoStack SEO Map Citation tool</description>
`;

    // Define styled colors in KML Header
    KML_COLORS.forEach(color => {
        kml += `
    <Style id="style-color-${color.name.toLowerCase()}">
      <IconStyle>
        <color>${color.kml}</color>
        <scale>1.1</scale>
        <Icon>
          <href>https://www.gstatic.com/mapspro/images/stock/503-wht-blank_maps.png</href>
        </Icon>
      </IconStyle>
      <LabelStyle>
        <scale>0.0</scale>
      </LabelStyle>
    </Style>`;
    });

    // Write Placemarks
    generatedPins.forEach(pin => {
        const escapedName = pin.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const escapedDesc = pin.description.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const styleId = `style-color-${pin.color.name.toLowerCase()}`;

        kml += `
    <Placemark>
      <name>${escapedName}</name>
      <description>${escapedDesc}</description>
      <styleUrl>#${styleId}</styleUrl>
      <Point>
        <coordinates>${pin.lng.toFixed(6)},${pin.lat.toFixed(6)},0</coordinates>
      </Point>
    </Placemark>`;
    });

    kml += `
  </Document>
</kml>`;

    const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' });
    const downloadAnchor = document.createElement("a");
    downloadAnchor.href = URL.createObjectURL(blob);
    downloadAnchor.download = `geostack_citations_${Date.now()}.kml`;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
}

// Handle Slider & Input triggers
function registerEvents() {
    // Lat / Lng inputs (Real-time update on typing)
    const handleCoordinateInput = () => {
        const lat = parseFloat(inputLat.value);
        const lng = parseFloat(inputLng.value);

        if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
            updateCirclesOnMap(true);
            generatePoints();
            map.panTo([lat, lng]);
        }
    };

    inputLat.addEventListener('input', handleCoordinateInput);
    inputLng.addEventListener('input', handleCoordinateInput);

    // Business info
    inputBusinessName.addEventListener('input', generatePoints);
    inputKeywords.addEventListener('input', generatePoints);
    inputDesc.addEventListener('input', generatePoints);

    // Unit toggle
    selectUnit.addEventListener('change', updateUnitLabels);

    // Mode Selector (Radial vs Boundary)
    selectMode.addEventListener('change', () => {
        updateLayoutVisibility();
        generatePoints();
    });

    // Pattern type selector (Circles vs Spiral)
    selectPattern.addEventListener('change', () => {
        updateLayoutVisibility();
        generatePoints();
    });

    // Slider UI listeners
    sliderRings.addEventListener('input', (e) => {
        valRings.textContent = e.target.value;
        generatePoints();
    });

    sliderPointsRing.addEventListener('input', (e) => {
        valPointsRing.textContent = e.target.value;
        generatePoints();
    });

    chkStagger.addEventListener('change', generatePoints);

    sliderTotalPoints.addEventListener('input', (e) => {
        valTotalPoints.textContent = e.target.value;
        generatePoints();
    });

    sliderRotations.addEventListener('input', (e) => {
        valRotations.textContent = parseFloat(e.target.value).toFixed(1);
        generatePoints();
    });

    sliderGridSpacing.addEventListener('input', (e) => {
        valGridSpacing.textContent = parseFloat(e.target.value).toFixed(1);
        generatePoints();
    });

    sliderMinRadius.addEventListener('input', (e) => {
        valMinRadius.textContent = parseFloat(e.target.value).toFixed(1);
        // Force Min to stay below Max
        if (parseFloat(sliderMinRadius.value) > parseFloat(sliderMaxRadius.value)) {
            sliderMaxRadius.value = sliderMinRadius.value;
            valMaxRadius.textContent = sliderMinRadius.value;
        }
        updateCirclesOnMap();
        generatePoints();
    });

    sliderMaxRadius.addEventListener('input', (e) => {
        valMaxRadius.textContent = parseFloat(e.target.value).toFixed(1);
        // Force Max to stay above Min
        if (parseFloat(sliderMaxRadius.value) < parseFloat(sliderMinRadius.value)) {
            sliderMinRadius.value = sliderMaxRadius.value;
            valMinRadius.textContent = sliderMaxRadius.value;
        }
        updateCirclesOnMap();
        generatePoints();
    });

    // Exporter buttons
    btnExportCsv.addEventListener('click', exportToCSV);
    btnExportKml.addEventListener('click', exportToKML);

    // Zoom fitter
    btnResetZoom.addEventListener('click', () => {
        if (generatedPins.length > 0) {
            // Gather coordinates for bounds
            const bounds = L.latLngBounds(generatedPins.map(p => [p.lat, p.lng]));
            map.fitBounds(bounds, { padding: [30, 30] });
        } else {
            const lat = parseFloat(inputLat.value) || 0;
            const lng = parseFloat(inputLng.value) || 0;
            map.setView([lat, lng], 12);
        }
    });

    // Geocoding & Autocomplete listeners
    addressSearch.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            fetchPhotonSuggestions(query);
        }, 300); // 300ms debounce
    });

    document.addEventListener('click', (e) => {
        if (!addressSearch.contains(e.target) && !searchSuggestions.contains(e.target)) {
            searchSuggestions.classList.add('hidden');
        }
    });

    btnSearch.addEventListener('click', performSearch);
    addressSearch.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            performSearch();
        }
    });

    // Tabs & Collapse Toggle Panel
    const btnTogglePanel = document.getElementById('btn-toggle-panel');
    const dataPreviewPanel = document.getElementById('data-preview-panel');
    const togglePanelText = document.getElementById('toggle-panel-text');

    btnTogglePanel.addEventListener('click', () => {
        dataPreviewPanel.classList.toggle('collapsed');
        const isCollapsed = dataPreviewPanel.classList.contains('collapsed');
        togglePanelText.textContent = isCollapsed ? "Expand" : "Collapse";
        
        // Force Leaflet to resize map area smoothly after panel heights transition
        setTimeout(() => {
            map.invalidateSize({ animate: true });
        }, 260); // Matches CSS transition timing!
    });

    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Expand panel if collapsed when user switches tabs
            if (dataPreviewPanel.classList.contains('collapsed')) {
                dataPreviewPanel.classList.remove('collapsed');
                togglePanelText.textContent = "Collapse";
                setTimeout(() => { map.invalidateSize({ animate: true }); }, 260);
            }

            tabButtons.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.add('hidden'));

            btn.classList.add('active');
            const targetId = btn.getAttribute('data-tab');
            document.getElementById(targetId).classList.remove('hidden');
        });
    });
}

// Run app init on load
window.addEventListener('DOMContentLoaded', () => {
    // Populate dummy keywords if empty
    if (!inputKeywords.value) {
        inputKeywords.value = "flight school\npilot training\ncommercial flight school\naviation academy\nbecome a pilot\nlearn to fly";
    }
    
    initMap();
    registerEvents();
});
