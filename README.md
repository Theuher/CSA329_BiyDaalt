# Автобус + Явган замын маршрут тооцоологч (Leaflet + Flask)

Энэ төсөл нь хэрэглэгч дэлгэцийн зүүн талаас маршрут мэдээлэл шалгах боломжтой бөгөөд баруун талд газрын зураг дээр эхлэх болон төгсөх цэгүүдийг сонгон авч, нийтийн тээвэр болон алхах маршрутыг харуулна.

## Ашиглах заавар

1. Docker болон docker-compose суусан эсэхийг шалгана
2. Үндсэн хавтас руу орж:
```
docker-compose up --build
```
3. Гүйцэрсний дараа дараах хаяг руу орно:
- **Frontend:** http://localhost:8081
- **Backend (API):** http://localhost:5001

## Үндсэн боломжууд
- Эхлэх болон төгсөх цэгийг газрын зураг дээр сонгох
- OSRM ашиглан зам тооцоолох (backend-аар дамжуулан)
- Автобусны буудлын хайлт (Overpass API дамжуулсан backend endpoint)
- Хаягийн хайлт (geocode) болон координатаас хаяг тодорхойлох (reverse geocode)

## Технологи
- Backend: Flask (Python) — Overpass, OSRM, Nominatim proxy + энгийн TTL cache
- Frontend: HTML + Leaflet.js, nginx
- Docker, docker-compose

## Орчин (сонголтоор)
- `OSRM_BASE_URL` — Дотоод OSRM сервер ашиглах бол өөрийн URL-г зааж өгнө. Заагаагүй бол `https://router.project-osrm.org`-г ашиглана.
