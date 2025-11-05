window.addEventListener("load", () => {
  console.log("Routing app starting...");

  try {
    if (typeof L === "undefined") {
      throw new Error("Leaflet not loaded");
    }

    const map = L.map("map").setView([47.92, 106.92], 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    // Маркерууд
    let startMarker = null;
    let endMarker = null;
    let startBusMarker = null;
    let endBusMarker = null;

    // Шугамууд
    let walkLine1 = null; // start → startBus (явган)
    let busLine = null;   // startBus → endBus (автобус)
    let walkLine2 = null; // endBus → end (явган)

    // Автобусны буудлын координат
    let startBusCoord = null; // { lat, lng }
    let endBusCoord = null;

    const apiBase = "http://localhost:5001";

    const startCoordEl = document.getElementById("start-coord");
    const endCoordEl = document.getElementById("end-coord");
    const startBusEl = document.getElementById("start-busstop");
    const endBusEl = document.getElementById("end-busstop");

    const timesBox = document.getElementById("times");
    const timeWalk1El = document.getElementById("time-walk1");
    const timeBusEl   = document.getElementById("time-bus");
    const timeWalk2El = document.getElementById("time-walk2");
    const timeTotalEl = document.getElementById("time-total");

    const busIcon = L.icon({
      iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
      shadowUrl:
        "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      iconSize: [25, 41],
      iconAnchor: [12, 41],
    });

    // Минут тооцох
    function calcMinutes(distanceMeters, speedKmh) {
      const hours = distanceMeters / 1000 / speedKmh;
      return Math.round(hours * 60);
    }

    // Нэг сегментийн маршрут авах
    async function fetchRoute(from, to, profile) {
      const res = await fetch(`${apiBase}/api/route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start: [from.lat, from.lng],
          end: [to.lat, to.lng],
          profile: profile, // "foot" (явган) эсвэл "driving" (автобус)
        }),
      });
      const data = await res.json();
      if (!data.routes || !data.routes.length) {
        return null;
      }
      return data.routes[0];
    }

    // Эхлэх цэгийн ойрын автобусны буудал
    async function updateNearestBusStopForStart(latlng) {
      try {
        const res = await fetch(`${apiBase}/api/nearest-bus-stop`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: latlng.lat, lng: latlng.lng }),
        });
        const data = await res.json();
        const stop = data.nearest || null;

        if (stop) {
          startBusCoord = { lat: stop.lat, lng: stop.lon };

          if (startBusMarker) map.removeLayer(startBusMarker);
          startBusMarker = L.marker([stop.lat, stop.lon], { icon: busIcon })
            .addTo(map)
            .bindPopup(
              `Эхлэх автобусны буудал: ${
                stop.tags && stop.tags.name ? stop.tags.name : ""
              }`
            );

          if (startBusEl) {
            startBusEl.textContent =
              stop.tags && stop.tags.name
                ? stop.tags.name
                : `${stop.lat.toFixed(5)}, ${stop.lon.toFixed(5)}`;
          }
        } else {
          startBusCoord = null;
          if (startBusEl) startBusEl.textContent = "Олдсонгүй";
        }
      } catch (err) {
        console.error("Failed start bus stop", err);
        startBusCoord = null;
        if (startBusEl) startBusEl.textContent = "Алдаа";
      }
    }

    // Төгсгөлийн цэгийн ойрын автобусны буудал
    async function updateNearestBusStopForEnd(latlng) {
      try {
        const res = await fetch(`${apiBase}/api/nearest-bus-stop`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: latlng.lat, lng: latlng.lng }),
        });
        const data = await res.json();
        const stop = data.nearest || null;

        if (stop) {
          endBusCoord = { lat: stop.lat, lng: stop.lon };

          if (endBusMarker) map.removeLayer(endBusMarker);
          endBusMarker = L.marker([stop.lat, stop.lon], { icon: busIcon })
            .addTo(map)
            .bindPopup(
              `Төгсөх автобусны буудал: ${
                stop.tags && stop.tags.name ? stop.tags.name : ""
              }`
            );

          if (endBusEl) {
            endBusEl.textContent =
              stop.tags && stop.tags.name
                ? stop.tags.name
                : `${stop.lat.toFixed(5)}, ${stop.lon.toFixed(5)}`;
          }
        } else {
          endBusCoord = null;
          if (endBusEl) endBusEl.textContent = "Олдсонгүй";
        }
      } catch (err) {
        console.error("Failed end bus stop", err);
        endBusCoord = null;
        if (endBusEl) endBusEl.textContent = "Алдаа";
      }
    }

    // 3 хэсгийн бүх маршрутыг зурах
    async function drawFullRoute() {
      if (!startMarker || !endMarker || !startBusCoord || !endBusCoord) {
        return;
      }

      const startPoint = startMarker.getLatLng();
      const endPoint = endMarker.getLatLng();
      const startStopPoint = startBusCoord;
      const endStopPoint = endBusCoord;

      // Хуучин шугамуудыг цэвэрлэнэ
      if (walkLine1) { map.removeLayer(walkLine1); walkLine1 = null; }
      if (busLine)   { map.removeLayer(busLine);   busLine = null; }
      if (walkLine2) { map.removeLayer(walkLine2); walkLine2 = null; }

      // 3 сегмент: явган, автобус, явган
      const [walk1, busRoute, walk2] = await Promise.all([
        fetchRoute(startPoint, startStopPoint, "foot"),
        fetchRoute(startStopPoint, endStopPoint, "driving"),
        fetchRoute(endStopPoint, endPoint, "foot"),
      ]);

      const lines = [];

      if (walk1) {
        walkLine1 = L.geoJSON(walk1.geometry, {
          style: { color: "green", weight: 3, dashArray: "5,10" },
        }).addTo(map);
        lines.push(walkLine1);
      }

      if (busRoute) {
        busLine = L.geoJSON(busRoute.geometry, {
          style: { color: "blue", weight: 4 },
        }).addTo(map);
        lines.push(busLine);
      }

      if (walk2) {
        walkLine2 = L.geoJSON(walk2.geometry, {
          style: { color: "green", weight: 3, dashArray: "5,10" },
        }).addTo(map);
        lines.push(walkLine2);
      }

      if (lines.length > 0) {
        const group = L.featureGroup(lines);
        map.fitBounds(group.getBounds());
      }

      // Хугацаа (5км/ц явган, 20км/ц автобус)
      if (timesBox) {
        let total = 0;

        if (walk1 && typeof walk1.distance === "number") {
          const m = calcMinutes(walk1.distance, 5);
          total += m;
          if (timeWalk1El) timeWalk1El.textContent = m + " мин";
        } else if (timeWalk1El) timeWalk1El.textContent = "-";

        if (busRoute && typeof busRoute.distance === "number") {
          const m = calcMinutes(busRoute.distance, 20);
          total += m;
          if (timeBusEl) timeBusEl.textContent = m + " мин";
        } else if (timeBusEl) timeBusEl.textContent = "-";

        if (walk2 && typeof walk2.distance === "number") {
          const m = calcMinutes(walk2.distance, 5);
          total += m;
          if (timeWalk2El) timeWalk2El.textContent = m + " мин";
        } else if (timeWalk2El) timeWalk2El.textContent = "-";

        if (timeTotalEl) timeTotalEl.textContent = total ? total + " мин" : "-";
        timesBox.style.display = "block";
      }
    }

    // Газрын зураг дээр дарах -> эхлэх цэг, төгсгөлийн цэг
    map.on("click", async (e) => {
      if (!startMarker) {
        // 1-р клик: эхлэх цэг
        startMarker = L.marker(e.latlng)
          .addTo(map)
          .bindPopup("Start")
          .openPopup();

        if (startCoordEl) {
          startCoordEl.textContent =
            e.latlng.lat.toFixed(6) + ", " + e.latlng.lng.toFixed(6);
        }
        if (startBusEl) startBusEl.textContent = "Хайж байна...";

        await updateNearestBusStopForStart(e.latlng);
      } else if (!endMarker) {
        // 2-р клик: төгсөх цэг
        endMarker = L.marker(e.latlng)
          .addTo(map)
          .bindPopup("Destination")
          .openPopup();

        if (endCoordEl) {
          endCoordEl.textContent =
            e.latlng.lat.toFixed(6) + ", " + e.latlng.lng.toFixed(6);
        }
        if (endBusEl) endBusEl.textContent = "Хайж байна...";

        await updateNearestBusStopForEnd(e.latlng);
        await drawFullRoute();
      } else {
        // 3+ клик: reset
        if (startMarker) map.removeLayer(startMarker);
        if (endMarker) map.removeLayer(endMarker);
        if (startBusMarker) map.removeLayer(startBusMarker);
        if (endBusMarker) map.removeLayer(endBusMarker);
        if (walkLine1) map.removeLayer(walkLine1);
        if (busLine) map.removeLayer(busLine);
        if (walkLine2) map.removeLayer(walkLine2);

        startMarker = null;
        endMarker = null;
        startBusMarker = null;
        endBusMarker = null;
        walkLine1 = null;
        busLine = null;
        walkLine2 = null;
        startBusCoord = null;
        endBusCoord = null;

        if (startCoordEl) startCoordEl.textContent = "-";
        if (endCoordEl) endCoordEl.textContent = "-";
        if (startBusEl) startBusEl.textContent = "-";
        if (endBusEl) endBusEl.textContent = "-";
        if (timesBox) timesBox.style.display = "none";

        // шинэ эхлэл болгон энэ point-ыг авна
        startMarker = L.marker(e.latlng)
          .addTo(map)
          .bindPopup("Start")
          .openPopup();

        if (startCoordEl) {
          startCoordEl.textContent =
            e.latlng.lat.toFixed(6) + ", " + e.latlng.lng.toFixed(6);
        }
        if (startBusEl) startBusEl.textContent = "Хайж байна...";
        await updateNearestBusStopForStart(e.latlng);
      }
    });

    // “ЗАМ ТООЦООЛОХ” товч (хэрэв буудал өөрчлөгдсөн байж магадгүй тохиолдолд)
    const calcBtn = document.getElementById("calc-btn");
    if (calcBtn) {
      calcBtn.onclick = async () => {
        if (!startMarker || !endMarker) {
          alert("Эхлэх болон төгсөх цэгээ газрын зураг дээр дарж сонгоно уу!");
          return;
        }
        if (!startBusCoord) {
          if (startBusEl) startBusEl.textContent = "Хайж байна...";
          await updateNearestBusStopForStart(startMarker.getLatLng());
        }
        if (!endBusCoord) {
          if (endBusEl) endBusEl.textContent = "Хайж байна...";
          await updateNearestBusStopForEnd(endMarker.getLatLng());
        }
        await drawFullRoute();
      };
    }

    console.log("Routing app initialized");
  } catch (err) {
    console.error("Init error:", err);
    alert("Алдаа: " + err.message);
  }
});
