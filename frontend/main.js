// Routine харуулах

window.onload = function() {

    console.log('Starting routing application...');

    try {
        // Leaflet ачааллагдсан эсэхийг шалгах
        if (typeof L === 'undefined') {
            throw new Error('Leaflet library not loaded');
        }

        console.log('Leaflet loaded successfully');

        const map = L.map('map').setView([47.92, 106.92], 13);
        console.log('Map created successfully');

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        console.log('Tile layer added successfully');

        let startMarker, endMarker, routeLine;
        let startBusMarker, endBusMarker;
        const apiBase = 'http://localhost:5001';

        const startCoordEl = document.getElementById('start-coord');
        const endCoordEl = document.getElementById('end-coord');
        const startBusEl = document.getElementById('start-busstop');
        const endBusEl = document.getElementById('end-busstop');

        const busIcon = L.icon({
          iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
          shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
          iconSize: [25, 41], iconAnchor: [12, 41]
        });

        map.on('click', function (e) {
          console.log('Map clicked at:', e.latlng);
          
          if (!startMarker) {
            startMarker = L.marker(e.latlng).addTo(map).bindPopup("Start").openPopup();
            console.log('Start marker added');
            if (startCoordEl) startCoordEl.textContent = `${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
            if (startBusEl) startBusEl.textContent = '-';
          } else if (!endMarker) {
            endMarker = L.marker(e.latlng).addTo(map).bindPopup("Destination").openPopup();
            console.log('End marker added, getting route...');
            if (endCoordEl) endCoordEl.textContent = `${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
            if (startBusEl) startBusEl.textContent = 'Хайж байна...';
            if (endBusEl) endBusEl.textContent = 'Хайж байна...';
            updateNearestBusStops(startMarker.getLatLng(), endMarker.getLatLng());
            getRoute(startMarker.getLatLng(), endMarker.getLatLng());
          } else {
            console.log('Clearing markers and route...');
            map.removeLayer(startMarker);
            map.removeLayer(endMarker);
            if (routeLine) map.removeLayer(routeLine);
            if (startBusMarker) { map.removeLayer(startBusMarker); startBusMarker = null; }
            if (endBusMarker) { map.removeLayer(endBusMarker); endBusMarker = null; }
            if (startBusEl) startBusEl.textContent = '-';
            if (endBusEl) endBusEl.textContent = '-';
            startMarker = L.marker(e.latlng).addTo(map).bindPopup("Start").openPopup();
            endMarker = null;
            if (startCoordEl) startCoordEl.textContent = `${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
            if (endCoordEl) endCoordEl.textContent = '-';
          }
        });

        async function updateNearestBusStops(start, end) {
          try {
            const [sRes, eRes] = await Promise.all([
              fetch(`${apiBase}/api/nearest-bus-stop`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lat: start.lat, lng: start.lng })
              }),
              fetch(`${apiBase}/api/nearest-bus-stop`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lat: end.lat, lng: end.lng })
              })
            ]);
            const [sData, eData] = await Promise.all([sRes.json(), eRes.json()]);
            const sStop = sData.nearest || null;
            const eStop = eData.nearest || null;
            console.log('Nearest start stop:', sStop);
            console.log('Nearest end stop:', eStop);

            if (sStop) {
              if (startBusMarker) map.removeLayer(startBusMarker);
              startBusMarker = L.marker([sStop.lat, sStop.lon], { icon: busIcon })
                .addTo(map).bindPopup(`Эхлэх автобусны буудал: ${sStop.tags && sStop.tags.name ? sStop.tags.name : ''}`);
              if (startBusEl) {
                startBusEl.textContent = sStop.tags && sStop.tags.name ? sStop.tags.name : `${sStop.lat.toFixed(5)}, ${sStop.lon.toFixed(5)}`;
                console.log('Updated start bus stop label:', startBusEl.textContent);
              }
            } else if (startBusEl) {
              startBusEl.textContent = 'Олдсонгүй';
              console.log('No start bus stop found');
            }
            if (eStop) {
              if (endBusMarker) map.removeLayer(endBusMarker);
              endBusMarker = L.marker([eStop.lat, eStop.lon], { icon: busIcon })
                .addTo(map).bindPopup(`Төгсөх автобусны буудал: ${eStop.tags && eStop.tags.name ? eStop.tags.name : ''}`);
              if (endBusEl) {
                endBusEl.textContent = eStop.tags && eStop.tags.name ? eStop.tags.name : `${eStop.lat.toFixed(5)}, ${eStop.lon.toFixed(5)}`;
                console.log('Updated end bus stop label:', endBusEl.textContent);
              }
            } else if (endBusEl) {
              endBusEl.textContent = 'Олдсонгүй';
              console.log('No end bus stop found');
            }
          } catch (err) {
            console.error('Failed to fetch nearest bus stops', err);
            if (startBusEl) startBusEl.textContent = 'Алдаа';
            if (endBusEl) endBusEl.textContent = 'Алдаа';
          }
        }

        function getRoute(start, end) {
          console.log('Getting route from', start, 'to', end);
          const apiUrl = `http://localhost:5001/api/route`;
          fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              start: [start.lat, start.lng],
              end: [end.lat, end.lng],
              profile: 'driving'
            })
          })
            .then(res => {
              console.log('API response received');
              return res.json();
            })
            .then(data => {
              console.log('Route data:', data);
              
              if (data.routes && data.routes.length > 0) {
                const route = data.routes[0].geometry;
                routeLine = L.geoJSON(route, {
                  style: { color: 'blue', weight: 4 }
                }).addTo(map);
                map.fitBounds(routeLine.getBounds());
                console.log('Route displayed successfully');
              } else {
                console.error('No routes found in response');
                alert('Маршрут олдсонгүй.');
              }
            })
            .catch(error => {
              console.error('Error getting route:', error);
              alert('API холболтын алдаа: ' + error.message);
            });
        }
        
        console.log('Routing application initialized successfully');
        
        // Loading indicator-г нуух
        const loadingEl = document.getElementById('loading');
        if (loadingEl) {
            loadingEl.style.display = 'none';
            console.log('Loading indicator hidden');
        }

        // Sidebar "ЗАМ ТООЦООЛОХ" товчийг дэмжих
        const calcBtn = document.getElementById('calc-btn');
        if (calcBtn) {
            calcBtn.onclick = function() {
                if (!startMarker || !endMarker) {
                    alert('Эхлэх болон төгсөх цэгээ сонгоно уу!');
                    return;
                }
                if (startBusEl) startBusEl.textContent = 'Хайж байна...';
                if (endBusEl) endBusEl.textContent = 'Хайж байна...';
                updateNearestBusStops(startMarker.getLatLng(), endMarker.getLatLng());
                getRoute(startMarker.getLatLng(), endMarker.getLatLng());
            };
        }
        
    } catch (error) {
        console.error('Error initializing routing application:', error);
        alert('Алдаа: ' + error.message);
    }
};
